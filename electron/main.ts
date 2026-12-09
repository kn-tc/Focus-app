import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  powerMonitor,
  protocol,
  screen,
  Tray,
} from 'electron';
import { DatabaseService } from './services/database';
import { AppMonitorWindows } from './services/appMonitorWindows';
import { AppMonitorMac } from './services/appMonitorMac';
import { TimerService } from './services/timerService';
import {
  IDLE_FOCUS_TICK,
  type ActionResult,
  type AddBlockedAppInput,
  type AppLanguage,
  type AppSettings,
  type BackupResult,
  type BeanStylePatch,
  type BlockedAppRule,
  type CancelSessionMode,
  type CurrencyType,
  type CustomUserParamsPatch,
  type FocusTickPayload,
  type ForestCareAction,
  type ForestSupplyType,
  type InventoryItemType,
  type LocalAudioTrack,
  type OpenAppInfo,
  type RuleMutationInput,
  type SaveMusicPresetInput,
  type SaveSoundscapePresetInput,
  type SelectMusicFolderResult,
  type ShieldUpdatePayload,
  type StartSessionInput,
  type SystemThemeState,
  type TreeSpeciesId,
  type WindowControlAction,
} from '../src/core/types';

// Prefer discrete GPU (e.g. NVIDIA RTX) for smooth 3D WebGL & HDR Bloom rendering
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('enable-gpu-rasterization');

// Register media:// as privileged before app is ready so HTML5 <audio> supports streaming & Range requests
protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
      corsEnabled: true,
    },
  },
]);

const ALLOWED_AUDIO_EXTENSIONS: Record<
  string,
  { ext: LocalAudioTrack['extension']; mime: string }
> = {
  '.mp3': { ext: '.mp3', mime: 'audio/mpeg' },
  '.m4a': { ext: '.m4a', mime: 'audio/mp4' },
  '.ogg': { ext: '.ogg', mime: 'audio/ogg' },
  '.wav': { ext: '.wav', mime: 'audio/wav' },
};

let mainWindow: BrowserWindow | null = null;
let miniWindow: BrowserWindow | null = null;
let shieldWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let dbService: DatabaseService | null = null;
let timerService: TimerService | null = null;
let appMonitor: AppMonitorWindows | AppMonitorMac | null = null;
let isQuitting = false;
let isAudioMuted = false;
let currentFocusState: FocusTickPayload = { ...IDLE_FOCUS_TICK };
let latestShieldState: ShieldUpdatePayload | null = null;

// Single Instance Lock
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function getDb(): DatabaseService {
  if (!dbService) {
    throw new Error('DatabaseService has not been initialized yet.');
  }
  return dbService;
}

function createTrayIcon() {
  // Generate a 16x16 BGRA cozy warm bean icon programmatically (no external asset dependency)
  const size = 16;
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = (x - 7.5) / 6.5;
      const dy = (y - 7.5) / 6.5;
      const dist = dx * dx + dy * dy;

      if (dist <= 1.0) {
        // Warm terracotta bean core inside a cream badge
        const innerDist = ((x - 7.5) / 4.2) ** 2 + ((y - 7.8) / 4.8) ** 2;
        if (innerDist <= 1.0) {
          // #E07A5F (BGRA: B=95, G=122, R=224, A=255)
          buf[idx] = 95;
          buf[idx + 1] = 122;
          buf[idx + 2] = 224;
          buf[idx + 3] = 255;
        } else {
          // #FAF6F0 (BGRA: B=240, G=246, R=250, A=255)
          buf[idx] = 240;
          buf[idx + 1] = 246;
          buf[idx + 2] = 250;
          buf[idx + 3] = 255;
        }
      } else {
        buf[idx] = 0;
        buf[idx + 1] = 0;
        buf[idx + 2] = 0;
        buf[idx + 3] = 0;
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size });
}

function getRendererEntryUrl(hashRoute = ''): string {
  const devServerUrl = process.env.VITE_DEV_SERVER_URL;
  if (devServerUrl) {
    return hashRoute ? `${devServerUrl}/#${hashRoute}` : devServerUrl;
  }
  const indexPath = path.join(__dirname, '../../dist/index.html');
  const fileUrl = new URL(`file://${indexPath.replace(/\\/g, '/')}`);
  if (hashRoute) {
    fileUrl.hash = hashRoute;
  }
  return fileUrl.toString();
}

