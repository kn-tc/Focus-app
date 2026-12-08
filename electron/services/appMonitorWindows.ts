import { spawn, type ChildProcess } from 'node:child_process';
import type {
  BlockedAppRule,
  OpenAppInfo,
  ShieldUpdatePayload,
} from '../../src/core/types';

export interface ForegroundSample {
  pid: number;
  processName: string;
  windowTitle: string;
  hwnd?: number;
}

export interface IntegrityTelemetry {
  contextSwitches: number;
  violationIncidents: number;
  integrityScore: number;
}

export interface AppMonitorCallbacks {
  onTelemetryUpdate: (telemetry: IntegrityTelemetry) => void;
  onShieldUpdate: (payload: ShieldUpdatePayload) => void;
  onGraceExpired: (violation: { appName: string; windowTitle: string }) => void;
}

export const POLL_INTERVAL_MS = 1500;
export const DEBOUNCE_TICKS = 2; // 2 consecutive ticks = 3.0s
export const GRACE_DURATION_SECONDS = 10;

const OWN_WINDOW_TITLES = new Set([
  'cozy focus',
  'cozy focus mini',
  'cozy focus shield',
]);

export function calculateIntegrityScore(
  contextSwitches: number,
  violationIncidents: number
): number {
  const raw =
    100 - 2 * Math.max(0, contextSwitches - 2) - 12 * violationIncidents;
  return Math.max(0, Math.min(100, raw));
}

function normalizeExeName(name: string): string {
  const lower = name.trim().toLowerCase();
  return lower.endsWith('.exe') ? lower : `${lower}.exe`;
}

export function matchBlockedApp(
  sample: ForegroundSample,
  rules: BlockedAppRule[]
): BlockedAppRule | null {
  if (!sample.processName) return null;
  const sampleExe = normalizeExeName(sample.processName);

  for (const rule of rules) {
    if (!rule.isEnabled) continue;
    const ruleExe = normalizeExeName(rule.processName);
    if (sampleExe !== ruleExe) continue;

    const pattern = rule.matchWindowTitleRegex?.trim();
    if (!pattern) {
      return rule;
    }

    try {
      const regex = new RegExp(pattern, 'i');
      if (regex.test(sample.windowTitle || '')) {
        return rule;
      }
    } catch {
      // Ignore malformed regex from user configuration
    }
  }

  return null;
}

export function buildForegroundMonitorScript(pollMs = POLL_INTERVAL_MS): string {
  return `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;

public static class CozyWin32Foreground {
  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll")]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);

  [DllImport("user32.dll", CharSet = CharSet.Unicode)]
  public static extern int GetWindowTextLength(IntPtr hWnd);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern IntPtr OpenProcess(uint dwDesiredAccess, bool bInheritHandle, uint dwProcessId);

  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
  public static extern bool QueryFullProcessImageName(IntPtr hProcess, uint dwFlags, StringBuilder lpExeName, ref uint lpdwSize);

  [DllImport("kernel32.dll", SetLastError = true)]
  public static extern bool CloseHandle(IntPtr hObject);

  public static string GetExeName(uint pid) {
    if (pid == 0) return "";
    IntPtr hProc = OpenProcess(0x1000, false, pid);
    if (hProc != IntPtr.Zero) {
      try {
        StringBuilder sb = new StringBuilder(1024);
        uint size = (uint)sb.Capacity;
        if (QueryFullProcessImageName(hProc, 0, sb, ref size)) {
          string fullPath = sb.ToString();
          if (!string.IsNullOrEmpty(fullPath)) {
            return System.IO.Path.GetFileName(fullPath);
          }
        }
      } finally {
        CloseHandle(hProc);
      }
    }
    try {
      var p = System.Diagnostics.Process.GetProcessById((int)pid);
      return p.ProcessName + ".exe";
    } catch {
      return "";
    }
  }
}
"@

while ($true) {
  try {
    $hwnd = [CozyWin32Foreground]::GetForegroundWindow()
    [uint32]$procId = 0
    $title = ""
    $procName = ""
    if ($hwnd -ne [IntPtr]::Zero) {
      [void][CozyWin32Foreground]::GetWindowThreadProcessId($hwnd, [ref]$procId)
      $len = [CozyWin32Foreground]::GetWindowTextLength($hwnd)
      if ($len -gt 0) {
        $sb = New-Object System.Text.StringBuilder ($len + 1)
        [void][CozyWin32Foreground]::GetWindowText($hwnd, $sb, $sb.Capacity)
        $title = $sb.ToString()
      }
      if ($procId -gt 0) {
        $procName = [CozyWin32Foreground]::GetExeName($procId)
      }
    }
    $obj = [PSCustomObject]@{
      pid = [int]$procId
      hwnd = [int64]$hwnd
      processName = $procName
      windowTitle = $title
    }
    [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
    [Console]::Out.Flush()
  } catch {
    # Continue polling on transient Win32 errors
  }
  Start-Sleep -Milliseconds ${pollMs}
}
`.trim();
}

