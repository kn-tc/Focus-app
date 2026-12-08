import { execFile } from 'node:child_process';
import type {
  BlockedAppRule,
  OpenAppInfo,
} from '../../src/core/types';
import {
  calculateIntegrityScore,
  DEBOUNCE_TICKS,
  GRACE_DURATION_SECONDS,
  POLL_INTERVAL_MS,
  type AppMonitorCallbacks,
  type ForegroundSample,
  type IntegrityTelemetry,
} from './appMonitorWindows';

const MAC_PROCESS_ALIASES: Record<string, string[]> = {
  'chrome.exe': ['google chrome', 'chrome'],
  'msedge.exe': ['microsoft edge', 'msedge'],
  'firefox.exe': ['firefox'],
  'brave.exe': ['brave browser', 'brave'],
  'arc.exe': ['arc'],
  'zalo.exe': ['zalo'],
  'discord.exe': ['discord'],
  'slack.exe': ['slack'],
  'leagueclient.exe': ['leagueclient', 'league of legends'],
  'spotify.exe': ['spotify'],
};

function normalizeMacName(name: string): string {
  return name.trim().toLowerCase().replace(/\.app$/i, '').replace(/\.exe$/i, '');
}

export function matchMacBlockedApp(
  sample: ForegroundSample,
  rules: BlockedAppRule[]
): BlockedAppRule | null {
  if (!sample.processName) return null;
  const sampleNorm = normalizeMacName(sample.processName);

  for (const rule of rules) {
    if (!rule.isEnabled) continue;
    const ruleLower = rule.processName.trim().toLowerCase();
    const ruleNorm = normalizeMacName(ruleLower);
    const aliases = MAC_PROCESS_ALIASES[ruleLower] ?? [];

    const matchedProcess =
      sampleNorm === ruleNorm ||
      aliases.includes(sampleNorm) ||
      sampleNorm.includes(ruleNorm);

    if (!matchedProcess) continue;

    const pattern = rule.matchWindowTitleRegex?.trim();
    if (!pattern) return rule;

    try {
      const regex = new RegExp(pattern, 'i');
      if (regex.test(sample.windowTitle || '')) {
        return rule;
      }
    } catch {
      // Ignore malformed user regex
    }
  }

  return null;
}

const MAC_FOREGROUND_APPLESCRIPT = `
tell application "System Events"
  set fp to first application process whose frontmost is true
  set pName to name of fp
  set pId to unix id of fp
  set wTitle to ""
  try
    set wTitle to name of front window of fp
  end try
end tell
if pName is "Google Chrome" then
  try
    tell application "Google Chrome" to set wTitle to (title of active tab of front window) & " - Google Chrome"
  end try
else if pName is "Microsoft Edge" then
  try
    tell application "Microsoft Edge" to set wTitle to (title of active tab of front window) & " - Microsoft Edge"
  end try
else if pName is "Brave Browser" then
  try
    tell application "Brave Browser" to set wTitle to (title of active tab of front window) & " - Brave"
  end try
else if pName is "Safari" then
  try
    tell application "Safari" to set wTitle to (name of current tab of front window) & " - Safari"
  end try
end if
return (pId as text) & "|||" & pName & "|||" & wTitle
`.trim();