function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    show: false,
    backgroundColor: '#FAF6F0',
    title: 'Cozy Focus',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.once('ready-to-show', () => {
    win.show();
  });

  win.on('close', (event) => {
    if (!isQuitting) {
      const minimizeToTray = dbService?.getSetting<boolean>('minimizeToTray', true) ?? true;
      if (minimizeToTray) {
        event.preventDefault();
        win.hide();
      }
    }
  });

  win.on('closed', () => {
    mainWindow = null;
  });

  void win.loadURL(getRendererEntryUrl());
  return win;
}

function createMiniWindow(): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 280;
  const height = 140;
  const x = Math.round(workArea.x + workArea.width - width - 24);
  const y = Math.round(workArea.y + workArea.height - height - 24);

  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: false,
    backgroundColor: '#00000000',
    title: 'Cozy Focus Mini',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.setAlwaysOnTop(true, 'floating');

  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('focus:tick', currentFocusState);
      win.webContents.send('focus:muteChanged', isAudioMuted);
      if (dbService) {
        win.webContents.send('focus:languageChanged', dbService.getSettings().language);
      }
    }
  });

  win.on('closed', () => {
    miniWindow = null;
    if (!isQuitting && mainWindow && !mainWindow.isVisible()) {
      mainWindow.show();
    }
  });

  void win.loadURL(getRendererEntryUrl('/mini'));
  return win;
}