export function encodePowerShellCommand(script: string): string {
  return Buffer.from(script, 'utf16le').toString('base64');
}

export class AppMonitorWindows {
  private child: ChildProcess | null = null;
  private minimizeChild: ChildProcess | null = null;
  private stdoutBuffer = '';
  private active = false;
  private deepFocusEnabled = false;
  private strictMode = false;
  private intention = '';
  private rules: BlockedAppRule[] = [];
  private ownPids = new Set<number>([process.pid]);

  private consecutiveViolationTicks = 0;
  private contextSwitches = 0;
  private violationIncidents = 0;
  private lastNonBlockedProcess: string | null = null;

  private shieldVisible = false;
  private strictHoldUntil = 0;
  private activeViolationApp = '';
  private activeViolationTitle = '';
  private graceSecondsRemaining = GRACE_DURATION_SECONDS;
  private graceInterval: NodeJS.Timeout | null = null;

  private callbacks: AppMonitorCallbacks;

  constructor(callbacks: AppMonitorCallbacks) {
    this.callbacks = callbacks;
  }

  public addOwnPid(pid: number): void {
    if (pid > 0) this.ownPids.add(pid);
  }

  public updateRules(rules: BlockedAppRule[]): void {
    this.rules = rules;
  }

  public setStrictMode(strictMode: boolean): void {
    this.strictMode = strictMode;
  }

  public getTelemetry(): IntegrityTelemetry {
    return {
      contextSwitches: this.contextSwitches,
      violationIncidents: this.violationIncidents,
      integrityScore: calculateIntegrityScore(
        this.contextSwitches,
        this.violationIncidents
      ),
    };
  }

  public start(options: {
    deepFocusEnabled: boolean;
    strictMode?: boolean;
    intention: string;
    rules: BlockedAppRule[];
  }): void {
    this.stop();

    this.active = true;
    this.deepFocusEnabled = options.deepFocusEnabled;
    this.strictMode = Boolean(options.strictMode);
    this.intention = options.intention;
    this.rules = options.rules;

    this.consecutiveViolationTicks = 0;
    this.contextSwitches = 0;
    this.violationIncidents = 0;
    this.lastNonBlockedProcess = null;
    this.shieldVisible = false;
    this.strictHoldUntil = 0;
    this.activeViolationApp = '';
    this.activeViolationTitle = '';
    this.graceSecondsRemaining = GRACE_DURATION_SECONDS;

    if (process.platform === 'win32') {
      this.spawnDaemon();
    }
  }

  public stop(): void {
    this.active = false;
    this.clearGraceTimer();
    this.strictHoldUntil = 0;

    if (this.shieldVisible) {
      this.shieldVisible = false;
      this.emitShield(false);
    }

    if (this.child) {
      const proc = this.child;
      this.child = null;
      this.stdoutBuffer = '';
      try {
        proc.kill();
      } catch {
        // Ignore already-exited daemon
      }
    }

    if (this.minimizeChild) {
      const minProc = this.minimizeChild;
      this.minimizeChild = null;
      try {
        minProc.stdin?.end();
        minProc.kill();
      } catch {
        // Ignore already-exited minimizer
      }
    }
  }

  public dispose(): void {
    this.stop();
  }

