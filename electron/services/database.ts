import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import {
  DEFAULT_SOUND_MIXER_STATE,
  IDLE_FOCUS_TICK,
  type ActionResult,
  type AddBlockedAppInput,
  type AnalyticsData,
  type AppSettings,
  type BeanStylePatch,
  type BlockedAppMutationResult,
  type BlockedAppRule,
  type BootstrapState,
  type BrainDump,
  type CurrencyType,
  type CustomUserParamsPatch,
  type DailyFocusTotal,
  type FocusSession,
  type FocusTag,
  type FocusTickPayload,
  type ForestCareAction,
  type ForestSupplies,
  type ForestSupplyType,
  type InventoryItem,
  type InventoryItemType,
  type MusicPreset,
  type PeakHourIntegrityItem,
  type Placement,
  type PlantedTree,
  type Profile,
  type Room,
  type RuleMutationInput,
  type SaveMusicPresetInput,
  type SaveSoundscapePresetInput,
  type SoundMixerState,
  type SoundscapePreset,
  type TagDistributionItem,
  type TreeGrowthStage,
  type TreeSpeciesId,
} from '../../src/core/types';

export interface DataPathInfo {
  isPortable: boolean;
  dataDir: string;
  dbPath: string;
  defaultMusicDir: string;
}

const DEFAULT_ROOM_COSTS: Record<string, number> = {
  office: 0,
  forest_3d: 0,
  living_room: 600,
  garden: 1500,
  cafe_corner: 3000,
  library: 4500,
  rooftop_loft: 6000,
  sakura_courtyard: 8000,
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  language: 'en',
  localMusicFolder: null,
  deepFocusDefault: false,
  strictBlockingMode: false,
  autoBreakMinutes: 5,
  defaultFocusMinutes: 25,
  defaultBreakMinutes: 5,
  flowtimeBreakRatio: 5,
  circadianOverride: 'auto',
  roomBackgroundTheme: 'auto',
  systemSyncBackground: true,
  vfxQuality: 'standard',
  lofiBpm: 70,
  autoPlayLofiOnFocus: true,
  minimizeToTray: true,
  ecoIdleEnabled: true,
  systemPermissionAsked: false,
};

export function computeTreeStage(growthXp: number): TreeGrowthStage {
  const xp = Math.max(0, Math.floor(growthXp));
  if (xp >= 180) return 4;
  if (xp >= 100) return 3;
  if (xp >= 50) return 2;
  if (xp >= 20) return 1;
  return 0;
}

const ADMIN_PIN = '4117';
export const RULE_MUTATION_COST_SOCKS = 2000;
export const DEFAULT_RULE_FREE_DAYS = 3;
export const DAILY_RULE_UPKEEP_SOCKS = 500;

const DEFAULT_BLOCKED_SEEDS: ReadonlyArray<{
  processName: string;
  displayName: string;
  defaultRegex: string | null;
}> = [
  {
    processName: 'chrome.exe',
    displayName: 'Chrome Distraction Tabs',
    defaultRegex: 'YouTube|Facebook|TikTok|Instagram|Reddit',
  },
  {
    processName: 'msedge.exe',
    displayName: 'Edge Distraction Tabs',
    defaultRegex: 'YouTube|Facebook|TikTok|Instagram|Reddit',
  },
  {
    processName: 'LeagueClient.exe',
    displayName: 'League of Legends',
    defaultRegex: null,
  },
];

export function splitRegexTokens(regex: string | null | undefined): string[] {
  if (!regex) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of regex.split('|')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

export function rebuildRuleRegex(params: {
  defaultRegex: string | null;
  disabledDefaultTokens: string[];
  optionalTokens: string[];
}): string | null {
  const disabledSet = new Set(
    params.disabledDefaultTokens.map((t) => t.trim().toLowerCase())
  );
  const activeDefaults = splitRegexTokens(params.defaultRegex).filter(
    (t) => !disabledSet.has(t.toLowerCase())
  );
  const combined: string[] = [];
  const seen = new Set<string>();
  for (const tok of [...activeDefaults, ...params.optionalTokens]) {
    const trimmed = tok.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(trimmed);
  }
  return combined.length > 0 ? combined.join('|') : null;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  utc.setUTCDate(utc.getUTCDate() + days);
  const ny = utc.getUTCFullYear();
  const nm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(utc.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function diffDaysBetweenDateStrs(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromMs = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.floor((toMs - fromMs) / 86_400_000);
}

function parseJsonStringArray(raw: SqlValue | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed)
      ? parsed.map((v) => String(v).trim()).filter(Boolean)
      : [];
  } catch {
    return [];
  }
}

export function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function resolveDataPaths(customDataDir?: string): DataPathInfo {
  if (customDataDir) {
    const resolved = path.resolve(customDataDir);
    return {
      isPortable: false,
      dataDir: resolved,
      dbPath: path.join(resolved, 'cozyfocus.sqlite'),
      defaultMusicDir: path.join(resolved, 'music'),
    };
  }

  const portableDir = process.env.PORTABLE_EXECUTABLE_DIR?.trim();
  if (portableDir) {
    const dataDir = path.join(portableDir, 'data');
    return {
      isPortable: true,
      dataDir,
      dbPath: path.join(dataDir, 'cozyfocus.sqlite'),
      defaultMusicDir: path.join(dataDir, 'music'),
    };
  }

  const appDataBase =
    process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  const dataDir = path.join(appDataBase, 'Cozy Focus');
  return {
    isPortable: false,
    dataDir,
    dbPath: path.join(dataDir, 'cozyfocus.sqlite'),
    defaultMusicDir: path.join(dataDir, 'music'),
  };
}

export function resolveSqlWasmPath(): string {
  const candidates: string[] = [];

  if (process.resourcesPath) {
    candidates.push(
      path.join(
        process.resourcesPath,
        'app.asar.unpacked',
        'node_modules',
        'sql.js',
        'dist',
        'sql-wasm.wasm'
      ),
      path.join(
        process.resourcesPath,
        'app.asar',
        'node_modules',
        'sql.js',
        'dist',
        'sql-wasm.wasm'
      )
    );
  }

  try {
    const resolved = require.resolve('sql.js/dist/sql-wasm.wasm');
    if (resolved.includes('app.asar')) {
      candidates.push(resolved.replace('app.asar', 'app.asar.unpacked'));
    }
    candidates.push(resolved);
  } catch {
    // Fallback to relative paths below
  }

  candidates.push(
    path.resolve(__dirname, '../../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(__dirname, '../../node_modules/sql.js/dist/sql-wasm.wasm'),
    path.resolve(process.cwd(), 'node_modules/sql.js/dist/sql-wasm.wasm')
  );

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error(
    `Could not locate sql-wasm.wasm. Checked: ${candidates.join(', ')}`
  );
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bean_name TEXT NOT NULL DEFAULT 'Bean',
  socks_balance INTEGER NOT NULL DEFAULT 5000,
  scarves_balance INTEGER NOT NULL DEFAULT 0,
  current_room_id TEXT NOT NULL DEFAULT 'office',
  equipped_skin_id TEXT NOT NULL DEFAULT 'skin_pinto',
  equipped_head_id TEXT,
  equipped_face_id TEXT,
  equipped_body_id TEXT,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_focus_date TEXT,
  last_mindful_abort_date TEXT,
  total_focus_minutes INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS unlocked_rooms (
  room_id TEXT PRIMARY KEY,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  completion_reward_claimed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_inventory (
  item_id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('furniture', 'skin', 'accessory')),
  purchased_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS room_placements (
  room_id TEXT NOT NULL,
  slot_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  PRIMARY KEY (room_id, slot_id),
  FOREIGN KEY (item_id) REFERENCES user_inventory(item_id)
);

CREATE TABLE IF NOT EXISTS focus_tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color_hex TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  session_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('COUNTDOWN', 'FLOWTIME')),
  tag_id TEXT,
  micro_intention TEXT,
  planned_minutes INTEGER NOT NULL,
  actual_minutes INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'FAILED', 'MINDFUL_ABORT')),
  deep_focus_enabled INTEGER NOT NULL DEFAULT 0,
  context_switches INTEGER NOT NULL DEFAULT 0,
  violation_incidents INTEGER NOT NULL DEFAULT 0,
  integrity_score INTEGER NOT NULL DEFAULT 100,
  socks_earned INTEGER NOT NULL DEFAULT 0,
  scarves_earned INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  start_hour INTEGER NOT NULL,
  FOREIGN KEY (tag_id) REFERENCES focus_tags(id)
);