function escapeAppleScriptString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export class AppMonitorMac {
  private pollTimer: NodeJS.Timeout | null = null;
  private pollInFlight = false;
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

    if (process.platform === 'darwin') {
      this.pollTimer = setInterval(() => {
        void this.pollOnce();
      }, POLL_INTERVAL_MS);
      void this.pollOnce();
    }
  }

  public stop(): void {
    this.active = false;
    this.clearGraceTimer();
    this.strictHoldUntil = 0;

    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (this.shieldVisible) {
      this.shieldVisible = false;
      this.emitShield(false);
    }
  }

  public dispose(): void {
    this.stop();
  }

  private async pollOnce(): Promise<void> {
    if (!this.active || this.pollInFlight) return;
    this.pollInFlight = true;
    try {
      const sample = await this.readForegroundSample();
      if (this.active && sample) {
        this.handleForegroundSample(sample);
      }
    } finally {
      this.pollInFlight = false;
    }
  }

  private readForegroundSample(): Promise<ForegroundSample | null> {
    return new Promise((resolve) => {
      execFile(
        'osascript',
        ['-e', MAC_FOREGROUND_APPLESCRIPT],
        { timeout: 1400 },
        (err, stdout) => {
          if (err || !stdout) {
            resolve(null);
            return;
          }
          const parts = stdout.trim().split('|||');
          if (parts.length < 2) {
            resolve(null);
            return;
          }
          resolve({
            pid: Number(parts[0]) || 0,
            processName: parts[1]?.trim() ?? '',
            windowTitle: (parts.slice(2).join('|||') || '').trim(),
          });
        }
      );
    });
  }

  private hideMacApp(processName: string): void {
    if (process.platform !== 'darwin' || !processName) return;
    const safeName = escapeAppleScriptString(processName);
    execFile(
      'osascript',
      [
        '-e',
        `tell application "System Events" to set visible of process "${safeName}" to false`,
      ],
      { timeout: 1500 },
      () => {
        // Best-effort hide/minimize
      }
    );
  }

  private isSelfWindow(sample: ForegroundSample): boolean {
    if (this.ownPids.has(sample.pid)) return true;
    const procLower = sample.processName.trim().toLowerCase();
    const titleLower = (sample.windowTitle || '').trim().toLowerCase();
    if (procLower === 'cozy focus' || procLower === 'electron') {
      if (procLower === 'cozy focus' || titleLower.startsWith('cozy focus')) {
        return true;
      }
    }
    return false;
  }

  private handleForegroundSample(sample: ForegroundSample): void {
    if (!this.active || !sample.processName) return;
    if (this.isSelfWindow(sample)) return;

    const matchedRule = this.deepFocusEnabled
      ? matchMacBlockedApp(sample, this.rules)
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
          this.hideMacApp(sample.processName);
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

    this.consecutiveViolationTicks = 0;

    if (
      this.shieldVisible &&
      (!this.strictMode || Date.now() >= this.strictHoldUntil)
    ) {
      this.clearGraceTimer();
      this.shieldVisible = false;
      this.graceSecondsRemaining = GRACE_DURATION_SECONDS;
      this.emitShield(false);
    }

    const procKey = normalizeMacName(sample.processName);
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

  public static async listOpenApps(
    ownPids: Set<number> = new Set([process.pid])
  ): Promise<OpenAppInfo[]> {
    if (process.platform !== 'darwin') return [];
    const script = `
tell application "System Events"
  set outLines to {}
  repeat with p in (application processes whose background only is false)
    set pName to name of p
    set pId to unix id of p
    set wTitle to pName
    try
      if (count of windows of p) > 0 then
        set wTitle to name of front window of p
      end if
    end try
    set end of outLines to ((pId as text) & "|||" & pName & "|||" & wTitle)
  end repeat
  set AppleScript's text item delimiters to "\\n"
  return outLines as text
end tell
`.trim();

    return new Promise<OpenAppInfo[]>((resolve) => {
      execFile('osascript', ['-e', script], { timeout: 5000 }, (err, stdout) => {
        if (err || !stdout) {
          resolve([]);
          return;
        }
        const results: OpenAppInfo[] = [];
        const seen = new Set<string>();
        for (const line of stdout.split(/\r?\n/)) {
          const parts = line.trim().split('|||');
          if (parts.length < 2) continue;
          const pid = Number(parts[0]) || 0;
          const processName = parts[1]?.trim() ?? '';
          const windowTitle = (parts.slice(2).join('|||') || processName).trim();
          if (!processName || ownPids.has(pid)) continue;
          if (processName.toLowerCase() === 'cozy focus') continue;
          const key = `${processName.toLowerCase()}::${windowTitle.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          results.push({ processName, windowTitle, pid });
        }
        results.sort((a, b) => a.processName.localeCompare(b.processName));
        resolve(results);
      });
    });
  }
}