  private spawnDaemon(): void {
    const encoded = encodePowerShellCommand(
      buildForegroundMonitorScript(POLL_INTERVAL_MS)
    );

    const proc = spawn(
      'powershell.exe',
      [
        '-NoProfile',
        '-NonInteractive',
        '-InputFormat',
        'None',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-EncodedCommand',
        encoded,
      ],
      {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    this.child = proc;
    this.stdoutBuffer = '';

    proc.stdout?.setEncoding('utf8');
    proc.stdout?.on('data', (chunk: string) => {
      if (!this.active) return;
      this.stdoutBuffer += chunk;
      const lines = this.stdoutBuffer.split(/\r?\n/);
      this.stdoutBuffer = lines.pop() ?? '';

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const parsed = JSON.parse(trimmed) as Partial<ForegroundSample>;
          if (typeof parsed.processName === 'string') {
            this.handleForegroundSample({
              pid: Number(parsed.pid ?? 0),
              hwnd: Number((parsed as { hwnd?: number }).hwnd ?? 0),
              processName: parsed.processName,
              windowTitle: String(parsed.windowTitle ?? ''),
            });
          }
        } catch {
          // Ignore malformed JSON line
        }
      }
    });

    proc.on('exit', () => {
      if (this.child === proc) {
        this.child = null;
      }
    });

    proc.on('error', () => {
      if (this.child === proc) {
        this.child = null;
      }
    });
  }