CREATE TABLE IF NOT EXISTS brain_dumps (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  is_resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS blocked_apps (
  process_name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  match_window_title_regex TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1,
  is_default INTEGER NOT NULL DEFAULT 0,
  default_regex TEXT,
  disabled_default_tokens_json TEXT NOT NULL DEFAULT '[]',
  optional_tokens_json TEXT NOT NULL DEFAULT '[]',
  free_until_date TEXT,
  last_upkeep_date TEXT
);

CREATE TABLE IF NOT EXISTS custom_music_presets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('NONE', 'LOCAL_FOLDER', 'GENERATIVE_LOFI')),
  source_uri TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS soundscape_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mixer_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS forest_trees (
  plot_id TEXT PRIMARY KEY,
  species_id TEXT NOT NULL CHECK (species_id IN ('pine', 'sakura', 'ginkgo', 'willow', 'oak', 'bamboo')),
  growth_xp INTEGER NOT NULL DEFAULT 0,
  hydration INTEGER NOT NULL DEFAULT 85,
  fertilized INTEGER NOT NULL DEFAULT 0,
  last_cared_date TEXT NOT NULL,
  planted_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS forest_supplies (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  water_drops INTEGER NOT NULL DEFAULT 3,
  fertilizer_bags INTEGER NOT NULL DEFAULT 1
);
`;

const SEED_SQL = `
INSERT OR IGNORE INTO user_profile (id, bean_name, socks_balance, scarves_balance, current_room_id, equipped_skin_id)
VALUES (1, 'Bean', 5000, 0, 'office', 'skin_pinto');

INSERT OR IGNORE INTO unlocked_rooms (room_id, completion_reward_claimed)
VALUES ('office', 0), ('forest_3d', 0);

INSERT OR IGNORE INTO user_inventory (item_id, item_type)
VALUES ('skin_pinto', 'skin');

INSERT OR IGNORE INTO forest_supplies (id, water_drops, fertilizer_bags)
VALUES (1, 3, 1);

INSERT OR IGNORE INTO forest_trees (plot_id, species_id, growth_xp, hydration, fertilized, last_cared_date)
VALUES ('plot_0', 'pine', 25, 85, 0, date('now', 'localtime'));

INSERT OR IGNORE INTO focus_tags (id, name, color_hex) VALUES
  ('tag_coding', 'Coding', '#5E8C61'),
  ('tag_study', 'Study', '#5C7AEA'),
  ('tag_writing', 'Writing', '#E07A5F'),
  ('tag_reading', 'Reading', '#D49A6A'),
  ('tag_design', 'Design', '#9B72AA');

INSERT OR IGNORE INTO blocked_apps (
  process_name, display_name, match_window_title_regex, is_enabled,
  is_default, default_regex, disabled_default_tokens_json, optional_tokens_json
) VALUES
  ('chrome.exe', 'Chrome Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 1, 1, 'YouTube|Facebook|TikTok|Instagram|Reddit', '[]', '[]'),
  ('msedge.exe', 'Edge Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 1, 1, 'YouTube|Facebook|TikTok|Instagram|Reddit', '[]', '[]'),
  ('LeagueClient.exe', 'League of Legends', NULL, 1, 1, NULL, '[]', '[]');

DELETE FROM custom_music_presets WHERE source_type = 'YOUTUBE';

INSERT OR IGNORE INTO custom_music_presets (id, title, source_type, source_uri) VALUES
  ('preset_offline_gen', 'Offline Cozy Rhodes Lo-fi (Built-in)', 'GENERATIVE_LOFI', 'builtin:rhodes_70bpm');
`;

interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  tables: {
    user_profile: Record<string, SqlValue>[];
    unlocked_rooms: Record<string, SqlValue>[];
    user_inventory: Record<string, SqlValue>[];
    room_placements: Record<string, SqlValue>[];
    focus_tags: Record<string, SqlValue>[];
    focus_sessions: Record<string, SqlValue>[];
    brain_dumps: Record<string, SqlValue>[];
    blocked_apps: Record<string, SqlValue>[];
    custom_music_presets: Record<string, SqlValue>[];
    soundscape_presets: Record<string, SqlValue>[];
    app_settings: Record<string, SqlValue>[];
    forest_trees?: Record<string, SqlValue>[];
    forest_supplies?: Record<string, SqlValue>[];
  };
}

export class DatabaseService {
  private db: SqlJsDatabase | null = null;
  public readonly paths: DataPathInfo;

  constructor(customDataDir?: string) {
    this.paths = resolveDataPaths(customDataDir);
  }

  public async init(): Promise<void> {
    if (this.db) return;

    fs.mkdirSync(this.paths.dataDir, { recursive: true });
    fs.mkdirSync(this.paths.defaultMusicDir, { recursive: true });

    const wasmPath = resolveSqlWasmPath();
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    });

    if (fs.existsSync(this.paths.dbPath)) {
      const fileBuffer = fs.readFileSync(this.paths.dbPath);
      this.db = new SQL.Database(new Uint8Array(fileBuffer));
    } else {
      this.db = new SQL.Database();
    }

    this.db.run(SCHEMA_SQL);
    this.migrateBlockedAppsSchema();
    this.db.run(SEED_SQL);
    this.backfillDefaultBlockedApps();
    this.save();
  }

  private migrateBlockedAppsSchema(): void {
    const cols = this.queryAll<Record<string, SqlValue>>(
      'PRAGMA table_info(blocked_apps)'
    ).map((r) => String(r.name));
    const colSet = new Set(cols);

    const additions: Array<[string, string]> = [
      ['is_default', 'INTEGER NOT NULL DEFAULT 0'],
      ['default_regex', 'TEXT'],
      ['disabled_default_tokens_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['optional_tokens_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['free_until_date', 'TEXT'],
      ['last_upkeep_date', 'TEXT'],
    ];

    for (const [col, def] of additions) {
      if (!colSet.has(col)) {
        this.exec(`ALTER TABLE blocked_apps ADD COLUMN ${col} ${def}`);
      }
    }
  }

  private backfillDefaultBlockedApps(): void {
    for (const seed of DEFAULT_BLOCKED_SEEDS) {
      const existing = this.queryOne<Record<string, SqlValue>>(
        'SELECT * FROM blocked_apps WHERE LOWER(process_name) = LOWER(?)',
        [seed.processName]
      );
      if (!existing) continue;
      if (Number(existing.is_default ?? 0) === 1) continue;

      const defaultTokens = splitRegexTokens(seed.defaultRegex);
      const defaultLower = new Set(defaultTokens.map((t) => t.toLowerCase()));
      const currentTokens = splitRegexTokens(
        existing.match_window_title_regex
          ? String(existing.match_window_title_regex)
          : null
      );
      const optionalTokens = currentTokens.filter(
        (t) => !defaultLower.has(t.toLowerCase())
      );
      const rebuilt = rebuildRuleRegex({
        defaultRegex: seed.defaultRegex,
        disabledDefaultTokens: [],
        optionalTokens,
      });

      this.exec(
        `UPDATE blocked_apps
         SET is_default = 1,
             default_regex = ?,
             optional_tokens_json = ?,
             match_window_title_regex = ?
         WHERE process_name = ?`,
        [
          seed.defaultRegex,
          JSON.stringify(optionalTokens),
          rebuilt,
          String(existing.process_name),
        ]
      );
    }
  }

  private getDb(): SqlJsDatabase {
    if (!this.db) {
      throw new Error('DatabaseService not initialized. Call init() first.');
    }
    return this.db;
  }

  public save(): void {
    const db = this.getDb();
    fs.mkdirSync(path.dirname(this.paths.dbPath), { recursive: true });
    const exported = db.export();
    const tmpPath = `${this.paths.dbPath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(exported));
    try {
      fs.renameSync(tmpPath, this.paths.dbPath);
    } catch {
      if (fs.existsSync(this.paths.dbPath)) {
        fs.unlinkSync(this.paths.dbPath);
      }
      fs.renameSync(tmpPath, this.paths.dbPath);
    }
  }

  public close(): void {
    if (!this.db) return;
    try {
      this.save();
    } finally {
      this.db.close();
      this.db = null;
    }
  }

  private queryAll<T extends Record<string, SqlValue>>(
    sql: string,
    params: SqlValue[] = []
  ): T[] {
    const db = this.getDb();
    const stmt = db.prepare(sql);
    try {
      stmt.bind(params);
      const rows: T[] = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject() as T);
      }
      return rows;
    } finally {
      stmt.free();
    }
  }

  private queryOne<T extends Record<string, SqlValue>>(
    sql: string,
    params: SqlValue[] = []
  ): T | null {
    const rows = this.queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  }

  private exec(sql: string, params: SqlValue[] = []): void {
    const db = this.getDb();
    db.run(sql, params);
  }

  // --------------------------------------------------------------------------
  // Profile & Companion
  // --------------------------------------------------------------------------

  public getProfile(): Profile {
    const row = this.queryOne<Record<string, SqlValue>>(
      'SELECT * FROM user_profile WHERE id = 1'
    );
    if (!row) {
      this.exec(
        "INSERT OR IGNORE INTO user_profile (id, bean_name, socks_balance, scarves_balance, current_room_id, equipped_skin_id) VALUES (1, 'Bean', 5000, 0, 'office', 'skin_pinto')"
      );
      this.save();
      return this.getProfile();
    }
    return {
      id: Number(row.id),
      beanName: String(row.bean_name),
      socksBalance: Number(row.socks_balance),
      scarvesBalance: Number(row.scarves_balance),
      currentRoomId: String(row.current_room_id),
      equippedSkinId: String(row.equipped_skin_id),
      equippedHeadId: row.equipped_head_id ? String(row.equipped_head_id) : null,
      equippedFaceId: row.equipped_face_id ? String(row.equipped_face_id) : null,
      equippedBodyId: row.equipped_body_id ? String(row.equipped_body_id) : null,
      currentStreak: Number(row.current_streak),
      longestStreak: Number(row.longest_streak),
      lastFocusDate: row.last_focus_date ? String(row.last_focus_date) : null,
      lastMindfulAbortDate: row.last_mindful_abort_date
        ? String(row.last_mindful_abort_date)
        : null,
      totalFocusMinutes: Number(row.total_focus_minutes),
    };
  }

  public updateProfileFields(patch: Partial<Omit<Profile, 'id'>>): Profile {
    const columnMap: Record<keyof Omit<Profile, 'id'>, string> = {
      beanName: 'bean_name',
      socksBalance: 'socks_balance',
      scarvesBalance: 'scarves_balance',
      currentRoomId: 'current_room_id',
      equippedSkinId: 'equipped_skin_id',
      equippedHeadId: 'equipped_head_id',
      equippedFaceId: 'equipped_face_id',
      equippedBodyId: 'equipped_body_id',
      currentStreak: 'current_streak',
      longestStreak: 'longest_streak',
      lastFocusDate: 'last_focus_date',
      lastMindfulAbortDate: 'last_mindful_abort_date',
      totalFocusMinutes: 'total_focus_minutes',
    };

    const sets: string[] = [];
    const params: SqlValue[] = [];
    for (const [key, value] of Object.entries(patch)) {
      if (value === undefined) continue;
      const col = columnMap[key as keyof Omit<Profile, 'id'>];
      if (!col) continue;
      sets.push(`${col} = ?`);
      params.push(value as SqlValue);
    }

    if (sets.length > 0) {
      this.exec(`UPDATE user_profile SET ${sets.join(', ')} WHERE id = 1`, params);
      this.save();
    }
    return this.getProfile();
  }

  public equipBeanStyle(patch: BeanStylePatch): Profile {
    const sanitized: Partial<Omit<Profile, 'id'>> = {};
    if (patch.beanName !== undefined) {
      const trimmed = patch.beanName.trim().slice(0, 32);
      if (trimmed) sanitized.beanName = trimmed;
    }
    if (patch.equippedSkinId !== undefined) {
      sanitized.equippedSkinId = patch.equippedSkinId;
    }
    if (patch.equippedHeadId !== undefined) {
      sanitized.equippedHeadId = patch.equippedHeadId;
    }
    if (patch.equippedFaceId !== undefined) {
      sanitized.equippedFaceId = patch.equippedFaceId;
    }
    if (patch.equippedBodyId !== undefined) {
      sanitized.equippedBodyId = patch.equippedBodyId;
    }
    return this.updateProfileFields(sanitized);
  }

  public verifyAdminPin(pin: string): boolean {
    return pin.trim() === ADMIN_PIN;
  }

  public updateUserCustomParams(patch: CustomUserParamsPatch): Profile {
    const current = this.getProfile();
    const sanitized: Partial<Omit<Profile, 'id'>> = {};
    const touchesEconomy =
      patch.socksBalance !== undefined ||
      patch.scarvesBalance !== undefined ||
      patch.currentStreak !== undefined;

    if (touchesEconomy && !this.verifyAdminPin(patch.adminPin ?? '')) {
      throw new Error('Admin PIN required to modify Socks, Scarves, or Streak.');
    }

    if (patch.beanName !== undefined) {
      const trimmed = patch.beanName.trim().slice(0, 32);
      if (trimmed) sanitized.beanName = trimmed;
    }
    if (
      patch.socksBalance !== undefined &&
      Number.isFinite(patch.socksBalance)
    ) {
      sanitized.socksBalance = Math.max(0, Math.floor(patch.socksBalance));
    }
    if (
      patch.scarvesBalance !== undefined &&
      Number.isFinite(patch.scarvesBalance)
    ) {
      sanitized.scarvesBalance = Math.max(0, Math.floor(patch.scarvesBalance));
    }
    if (
      patch.currentStreak !== undefined &&
      Number.isFinite(patch.currentStreak)
    ) {
      const nextStreak = Math.max(0, Math.floor(patch.currentStreak));
      sanitized.currentStreak = nextStreak;
      sanitized.longestStreak = Math.max(current.longestStreak, nextStreak);
    }

    return this.updateProfileFields(sanitized);
  }

  // --------------------------------------------------------------------------
  // Rooms, Inventory & Placements
  // --------------------------------------------------------------------------

  public getUnlockedRooms(): Room[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT room_id, unlocked_at, completion_reward_claimed FROM unlocked_rooms ORDER BY unlocked_at ASC'
    ).map((r) => ({
      roomId: String(r.room_id),
      unlockedAt: String(r.unlocked_at),
      completionRewardClaimed: Number(r.completion_reward_claimed) === 1,
    }));
  }

  public unlockRoom(
    roomId: string,
    costSocks?: number
  ): { ok: boolean; error?: string } {
    const existing = this.queryOne(
      'SELECT room_id FROM unlocked_rooms WHERE room_id = ?',
      [roomId]
    );
    if (existing) {
      return { ok: true };
    }

    const cost =
      costSocks !== undefined ? costSocks : (DEFAULT_ROOM_COSTS[roomId] ?? 0);
    const profile = this.getProfile();
    if (profile.socksBalance < cost) {
      return { ok: false, error: 'Insufficient Socks balance to unlock room.' };
    }

    this.exec('UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1', [
      cost,
    ]);
    this.exec(
      'INSERT INTO unlocked_rooms (room_id, completion_reward_claimed) VALUES (?, 0)',
      [roomId]
    );
    this.save();
    return { ok: true };
  }

  public switchRoom(roomId: string): { ok: boolean; error?: string; profile?: Profile } {
    const unlocked = this.queryOne(
      'SELECT room_id FROM unlocked_rooms WHERE room_id = ?',
      [roomId]
    );
    if (!unlocked) {
      return { ok: false, error: `Room "${roomId}" is not unlocked.` };
    }
    const profile = this.updateProfileFields({ currentRoomId: roomId });
    return { ok: true, profile };
  }

  public claimRoomCompletionBonus(roomId: string, bonusScarves = 5): boolean {
    const room = this.queryOne<Record<string, SqlValue>>(
      'SELECT completion_reward_claimed FROM unlocked_rooms WHERE room_id = ?',
      [roomId]
    );
    if (!room || Number(room.completion_reward_claimed) === 1) {
      return false;
    }
    this.exec(
      'UPDATE unlocked_rooms SET completion_reward_claimed = 1 WHERE room_id = ?',
      [roomId]
    );
    this.exec(
      'UPDATE user_profile SET scarves_balance = scarves_balance + ? WHERE id = 1',
      [bonusScarves]
    );
    this.save();
    return true;
  }

  public getInventory(): InventoryItem[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT item_id, item_type, purchased_at FROM user_inventory ORDER BY purchased_at ASC'
    ).map((r) => ({
      itemId: String(r.item_id),
      itemType: String(r.item_type) as InventoryItemType,
      purchasedAt: String(r.purchased_at),
    }));
  }

  public buyItem(
    itemId: string,
    itemType: InventoryItemType = 'furniture',
    cost = 0,
    currency: CurrencyType = 'socks'
  ): { ok: boolean; error?: string } {
    const owned = this.queryOne(
      'SELECT item_id FROM user_inventory WHERE item_id = ?',
      [itemId]
    );
    if (owned) {
      return { ok: true };
    }

    const profile = this.getProfile();
    const safeCost = Math.max(0, Math.floor(cost));
    if (currency === 'socks' && profile.socksBalance < safeCost) {
      return { ok: false, error: 'Insufficient Socks balance.' };
    }
    if (currency === 'scarves' && profile.scarvesBalance < safeCost) {
      return { ok: false, error: 'Insufficient Scarves balance.' };
    }

    const col = currency === 'scarves' ? 'scarves_balance' : 'socks_balance';
    this.exec(`UPDATE user_profile SET ${col} = ${col} - ? WHERE id = 1`, [
      safeCost,
    ]);
    this.exec(
      'INSERT INTO user_inventory (item_id, item_type) VALUES (?, ?)',
      [itemId, itemType]
    );
    this.save();
    return { ok: true };
  }

  public getPlacements(): Placement[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT room_id, slot_id, item_id FROM room_placements'
    ).map((r) => ({
      roomId: String(r.room_id),
      slotId: String(r.slot_id),
      itemId: String(r.item_id),
    }));
  }

  public equipFurniture(
    roomId: string,
    slotId: string,
    itemId: string | null
  ): { ok: boolean; error?: string } {
    if (!itemId) {
      this.exec(
        'DELETE FROM room_placements WHERE room_id = ? AND slot_id = ?',
        [roomId, slotId]
      );
      this.save();
      return { ok: true };
    }

    const owned = this.queryOne(
      'SELECT item_id FROM user_inventory WHERE item_id = ?',
      [itemId]
    );
    if (!owned) {
      return { ok: false, error: `Item "${itemId}" is not owned.` };
    }

    this.exec(
      `INSERT INTO room_placements (room_id, slot_id, item_id)
       VALUES (?, ?, ?)
       ON CONFLICT(room_id, slot_id) DO UPDATE SET item_id = excluded.item_id`,
      [roomId, slotId, itemId]
    );

    // Award +5 Scarves room completion bonus once all 8 slots in the room are populated
    const slotCountRow = this.queryOne<Record<string, SqlValue>>(
      'SELECT COUNT(*) AS cnt FROM room_placements WHERE room_id = ?',
      [roomId]
    );
    if (slotCountRow && Number(slotCountRow.cnt) >= 8) {
      this.claimRoomCompletionBonus(roomId, 5);
    } else {
      this.save();
    }

    return { ok: true };
  }

  // --------------------------------------------------------------------------
  // Focus Tags
  // --------------------------------------------------------------------------

  public getFocusTags(): FocusTag[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT id, name, color_hex FROM focus_tags ORDER BY name ASC'
    ).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      colorHex: String(r.color_hex),
    }));
  }

  public createFocusTag(
    name: string,
    colorHex: string
  ): { ok: boolean; error?: string; data?: FocusTag } {
    const trimmed = name.trim();
    if (!trimmed) {
      return { ok: false, error: 'Tag name cannot be empty.' };
    }
    const existing = this.queryOne(
      'SELECT id FROM focus_tags WHERE LOWER(name) = LOWER(?)',
      [trimmed]
    );
    if (existing) {
      return { ok: false, error: 'A focus tag with that name already exists.' };
    }

    const id = `tag_${crypto.randomUUID().slice(0, 8)}`;
    const color = /^#[0-9a-fA-F]{6}$/.test(colorHex) ? colorHex : '#A3B18A';
    this.exec(
      'INSERT INTO focus_tags (id, name, color_hex) VALUES (?, ?, ?)',
      [id, trimmed, color]
    );
    this.save();
    return { ok: true, data: { id, name: trimmed, colorHex: color } };
  }

  public deleteFocusTag(id: string): { ok: boolean; error?: string } {
    this.exec('UPDATE focus_sessions SET tag_id = NULL WHERE tag_id = ?', [id]);
    this.exec('DELETE FROM focus_tags WHERE id = ?', [id]);
    this.save();
    return { ok: true };
  }

  // --------------------------------------------------------------------------
  // Focus Sessions & Analytics
  // --------------------------------------------------------------------------

  public upsertFocusSession(session: FocusSession): void {
    this.exec(
      `INSERT INTO focus_sessions (
        session_id, mode, tag_id, micro_intention, planned_minutes, actual_minutes,
        status, deep_focus_enabled, context_switches, violation_incidents,
        integrity_score, socks_earned, scarves_earned, started_at, ended_at,
        local_date, start_hour
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(session_id) DO UPDATE SET
        actual_minutes = excluded.actual_minutes,
        status = excluded.status,
        context_switches = excluded.context_switches,
        violation_incidents = excluded.violation_incidents,
        integrity_score = excluded.integrity_score,
        socks_earned = excluded.socks_earned,
        scarves_earned = excluded.scarves_earned,
        ended_at = excluded.ended_at`,
      [
        session.sessionId,
        session.mode,
        session.tagId,
        session.microIntention,
        session.plannedMinutes,
        session.actualMinutes,
        session.status,
        session.deepFocusEnabled ? 1 : 0,
        session.contextSwitches,
        session.violationIncidents,
        session.integrityScore,
        session.socksEarned,
        session.scarvesEarned,
        session.startedAt,
        session.endedAt,
        session.localDate,
        session.startHour,
      ]
    );
    this.save();
  }

  public getFocusSessions(limit = 50): FocusSession[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT * FROM focus_sessions ORDER BY started_at DESC LIMIT ?',
      [limit]
    ).map((r) => ({
      sessionId: String(r.session_id),
      mode: String(r.mode) as FocusSession['mode'],
      tagId: r.tag_id ? String(r.tag_id) : null,
      microIntention: r.micro_intention ? String(r.micro_intention) : null,
      plannedMinutes: Number(r.planned_minutes),
      actualMinutes: Number(r.actual_minutes),
      status: String(r.status) as FocusSession['status'],
      deepFocusEnabled: Number(r.deep_focus_enabled) === 1,
      contextSwitches: Number(r.context_switches),
      violationIncidents: Number(r.violation_incidents),
      integrityScore: Number(r.integrity_score),
      socksEarned: Number(r.socks_earned),
      scarvesEarned: Number(r.scarves_earned),
      startedAt: String(r.started_at),
      endedAt: String(r.ended_at),
      localDate: String(r.local_date),
      startHour: Number(r.start_hour),
    }));
  }

  public getAnalytics(rangeDays: 7 | 30): AnalyticsData {
    const profile = this.getProfile();
    const now = new Date();
    const todayStr = formatLocalDate(now);

    const startDate = new Date(now);
    startDate.setDate(startDate.getDate() - (rangeDays - 1));
    const rangeStartStr = formatLocalDate(startDate);

    const weekStartDate = new Date(now);
    weekStartDate.setDate(weekStartDate.getDate() - 6);
    const weekStartStr = formatLocalDate(weekStartDate);

    const todayRow = this.queryOne<Record<string, SqlValue>>(
      `SELECT COALESCE(SUM(actual_minutes), 0) AS mins
       FROM focus_sessions
       WHERE status = 'COMPLETED' AND local_date = ?`,
      [todayStr]
    );

    const weekRow = this.queryOne<Record<string, SqlValue>>(
      `SELECT COALESCE(SUM(actual_minutes), 0) AS mins
       FROM focus_sessions
       WHERE status = 'COMPLETED' AND local_date >= ?`,
      [weekStartStr]
    );

    const allTimeRow = this.queryOne<Record<string, SqlValue>>(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN actual_minutes ELSE 0 END), 0) AS mins,
         COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_count,
         COALESCE(SUM(socks_earned), 0) AS total_socks,
         COALESCE(SUM(scarves_earned), 0) AS total_scarves
       FROM focus_sessions`
    );

    const rangeIntegrityRow = this.queryOne<Record<string, SqlValue>>(
      `SELECT AVG(integrity_score) AS avg_integrity
       FROM focus_sessions
       WHERE local_date >= ? AND status = 'COMPLETED'`,
      [rangeStartStr]
    );

    // Daily totals across rangeDays (fill missing days with 0)
    const dailyRows = this.queryAll<Record<string, SqlValue>>(
      `SELECT
         local_date,
         COALESCE(SUM(actual_minutes), 0) AS mins,
         COUNT(*) AS cnt,
         COALESCE(AVG(integrity_score), 100) AS avg_integrity
       FROM focus_sessions
       WHERE status = 'COMPLETED' AND local_date >= ?
       GROUP BY local_date`,
      [rangeStartStr]
    );
    const dailyMap = new Map<
      string,
      { minutes: number; sessions: number; averageIntegrity: number }
    >();
    for (const r of dailyRows) {
      dailyMap.set(String(r.local_date), {
        minutes: Number(r.mins),
        sessions: Number(r.cnt),
        averageIntegrity: Math.round(Number(r.avg_integrity)),
      });
    }

    const dailyTotals: DailyFocusTotal[] = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(d.getDate() - i);
      const ds = formatLocalDate(d);
      const hit = dailyMap.get(ds);
      dailyTotals.push({
        date: ds,
        minutes: hit?.minutes ?? 0,
        sessions: hit?.sessions ?? 0,
        averageIntegrity: hit?.averageIntegrity ?? 0,
      });
    }

    // Tag distribution within rangeDays
    const tagRows = this.queryAll<Record<string, SqlValue>>(
      `SELECT
         fs.tag_id,
         COALESCE(ft.name, 'Untagged') AS tag_name,
         COALESCE(ft.color_hex, '#A3B18A') AS color_hex,
         COALESCE(SUM(fs.actual_minutes), 0) AS mins,
         COUNT(*) AS cnt
       FROM focus_sessions fs
       LEFT JOIN focus_tags ft ON fs.tag_id = ft.id
       WHERE fs.status = 'COMPLETED' AND fs.local_date >= ?
       GROUP BY fs.tag_id
       ORDER BY mins DESC`,
      [rangeStartStr]
    );

    const tagDistribution: TagDistributionItem[] = tagRows.map((r) => ({
      tagId: r.tag_id ? String(r.tag_id) : null,
      tagName: String(r.tag_name),
      colorHex: String(r.color_hex),
      minutes: Number(r.mins),
      sessions: Number(r.cnt),
    }));

    // 24h peak-hours integrity heatmap within rangeDays
    const hourRows = this.queryAll<Record<string, SqlValue>>(
      `SELECT
         start_hour,
         COUNT(*) AS cnt,
         COALESCE(SUM(actual_minutes), 0) AS mins,
         COALESCE(AVG(integrity_score), 0) AS avg_integrity
       FROM focus_sessions
       WHERE status = 'COMPLETED' AND local_date >= ?
       GROUP BY start_hour`,
      [rangeStartStr]
    );
    const hourMap = new Map<
      number,
      { sessions: number; totalMinutes: number; averageIntegrity: number }
    >();
    for (const r of hourRows) {
      hourMap.set(Number(r.start_hour), {
        sessions: Number(r.cnt),
        totalMinutes: Number(r.mins),
        averageIntegrity: Math.round(Number(r.avg_integrity)),
      });
    }

    const peakHoursHeatmap: PeakHourIntegrityItem[] = Array.from(
      { length: 24 },
      (_, hour) => {
        const hit = hourMap.get(hour);
        return {
          hour,
          sessions: hit?.sessions ?? 0,
          totalMinutes: hit?.totalMinutes ?? 0,
          averageIntegrity: hit?.averageIntegrity ?? 0,
        };
      }
    );

    const sessionHistory = this.getFocusSessions(50);

    const avgIntegrity =
      rangeIntegrityRow && rangeIntegrityRow.avg_integrity !== null
        ? Math.round(Number(rangeIntegrityRow.avg_integrity))
        : 100;

    return {
      rangeDays,
      kpis: {
        todayFocusMinutes: Number(todayRow?.mins ?? 0),
        weekFocusMinutes: Number(weekRow?.mins ?? 0),
        allTimeFocusMinutes: Math.max(
          profile.totalFocusMinutes,
          Number(allTimeRow?.mins ?? 0)
        ),
        currentStreak: profile.currentStreak,
        longestStreak: profile.longestStreak,
        averageIntegrityScore: avgIntegrity,
        completedSessions: Number(allTimeRow?.completed_count ?? 0),
        totalSocksEarned: Number(allTimeRow?.total_socks ?? 0),
        totalScarvesEarned: Number(allTimeRow?.total_scarves ?? 0),
      },
      dailyTotals,
      tagDistribution,
      peakHoursHeatmap,
      sessionHistory,
    };
  }

  // --------------------------------------------------------------------------
  // Brain Dumps
  // --------------------------------------------------------------------------

  public getBrainDumps(): BrainDump[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT id, content, is_resolved, created_at FROM brain_dumps ORDER BY is_resolved ASC, created_at DESC'
    ).map((r) => ({
      id: String(r.id),
      content: String(r.content),
      isResolved: Number(r.is_resolved) === 1,
      createdAt: String(r.created_at),
    }));
  }

  public saveBrainDump(text: string): BrainDump {
    const id = `dump_${crypto.randomUUID().slice(0, 10)}`;
    const content = text.trim();
    this.exec(
      'INSERT INTO brain_dumps (id, content, is_resolved) VALUES (?, ?, 0)',
      [id, content]
    );
    this.save();
    const created = this.queryOne<Record<string, SqlValue>>(
      'SELECT id, content, is_resolved, created_at FROM brain_dumps WHERE id = ?',
      [id]
    );
    return {
      id,
      content,
      isResolved: false,
      createdAt: created ? String(created.created_at) : new Date().toISOString(),
    };
  }

  public toggleBrainDump(id: string): BrainDump | null {
    const existing = this.queryOne<Record<string, SqlValue>>(
      'SELECT id, content, is_resolved, created_at FROM brain_dumps WHERE id = ?',
      [id]
    );
    if (!existing) return null;
    const nextResolved = Number(existing.is_resolved) === 1 ? 0 : 1;
    this.exec('UPDATE brain_dumps SET is_resolved = ? WHERE id = ?', [
      nextResolved,
      id,
    ]);
    this.save();
    return {
      id: String(existing.id),
      content: String(existing.content),
      isResolved: nextResolved === 1,
      createdAt: String(existing.created_at),
    };
  }

  public deleteBrainDump(id: string): boolean {
    this.exec('DELETE FROM brain_dumps WHERE id = ?', [id]);
    this.save();
    return true;
  }

  // --------------------------------------------------------------------------
  // Blocked Apps & Rule Commitment Economy
  // --------------------------------------------------------------------------

  private mapBlockedAppRow(r: Record<string, SqlValue>): BlockedAppRule {
    return {
      processName: String(r.process_name),
      displayName: String(r.display_name),
      matchWindowTitleRegex: r.match_window_title_regex
        ? String(r.match_window_title_regex)
        : null,
      isEnabled: Number(r.is_enabled) === 1,
      isDefault: Number(r.is_default ?? 0) === 1,
      defaultRegex: r.default_regex ? String(r.default_regex) : null,
      disabledDefaultTokens: parseJsonStringArray(r.disabled_default_tokens_json),
      optionalTokens: parseJsonStringArray(r.optional_tokens_json),
      freeUntilDate: r.free_until_date ? String(r.free_until_date) : null,
      lastUpkeepDate: r.last_upkeep_date ? String(r.last_upkeep_date) : null,
    };
  }

  public getBlockedApps(): BlockedAppRule[] {
    return this.queryAll<Record<string, SqlValue>>(
      `SELECT process_name, display_name, match_window_title_regex, is_enabled,
              is_default, default_regex, disabled_default_tokens_json,
              optional_tokens_json, free_until_date, last_upkeep_date
       FROM blocked_apps
       ORDER BY is_default DESC, display_name ASC`
    ).map((r) => this.mapBlockedAppRow(r));
  }

  public saveBlockedApps(rules: BlockedAppRule[]): BlockedAppRule[] {
    const db = this.getDb();
    db.run('BEGIN TRANSACTION');
    try {
      db.run('DELETE FROM blocked_apps');
      for (const rule of rules) {
        const proc = rule.processName.trim();
        if (!proc) continue;
        const isDefault = rule.isDefault ? 1 : 0;
        const defaultRegex = rule.defaultRegex?.trim() || null;
        const disabledDefaultTokens = rule.disabledDefaultTokens ?? [];
        const optionalTokens =
          rule.optionalTokens ??
          (isDefault ? [] : splitRegexTokens(rule.matchWindowTitleRegex));
        db.run(
          `INSERT OR REPLACE INTO blocked_apps (
             process_name, display_name, match_window_title_regex, is_enabled,
             is_default, default_regex, disabled_default_tokens_json,
             optional_tokens_json, free_until_date, last_upkeep_date
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            proc,
            rule.displayName.trim() || proc,
            rule.matchWindowTitleRegex?.trim() || null,
            rule.isEnabled ? 1 : 0,
            isDefault,
            defaultRegex,
            JSON.stringify(disabledDefaultTokens),
            JSON.stringify(optionalTokens),
            rule.freeUntilDate ?? null,
            rule.lastUpkeepDate ?? null,
          ]
        );
      }
      db.run('COMMIT');
    } catch (err) {
      db.run('ROLLBACK');
      throw err;
    }
    this.save();
    return this.getBlockedApps();
  }

  public addOrMergeBlockedApp(
    input: AddBlockedAppInput
  ): ActionResult<BlockedAppMutationResult> {
    const proc = input.processName.trim();
    if (!proc) {
      return { ok: false, error: 'Process name is required.' };
    }

    const incomingTokens = splitRegexTokens(input.matchWindowTitleRegex);
    const existingRow = this.queryOne<Record<string, SqlValue>>(
      'SELECT * FROM blocked_apps WHERE LOWER(process_name) = LOWER(?)',
      [proc]
    );

    if (existingRow) {
      const existing = this.mapBlockedAppRow(existingRow);
      if (incomingTokens.length === 0) {
        return {
          ok: true,
          data: {
            rules: this.getBlockedApps(),
            profile: this.getProfile(),
            message: 'Existing app rule kept intact',
            socksCharged: 0,
          },
        };
      }

      const defaultTokens = splitRegexTokens(existing.defaultRegex);
      const defaultMap = new Map(
        defaultTokens.map((t) => [t.toLowerCase(), t])
      );
      const disabledDefaultTokens = [...(existing.disabledDefaultTokens ?? [])];
      const optionalTokens = [...(existing.optionalTokens ?? [])];
      const optionalSet = new Set(optionalTokens.map((t) => t.toLowerCase()));

      for (const tok of incomingTokens) {
        const lower = tok.toLowerCase();
        if (defaultMap.has(lower)) {
          // Re-enable default token if it was previously disabled
          const idx = disabledDefaultTokens.findIndex(
            (d) => d.toLowerCase() === lower
          );
          if (idx !== -1) {
            disabledDefaultTokens.splice(idx, 1);
          }
        } else if (!optionalSet.has(lower)) {
          optionalTokens.push(tok);
          optionalSet.add(lower);
        }
      }

      const rebuilt = rebuildRuleRegex({
        defaultRegex: existing.defaultRegex ?? null,
        disabledDefaultTokens,
        optionalTokens,
      });
      const clearUpkeep = disabledDefaultTokens.length === 0;

      this.exec(
        `UPDATE blocked_apps
         SET is_enabled = 1,
             disabled_default_tokens_json = ?,
             optional_tokens_json = ?,
             match_window_title_regex = ?,
             free_until_date = ?,
             last_upkeep_date = ?
         WHERE process_name = ?`,
        [
          JSON.stringify(disabledDefaultTokens),
          JSON.stringify(optionalTokens),
          rebuilt,
          clearUpkeep ? null : (existing.freeUntilDate ?? null),
          clearUpkeep ? null : (existing.lastUpkeepDate ?? null),
          existing.processName,
        ]
      );
      this.save();

      return {
        ok: true,
        data: {
          rules: this.getBlockedApps(),
          profile: this.getProfile(),
          message: 'Appended new keyword(s) to existing rule',
          socksCharged: 0,
        },
      };
    }

    // Brand new rule (FREE)
    const displayName = input.displayName?.trim() || proc;
    const regexStr = incomingTokens.length > 0 ? incomingTokens.join('|') : null;
    this.exec(
      `INSERT INTO blocked_apps (
         process_name, display_name, match_window_title_regex, is_enabled,
         is_default, default_regex, disabled_default_tokens_json,
         optional_tokens_json, free_until_date, last_upkeep_date
       ) VALUES (?, ?, ?, 1, 0, NULL, '[]', ?, NULL, NULL)`,
      [proc, displayName, regexStr, JSON.stringify(incomingTokens)]
    );
    this.save();

    return {
      ok: true,
      data: {
        rules: this.getBlockedApps(),
        profile: this.getProfile(),
        message: `Added blocking rule for ${displayName}`,
        socksCharged: 0,
      },
    };
  }

  public mutateBlockedRule(
    input: RuleMutationInput,
    todayOverride?: string
  ): ActionResult<BlockedAppMutationResult> {
    const proc = input.processName.trim();
    if (!proc) {
      return { ok: false, error: 'Process name is required.' };
    }

    const existingRow = this.queryOne<Record<string, SqlValue>>(
      'SELECT * FROM blocked_apps WHERE LOWER(process_name) = LOWER(?)',
      [proc]
    );
    if (!existingRow) {
      return { ok: false, error: `Blocking rule "${proc}" not found.` };
    }

    const rule = this.mapBlockedAppRow(existingRow);
    const today = todayOverride || formatLocalDate();

    // --- FREE Actions ---
    if (input.action === 'enable_rule') {
      const hasDisabledDefaults = (rule.disabledDefaultTokens ?? []).length > 0;
      // Never enable a keyword-based default rule with zero active keywords (would block whole browser)
      if (rule.defaultRegex && !rule.matchWindowTitleRegex) {
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex,
          disabledDefaultTokens: [],
          optionalTokens: rule.optionalTokens ?? [],
        });
        this.exec(
          `UPDATE blocked_apps
           SET is_enabled = 1,
               disabled_default_tokens_json = '[]',
               match_window_title_regex = ?,
               free_until_date = NULL,
               last_upkeep_date = NULL
           WHERE process_name = ?`,
          [rebuilt, rule.processName]
        );
      } else {
        this.exec(
          `UPDATE blocked_apps
           SET is_enabled = 1,
               free_until_date = ?,
               last_upkeep_date = ?
           WHERE process_name = ?`,
          [
            hasDisabledDefaults ? (rule.freeUntilDate ?? null) : null,
            hasDisabledDefaults ? (rule.lastUpkeepDate ?? null) : null,
            rule.processName,
          ]
        );
      }
      this.save();
      return {
        ok: true,
        data: {
          rules: this.getBlockedApps(),
          profile: this.getProfile(),
          message: `Enabled ${rule.displayName}.`,
          socksCharged: 0,
        },
      };
    }

    if (input.action === 'restore_default') {
      const optionalTokens = rule.optionalTokens ?? [];
      const rebuilt = rebuildRuleRegex({
        defaultRegex: rule.defaultRegex ?? null,
        disabledDefaultTokens: [],
        optionalTokens,
      });
      this.exec(
        `UPDATE blocked_apps
         SET is_enabled = 1,
             disabled_default_tokens_json = '[]',
             match_window_title_regex = ?,
             free_until_date = NULL,
             last_upkeep_date = NULL
         WHERE process_name = ?`,
        [rebuilt, rule.processName]
      );
      this.save();
      return {
        ok: true,
        data: {
          rules: this.getBlockedApps(),
          profile: this.getProfile(),
          message: `Restored default protection for ${rule.displayName}.`,
          socksCharged: 0,
        },
      };
    }

    // --- PAID Actions (2,000 Socks) ---
    const profile = this.getProfile();
    if (profile.socksBalance < RULE_MUTATION_COST_SOCKS) {
      return {
        ok: false,
        error: 'Need 2,000 Socks to remove or disable a blocking rule.',
      };
    }

    if (input.action === 'remove_token') {
      const targetToken = (input.token ?? '').trim();
      if (!targetToken) {
        return { ok: false, error: 'Keyword token is required.' };
      }
      const targetLower = targetToken.toLowerCase();
      const optionalTokens = [...(rule.optionalTokens ?? [])];
      const optIdx = optionalTokens.findIndex(
        (t) => t.toLowerCase() === targetLower
      );

      if (optIdx !== -1) {
        // Removing an optional token -> 2,000 Socks, NO daily upkeep
        optionalTokens.splice(optIdx, 1);
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex ?? null,
          disabledDefaultTokens: rule.disabledDefaultTokens ?? [],
          optionalTokens,
        });
        this.exec(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [RULE_MUTATION_COST_SOCKS]
        );
        if (rebuilt === null && !rule.isDefault) {
          // Non-default keyword rule with no remaining keywords -> delete instead of becoming full-app block
          this.exec('DELETE FROM blocked_apps WHERE process_name = ?', [
            rule.processName,
          ]);
        } else {
          const nextEnabled = rebuilt === null ? 0 : rule.isEnabled ? 1 : 0;
          this.exec(
            `UPDATE blocked_apps
             SET is_enabled = ?,
                 optional_tokens_json = ?,
                 match_window_title_regex = ?
             WHERE process_name = ?`,
            [
              nextEnabled,
              JSON.stringify(optionalTokens),
              rebuilt,
              rule.processName,
            ]
          );
        }
        this.save();
        return {
          ok: true,
          data: {
            rules: this.getBlockedApps(),
            profile: this.getProfile(),
            message: `Removed optional keyword "${targetToken}" (-2,000 Socks).`,
            socksCharged: RULE_MUTATION_COST_SOCKS,
          },
        };
      }

      const defaultTokens = splitRegexTokens(rule.defaultRegex);
      const canonicalDefault = defaultTokens.find(
        (t) => t.toLowerCase() === targetLower
      );
      const disabledDefaults = [...(rule.disabledDefaultTokens ?? [])];
      const alreadyDisabled = disabledDefaults.some(
        (t) => t.toLowerCase() === targetLower
      );

      if (!canonicalDefault || alreadyDisabled) {
        return {
          ok: false,
          error: `Keyword "${targetToken}" was not found in active tokens.`,
        };
      }

      // Removing a default token -> 2,000 Socks + 3-day free window + 500/day upkeep
      disabledDefaults.push(canonicalDefault);
      const rebuilt = rebuildRuleRegex({
        defaultRegex: rule.defaultRegex ?? null,
        disabledDefaultTokens: disabledDefaults,
        optionalTokens,
      });
      const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
      // If no active tokens remain on a keyword rule, pause rule so it never falls back to full-app blocking
      const nextEnabled = rebuilt === null ? 0 : rule.isEnabled ? 1 : 0;

      this.exec(
        'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
        [RULE_MUTATION_COST_SOCKS]
      );
      this.exec(
        `UPDATE blocked_apps
         SET is_enabled = ?,
             disabled_default_tokens_json = ?,
             match_window_title_regex = ?,
             free_until_date = ?,
             last_upkeep_date = ?
         WHERE process_name = ?`,
        [
          nextEnabled,
          JSON.stringify(disabledDefaults),
          rebuilt,
          freeUntil,
          today,
          rule.processName,
        ]
      );
      this.save();

      return {
        ok: true,
        data: {
          rules: this.getBlockedApps(),
          profile: this.getProfile(),
          message: `Removed default keyword "${canonicalDefault}" (-2,000 Socks; free for 3 days, then 500 Socks/day).`,
          socksCharged: RULE_MUTATION_COST_SOCKS,
        },
      };
    }

    if (input.action === 'delete_rule') {
      this.exec(
        'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
        [RULE_MUTATION_COST_SOCKS]
      );

      if (!rule.isDefault) {
        this.exec('DELETE FROM blocked_apps WHERE process_name = ?', [
          rule.processName,
        ]);
        this.save();
        return {
          ok: true,
          data: {
            rules: this.getBlockedApps(),
            profile: this.getProfile(),
            message: `Deleted rule "${rule.displayName}" (-2,000 Socks).`,
            socksCharged: RULE_MUTATION_COST_SOCKS,
          },
        };
      }

      // Deleting a default rule disables it with 3 free days + 500/day upkeep
      const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
      this.exec(
        `UPDATE blocked_apps
         SET is_enabled = 0,
             free_until_date = ?,
             last_upkeep_date = ?
         WHERE process_name = ?`,
        [freeUntil, today, rule.processName]
      );
      this.save();
      return {
        ok: true,
        data: {
          rules: this.getBlockedApps(),
          profile: this.getProfile(),
          message: `Disabled default rule "${rule.displayName}" (-2,000 Socks; free for 3 days, then 500 Socks/day).`,
          socksCharged: RULE_MUTATION_COST_SOCKS,
        },
      };
    }

    // action === 'disable_rule'
    if (!rule.isEnabled) {
      return { ok: false, error: 'Rule is already disabled.' };
    }

    this.exec(
      'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
      [RULE_MUTATION_COST_SOCKS]
    );

    if (rule.isDefault) {
      const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
      this.exec(
        `UPDATE blocked_apps
         SET is_enabled = 0,
             free_until_date = ?,
             last_upkeep_date = ?
         WHERE process_name = ?`,
        [freeUntil, today, rule.processName]
      );
    } else {
      this.exec('UPDATE blocked_apps SET is_enabled = 0 WHERE process_name = ?', [
        rule.processName,
      ]);
    }

    this.save();
    return {
      ok: true,
      data: {
        rules: this.getBlockedApps(),
        profile: this.getProfile(),
        message: rule.isDefault
          ? `Disabled default rule "${rule.displayName}" (-2,000 Socks; free for 3 days, then 500 Socks/day).`
          : `Disabled "${rule.displayName}" (-2,000 Socks).`,
        socksCharged: RULE_MUTATION_COST_SOCKS,
      },
    };
  }

  public applyDailyRuleUpkeep(todayOverride?: string): {
    totalCharged: number;
    restoredProcesses: string[];
  } {
    const today = todayOverride || formatLocalDate();
    const rules = this.getBlockedApps();
    let totalCharged = 0;
    const restoredProcesses: string[] = [];
    let mutated = false;

    for (const rule of rules) {
      if (!rule.freeUntilDate) continue;

      const disabledCount = (rule.disabledDefaultTokens ?? []).length;
      if (rule.isEnabled && disabledCount === 0) {
        // Stale upkeep dates on fully active rule -> clean up
        this.exec(
          `UPDATE blocked_apps
           SET free_until_date = NULL, last_upkeep_date = NULL
           WHERE process_name = ?`,
          [rule.processName]
        );
        mutated = true;
        continue;
      }

      if (today <= rule.freeUntilDate) {
        continue;
      }

      const baselineDate =
        rule.lastUpkeepDate && rule.lastUpkeepDate > rule.freeUntilDate
          ? rule.lastUpkeepDate
          : rule.freeUntilDate;

      const overdueDays = diffDaysBetweenDateStrs(baselineDate, today);
      if (overdueDays <= 0) {
        continue;
      }

      const cost = overdueDays * DAILY_RULE_UPKEEP_SOCKS;
      const profile = this.getProfile();

      if (profile.socksBalance >= cost) {
        this.exec(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [cost]
        );
        this.exec(
          'UPDATE blocked_apps SET last_upkeep_date = ? WHERE process_name = ?',
          [today, rule.processName]
        );
        totalCharged += cost;
        mutated = true;
      } else {
        // Insufficient Socks -> auto-restore default rule cleanly
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex ?? null,
          disabledDefaultTokens: [],
          optionalTokens: rule.optionalTokens ?? [],
        });
        this.exec(
          `UPDATE blocked_apps
           SET is_enabled = 1,
               disabled_default_tokens_json = '[]',
               match_window_title_regex = ?,
               free_until_date = NULL,
               last_upkeep_date = NULL
           WHERE process_name = ?`,
          [rebuilt, rule.processName]
        );
        restoredProcesses.push(rule.processName);
        mutated = true;
      }
    }

    if (mutated) {
      this.save();
    }

    return { totalCharged, restoredProcesses };
  }

  // --------------------------------------------------------------------------
  // Music & Soundscape Presets
  // --------------------------------------------------------------------------

  public getMusicPresets(): MusicPreset[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT id, title, source_type, source_uri, created_at FROM custom_music_presets ORDER BY created_at ASC'
    ).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      sourceType: String(r.source_type) as MusicPreset['sourceType'],
      sourceUri: String(r.source_uri),
      createdAt: String(r.created_at),
    }));
  }

  public saveMusicPreset(input: SaveMusicPresetInput): MusicPreset {
    const id = input.id?.trim() || `music_${crypto.randomUUID().slice(0, 10)}`;
    this.exec(
      `INSERT INTO custom_music_presets (id, title, source_type, source_uri)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         source_type = excluded.source_type,
         source_uri = excluded.source_uri`,
      [id, input.title.trim(), input.sourceType, input.sourceUri.trim()]
    );
    this.save();
    const row = this.queryOne<Record<string, SqlValue>>(
      'SELECT id, title, source_type, source_uri, created_at FROM custom_music_presets WHERE id = ?',
      [id]
    );
    return {
      id,
      title: row ? String(row.title) : input.title.trim(),
      sourceType: input.sourceType,
      sourceUri: input.sourceUri.trim(),
      createdAt: row ? String(row.created_at) : new Date().toISOString(),
    };
  }

  public deleteMusicPreset(id: string): boolean {
    this.exec('DELETE FROM custom_music_presets WHERE id = ?', [id]);
    this.save();
    return true;
  }

  public getSoundscapePresets(): SoundscapePreset[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT id, name, mixer_json FROM soundscape_presets ORDER BY name ASC'
    ).map((r) => {
      let mixer: SoundMixerState = DEFAULT_SOUND_MIXER_STATE;
      try {
        mixer = {
          ...DEFAULT_SOUND_MIXER_STATE,
          ...JSON.parse(String(r.mixer_json)),
        };
      } catch {
        // Keep default if corrupt
      }
      return {
        id: String(r.id),
        name: String(r.name),
        mixer,
      };
    });
  }

  public saveSoundscapePreset(input: SaveSoundscapePresetInput): SoundscapePreset {
    const id = input.id?.trim() || `scape_${crypto.randomUUID().slice(0, 10)}`;
    const name = input.name.trim() || 'Untitled Soundscape';
    this.exec(
      `INSERT INTO soundscape_presets (id, name, mixer_json)
       VALUES (?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         name = excluded.name,
         mixer_json = excluded.mixer_json`,
      [id, name, JSON.stringify(input.mixer)]
    );
    this.save();
    return { id, name, mixer: input.mixer };
  }

  public deleteSoundscapePreset(id: string): boolean {
    this.exec('DELETE FROM soundscape_presets WHERE id = ?', [id]);
    this.save();
    return true;
  }

  // --------------------------------------------------------------------------
  // 3D Forest Garden (Trees, Supplies, Focus Growth & Daily Hydration Tick)
  // --------------------------------------------------------------------------

  public getForestTrees(): PlantedTree[] {
    return this.queryAll<Record<string, SqlValue>>(
      `SELECT plot_id, species_id, growth_xp, hydration, fertilized, last_cared_date, planted_at
       FROM forest_trees
       ORDER BY plot_id ASC`
    ).map((r) => {
      const growthXp = Math.max(0, Number(r.growth_xp ?? 0));
      return {
        plotId: String(r.plot_id),
        speciesId: String(r.species_id) as TreeSpeciesId,
        growthXp,
        stage: computeTreeStage(growthXp),
        hydration: Math.max(0, Math.min(100, Number(r.hydration ?? 85))),
        fertilized: Number(r.fertilized ?? 0) === 1,
        lastCaredDate: String(r.last_cared_date),
        plantedAt: String(r.planted_at),
      };
    });
  }

  public getForestSupplies(): ForestSupplies {
    const row = this.queryOne<Record<string, SqlValue>>(
      'SELECT water_drops, fertilizer_bags FROM forest_supplies WHERE id = 1'
    );
    if (!row) {
      this.exec(
        'INSERT OR IGNORE INTO forest_supplies (id, water_drops, fertilizer_bags) VALUES (1, 3, 1)'
      );
      this.save();
      return { waterDrops: 3, fertilizerBags: 1 };
    }
    return {
      waterDrops: Math.max(0, Number(row.water_drops ?? 0)),
      fertilizerBags: Math.max(0, Number(row.fertilizer_bags ?? 0)),
    };
  }

  public plantForestTree(
    plotId: string,
    speciesId: TreeSpeciesId,
    costSocks: number,
    todayOverride?: string
  ): { ok: boolean; error?: string } {
    const cleanPlot = plotId.trim();
    if (!cleanPlot) {
      return { ok: false, error: 'Plot ID is required.' };
    }
    const existing = this.queryOne(
      'SELECT plot_id FROM forest_trees WHERE plot_id = ?',
      [cleanPlot]
    );
    if (existing) {
      return { ok: false, error: 'This plot already has a planted tree.' };
    }

    const safeCost = Math.max(0, Math.floor(costSocks));
    const profile = this.getProfile();
    if (profile.socksBalance < safeCost) {
      return { ok: false, error: 'Insufficient Socks balance to plant tree.' };
    }

    const today = todayOverride || formatLocalDate();
    this.exec(
      'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
      [safeCost]
    );
    this.exec(
      `INSERT INTO forest_trees (plot_id, species_id, growth_xp, hydration, fertilized, last_cared_date)
       VALUES (?, ?, 0, 85, 0, ?)`,
      [cleanPlot, speciesId, today]
    );
    this.save();
    return { ok: true };
  }

  public buyForestSupply(
    supplyType: ForestSupplyType,
    quantity: number,
    costSocks: number
  ): { ok: boolean; error?: string } {
    const qty = Math.max(1, Math.floor(quantity));
    const safeCost = Math.max(0, Math.floor(costSocks));
    const profile = this.getProfile();
    if (profile.socksBalance < safeCost) {
      return { ok: false, error: 'Insufficient Socks balance to buy supply.' };
    }

    this.getForestSupplies();
    const col = supplyType === 'fertilizer' ? 'fertilizer_bags' : 'water_drops';
    this.exec(
      'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
      [safeCost]
    );
    this.exec(`UPDATE forest_supplies SET ${col} = ${col} + ? WHERE id = 1`, [
      qty,
    ]);
    this.save();
    return { ok: true };
  }

  public careForForestTree(
    plotId: string,
    action: ForestCareAction,
    todayOverride?: string
  ): { ok: boolean; error?: string } {
    const cleanPlot = plotId.trim();
    const existing = this.queryOne<Record<string, SqlValue>>(
      'SELECT * FROM forest_trees WHERE plot_id = ?',
      [cleanPlot]
    );
    if (!existing) {
      return { ok: false, error: 'No tree is planted in this plot.' };
    }

    const supplies = this.getForestSupplies();
    const today = todayOverride || formatLocalDate();

    if (action === 'water') {
      if (supplies.waterDrops < 1) {
        return { ok: false, error: 'Out of Water Drops. Buy more in the supply shop.' };
      }
      const nextHydration = Math.min(100, Number(existing.hydration ?? 85) + 25);
      const nextXp = Number(existing.growth_xp ?? 0) + 20;
      this.exec(
        'UPDATE forest_supplies SET water_drops = water_drops - 1 WHERE id = 1'
      );
      this.exec(
        `UPDATE forest_trees
         SET hydration = ?, growth_xp = ?, last_cared_date = ?
         WHERE plot_id = ?`,
        [nextHydration, nextXp, today, cleanPlot]
      );
      this.save();
      return { ok: true };
    }

    // action === 'fertilize'
    if (supplies.fertilizerBags < 1) {
      return { ok: false, error: 'Out of Fertilizer Bags. Buy more in the supply shop.' };
    }
    const nextXp = Number(existing.growth_xp ?? 0) + 45;
    this.exec(
      'UPDATE forest_supplies SET fertilizer_bags = fertilizer_bags - 1 WHERE id = 1'
    );
    this.exec(
      `UPDATE forest_trees
       SET fertilized = 1, growth_xp = ?, last_cared_date = ?
       WHERE plot_id = ?`,
      [nextXp, today, cleanPlot]
    );
    this.save();
    return { ok: true };
  }

  public addFocusForestGrowth(actualMinutes: number): number {
    if (actualMinutes < 10) return 0;
    const trees = this.getForestTrees();
    if (trees.length === 0) return 0;
    this.exec('UPDATE forest_trees SET growth_xp = growth_xp + 10');
    this.save();
    return trees.length;
  }

  public applyDailyForestTick(todayOverride?: string): number {
    const today = todayOverride || formatLocalDate();
    const lastTick = this.getSetting<string | null>('last_forest_tick_date', null);
    if (lastTick === today) {
      return 0;
    }

    const trees = this.getForestTrees();
    let updatedCount = 0;

    for (const tree of trees) {
      if (tree.lastCaredDate >= today) continue;
      const baseline =
        lastTick && lastTick > tree.lastCaredDate ? lastTick : tree.lastCaredDate;
      const elapsedDays = Math.max(1, diffDaysBetweenDateStrs(baseline, today));
      const nextHydration = Math.max(15, tree.hydration - 10 * elapsedDays);
      if (nextHydration !== tree.hydration) {
        this.exec(
          'UPDATE forest_trees SET hydration = ? WHERE plot_id = ?',
          [nextHydration, tree.plotId]
        );
        updatedCount += 1;
      }
    }

    this.exec(
      `INSERT INTO app_settings (key, value_json)
       VALUES ('last_forest_tick_date', ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      [JSON.stringify(today)]
    );
    this.save();
    return updatedCount;
  }

  // --------------------------------------------------------------------------
  // App Settings & Bootstrap
  // --------------------------------------------------------------------------

  public getSettings(): AppSettings {
    const rows = this.queryAll<Record<string, SqlValue>>(
      'SELECT key, value_json FROM app_settings'
    );
    const settings: AppSettings = { ...DEFAULT_APP_SETTINGS };
    for (const r of rows) {
      const k = String(r.key);
      try {
        settings[k] = JSON.parse(String(r.value_json));
      } catch {
        // Skip invalid entry
      }
    }
    return settings;
  }

  public getSetting<T>(key: string, fallback: T): T {
    const row = this.queryOne<Record<string, SqlValue>>(
      'SELECT value_json FROM app_settings WHERE key = ?',
      [key]
    );
    if (!row) return fallback;
    try {
      return JSON.parse(String(row.value_json)) as T;
    } catch {
      return fallback;
    }
  }

  public setSetting(key: string, value: unknown): void {
    this.exec(
      `INSERT INTO app_settings (key, value_json)
       VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
      [key, JSON.stringify(value)]
    );
    this.save();
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const entries = Object.entries(patch).filter(
      ([, value]) => value !== undefined
    );
    if (entries.length === 0) {
      return this.getSettings();
    }

    const db = this.getDb();
    db.run('BEGIN TRANSACTION');
    try {
      for (const [key, value] of entries) {
        db.run(
          `INSERT INTO app_settings (key, value_json)
           VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
          [key, JSON.stringify(value)]
        );
      }
      db.run('COMMIT');
    } catch (err) {
      db.run('ROLLBACK');
      throw err;
    }
    this.save();
    return this.getSettings();
  }

  public getBootstrapState(
    activeFocus: FocusTickPayload = IDLE_FOCUS_TICK,
    defaultMusicFolder: string = this.paths.defaultMusicDir
  ): BootstrapState {
    this.applyDailyRuleUpkeep();
    this.applyDailyForestTick();
    return {
      profile: this.getProfile(),
      unlockedRooms: this.getUnlockedRooms(),
      inventory: this.getInventory(),
      placements: this.getPlacements(),
      focusTags: this.getFocusTags(),
      brainDumps: this.getBrainDumps(),
      blockedApps: this.getBlockedApps(),
      musicPresets: this.getMusicPresets(),
      soundscapePresets: this.getSoundscapePresets(),
      forestTrees: this.getForestTrees(),
      forestSupplies: this.getForestSupplies(),
      settings: this.getSettings(),
      activeFocus,
      isPortable: this.paths.isPortable,
      dataDirectory: this.paths.dataDir,
      defaultMusicFolder,
    };
  }

  // --------------------------------------------------------------------------
  // JSON Backup Export & Import
  // --------------------------------------------------------------------------

  public exportBackupJson(): string {
    const payload: BackupPayload = {
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      tables: {
        user_profile: this.queryAll('SELECT * FROM user_profile'),
        unlocked_rooms: this.queryAll('SELECT * FROM unlocked_rooms'),
        user_inventory: this.queryAll('SELECT * FROM user_inventory'),
        room_placements: this.queryAll('SELECT * FROM room_placements'),
        focus_tags: this.queryAll('SELECT * FROM focus_tags'),
        focus_sessions: this.queryAll('SELECT * FROM focus_sessions'),
        brain_dumps: this.queryAll('SELECT * FROM brain_dumps'),
        blocked_apps: this.queryAll('SELECT * FROM blocked_apps'),
        custom_music_presets: this.queryAll('SELECT * FROM custom_music_presets'),
        soundscape_presets: this.queryAll('SELECT * FROM soundscape_presets'),
        app_settings: this.queryAll('SELECT * FROM app_settings'),
        forest_trees: this.queryAll('SELECT * FROM forest_trees'),
        forest_supplies: this.queryAll('SELECT * FROM forest_supplies'),
      },
    };
    return JSON.stringify(payload, null, 2);
  }

  public importBackupJson(jsonText: string): { ok: boolean; error?: string } {
    let parsed: BackupPayload;
    try {
      parsed = JSON.parse(jsonText) as BackupPayload;
    } catch {
      return { ok: false, error: 'Invalid JSON backup file.' };
    }

    if (!parsed || typeof parsed !== 'object' || !parsed.tables) {
      return { ok: false, error: 'Backup file is missing required table data.' };
    }

    const db = this.getDb();
    const deleteOrder = [
      'room_placements',
      'focus_sessions',
      'user_inventory',
      'unlocked_rooms',
      'focus_tags',
      'brain_dumps',
      'blocked_apps',
      'custom_music_presets',
      'soundscape_presets',
      'app_settings',
      'forest_trees',
      'forest_supplies',
      'user_profile',
    ] as const;

    const insertOrder: Array<keyof BackupPayload['tables']> = [
      'user_profile',
      'unlocked_rooms',
      'user_inventory',
      'room_placements',
      'focus_tags',
      'focus_sessions',
      'brain_dumps',
      'blocked_apps',
      'custom_music_presets',
      'soundscape_presets',
      'app_settings',
      'forest_trees',
      'forest_supplies',
    ];

    db.run('BEGIN TRANSACTION');
    try {
      for (const table of deleteOrder) {
        db.run(`DELETE FROM ${table}`);
      }

      for (const table of insertOrder) {
        const rows = parsed.tables[table];
        if (!Array.isArray(rows) || rows.length === 0) continue;
        for (const row of rows) {
          const cols = Object.keys(row);
          if (cols.length === 0) continue;
          const placeholders = cols.map(() => '?').join(', ');
          const values = cols.map((c) => row[c] ?? null);
          db.run(
            `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
            values
          );
        }
      }

      // Guarantee essential baseline rows exist even if importing a partial backup
      db.run(SEED_SQL);
      db.run('COMMIT');
    } catch (err) {
      db.run('ROLLBACK');
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to import backup.',
      };
    }

    this.save();
    return { ok: true };
  }
}