function createShieldWindow(): BrowserWindow {
  const { workArea } = screen.getPrimaryDisplay();
  const width = 460;
  const height = 340;
  const x = Math.round(workArea.x + (workArea.width - width) / 2);
  const y = Math.round(workArea.y + (workArea.height - height) / 2);

  const win = new BrowserWindow({
    width,
    height,
    x,
    y,
    frame: false,
    transparent: true,
    resizable: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    show: false,
    backgroundColor: '#00000000',
    title: 'Cozy Focus Shield',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  win.setAlwaysOnTop(true, 'screen-saver');

  win.webContents.on('did-finish-load', () => {
    if (!win.isDestroyed()) {
      win.webContents.send('focus:tick', currentFocusState);
      if (dbService) {
        win.webContents.send('focus:languageChanged', dbService.getSettings().language);
      }
      if (latestShieldState) {
        win.webContents.send('focus:shieldUpdate', latestShieldState);
      }
    }
  });

  win.on('closed', () => {
    shieldWindow = null;
  });

  void win.loadURL(getRendererEntryUrl('/shield'));
  return win;
}

function getSystemThemeState(): SystemThemeState {
  return {
    isDark: nativeTheme.shouldUseDarkColors,
    localHour: new Date().getHours(),
  };
}

function broadcastSystemTheme(): void {
  const payload = getSystemThemeState();
  for (const win of [mainWindow, miniWindow, shieldWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('focus:systemThemeChanged', payload);
    }
  }
}

function broadcastLanguage(language: AppLanguage): void {
  const safe: AppLanguage = language === 'vi' ? 'vi' : 'en';
  for (const win of [mainWindow, miniWindow, shieldWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('focus:languageChanged', safe);
    }
  }
}

function broadcastFocusTick(payload: FocusTickPayload): void {
  currentFocusState = payload;
  for (const win of [mainWindow, miniWindow, shieldWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('focus:tick', payload);
    }
  }
}

let cachedIsAdmin: boolean | null = null;

function checkIsWindowsAdmin(): Promise<boolean> {
  if (process.platform !== 'win32') {
    cachedIsAdmin = true;
    return Promise.resolve(true);
  }
  if (cachedIsAdmin !== null) {
    return Promise.resolve(cachedIsAdmin);
  }
  return new Promise((resolve) => {
    execFile('net', ['session'], { windowsHide: true }, (err) => {
      cachedIsAdmin = !err;
      resolve(cachedIsAdmin);
    });
  });
}

function escapePowerShellSingleQuote(value: string): string {
  return value.replace(/'/g, "''");
}

function broadcastAudioMute(muted: boolean): boolean {
  const nextMuted = Boolean(muted);
  const changed = isAudioMuted !== nextMuted;
  isAudioMuted = nextMuted;

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.setAudioMuted(isAudioMuted);
  }

  if (changed) {
    for (const win of [mainWindow, miniWindow]) {
      if (win && !win.isDestroyed()) {
        win.webContents.send('focus:muteChanged', isAudioMuted);
      }
    }
  }
  return isAudioMuted;
}

function broadcastShieldUpdate(payload: ShieldUpdatePayload): void {
  latestShieldState = payload;

  if (payload.visible) {
    if (!shieldWindow || shieldWindow.isDestroyed()) {
      shieldWindow = createShieldWindow();
    }
    shieldWindow.setAlwaysOnTop(true, 'screen-saver');
    if (!shieldWindow.isVisible()) {
      shieldWindow.showInactive();
    }
  } else if (shieldWindow && !shieldWindow.isDestroyed() && shieldWindow.isVisible()) {
    shieldWindow.hide();
  }

  for (const win of [shieldWindow, mainWindow]) {
    if (win && !win.isDestroyed()) {
      win.webContents.send('focus:shieldUpdate', payload);
    }
  }
}

function getOwnAppPids(): Set<number> {
  const pids = new Set<number>([process.pid]);
  try {
    for (const metric of app.getAppMetrics()) {
      if (metric.pid) pids.add(metric.pid);
    }
  } catch {
    // Ignore if unavailable
  }
  return pids;
}

function setupTray(): void {
  if (tray) return;
  tray = new Tray(createTrayIcon());
  tray.setToolTip('Cozy Focus');

  const contextMenu = Menu.buildFromTemplate([
    {
      label: 'Show Cozy Focus',
      click: () => {
        if (!mainWindow) {
          mainWindow = createMainWindow();
        } else {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    {
      label: 'Hide to Tray',
      click: () => {
        mainWindow?.hide();
      },
    },
    { type: 'separator' },
    {
      label: 'Quit Cozy Focus',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on('click', () => {
    if (!mainWindow) {
      mainWindow = createMainWindow();
      return;
    }
    if (mainWindow.isVisible()) {
      mainWindow.focus();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function resolveActiveMusicFolder(): string {
  const db = getDb();
  const configured = db.getSetting<string | null>('localMusicFolder', null);
  if (configured && fs.existsSync(configured)) {
    return configured;
  }

  // Auto-discover existing Sound/ folder in workspace/exe/portable root if present (never modified)
  const candidateSoundDirs = [
    path.join(process.cwd(), 'Sound'),
    path.join(app.getAppPath(), 'Sound'),
    path.join(path.dirname(app.getPath('exe')), 'Sound'),
    process.env.PORTABLE_EXECUTABLE_DIR
      ? path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Sound')
      : '',
    path.resolve(__dirname, '../../Sound'),
  ].filter(Boolean);
  for (const dir of candidateSoundDirs) {
    if (fs.existsSync(dir)) {
      return dir;
    }
  }

  fs.mkdirSync(db.paths.defaultMusicDir, { recursive: true });
  return db.paths.defaultMusicDir;
}

function formatTrackTitle(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^/.]+$/, '');
  const strippedPrefix = withoutExt
    .replace(/^YTSave\.to_YouTube_Media_[A-Za-z0-9_-]{11}_/, '')
    .replace(/_\d{3}_(vbr|\d+k)$/i, '');
  const cleaned = strippedPrefix.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || withoutExt;
}

async function scanLocalMusicFolder(folderPath?: string): Promise<LocalAudioTrack[]> {
  const targetDir = folderPath?.trim() || resolveActiveMusicFolder();
  if (!targetDir || !fs.existsSync(targetDir)) {
    return [];
  }

  const entries = await fs.promises.readdir(targetDir, { withFileTypes: true });
  const tracks: LocalAudioTrack[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const extLower = path.extname(entry.name).toLowerCase();
    const audioInfo = ALLOWED_AUDIO_EXTENSIONS[extLower];
    if (!audioInfo) continue;

    const fullPath = path.join(targetDir, entry.name);
    let sizeBytes = 0;
    try {
      const stats = await fs.promises.stat(fullPath);
      sizeBytes = stats.size;
    } catch {
      continue;
    }

    const id = crypto.createHash('sha1').update(fullPath).digest('hex').slice(0, 12);
    tracks.push({
      id,
      fileName: entry.name,
      title: formatTrackTitle(entry.name),
      extension: audioInfo.ext,
      filePath: fullPath,
      mediaUrl: `media://local/audio?path=${encodeURIComponent(fullPath)}`,
      sizeBytes,
    });
  }

  tracks.sort((a, b) => a.title.localeCompare(b.title));
  return tracks;
}

function nodeStreamToWebStream(readStream: fs.ReadStream): BodyInit {
  // Readable.toWeb() applies pull-driven backpressure so huge 200-900MB files
  // only buffer ~64-128KB in RAM instead of reading ahead unbounded.
  return Readable.toWeb(readStream) as unknown as BodyInit;
}

function registerMediaProtocol(): void {
  protocol.handle('media', async (request) => {
    try {
      const parsedUrl = new URL(request.url);
      let filePath = parsedUrl.searchParams.get('path');
      if (!filePath) {
        // Fallback for pathname-encoded media://local/<encoded-path>
        const rawPath = decodeURIComponent(parsedUrl.pathname).replace(/^\/+/, '');
        filePath = rawPath;
      }

      if (!filePath) {
        return new Response('Missing media file path', { status: 400 });
      }

      const resolvedPath = path.resolve(filePath);
      const extLower = path.extname(resolvedPath).toLowerCase();
      const audioInfo = ALLOWED_AUDIO_EXTENSIONS[extLower];
      if (!audioInfo) {
        return new Response('Unsupported media file type', { status: 403 });
      }

      let stats: fs.Stats;
      try {
        stats = await fs.promises.stat(resolvedPath);
      } catch {
        return new Response('Media file not found', { status: 404 });
      }

      if (!stats.isFile()) {
        return new Response('Requested media path is not a file', { status: 404 });
      }

      const fileSize = stats.size;
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
        if (!match) {
          return new Response('Invalid Range header', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        const startStr = match[1];
        const endStr = match[2];
        let start = startStr ? Number.parseInt(startStr, 10) : 0;
        let end = endStr ? Number.parseInt(endStr, 10) : fileSize - 1;

        if (!startStr && endStr) {
          // Suffix byte range: bytes=-500
          const suffixLen = Number.parseInt(endStr, 10);
          start = Math.max(0, fileSize - suffixLen);
          end = fileSize - 1;
        }

        if (
          Number.isNaN(start) ||
          Number.isNaN(end) ||
          start < 0 ||
          start >= fileSize ||
          end < start
        ) {
          return new Response('Requested Range Not Satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` },
          });
        }

        end = Math.min(end, fileSize - 1);
        const chunkSize = end - start + 1;
        const stream = fs.createReadStream(resolvedPath, {
          start,
          end,
          highWaterMark: 64 * 1024,
        });

        return new Response(nodeStreamToWebStream(stream), {
          status: 206,
          statusText: 'Partial Content',
          headers: {
            'Content-Range': `bytes ${start}-${end}/${fileSize}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunkSize),
            'Content-Type': audioInfo.mime,
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'no-store',
          },
        });
      }

      const stream = fs.createReadStream(resolvedPath, {
        highWaterMark: 64 * 1024,
      });

      return new Response(nodeStreamToWebStream(stream), {
        status: 200,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Length': String(fileSize),
          'Content-Type': audioInfo.mime,
          'Access-Control-Allow-Origin': '*',
          'Cache-Control': 'no-store',
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Media streaming error';
      return new Response(msg, { status: 500 });
    }
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('focus:getBootstrapState', () => {
    return getDb().getBootstrapState(
      currentFocusState,
      resolveActiveMusicFolder()
    );
  });

  ipcMain.handle('focus:getAnalytics', (_event, rangeDays: 7 | 30) => {
    const safeRange: 7 | 30 = rangeDays === 30 ? 30 : 7;
    return getDb().getAnalytics(safeRange);
  });

  // --- Phase 2: Productivity Timer & Windows Deep Focus Monitor ---
  ipcMain.handle(
    'focus:startSession',
    async (_event, input: StartSessionInput): Promise<ActionResult<FocusTickPayload>> => {
      if (!timerService) {
        return {
          ok: false,
          error: 'Timer service is not initialized.',
          data: currentFocusState,
        };
      }
      return timerService.startSession(input);
    }
  );

  ipcMain.handle(
    'focus:finishFlowtime',
    async (): Promise<ActionResult<FocusTickPayload>> => {
      if (!timerService) {
        return {
          ok: false,
          error: 'Timer service is not initialized.',
          data: currentFocusState,
        };
      }
      return timerService.finishFlowtime();
    }
  );

  ipcMain.handle(
    'focus:cancelSession',
    async (_event, mode: CancelSessionMode): Promise<ActionResult<FocusTickPayload>> => {
      if (!timerService) {
        return {
          ok: false,
          error: 'Timer service is not initialized.',
          data: currentFocusState,
        };
      }
      return timerService.cancelSession(mode);
    }
  );

  ipcMain.handle(
    'focus:skipBreak',
    async (): Promise<ActionResult<FocusTickPayload>> => {
      if (!timerService) {
        return {
          ok: false,
          error: 'Timer service is not initialized.',
          data: currentFocusState,
        };
      }
      return timerService.skipBreak();
    }
  );

  ipcMain.handle('focus:listOpenApps', async (): Promise<OpenAppInfo[]> => {
    if (process.platform === 'darwin') {
      return AppMonitorMac.listOpenApps(getOwnAppPids());
    }
    return AppMonitorWindows.listOpenApps(getOwnAppPids());
  });

  // --- Economy, Rooms, Wardrobe & Placements ---
  ipcMain.handle(
    'focus:unlockRoom',
    (_event, roomId: string, costSocks?: number) => {
      const res = getDb().unlockRoom(roomId, costSocks);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle('focus:switchRoom', (_event, roomId: string) => {
    const res = getDb().switchRoom(roomId);
    if (!res.ok) return { ok: false, error: res.error };
    return { ok: true, data: res.profile };
  });

  ipcMain.handle(
    'focus:buyItem',
    (
      _event,
      itemId: string,
      itemType: InventoryItemType = 'furniture',
      cost = 0,
      currency: CurrencyType = 'socks'
    ) => {
      const res = getDb().buyItem(itemId, itemType, cost, currency);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle(
    'focus:equipFurniture',
    (_event, roomId: string, slotId: string, itemId: string | null) => {
      const res = getDb().equipFurniture(roomId, slotId, itemId);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle('focus:equipBeanStyle', (_event, patch: BeanStylePatch) => {
    const profile = getDb().equipBeanStyle(patch);
    return { ok: true, data: profile };
  });

  // --- Focus Tags ---
  ipcMain.handle(
    'focus:createFocusTag',
    (_event, name: string, colorHex: string) => {
      return getDb().createFocusTag(name, colorHex);
    }
  );

  ipcMain.handle('focus:deleteFocusTag', (_event, id: string) => {
    return getDb().deleteFocusTag(id);
  });

  // --- Blocked Apps & Brain Dumps ---
  ipcMain.handle('focus:saveBlockedApps', (_event, rules: BlockedAppRule[]) => {
    const updated = getDb().saveBlockedApps(rules);
    appMonitor?.updateRules(updated);
    return { ok: true, data: updated };
  });

  ipcMain.handle(
    'focus:addOrMergeBlockedApp',
    (_event, input: AddBlockedAppInput) => {
      const res = getDb().addOrMergeBlockedApp(input);
      if (res.ok && res.data) {
        appMonitor?.updateRules(res.data.rules);
      }
      return res;
    }
  );

  ipcMain.handle(
    'focus:mutateBlockedRule',
    (_event, input: RuleMutationInput) => {
      const res = getDb().mutateBlockedRule(input);
      if (res.ok && res.data) {
        appMonitor?.updateRules(res.data.rules);
      }
      return res;
    }
  );

  ipcMain.handle('focus:saveBrainDump', (_event, text: string) => {
    if (!text.trim()) {
      return { ok: false, error: 'Brain dump cannot be empty.' };
    }
    const created = getDb().saveBrainDump(text);
    return { ok: true, data: created };
  });

  ipcMain.handle('focus:toggleBrainDump', (_event, id: string) => {
    const updated = getDb().toggleBrainDump(id);
    if (!updated) return { ok: false, error: 'Brain dump not found.' };
    return { ok: true, data: updated };
  });

  ipcMain.handle('focus:deleteBrainDump', (_event, id: string) => {
    getDb().deleteBrainDump(id);
    return { ok: true };
  });

  // --- Local Music Folder & Presets ---
  ipcMain.handle('focus:getMusicFolderPath', () => {
    return resolveActiveMusicFolder();
  });

  ipcMain.handle(
    'focus:listLocalMusicTracks',
    async (_event, folderPath?: string) => {
      return scanLocalMusicFolder(folderPath);
    }
  );

  ipcMain.handle(
    'focus:selectLocalMusicFolder',
    async (): Promise<SelectMusicFolderResult> => {
      const parentWin = mainWindow ?? BrowserWindow.getFocusedWindow() ?? undefined;
      const result = parentWin
        ? await dialog.showOpenDialog(parentWin, {
            title: 'Select Local Music Folder',
            defaultPath: resolveActiveMusicFolder(),
            properties: ['openDirectory'],
          })
        : await dialog.showOpenDialog({
            title: 'Select Local Music Folder',
            defaultPath: resolveActiveMusicFolder(),
            properties: ['openDirectory'],
          });

      if (result.canceled || result.filePaths.length === 0) {
        return { canceled: true, folderPath: null, tracks: [] };
      }

      const folderPath = result.filePaths[0];
      getDb().setSetting('localMusicFolder', folderPath);
      const tracks = await scanLocalMusicFolder(folderPath);
      return { canceled: false, folderPath, tracks };
    }
  );

  ipcMain.handle(
    'focus:saveMusicPreset',
    (_event, preset: SaveMusicPresetInput) => {
      if (!preset.title.trim() || !preset.sourceUri.trim()) {
        return { ok: false, error: 'Title and source URI are required.' };
      }
      const saved = getDb().saveMusicPreset(preset);
      return { ok: true, data: saved };
    }
  );

  ipcMain.handle('focus:deleteMusicPreset', (_event, id: string) => {
    getDb().deleteMusicPreset(id);
    return { ok: true };
  });

  ipcMain.handle(
    'focus:saveSoundscapePreset',
    (_event, preset: SaveSoundscapePresetInput) => {
      const saved = getDb().saveSoundscapePreset(preset);
      return { ok: true, data: saved };
    }
  );

  ipcMain.handle('focus:deleteSoundscapePreset', (_event, id: string) => {
    getDb().deleteSoundscapePreset(id);
    return { ok: true };
  });

  // --- 3D Forest Garden & System Theme ---
  ipcMain.handle(
    'focus:plantForestTree',
    (_event, plotId: string, speciesId: TreeSpeciesId, costSocks: number) => {
      const res = getDb().plantForestTree(plotId, speciesId, costSocks);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle(
    'focus:buyForestSupply',
    (_event, supplyType: ForestSupplyType, quantity: number, costSocks: number) => {
      const res = getDb().buyForestSupply(supplyType, quantity, costSocks);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle(
    'focus:careForForestTree',
    (_event, plotId: string, action: ForestCareAction) => {
      const res = getDb().careForForestTree(plotId, action);
      if (!res.ok) return res;
      return {
        ok: true,
        data: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    }
  );

  ipcMain.handle('focus:getSystemTheme', () => {
    return getSystemThemeState();
  });

  // --- Settings, Window Controls & Backup ---
  ipcMain.handle('focus:setAudioMuted', (_event, muted: boolean) => {
    return broadcastAudioMute(muted);
  });

  ipcMain.handle('focus:updateSetting', (_event, key: string, value: unknown) => {
    getDb().setSetting(key, value);
    if (key === 'language' && (value === 'en' || value === 'vi')) {
      broadcastLanguage(value);
    }
    return { ok: true };
  });

  ipcMain.handle(
    'focus:updateSettings',
    (_event, patch: Partial<AppSettings>) => {
      const updated = getDb().updateSettings(patch);
      if (patch.strictBlockingMode !== undefined) {
        appMonitor?.setStrictMode(Boolean(updated.strictBlockingMode));
      }
      if (patch.language !== undefined) {
        broadcastLanguage(updated.language);
      }
      return updated;
    }
  );

  ipcMain.handle(
    'focus:updateUserCustomParams',
    (_event, patch: CustomUserParamsPatch) => {
      return getDb().updateUserCustomParams(patch);
    }
  );

  ipcMain.handle('focus:verifyAdminPin', (_event, pin: string) => {
    return getDb().verifyAdminPin(String(pin ?? ''));
  });

  ipcMain.handle('focus:getSystemAccessStatus', async () => {
    const isAdmin = await checkIsWindowsAdmin();
    return {
      isAdmin,
      isPackaged: app.isPackaged,
    };
  });

  ipcMain.handle(
    'focus:requestSystemAccess',
    async (): Promise<ActionResult<{ relaunching: boolean }>> => {
      getDb().updateSettings({ systemPermissionAsked: true });
      const alreadyAdmin = await checkIsWindowsAdmin();
      if (alreadyAdmin) {
        return { ok: true, data: { relaunching: false } };
      }

      if (!app.isPackaged) {
        return {
          ok: false,
          error:
            'Dev mode detected: launch your terminal as Administrator to test elevated mode.',
        };
      }

      const targetExe =
        process.env.PORTABLE_EXECUTABLE_FILE || app.getPath('exe');
      const psScript = `Start-Process -FilePath '${escapePowerShellSingleQuote(
        targetExe
      )}' -Verb RunAs`;

      app.releaseSingleInstanceLock();

      return new Promise((resolve) => {
        execFile(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-Command', psScript],
          { windowsHide: true },
          (err) => {
            if (err) {
              app.requestSingleInstanceLock();
              resolve({
                ok: false,
                error: 'Windows elevation prompt was canceled or denied.',
              });
              return;
            }
            isQuitting = true;
            appMonitor?.stop();
            timerService?.dispose();
            dbService?.close();
            resolve({ ok: true, data: { relaunching: true } });
            setTimeout(() => app.exit(0), 150);
          }
        );
      });
    }
  );

  ipcMain.handle('focus:toggleMiniMode', (_event, enable: boolean) => {
    if (enable) {
      if (!miniWindow) {
        miniWindow = createMiniWindow();
      } else {
        miniWindow.show();
        miniWindow.focus();
      }
      mainWindow?.hide();
    } else {
      if (miniWindow) {
        miniWindow.close();
        miniWindow = null;
      }
      if (!mainWindow) {
        mainWindow = createMainWindow();
      } else {
        mainWindow.show();
        mainWindow.focus();
      }
    }
    return { ok: true };
  });

  ipcMain.handle(
    'focus:windowControl',
    (event, action: WindowControlAction) => {
      const win = BrowserWindow.fromWebContents(event.sender) ?? mainWindow;
      if (!win) return;
      switch (action) {
        case 'minimize':
          win.minimize();
          break;
        case 'maximize':
          if (win.isMaximized()) {
            win.unmaximize();
          } else {
            win.maximize();
          }
          break;
        case 'hideToTray':
          win.hide();
          break;
        case 'close':
          win.close();
          break;
      }
    }
  );

  ipcMain.handle('focus:exportBackup', async (): Promise<BackupResult> => {
    try {
      const parentWin = mainWindow ?? undefined;
      const defaultName = `cozy-focus-backup-${new Date().toISOString().slice(0, 10)}.json`;
      const result = parentWin
        ? await dialog.showSaveDialog(parentWin, {
            title: 'Export Cozy Focus Backup',
            defaultPath: defaultName,
            filters: [{ name: 'JSON Backup', extensions: ['json'] }],
          })
        : await dialog.showSaveDialog({
            title: 'Export Cozy Focus Backup',
            defaultPath: defaultName,
            filters: [{ name: 'JSON Backup', extensions: ['json'] }],
          });

      if (result.canceled || !result.filePath) {
        return { ok: false, canceled: true };
      }

      const json = getDb().exportBackupJson();
      await fs.promises.writeFile(result.filePath, json, 'utf-8');
      return { ok: true, filePath: result.filePath };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Export failed.',
      };
    }
  });

  ipcMain.handle('focus:importBackup', async (): Promise<BackupResult> => {
    try {
      const parentWin = mainWindow ?? undefined;
      const result = parentWin
        ? await dialog.showOpenDialog(parentWin, {
            title: 'Import Cozy Focus Backup',
            filters: [{ name: 'JSON Backup', extensions: ['json'] }],
            properties: ['openFile'],
          })
        : await dialog.showOpenDialog({
            title: 'Import Cozy Focus Backup',
            filters: [{ name: 'JSON Backup', extensions: ['json'] }],
            properties: ['openFile'],
          });

      if (result.canceled || result.filePaths.length === 0) {
        return { ok: false, canceled: true };
      }

      const filePath = result.filePaths[0];
      const raw = await fs.promises.readFile(filePath, 'utf-8');
      const imported = getDb().importBackupJson(raw);
      if (!imported.ok) {
        return { ok: false, error: imported.error };
      }

      return {
        ok: true,
        filePath,
        bootstrap: getDb().getBootstrapState(
          currentFocusState,
          resolveActiveMusicFolder()
        ),
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Import failed.',
      };
    }
  });
}

if (gotSingleInstanceLock) {
  app.whenReady().then(async () => {
    dbService = new DatabaseService();
    await dbService.init();

    const monitorCallbacks = {
      onTelemetryUpdate: (telemetry: {
        contextSwitches: number;
        violationIncidents: number;
        integrityScore: number;
      }) => {
        timerService?.updateTelemetry(telemetry);
      },
      onShieldUpdate: (payload: ShieldUpdatePayload) => {
        broadcastShieldUpdate(payload);
      },
      onGraceExpired: () => {
        timerService?.failActiveSession();
      },
    };
    appMonitor =
      process.platform === 'darwin'
        ? new AppMonitorMac(monitorCallbacks)
        : new AppMonitorWindows(monitorCallbacks);
    for (const pid of getOwnAppPids()) {
      appMonitor.addOwnPid(pid);
    }

    timerService = new TimerService(
      dbService,
      {
        onTick: (payload) => {
          broadcastFocusTick(payload);
        },
        onSessionStart: ({ deepFocusEnabled, intention }) => {
          for (const pid of getOwnAppPids()) {
            appMonitor?.addOwnPid(pid);
          }
          appMonitor?.start({
            deepFocusEnabled,
            strictMode: Boolean(getDb().getSettings().strictBlockingMode),
            intention,
            rules: getDb().getBlockedApps(),
          });
        },
        onSessionEnd: () => {
          appMonitor?.stop();
        },
      },
      powerMonitor
    );

    registerMediaProtocol();
    registerIpcHandlers();
    setupTray();

    nativeTheme.on('updated', () => {
      broadcastSystemTheme();
    });

    mainWindow = createMainWindow();

    app.on('activate', () => {
      if (!mainWindow) {
        mainWindow = createMainWindow();
      } else {
        mainWindow.show();
      }
    });
  });

  app.on('before-quit', () => {
    isQuitting = true;
    appMonitor?.dispose();
    timerService?.dispose();
    if (shieldWindow && !shieldWindow.isDestroyed()) {
      shieldWindow.destroy();
      shieldWindow = null;
    }
    if (miniWindow && !miniWindow.isDestroyed()) {
      miniWindow.destroy();
      miniWindow = null;
    }
    dbService?.close();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin' && isQuitting) {
      app.quit();
    }
  });
}