  private minimizeWindow(hwnd?: number): void {
    if (process.platform !== 'win32' || !hwnd || hwnd <= 0) return;
    if (!this.minimizeChild) {
      const minScript = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class CozyWin32Min {
  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@
while ($null -ne ($line = [Console]::In.ReadLine())) {
  $val = 0L
  if ([Int64]::TryParse($line.Trim(), [ref]$val) -and $val -ne 0) {
    [void][CozyWin32Min]::ShowWindow([IntPtr]$val, 6)
  }
}
`.trim();
      const encoded = encodePowerShellCommand(minScript);
      const minProc = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-ExecutionPolicy',
          'Bypass',
          '-WindowStyle',
          'Hidden',
          '-EncodedCommand',
          encoded,
        ],
        {
          windowsHide: true,
          stdio: ['pipe', 'ignore', 'ignore'],
        }
      );
      minProc.on('exit', () => {
        if (this.minimizeChild === minProc) this.minimizeChild = null;
      });
      minProc.on('error', () => {
        if (this.minimizeChild === minProc) this.minimizeChild = null;
      });
      this.minimizeChild = minProc;
    }

    try {
      this.minimizeChild.stdin?.write(`${Math.trunc(hwnd)}\n`);
    } catch {
      // Ignore broken pipe
    }
  }

  private isSelfWindow(sample: ForegroundSample): boolean {
    if (this.ownPids.has(sample.pid)) return true;
    const titleLower = (sample.windowTitle || '').trim().toLowerCase();
    if (OWN_WINDOW_TITLES.has(titleLower)) return true;
    const procLower = (sample.processName || '').trim().toLowerCase();
    if (procLower === 'cozy focus.exe') return true;
    if (
      procLower === 'electron.exe' &&
      titleLower.startsWith('cozy focus')
    ) {
      return true;
    }
    return false;
  }

  /**
   * Public for deterministic unit/smoke testing of debounce, integrity score, and grace behavior.
   */
  public handleForegroundSample(sample: ForegroundSample): void {
    if (!this.active) return;
    if (!sample.processName) {
      // Desktop / no active foreground window: clear debounce & hide shield without counting a context switch
      this.consecutiveViolationTicks = 0;
      if (this.shieldVisible && (!this.strictMode || Date.now() >= this.strictHoldUntil)) {
        this.clearGraceTimer();
        this.shieldVisible = false;
        this.graceSecondsRemaining = GRACE_DURATION_SECONDS;
        this.emitShield(false);
      }
      return;
    }
    if (this.isSelfWindow(sample)) return;

    const matchedRule = this.deepFocusEnabled
      ? matchBlockedApp(sample, this.rules)
      : null;

    if (matchedRule) {
      this.consecutiveViolationTicks += 1;
      this.activeViolationApp = matchedRule.displayName || sample.processName;
      this.activeViolationTitle = sample.windowTitle || sample.processName;

      if (this.strictMode) {
        if (
          this.consecutiveViolationTicks >= DEBOUNCE_TICKS ||
          Date.now() < this.strictHoldUntil
        ) {
          if (!this.shieldVisible) {
            this.violationIncidents += 1;
            this.callbacks.onTelemetryUpdate(this.getTelemetry());
          }
          this.shieldVisible = true;
          this.strictHoldUntil = Date.now() + 3000;
          this.minimizeWindow(sample.hwnd);
          this.emitShield(true);
        }
        return;
      }

      if (
        !this.shieldVisible &&
        this.consecutiveViolationTicks >= DEBOUNCE_TICKS
      ) {
        this.violationIncidents += 1;
        this.shieldVisible = true;
        this.graceSecondsRemaining = GRACE_DURATION_SECONDS;
        this.callbacks.onTelemetryUpdate(this.getTelemetry());
        this.emitShield(true);
        this.startGraceTimer();
      } else if (this.shieldVisible) {
        this.emitShield(true);
      }
      return;
    }

    // Non-blocked foreground window
    this.consecutiveViolationTicks = 0;

    if (this.shieldVisible && (!this.strictMode || Date.now() >= this.strictHoldUntil)) {
      this.clearGraceTimer();
      this.shieldVisible = false;
      this.graceSecondsRemaining = GRACE_DURATION_SECONDS;
      this.emitShield(false);
    }

    const procKey = normalizeExeName(sample.processName);
    if (
      this.lastNonBlockedProcess !== null &&
      this.lastNonBlockedProcess !== procKey
    ) {
      this.contextSwitches += 1;
      this.callbacks.onTelemetryUpdate(this.getTelemetry());
    }
    this.lastNonBlockedProcess = procKey;
  }

  private startGraceTimer(): void {
    this.clearGraceTimer();
    this.graceInterval = setInterval(() => {
      if (!this.active || !this.shieldVisible) {
        this.clearGraceTimer();
        return;
      }

      this.graceSecondsRemaining = Math.max(0, this.graceSecondsRemaining - 1);
      this.emitShield(true);

      if (this.graceSecondsRemaining <= 0) {
        const failedApp = this.activeViolationApp;
        const failedTitle = this.activeViolationTitle;
        this.stop();
        this.callbacks.onGraceExpired({
          appName: failedApp,
          windowTitle: failedTitle,
        });
      }
    }, 1000);
  }

  private clearGraceTimer(): void {
    if (this.graceInterval) {
      clearInterval(this.graceInterval);
      this.graceInterval = null;
    }
  }

  private emitShield(visible: boolean): void {
    this.callbacks.onShieldUpdate({
      visible,
      appName: this.activeViolationApp,
      windowTitle: this.activeViolationTitle,
      intention: this.intention,
      graceSecondsRemaining: this.graceSecondsRemaining,
      violationCount: this.violationIncidents,
      strictMode: this.strictMode,
    });
  }

  public static async listOpenApps(ownPids: Set<number> = new Set([process.pid])): Promise<OpenAppInfo[]> {
    if (process.platform !== 'win32') return [];

    const psScript = `
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$items = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) } | ForEach-Object {
  [PSCustomObject]@{
    pid = [int]$_.Id
    processName = ($_.ProcessName + ".exe")
    windowTitle = $_.MainWindowTitle
  }
}
if ($null -eq $items) {
  Write-Output "[]"
} else {
  $arr = @($items)
  ConvertTo-Json -InputObject $arr -Compress
}
`.trim();

    const encoded = encodePowerShellCommand(psScript);

    return new Promise<OpenAppInfo[]>((resolve) => {
      const proc = spawn(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-InputFormat',
          'None',
          '-ExecutionPolicy',
          'Bypass',
          '-WindowStyle',
          'Hidden',
          '-EncodedCommand',
          encoded,
        ],
        {
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      );

      let out = '';
      const timeout = setTimeout(() => {
        try {
          proc.kill();
        } catch {
          // ignore
        }
        resolve([]);
      }, 6000);

      proc.stdout?.setEncoding('utf8');
      proc.stdout?.on('data', (chunk: string) => {
        out += chunk;
      });

      proc.on('close', () => {
        clearTimeout(timeout);
        try {
          const parsed = JSON.parse(out.trim() || '[]') as Array<{
            pid?: number;
            processName?: string;
            windowTitle?: string;
          }>;
          const list = Array.isArray(parsed) ? parsed : [parsed];
          const seen = new Set<string>();
          const result: OpenAppInfo[] = [];

          for (const item of list) {
            if (!item || !item.processName) continue;
            const pid = Number(item.pid ?? 0);
            const title = String(item.windowTitle ?? '').trim();
            if (ownPids.has(pid)) continue;
            if (OWN_WINDOW_TITLES.has(title.toLowerCase())) continue;

            const key = `${item.processName.toLowerCase()}::${title.toLowerCase()}`;
            if (seen.has(key)) continue;
            seen.add(key);

            result.push({
              processName: item.processName,
              windowTitle: title,
              pid,
            });
          }

          result.sort((a, b) => a.processName.localeCompare(b.processName));
          resolve(result);
        } catch {
          resolve([]);
        }
      });

      proc.on('error', () => {
        clearTimeout(timeout);
        resolve([]);
      });
    });
  }
}
