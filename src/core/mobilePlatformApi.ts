import initSqlJs, { type Database, type SqlValue } from 'sql.js';
import { App as CapApp } from '@capacitor/app';
import {
  DEFAULT_SOUND_MIXER_STATE,
  IDLE_FOCUS_TICK,
  type ActionResult,
  type AddBlockedAppInput,
  type AnalyticsData,
  type AppLanguage,
  type AppSettings,
  type BackupResult,
  type BeanStylePatch,
  type BlockedAppMutationResult,
  type BlockedAppRule,
  type BootstrapState,
  type BrainDump,
  type CancelSessionMode,
  type CurrencyType,
  type CustomUserParamsPatch,
  type DailyFocusTotal,
  type FocusApi,
  type FocusSession,
  type FocusTag,
  type FocusTickPayload,
  type ForestCareAction,
  type ForestSupplies,
  type ForestSupplyType,
  type InventoryItem,
  type InventoryItemType,
  type LocalAudioTrack,
  type MusicPreset,
  type PeakHourIntegrityItem,
  type Placement,
  type PlantedTree,
  type Profile,
  type Room,
  type RuleMutationInput,
  type SaveMusicPresetInput,
  type SaveSoundscapePresetInput,
  type SelectMusicFolderResult,
  type ShieldUpdatePayload,
  type SoundscapePreset,
  type StartSessionInput,
  type SystemThemeState,
  type TagDistributionItem,
  type TreeGrowthStage,
  type TreeSpeciesId,
} from './types';

const IDB_NAME = 'cozy-focus-storage';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'cozyfocus.sqlite';
const ADMIN_PIN = '4117';
const GRACE_ABORT_SECONDS = 30;
const FLOWTIME_CAP_MINUTES = 120;
const RULE_MUTATION_COST_SOCKS = 2000;
const DEFAULT_RULE_FREE_DAYS = 3;
const DAILY_RULE_UPKEEP_SOCKS = 500;

const DEFAULT_MOBILE_SETTINGS: AppSettings = {
  language: 'en',
  localMusicFolder: null,
  deepFocusDefault: true,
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
  minimizeToTray: false,
  ecoIdleEnabled: true,
  systemPermissionAsked: true,
};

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
  source_type TEXT NOT NULL CHECK (source_type IN ('LOCAL_FOLDER', 'GENERATIVE_LOFI')),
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

function formatLocalDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function splitRegexTokens(regex: string | null | undefined): string[] {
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

function rebuildRuleRegex(params: {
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

function addDaysToDateStr(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  utc.setUTCDate(utc.getUTCDate() + days);
  const ny = utc.getUTCFullYear();
  const nm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(utc.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function diffDaysBetweenDateStrs(fromDateStr: string, toDateStr: string): number {
  const [fy, fm, fd] = fromDateStr.split('-').map(Number);
  const [ty, tm, td] = toDateStr.split('-').map(Number);
  const fromMs = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const toMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  return Math.floor((toMs - fromMs) / 86_400_000);
}

function computeTreeStage(growthXp: number): TreeGrowthStage {
  const xp = Math.max(0, Math.floor(growthXp));
  if (xp >= 180) return 4;
  if (xp >= 100) return 3;
  if (xp >= 50) return 2;
  if (xp >= 20) return 1;
  return 0;
}

function parseStringArray(raw: SqlValue | undefined): string[] {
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

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 12)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${rand}`;
}

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function readDbBytesFromIdb(): Promise<Uint8Array | null> {
  try {
    const idb = await openIdb();
    return await new Promise((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => {
        const val = req.result;
        resolve(val instanceof Uint8Array ? val : null);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function writeDbBytesToIdb(bytes: Uint8Array): Promise<void> {
  try {
    const idb = await openIdb();
    await new Promise<void>((resolve) => {
      const tx = idb.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // Best-effort persistence
  }
}

export async function createMobileFocusApi(): Promise<FocusApi> {
  const SQL = await initSqlJs({
    locateFile: () => './sql-wasm.wasm',
  });
  const savedBytes = await readDbBytesFromIdb();
  const db: Database = savedBytes
    ? new SQL.Database(savedBytes)
    : new SQL.Database();

  db.run(SCHEMA_SQL);
  // Migrate blocked_apps columns on existing mobile DBs
  {
    const stmt = db.prepare('PRAGMA table_info(blocked_apps)');
    const existingCols = new Set<string>();
    while (stmt.step()) {
      const obj = stmt.getAsObject() as Record<string, SqlValue>;
      existingCols.add(String(obj.name));
    }
    stmt.free();
    const additions: Array<[string, string]> = [
      ['is_default', 'INTEGER NOT NULL DEFAULT 0'],
      ['default_regex', 'TEXT'],
      ['disabled_default_tokens_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['optional_tokens_json', "TEXT NOT NULL DEFAULT '[]'"],
      ['free_until_date', 'TEXT'],
      ['last_upkeep_date', 'TEXT'],
    ];
    for (const [col, def] of additions) {
      if (!existingCols.has(col)) {
        db.run(`ALTER TABLE blocked_apps ADD COLUMN ${col} ${def}`);
      }
    }
  }
  db.run(`INSERT OR IGNORE INTO user_profile (id, socks_balance) VALUES (1, 5000);`);
  db.run(
    `INSERT OR IGNORE INTO unlocked_rooms (room_id) VALUES ('office'), ('forest_3d');`
  );
  db.run(
    `INSERT OR IGNORE INTO user_inventory (item_id, item_type) VALUES ('skin_pinto', 'skin');`
  );
  db.run(
    `INSERT OR IGNORE INTO forest_supplies (id, water_drops, fertilizer_bags) VALUES (1, 3, 1);`
  );
  db.run(
    `INSERT OR IGNORE INTO forest_trees (plot_id, species_id, growth_xp, hydration, fertilized, last_cared_date) VALUES ('plot_0', 'pine', 25, 85, 0, ?);`,
    [formatLocalDate()]
  );
  db.run(`
    INSERT OR IGNORE INTO blocked_apps (
      process_name, display_name, match_window_title_regex, is_enabled,
      is_default, default_regex, disabled_default_tokens_json, optional_tokens_json
    ) VALUES
      ('chrome.exe', 'Chrome Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 1, 1, 'YouTube|Facebook|TikTok|Instagram|Reddit', '[]', '[]'),
      ('msedge.exe', 'Edge Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 1, 1, 'YouTube|Facebook|TikTok|Instagram|Reddit', '[]', '[]'),
      ('LeagueClient.exe', 'League of Legends', NULL, 1, 1, NULL, '[]', '[]');
  `);
  db.run(`
    INSERT OR IGNORE INTO focus_tags (id, name, color_hex) VALUES
      ('tag_coding', 'Coding', '#5C7A67'),
      ('tag_study', 'Study', '#E07A5F'),
      ('tag_writing', 'Writing', '#D49A56'),
      ('tag_reading', 'Reading', '#81B29A'),
      ('tag_design', 'Design', '#9C7A97');
  `);
  db.run(`
    INSERT OR IGNORE INTO custom_music_presets (id, title, source_type, source_uri) VALUES
      ('preset_offline_gen', 'Offline Cozy Rhodes Lo-fi (Built-in)', 'GENERATIVE_LOFI', 'builtin:rhodes_70bpm');
  `);

  const persist = () => {
    const data = db.export();
    void writeDbBytesToIdb(data);
  };
  persist();

  const queryAll = <T extends Record<string, SqlValue>>(
    sql: string,
    params: SqlValue[] = []
  ): T[] => {
    const stmt = db.prepare(sql);
    stmt.bind(params);
    const out: T[] = [];
    while (stmt.step()) {
      out.push(stmt.getAsObject() as T);
    }
    stmt.free();
    return out;
  };

  const queryOne = <T extends Record<string, SqlValue>>(
    sql: string,
    params: SqlValue[] = []
  ): T | null => {
    const rows = queryAll<T>(sql, params);
    return rows.length > 0 ? rows[0] : null;
  };

  const getProfile = (): Profile => {
    const r = queryOne<Record<string, SqlValue>>(
      'SELECT * FROM user_profile WHERE id = 1'
    )!;
    return {
      id: Number(r.id),
      beanName: String(r.bean_name),
      socksBalance: Number(r.socks_balance),
      scarvesBalance: Number(r.scarves_balance),
      currentRoomId: String(r.current_room_id),
      equippedSkinId: String(r.equipped_skin_id),
      equippedHeadId: r.equipped_head_id ? String(r.equipped_head_id) : null,
      equippedFaceId: r.equipped_face_id ? String(r.equipped_face_id) : null,
      equippedBodyId: r.equipped_body_id ? String(r.equipped_body_id) : null,
      currentStreak: Number(r.current_streak),
      longestStreak: Number(r.longest_streak),
      lastFocusDate: r.last_focus_date ? String(r.last_focus_date) : null,
      lastMindfulAbortDate: r.last_mindful_abort_date
        ? String(r.last_mindful_abort_date)
        : null,
      totalFocusMinutes: Number(r.total_focus_minutes),
    };
  };

  const getSettings = (): AppSettings => {
    const rows = queryAll<Record<string, SqlValue>>(
      'SELECT key, value_json FROM app_settings'
    );
    const settings: AppSettings = { ...DEFAULT_MOBILE_SETTINGS };
    for (const r of rows) {
      try {
        settings[String(r.key)] = JSON.parse(String(r.value_json));
      } catch {
        // skip
      }
    }
    return settings;
  };

  const setSetting = (key: string, value: unknown): void => {
    db.run(
      'INSERT OR REPLACE INTO app_settings (key, value_json) VALUES (?, ?)',
      [key, JSON.stringify(value)]
    );
    persist();
  };

  const getUnlockedRooms = (): Room[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM unlocked_rooms ORDER BY unlocked_at ASC'
    ).map((r) => ({
      roomId: String(r.room_id),
      unlockedAt: String(r.unlocked_at),
      completionRewardClaimed: Number(r.completion_reward_claimed) === 1,
    }));

  const getInventory = (): InventoryItem[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM user_inventory ORDER BY purchased_at DESC'
    ).map((r) => ({
      itemId: String(r.item_id),
      itemType: String(r.item_type) as InventoryItemType,
      purchasedAt: String(r.purchased_at),
    }));

  const getPlacements = (): Placement[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM room_placements'
    ).map((r) => ({
      roomId: String(r.room_id),
      slotId: String(r.slot_id),
      itemId: String(r.item_id),
    }));

  const getFocusTags = (): FocusTag[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM focus_tags ORDER BY rowid ASC'
    ).map((r) => ({
      id: String(r.id),
      name: String(r.name),
      colorHex: String(r.color_hex),
    }));

  const getBrainDumps = (): BrainDump[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM brain_dumps ORDER BY created_at DESC'
    ).map((r) => ({
      id: String(r.id),
      content: String(r.content),
      isResolved: Number(r.is_resolved) === 1,
      createdAt: String(r.created_at),
    }));

  const getBlockedApps = (): BlockedAppRule[] =>
    queryAll<Record<string, SqlValue>>(
      `SELECT process_name, display_name, match_window_title_regex, is_enabled,
              is_default, default_regex, disabled_default_tokens_json,
              optional_tokens_json, free_until_date, last_upkeep_date
       FROM blocked_apps
       ORDER BY is_default DESC, display_name ASC`
    ).map((r) => ({
      processName: String(r.process_name),
      displayName: String(r.display_name),
      matchWindowTitleRegex: r.match_window_title_regex
        ? String(r.match_window_title_regex)
        : null,
      isEnabled: Number(r.is_enabled) === 1,
      isDefault: Number(r.is_default ?? 0) === 1,
      defaultRegex: r.default_regex ? String(r.default_regex) : null,
      disabledDefaultTokens: parseStringArray(r.disabled_default_tokens_json),
      optionalTokens: parseStringArray(r.optional_tokens_json),
      freeUntilDate: r.free_until_date ? String(r.free_until_date) : null,
      lastUpkeepDate: r.last_upkeep_date ? String(r.last_upkeep_date) : null,
    }));

  const applyDailyRuleUpkeep = (): void => {
    const today = formatLocalDate();
    const rules = getBlockedApps();
    let mutated = false;
    for (const rule of rules) {
      if (!rule.freeUntilDate) continue;
      const disabledCount = (rule.disabledDefaultTokens ?? []).length;
      if (rule.isEnabled && disabledCount === 0) {
        db.run(
          'UPDATE blocked_apps SET free_until_date = NULL, last_upkeep_date = NULL WHERE process_name = ?',
          [rule.processName]
        );
        mutated = true;
        continue;
      }
      if (today <= rule.freeUntilDate) continue;
      const baseline =
        rule.lastUpkeepDate && rule.lastUpkeepDate > rule.freeUntilDate
          ? rule.lastUpkeepDate
          : rule.freeUntilDate;
      const overdueDays = diffDaysBetweenDateStrs(baseline, today);
      if (overdueDays <= 0) continue;
      const cost = overdueDays * DAILY_RULE_UPKEEP_SOCKS;
      const profile = getProfile();
      if (profile.socksBalance >= cost) {
        db.run(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [cost]
        );
        db.run(
          'UPDATE blocked_apps SET last_upkeep_date = ? WHERE process_name = ?',
          [today, rule.processName]
        );
        mutated = true;
      } else {
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex ?? null,
          disabledDefaultTokens: [],
          optionalTokens: rule.optionalTokens ?? [],
        });
        db.run(
          `UPDATE blocked_apps
           SET is_enabled = 1, disabled_default_tokens_json = '[]',
               match_window_title_regex = ?, free_until_date = NULL, last_upkeep_date = NULL
           WHERE process_name = ?`,
          [rebuilt, rule.processName]
        );
        mutated = true;
      }
    }
    if (mutated) persist();
  };

  const getForestTrees = (): PlantedTree[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM forest_trees ORDER BY plot_id ASC'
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

  const getForestSupplies = (): ForestSupplies => {
    const r = queryOne<Record<string, SqlValue>>(
      'SELECT water_drops, fertilizer_bags FROM forest_supplies WHERE id = 1'
    );
    return {
      waterDrops: Math.max(0, Number(r?.water_drops ?? 3)),
      fertilizerBags: Math.max(0, Number(r?.fertilizer_bags ?? 1)),
    };
  };

  const applyDailyForestTick = (): void => {
    const today = formatLocalDate();
    const lastTick = (getSettings().last_forest_tick_date as string | undefined) ?? null;
    if (lastTick === today) return;
    const trees = getForestTrees();
    for (const tree of trees) {
      if (tree.lastCaredDate >= today) continue;
      const baseline =
        lastTick && lastTick > tree.lastCaredDate ? lastTick : tree.lastCaredDate;
      const elapsedDays = Math.max(1, diffDaysBetweenDateStrs(baseline, today));
      const nextHydration = Math.max(15, tree.hydration - 10 * elapsedDays);
      if (nextHydration !== tree.hydration) {
        db.run('UPDATE forest_trees SET hydration = ? WHERE plot_id = ?', [
          nextHydration,
          tree.plotId,
        ]);
      }
    }
    setSetting('last_forest_tick_date', today);
  };

  const getMusicPresets = (): MusicPreset[] =>
    queryAll<Record<string, SqlValue>>(
      'SELECT * FROM custom_music_presets ORDER BY rowid ASC'
    ).map((r) => ({
      id: String(r.id),
      title: String(r.title),
      sourceType: String(r.source_type) as MusicPreset['sourceType'],
      sourceUri: String(r.source_uri),
      createdAt: String(r.created_at),
    }));

  const getSoundscapePresets = (): SoundscapePreset[] =>
    queryAll<Record<string, SqlValue>>('SELECT * FROM soundscape_presets').map(
      (r) => {
        let parsed = { ...DEFAULT_SOUND_MIXER_STATE };
        try {
          parsed = {
            ...DEFAULT_SOUND_MIXER_STATE,
            ...(JSON.parse(String(r.mixer_json)) as Record<string, unknown>),
          };
        } catch {
          // fallback
        }
        return {
          id: String(r.id),
          name: String(r.name),
          mixer: parsed,
        };
      }
    );

  // Mobile local music tracks stored in-memory from file picker
  let mobileTracks: LocalAudioTrack[] = [];
  let mobileFolderLabel = 'Tap Pick Folder to load audio files from device';

  // Mobile monotonic timer & background focus monitor
  let focusState: FocusTickPayload = { ...IDLE_FOCUS_TICK };
  let sessionMeta: {
    sessionId: string;
    mode: 'COUNTDOWN' | 'FLOWTIME';
    tagId: string | null;
    microIntention: string;
    plannedMinutes: number;
    autoBreakMinutes: number;
    deepFocusEnabled: boolean;
    startedAtMs: number;
    startedAtIso: string;
    localDate: string;
    startHour: number;
    contextSwitches: number;
    violationIncidents: number;
    breakTotalSeconds: number;
    breakStartedAtMs: number;
  } | null = null;
  let tickTimer: number | null = null;

  const tickListeners = new Set<(payload: FocusTickPayload) => void>();
  const shieldListeners = new Set<(payload: ShieldUpdatePayload) => void>();
  const muteListeners = new Set<(muted: boolean) => void>();
  const languageListeners = new Set<(lang: AppLanguage) => void>();
  let isMuted = false;

  const emitTick = () => {
    for (const cb of tickListeners) cb({ ...focusState });
  };

  const emitShield = (payload: ShieldUpdatePayload) => {
    for (const cb of shieldListeners) cb(payload);
  };

  const calcIntegrity = (cs: number, vi: number) =>
    Math.max(0, Math.min(100, 100 - 2 * Math.max(0, cs - 2) - 12 * vi));

  const calcPreview = (minutes: number) => {
    const profile = getProfile();
    const mult = 1 + Math.min(0.5, profile.currentStreak * 0.1);
    return {
      socks: Math.round(minutes * mult),
      scarves: Math.floor(minutes / 45),
    };
  };

  const stopTimerInterval = () => {
    if (tickTimer !== null) {
      window.clearInterval(tickTimer);
      tickTimer = null;
    }
  };

  const completeSession = () => {
    if (!sessionMeta) return;
    const elapsedSec = Math.max(
      0,
      Math.floor((Date.now() - sessionMeta.startedAtMs) / 1000)
    );
    const actualMinutes =
      sessionMeta.mode === 'COUNTDOWN'
        ? sessionMeta.plannedMinutes
        : Math.min(FLOWTIME_CAP_MINUTES, Math.max(1, Math.round(elapsedSec / 60)));

    const profile = getProfile();
    const today = formatLocalDate();
    const yesterday = formatLocalDate(new Date(Date.now() - 86400000));
    let nextStreak = profile.currentStreak;
    if (profile.lastFocusDate !== today) {
      nextStreak = profile.lastFocusDate === yesterday ? profile.currentStreak + 1 : 1;
    }
    const longestStreak = Math.max(profile.longestStreak, nextStreak);
    const mult = 1 + Math.min(0.5, nextStreak * 0.1);
    const socksEarned = Math.round(actualMinutes * mult);
    const scarvesEarned = Math.floor(actualMinutes / 45);
    const integrityScore = calcIntegrity(
      sessionMeta.contextSwitches,
      sessionMeta.violationIncidents
    );

    db.run(
      `INSERT INTO focus_sessions (
        session_id, mode, tag_id, micro_intention, planned_minutes, actual_minutes,
        status, deep_focus_enabled, context_switches, violation_incidents,
        integrity_score, socks_earned, scarves_earned, started_at, ended_at,
        local_date, start_hour
      ) VALUES (?, ?, ?, ?, ?, ?, 'COMPLETED', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sessionMeta.sessionId,
        sessionMeta.mode,
        sessionMeta.tagId,
        sessionMeta.microIntention || null,
        sessionMeta.plannedMinutes,
        actualMinutes,
        sessionMeta.deepFocusEnabled ? 1 : 0,
        sessionMeta.contextSwitches,
        sessionMeta.violationIncidents,
        integrityScore,
        socksEarned,
        scarvesEarned,
        sessionMeta.startedAtIso,
        new Date().toISOString(),
        sessionMeta.localDate,
        sessionMeta.startHour,
      ]
    );

    db.run(
      `UPDATE user_profile SET
        socks_balance = socks_balance + ?,
        scarves_balance = scarves_balance + ?,
        current_streak = ?,
        longest_streak = ?,
        last_focus_date = ?,
        total_focus_minutes = total_focus_minutes + ?
      WHERE id = 1`,
      [socksEarned, scarvesEarned, nextStreak, longestStreak, today, actualMinutes]
    );
    if (actualMinutes >= 10) {
      db.run('UPDATE forest_trees SET growth_xp = growth_xp + 10');
    }
    persist();

    const ratio = Math.max(
      2,
      Math.min(10, Math.round(getSettings().flowtimeBreakRatio || 5))
    );
    const breakMins =
      sessionMeta.mode === 'COUNTDOWN'
        ? sessionMeta.autoBreakMinutes
        : Math.max(1, Math.round(actualMinutes / ratio));

    if (breakMins > 0) {
      sessionMeta.breakTotalSeconds = breakMins * 60;
      sessionMeta.breakStartedAtMs = Date.now();
      focusState = {
        ...focusState,
        phase: 'BREAK',
        elapsedSeconds: 0,
        remainingSeconds: breakMins * 60,
        totalSeconds: breakMins * 60,
        progress: 0,
        breakSuggestedMinutes: breakMins,
        socksPreview: socksEarned,
        scarvesPreview: scarvesEarned,
        currentIntegrityScore: integrityScore,
      };
    } else {
      stopTimerInterval();
      focusState = {
        ...focusState,
        phase: 'COMPLETED',
        progress: 1,
        socksPreview: socksEarned,
        scarvesPreview: scarvesEarned,
        currentIntegrityScore: integrityScore,
      };
      sessionMeta = null;
    }
    emitTick();
  };

  const updateTick = () => {
    if (!sessionMeta) return;
    if (focusState.phase === 'FOCUSING') {
      const elapsedSec = Math.max(
        0,
        Math.floor((Date.now() - sessionMeta.startedAtMs) / 1000)
      );
      const totalSec =
        sessionMeta.mode === 'COUNTDOWN'
          ? sessionMeta.plannedMinutes * 60
          : FLOWTIME_CAP_MINUTES * 60;
      const remainingSec = Math.max(0, totalSec - elapsedSec);
      const minsSoFar = Math.floor(elapsedSec / 60);
      const preview = calcPreview(minsSoFar);
      const profile = getProfile();
      focusState = {
        ...focusState,
        elapsedSeconds: elapsedSec,
        remainingSeconds: remainingSec,
        totalSeconds: totalSec,
        progress: totalSec > 0 ? Math.min(1, elapsedSec / totalSec) : 0,
        socksPreview: preview.socks,
        scarvesPreview: preview.scarves,
        canGraceCancel: elapsedSec <= GRACE_ABORT_SECONDS,
        canMindfulAbort: profile.lastMindfulAbortDate !== formatLocalDate(),
        currentIntegrityScore: calcIntegrity(
          sessionMeta.contextSwitches,
          sessionMeta.violationIncidents
        ),
        contextSwitches: sessionMeta.contextSwitches,
        violationIncidents: sessionMeta.violationIncidents,
      };
      emitTick();

      if (elapsedSec >= totalSec) {
        completeSession();
      }
    } else if (focusState.phase === 'BREAK') {
      const elapsedBreak = Math.max(
        0,
        Math.floor((Date.now() - sessionMeta.breakStartedAtMs) / 1000)
      );
      const remaining = Math.max(0, sessionMeta.breakTotalSeconds - elapsedBreak);
      focusState = {
        ...focusState,
        elapsedSeconds: elapsedBreak,
        remainingSeconds: remaining,
        progress:
          sessionMeta.breakTotalSeconds > 0
            ? Math.min(1, elapsedBreak / sessionMeta.breakTotalSeconds)
            : 1,
      };
      emitTick();
      if (remaining <= 0) {
        stopTimerInterval();
        sessionMeta = null;
        focusState = { ...IDLE_FOCUS_TICK };
        emitTick();
      }
    }
  };

  // Mobile App-Leave detection during FOCUSING when Deep Focus is active
  let leftAppAtMs: number | null = null;
  const handleAppVisibility = (isActive: boolean) => {
    if (!sessionMeta || focusState.phase !== 'FOCUSING') {
      leftAppAtMs = null;
      return;
    }
    if (!isActive) {
      leftAppAtMs = Date.now();
    } else {
      if (leftAppAtMs !== null) {
        const awaySeconds = (Date.now() - leftAppAtMs) / 1000;
        leftAppAtMs = null;
        if (awaySeconds >= 3) {
          sessionMeta.contextSwitches += 1;
          if (sessionMeta.deepFocusEnabled) {
            sessionMeta.violationIncidents += 1;
            emitShield({
              visible: true,
              appName: 'App Switch Detected',
              windowTitle: `Left Cozy Focus for ${Math.round(awaySeconds)}s`,
              intention: sessionMeta.microIntention,
              graceSecondsRemaining: 10,
              violationCount: sessionMeta.violationIncidents,
              strictMode: Boolean(getSettings().strictBlockingMode),
            });
            window.setTimeout(() => {
              emitShield({
                visible: false,
                appName: '',
                windowTitle: '',
                intention: sessionMeta?.microIntention ?? '',
                graceSecondsRemaining: 10,
                violationCount: sessionMeta?.violationIncidents ?? 0,
              });
            }, 2600);
          }
        }
      }
      updateTick();
    }
  };

  try {
    void CapApp.addListener('appStateChange', ({ isActive }) => {
      handleAppVisibility(isActive);
    });
  } catch {
    // Fallback for plain browser
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      handleAppVisibility(!document.hidden);
    });
  }

  const getBootstrapState = (): BootstrapState => {
    applyDailyRuleUpkeep();
    applyDailyForestTick();
    return {
      profile: getProfile(),
      unlockedRooms: getUnlockedRooms(),
      inventory: getInventory(),
      placements: getPlacements(),
      focusTags: getFocusTags(),
      brainDumps: getBrainDumps(),
      blockedApps: getBlockedApps(),
      musicPresets: getMusicPresets(),
      soundscapePresets: getSoundscapePresets(),
      forestTrees: getForestTrees(),
      forestSupplies: getForestSupplies(),
      settings: getSettings(),
      activeFocus: { ...focusState },
      isPortable: false,
      dataDirectory: 'IndexedDB (On-Device Offline SQLite)',
      defaultMusicFolder: mobileFolderLabel,
    };
  };

  const api: FocusApi = {
    getBootstrapState: async () => getBootstrapState(),

    getAnalytics: async (rangeDays: 7 | 30): Promise<AnalyticsData> => {
      const profile = getProfile();
      const now = new Date();
      const todayStr = formatLocalDate(now);
      const startD = new Date(now);
      startD.setDate(startD.getDate() - (rangeDays - 1));
      const rangeStartStr = formatLocalDate(startD);
      const weekD = new Date(now);
      weekD.setDate(weekD.getDate() - 6);
      const weekStartStr = formatLocalDate(weekD);

      const sessions = queryAll<Record<string, SqlValue>>(
        'SELECT * FROM focus_sessions ORDER BY started_at DESC'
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

      const completed = sessions.filter((s) => s.status === 'COMPLETED');
      const todayFocusMinutes = completed
        .filter((s) => s.localDate === todayStr)
        .reduce((a, b) => a + b.actualMinutes, 0);
      const weekFocusMinutes = completed
        .filter((s) => s.localDate >= weekStartStr)
        .reduce((a, b) => a + b.actualMinutes, 0);
      const rangeCompleted = completed.filter(
        (s) => s.localDate >= rangeStartStr
      );
      const avgIntegrity =
        rangeCompleted.length > 0
          ? Math.round(
              rangeCompleted.reduce((a, b) => a + b.integrityScore, 0) /
                rangeCompleted.length
            )
          : 100;

      const dailyTotals: DailyFocusTotal[] = [];
      for (let i = rangeDays - 1; i >= 0; i--) {
        const d = new Date(now);
        d.setDate(d.getDate() - i);
        const ds = formatLocalDate(d);
        const dayItems = completed.filter((s) => s.localDate === ds);
        dailyTotals.push({
          date: ds,
          minutes: dayItems.reduce((a, b) => a + b.actualMinutes, 0),
          sessions: dayItems.length,
          averageIntegrity:
            dayItems.length > 0
              ? Math.round(
                  dayItems.reduce((a, b) => a + b.integrityScore, 0) /
                    dayItems.length
                )
              : 0,
        });
      }

      const tags = getFocusTags();
      const tagById = new Map(tags.map((t) => [t.id, t]));
      const tagBuckets = new Map<string, TagDistributionItem>();
      for (const s of rangeCompleted) {
        const key = s.tagId ?? '__untagged__';
        const tag = s.tagId ? tagById.get(s.tagId) : undefined;
        const cur = tagBuckets.get(key) ?? {
          tagId: s.tagId,
          tagName: tag?.name ?? 'Untagged',
          colorHex: tag?.colorHex ?? '#A3B18A',
          minutes: 0,
          sessions: 0,
        };
        cur.minutes += s.actualMinutes;
        cur.sessions += 1;
        tagBuckets.set(key, cur);
      }

      const peakHoursHeatmap: PeakHourIntegrityItem[] = Array.from(
        { length: 24 },
        (_, hour) => {
          const items = rangeCompleted.filter((s) => s.startHour === hour);
          return {
            hour,
            sessions: items.length,
            totalMinutes: items.reduce((a, b) => a + b.actualMinutes, 0),
            averageIntegrity:
              items.length > 0
                ? Math.round(
                    items.reduce((a, b) => a + b.integrityScore, 0) /
                      items.length
                  )
                : 0,
          };
        }
      );

      return {
        rangeDays,
        kpis: {
          todayFocusMinutes,
          weekFocusMinutes,
          allTimeFocusMinutes: profile.totalFocusMinutes,
          currentStreak: profile.currentStreak,
          longestStreak: profile.longestStreak,
          averageIntegrityScore: avgIntegrity,
          completedSessions: completed.length,
          totalSocksEarned: sessions.reduce((a, b) => a + b.socksEarned, 0),
          totalScarvesEarned: sessions.reduce((a, b) => a + b.scarvesEarned, 0),
        },
        dailyTotals,
        tagDistribution: Array.from(tagBuckets.values()).sort(
          (a, b) => b.minutes - a.minutes
        ),
        peakHoursHeatmap,
        sessionHistory: sessions.slice(0, 50),
      };
    },

    startSession: async (
      input: StartSessionInput
    ): Promise<ActionResult<FocusTickPayload>> => {
      stopTimerInterval();
      const now = new Date();
      const planned =
        input.mode === 'COUNTDOWN'
          ? Math.max(5, Math.min(120, Math.round(input.plannedMinutes || 25)))
          : FLOWTIME_CAP_MINUTES;
      sessionMeta = {
        sessionId: makeId('sess'),
        mode: input.mode,
        tagId: input.tagId ?? null,
        microIntention: (input.microIntention ?? '').trim(),
        plannedMinutes: planned,
        autoBreakMinutes: Math.max(0, Math.round(input.autoBreakMinutes ?? 0)),
        deepFocusEnabled: Boolean(input.deepFocusEnabled),
        startedAtMs: Date.now(),
        startedAtIso: now.toISOString(),
        localDate: formatLocalDate(now),
        startHour: now.getHours(),
        contextSwitches: 0,
        violationIncidents: 0,
        breakTotalSeconds: 0,
        breakStartedAtMs: 0,
      };
      focusState = {
        ...IDLE_FOCUS_TICK,
        sessionId: sessionMeta.sessionId,
        phase: 'FOCUSING',
        mode: sessionMeta.mode,
        remainingSeconds: planned * 60,
        totalSeconds: planned * 60,
        intention: sessionMeta.microIntention,
        tagId: sessionMeta.tagId,
        deepFocusEnabled: sessionMeta.deepFocusEnabled,
        canGraceCancel: true,
        canMindfulAbort:
          getProfile().lastMindfulAbortDate !== formatLocalDate(now),
      };
      emitTick();
      tickTimer = window.setInterval(updateTick, 1000);
      return { ok: true, data: { ...focusState } };
    },

    finishFlowtime: async () => {
      if (!sessionMeta || sessionMeta.mode !== 'FLOWTIME') {
        return { ok: false, error: 'No active Flowtime session.' };
      }
      completeSession();
      return { ok: true, data: { ...focusState } };
    },

    cancelSession: async (mode: CancelSessionMode) => {
      if (!sessionMeta || focusState.phase !== 'FOCUSING') {
        return { ok: false, error: 'No active session.' };
      }
      const elapsedSec = Math.floor((Date.now() - sessionMeta.startedAtMs) / 1000);
      const today = formatLocalDate();
      if (mode === 'GRACE') {
        if (elapsedSec > GRACE_ABORT_SECONDS) {
          return { ok: false, error: 'Grace window (30s) has expired.' };
        }
        stopTimerInterval();
        sessionMeta = null;
        focusState = { ...IDLE_FOCUS_TICK };
        emitTick();
        return { ok: true, data: { ...focusState } };
      }

      if (mode === 'MINDFUL_ABORT') {
        const profile = getProfile();
        if (profile.lastMindfulAbortDate === today) {
          return { ok: false, error: 'Mindful Abort already used today.' };
        }
        db.run(
          'UPDATE user_profile SET last_mindful_abort_date = ? WHERE id = 1',
          [today]
        );
      }

      const status = mode === 'MINDFUL_ABORT' ? 'MINDFUL_ABORT' : 'FAILED';
      db.run(
        `INSERT INTO focus_sessions (
          session_id, mode, tag_id, micro_intention, planned_minutes, actual_minutes,
          status, deep_focus_enabled, context_switches, violation_incidents,
          integrity_score, socks_earned, scarves_earned, started_at, ended_at,
          local_date, start_hour
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?)`,
        [
          sessionMeta.sessionId,
          sessionMeta.mode,
          sessionMeta.tagId,
          sessionMeta.microIntention || null,
          sessionMeta.plannedMinutes,
          Math.floor(elapsedSec / 60),
          status,
          sessionMeta.deepFocusEnabled ? 1 : 0,
          sessionMeta.contextSwitches,
          sessionMeta.violationIncidents,
          calcIntegrity(
            sessionMeta.contextSwitches,
            sessionMeta.violationIncidents
          ),
          sessionMeta.startedAtIso,
          new Date().toISOString(),
          sessionMeta.localDate,
          sessionMeta.startHour,
        ]
      );
      persist();
      stopTimerInterval();
      sessionMeta = null;
      focusState = {
        ...focusState,
        phase: status === 'FAILED' ? 'FAILED' : 'IDLE',
        socksPreview: 0,
        scarvesPreview: 0,
      };
      emitTick();
      return { ok: true, data: { ...focusState } };
    },

    skipBreak: async () => {
      stopTimerInterval();
      sessionMeta = null;
      focusState = { ...IDLE_FOCUS_TICK };
      emitTick();
      return { ok: true, data: { ...focusState } };
    },

    onFocusTick: (cb) => {
      tickListeners.add(cb);
      return () => tickListeners.delete(cb);
    },

    onShieldUpdate: (cb) => {
      shieldListeners.add(cb);
      return () => shieldListeners.delete(cb);
    },

    setAudioMuted: async (muted: boolean) => {
      isMuted = Boolean(muted);
      for (const cb of muteListeners) cb(isMuted);
      return isMuted;
    },

    onAudioMuteChanged: (cb) => {
      muteListeners.add(cb);
      return () => muteListeners.delete(cb);
    },

    unlockRoom: async (roomId: string, costSocks = 0) => {
      const profile = getProfile();
      const already = queryOne('SELECT 1 FROM unlocked_rooms WHERE room_id = ?', [
        roomId,
      ]);
      if (already) return { ok: true, data: getBootstrapState() };
      if (profile.socksBalance < costSocks) {
        return { ok: false, error: 'Not enough Socks.' };
      }
      db.run(
        'UPDATE user_profile SET socks_balance = socks_balance - ?, current_room_id = ? WHERE id = 1',
        [costSocks, roomId]
      );
      db.run('INSERT OR IGNORE INTO unlocked_rooms (room_id) VALUES (?)', [
        roomId,
      ]);
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    switchRoom: async (roomId: string) => {
      db.run('UPDATE user_profile SET current_room_id = ? WHERE id = 1', [
        roomId,
      ]);
      persist();
      return { ok: true, data: getProfile() };
    },

    buyItem: async (
      itemId: string,
      itemType: InventoryItemType = 'furniture',
      cost = 0,
      currency: CurrencyType = 'socks'
    ) => {
      const existing = queryOne(
        'SELECT 1 FROM user_inventory WHERE item_id = ?',
        [itemId]
      );
      if (existing) return { ok: true, data: getBootstrapState() };
      const profile = getProfile();
      if (currency === 'socks' && profile.socksBalance < cost) {
        return { ok: false, error: 'Not enough Socks.' };
      }
      if (currency === 'scarves' && profile.scarvesBalance < cost) {
        return { ok: false, error: 'Not enough Scarves.' };
      }
      if (currency === 'socks') {
        db.run(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [cost]
        );
      } else {
        db.run(
          'UPDATE user_profile SET scarves_balance = scarves_balance - ? WHERE id = 1',
          [cost]
        );
      }
      db.run(
        'INSERT OR IGNORE INTO user_inventory (item_id, item_type) VALUES (?, ?)',
        [itemId, itemType]
      );
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    equipFurniture: async (
      roomId: string,
      slotId: string,
      itemId: string | null
    ) => {
      if (itemId === null) {
        db.run(
          'DELETE FROM room_placements WHERE room_id = ? AND slot_id = ?',
          [roomId, slotId]
        );
      } else {
        db.run(
          'INSERT OR REPLACE INTO room_placements (room_id, slot_id, item_id) VALUES (?, ?, ?)',
          [roomId, slotId, itemId]
        );
        const countRow = queryOne<Record<string, SqlValue>>(
          'SELECT COUNT(*) AS cnt FROM room_placements WHERE room_id = ?',
          [roomId]
        );
        const roomRow = queryOne<Record<string, SqlValue>>(
          'SELECT completion_reward_claimed FROM unlocked_rooms WHERE room_id = ?',
          [roomId]
        );
        if (
          Number(countRow?.cnt ?? 0) >= 8 &&
          roomRow &&
          Number(roomRow.completion_reward_claimed) === 0
        ) {
          db.run(
            'UPDATE unlocked_rooms SET completion_reward_claimed = 1 WHERE room_id = ?',
            [roomId]
          );
          db.run(
            'UPDATE user_profile SET scarves_balance = scarves_balance + 5 WHERE id = 1'
          );
        }
      }
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    equipBeanStyle: async (patch: BeanStylePatch) => {
      const sets: string[] = [];
      const vals: SqlValue[] = [];
      if (patch.beanName !== undefined) {
        sets.push('bean_name = ?');
        vals.push(patch.beanName.trim().slice(0, 32) || 'Bean');
      }
      if (patch.equippedSkinId !== undefined) {
        sets.push('equipped_skin_id = ?');
        vals.push(patch.equippedSkinId);
      }
      if (patch.equippedHeadId !== undefined) {
        sets.push('equipped_head_id = ?');
        vals.push(patch.equippedHeadId);
      }
      if (patch.equippedFaceId !== undefined) {
        sets.push('equipped_face_id = ?');
        vals.push(patch.equippedFaceId);
      }
      if (patch.equippedBodyId !== undefined) {
        sets.push('equipped_body_id = ?');
        vals.push(patch.equippedBodyId);
      }
      if (sets.length > 0) {
        db.run(`UPDATE user_profile SET ${sets.join(', ')} WHERE id = 1`, vals);
        persist();
      }
      return { ok: true, data: getProfile() };
    },

    createFocusTag: async (name: string, colorHex: string) => {
      const trimmed = name.trim();
      if (!trimmed) return { ok: false, error: 'Tag name required.' };
      const id = makeId('tag');
      db.run('INSERT INTO focus_tags (id, name, color_hex) VALUES (?, ?, ?)', [
        id,
        trimmed,
        colorHex,
      ]);
      persist();
      return { ok: true, data: { id, name: trimmed, colorHex } };
    },

    deleteFocusTag: async (id: string) => {
      db.run('UPDATE focus_sessions SET tag_id = NULL WHERE tag_id = ?', [id]);
      db.run('DELETE FROM focus_tags WHERE id = ?', [id]);
      persist();
      return { ok: true };
    },

    listOpenApps: async () => [],

    saveBlockedApps: async (rules: BlockedAppRule[]) => {
      db.run('DELETE FROM blocked_apps');
      for (const r of rules) {
        if (!r.processName.trim()) continue;
        db.run(
          `INSERT INTO blocked_apps (
             process_name, display_name, match_window_title_regex, is_enabled,
             is_default, default_regex, disabled_default_tokens_json,
             optional_tokens_json, free_until_date, last_upkeep_date
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            r.processName.trim(),
            r.displayName.trim() || r.processName.trim(),
            r.matchWindowTitleRegex?.trim() || null,
            r.isEnabled ? 1 : 0,
            r.isDefault ? 1 : 0,
            r.defaultRegex?.trim() || null,
            JSON.stringify(r.disabledDefaultTokens ?? []),
            JSON.stringify(
              r.optionalTokens ??
                (r.isDefault ? [] : splitRegexTokens(r.matchWindowTitleRegex))
            ),
            r.freeUntilDate ?? null,
            r.lastUpkeepDate ?? null,
          ]
        );
      }
      persist();
      return { ok: true, data: getBlockedApps() };
    },

    addOrMergeBlockedApp: async (
      input: AddBlockedAppInput
    ): Promise<ActionResult<BlockedAppMutationResult>> => {
      const proc = input.processName.trim();
      if (!proc) return { ok: false, error: 'Process name is required.' };
      const incomingTokens = splitRegexTokens(input.matchWindowTitleRegex);
      const existing = getBlockedApps().find(
        (r) => r.processName.toLowerCase() === proc.toLowerCase()
      );
      if (existing) {
        if (incomingTokens.length === 0) {
          return {
            ok: true,
            data: {
              rules: getBlockedApps(),
              profile: getProfile(),
              message: 'Existing app rule kept intact',
              socksCharged: 0,
            },
          };
        }
        const defaultSet = new Set(
          splitRegexTokens(existing.defaultRegex).map((t) => t.toLowerCase())
        );
        const disabledDefaults = [...(existing.disabledDefaultTokens ?? [])];
        const optionalTokens = [...(existing.optionalTokens ?? [])];
        const optSet = new Set(optionalTokens.map((t) => t.toLowerCase()));
        for (const tok of incomingTokens) {
          const lower = tok.toLowerCase();
          if (defaultSet.has(lower)) {
            const idx = disabledDefaults.findIndex(
              (d) => d.toLowerCase() === lower
            );
            if (idx !== -1) disabledDefaults.splice(idx, 1);
          } else if (!optSet.has(lower)) {
            optionalTokens.push(tok);
            optSet.add(lower);
          }
        }
        const rebuilt = rebuildRuleRegex({
          defaultRegex: existing.defaultRegex ?? null,
          disabledDefaultTokens: disabledDefaults,
          optionalTokens,
        });
        const clearUpkeep = disabledDefaults.length === 0;
        db.run(
          `UPDATE blocked_apps
           SET is_enabled = 1, disabled_default_tokens_json = ?, optional_tokens_json = ?,
               match_window_title_regex = ?, free_until_date = ?, last_upkeep_date = ?
           WHERE process_name = ?`,
          [
            JSON.stringify(disabledDefaults),
            JSON.stringify(optionalTokens),
            rebuilt,
            clearUpkeep ? null : (existing.freeUntilDate ?? null),
            clearUpkeep ? null : (existing.lastUpkeepDate ?? null),
            existing.processName,
          ]
        );
        persist();
        return {
          ok: true,
          data: {
            rules: getBlockedApps(),
            profile: getProfile(),
            message: 'Appended new keyword(s) to existing rule',
            socksCharged: 0,
          },
        };
      }
      const displayName = input.displayName?.trim() || proc;
      db.run(
        `INSERT INTO blocked_apps (
           process_name, display_name, match_window_title_regex, is_enabled,
           is_default, default_regex, disabled_default_tokens_json,
           optional_tokens_json, free_until_date, last_upkeep_date
         ) VALUES (?, ?, ?, 1, 0, NULL, '[]', ?, NULL, NULL)`,
        [
          proc,
          displayName,
          incomingTokens.length > 0 ? incomingTokens.join('|') : null,
          JSON.stringify(incomingTokens),
        ]
      );
      persist();
      return {
        ok: true,
        data: {
          rules: getBlockedApps(),
          profile: getProfile(),
          message: `Added blocking rule for ${displayName}`,
          socksCharged: 0,
        },
      };
    },

    mutateBlockedRule: async (
      input: RuleMutationInput
    ): Promise<ActionResult<BlockedAppMutationResult>> => {
      const rule = getBlockedApps().find(
        (r) => r.processName.toLowerCase() === input.processName.trim().toLowerCase()
      );
      if (!rule) return { ok: false, error: 'Blocking rule not found.' };
      const today = formatLocalDate();

      if (input.action === 'enable_rule') {
        const hasDisabled = (rule.disabledDefaultTokens ?? []).length > 0;
        if (rule.defaultRegex && !rule.matchWindowTitleRegex) {
          const rebuilt = rebuildRuleRegex({
            defaultRegex: rule.defaultRegex,
            disabledDefaultTokens: [],
            optionalTokens: rule.optionalTokens ?? [],
          });
          db.run(
            `UPDATE blocked_apps
             SET is_enabled = 1, disabled_default_tokens_json = '[]',
                 match_window_title_regex = ?, free_until_date = NULL, last_upkeep_date = NULL
             WHERE process_name = ?`,
            [rebuilt, rule.processName]
          );
        } else {
          db.run(
            'UPDATE blocked_apps SET is_enabled = 1, free_until_date = ?, last_upkeep_date = ? WHERE process_name = ?',
            [
              hasDisabled ? (rule.freeUntilDate ?? null) : null,
              hasDisabled ? (rule.lastUpkeepDate ?? null) : null,
              rule.processName,
            ]
          );
        }
        persist();
        return {
          ok: true,
          data: {
            rules: getBlockedApps(),
            profile: getProfile(),
            message: `Enabled ${rule.displayName}.`,
            socksCharged: 0,
          },
        };
      }

      if (input.action === 'restore_default') {
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex ?? null,
          disabledDefaultTokens: [],
          optionalTokens: rule.optionalTokens ?? [],
        });
        db.run(
          `UPDATE blocked_apps
           SET is_enabled = 1, disabled_default_tokens_json = '[]',
               match_window_title_regex = ?, free_until_date = NULL, last_upkeep_date = NULL
           WHERE process_name = ?`,
          [rebuilt, rule.processName]
        );
        persist();
        return {
          ok: true,
          data: {
            rules: getBlockedApps(),
            profile: getProfile(),
            message: `Restored default protection for ${rule.displayName}.`,
            socksCharged: 0,
          },
        };
      }

      if (getProfile().socksBalance < RULE_MUTATION_COST_SOCKS) {
        return {
          ok: false,
          error: 'Need 2,000 Socks to remove or disable a blocking rule.',
        };
      }

      if (input.action === 'remove_token') {
        const tok = (input.token ?? '').trim();
        if (!tok) return { ok: false, error: 'Keyword token is required.' };
        const lower = tok.toLowerCase();
        const opt = [...(rule.optionalTokens ?? [])];
        const optIdx = opt.findIndex((t) => t.toLowerCase() === lower);
        if (optIdx !== -1) {
          opt.splice(optIdx, 1);
          const rebuilt = rebuildRuleRegex({
            defaultRegex: rule.defaultRegex ?? null,
            disabledDefaultTokens: rule.disabledDefaultTokens ?? [],
            optionalTokens: opt,
          });
          db.run(
            'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
            [RULE_MUTATION_COST_SOCKS]
          );
          if (rebuilt === null && !rule.isDefault) {
            db.run('DELETE FROM blocked_apps WHERE process_name = ?', [
              rule.processName,
            ]);
          } else {
            const nextEnabled = rebuilt === null ? 0 : rule.isEnabled ? 1 : 0;
            db.run(
              'UPDATE blocked_apps SET is_enabled = ?, optional_tokens_json = ?, match_window_title_regex = ? WHERE process_name = ?',
              [nextEnabled, JSON.stringify(opt), rebuilt, rule.processName]
            );
          }
          persist();
          return {
            ok: true,
            data: {
              rules: getBlockedApps(),
              profile: getProfile(),
              message: `Removed optional keyword "${tok}" (-2,000 Socks).`,
              socksCharged: RULE_MUTATION_COST_SOCKS,
            },
          };
        }
        const canonical = splitRegexTokens(rule.defaultRegex).find(
          (t) => t.toLowerCase() === lower
        );
        const disabled = [...(rule.disabledDefaultTokens ?? [])];
        if (
          !canonical ||
          disabled.some((t) => t.toLowerCase() === lower)
        ) {
          return { ok: false, error: `Keyword "${tok}" not found.` };
        }
        disabled.push(canonical);
        const rebuilt = rebuildRuleRegex({
          defaultRegex: rule.defaultRegex ?? null,
          disabledDefaultTokens: disabled,
          optionalTokens: opt,
        });
        const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
        const nextEnabled = rebuilt === null ? 0 : rule.isEnabled ? 1 : 0;
        db.run(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [RULE_MUTATION_COST_SOCKS]
        );
        db.run(
          `UPDATE blocked_apps
           SET is_enabled = ?, disabled_default_tokens_json = ?, match_window_title_regex = ?,
               free_until_date = ?, last_upkeep_date = ?
           WHERE process_name = ?`,
          [
            nextEnabled,
            JSON.stringify(disabled),
            rebuilt,
            freeUntil,
            today,
            rule.processName,
          ]
        );
        persist();
        return {
          ok: true,
          data: {
            rules: getBlockedApps(),
            profile: getProfile(),
            message: `Removed default keyword "${canonical}" (-2,000 Socks).`,
            socksCharged: RULE_MUTATION_COST_SOCKS,
          },
        };
      }

      if (input.action === 'delete_rule') {
        db.run(
          'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
          [RULE_MUTATION_COST_SOCKS]
        );
        if (!rule.isDefault) {
          db.run('DELETE FROM blocked_apps WHERE process_name = ?', [
            rule.processName,
          ]);
        } else {
          const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
          db.run(
            'UPDATE blocked_apps SET is_enabled = 0, free_until_date = ?, last_upkeep_date = ? WHERE process_name = ?',
            [freeUntil, today, rule.processName]
          );
        }
        persist();
        return {
          ok: true,
          data: {
            rules: getBlockedApps(),
            profile: getProfile(),
            message: rule.isDefault
              ? `Disabled default rule "${rule.displayName}" (-2,000 Socks).`
              : `Deleted "${rule.displayName}" (-2,000 Socks).`,
            socksCharged: RULE_MUTATION_COST_SOCKS,
          },
        };
      }

      // disable_rule
      if (!rule.isEnabled) {
        return { ok: false, error: 'Rule is already disabled.' };
      }
      db.run(
        'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
        [RULE_MUTATION_COST_SOCKS]
      );
      if (rule.isDefault) {
        const freeUntil = addDaysToDateStr(today, DEFAULT_RULE_FREE_DAYS);
        db.run(
          'UPDATE blocked_apps SET is_enabled = 0, free_until_date = ?, last_upkeep_date = ? WHERE process_name = ?',
          [freeUntil, today, rule.processName]
        );
      } else {
        db.run('UPDATE blocked_apps SET is_enabled = 0 WHERE process_name = ?', [
          rule.processName,
        ]);
      }
      persist();
      return {
        ok: true,
        data: {
          rules: getBlockedApps(),
          profile: getProfile(),
          message: `Disabled "${rule.displayName}" (-2,000 Socks).`,
          socksCharged: RULE_MUTATION_COST_SOCKS,
        },
      };
    },

    saveBrainDump: async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed) return { ok: false, error: 'Empty note.' };
      const id = makeId('dump');
      db.run(
        'INSERT INTO brain_dumps (id, content, is_resolved) VALUES (?, ?, 0)',
        [id, trimmed]
      );
      persist();
      const row = getBrainDumps().find((d) => d.id === id)!;
      return { ok: true, data: row };
    },

    toggleBrainDump: async (id: string) => {
      db.run(
        'UPDATE brain_dumps SET is_resolved = CASE WHEN is_resolved = 1 THEN 0 ELSE 1 END WHERE id = ?',
        [id]
      );
      persist();
      const row = getBrainDumps().find((d) => d.id === id);
      return row ? { ok: true, data: row } : { ok: false, error: 'Not found' };
    },

    deleteBrainDump: async (id: string) => {
      db.run('DELETE FROM brain_dumps WHERE id = ?', [id]);
      persist();
      return { ok: true };
    },

    selectLocalMusicFolder: async (): Promise<SelectMusicFolderResult> => {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = '.mp3,.ogg,.wav,.m4a,audio/*';
        input.onchange = () => {
          const files = Array.from(input.files ?? []);
          if (files.length === 0) {
            resolve({ canceled: true, folderPath: null, tracks: mobileTracks });
            return;
          }
          for (const prev of mobileTracks) {
            if (prev.mediaUrl.startsWith('blob:')) {
              URL.revokeObjectURL(prev.mediaUrl);
            }
          }
          mobileTracks = files.map((file, idx) => {
            const rawExt = (
              file.name.match(/\.[^.]+$/)?.[0] ?? '.mp3'
            ).toLowerCase();
            const extension: LocalAudioTrack['extension'] =
              rawExt === '.ogg' || rawExt === '.wav' || rawExt === '.m4a'
                ? rawExt
                : '.mp3';
            return {
              id: `mob_${idx}_${file.name}`,
              title: file.name.replace(/\.[^.]+$/, ''),
              fileName: file.name,
              filePath: file.name,
              mediaUrl: URL.createObjectURL(file),
              extension,
              sizeBytes: file.size,
            };
          });
          mobileFolderLabel = `Device Audio (${mobileTracks.length} files)`;
          resolve({
            canceled: false,
            folderPath: mobileFolderLabel,
            tracks: mobileTracks,
          });
        };
        input.click();
      });
    },

    listLocalMusicTracks: async () => mobileTracks,
    getMusicFolderPath: async () => mobileFolderLabel,

    saveMusicPreset: async (preset: SaveMusicPresetInput) => {
      const id = preset.id ?? makeId('preset');
      db.run(
        'INSERT OR REPLACE INTO custom_music_presets (id, title, source_type, source_uri) VALUES (?, ?, ?, ?)',
        [id, preset.title, preset.sourceType, preset.sourceUri]
      );
      persist();
      const saved = getMusicPresets().find((p) => p.id === id)!;
      return { ok: true, data: saved };
    },

    deleteMusicPreset: async (id: string) => {
      db.run('DELETE FROM custom_music_presets WHERE id = ?', [id]);
      persist();
      return { ok: true };
    },

    saveSoundscapePreset: async (preset: SaveSoundscapePresetInput) => {
      const id = preset.id ?? makeId('scape');
      db.run(
        'INSERT OR REPLACE INTO soundscape_presets (id, name, mixer_json) VALUES (?, ?, ?)',
        [id, preset.name, JSON.stringify(preset.mixer)]
      );
      persist();
      return { ok: true, data: { id, name: preset.name, mixer: preset.mixer } };
    },

    deleteSoundscapePreset: async (id: string) => {
      db.run('DELETE FROM soundscape_presets WHERE id = ?', [id]);
      persist();
      return { ok: true };
    },

    plantForestTree: async (
      plotId: string,
      speciesId: TreeSpeciesId,
      costSocks: number
    ) => {
      const cleanPlot = plotId.trim();
      if (!cleanPlot) return { ok: false, error: 'Plot ID is required.' };
      const existing = queryOne('SELECT 1 FROM forest_trees WHERE plot_id = ?', [
        cleanPlot,
      ]);
      if (existing) {
        return { ok: false, error: 'This plot already has a planted tree.' };
      }
      const safeCost = Math.max(0, Math.floor(costSocks));
      if (getProfile().socksBalance < safeCost) {
        return { ok: false, error: 'Insufficient Socks balance.' };
      }
      db.run(
        'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
        [safeCost]
      );
      db.run(
        `INSERT INTO forest_trees (plot_id, species_id, growth_xp, hydration, fertilized, last_cared_date)
         VALUES (?, ?, 0, 85, 0, ?)`,
        [cleanPlot, speciesId, formatLocalDate()]
      );
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    buyForestSupply: async (
      supplyType: ForestSupplyType,
      quantity: number,
      costSocks: number
    ) => {
      const qty = Math.max(1, Math.floor(quantity));
      const safeCost = Math.max(0, Math.floor(costSocks));
      if (getProfile().socksBalance < safeCost) {
        return { ok: false, error: 'Insufficient Socks balance.' };
      }
      const col = supplyType === 'fertilizer' ? 'fertilizer_bags' : 'water_drops';
      db.run(
        'UPDATE user_profile SET socks_balance = socks_balance - ? WHERE id = 1',
        [safeCost]
      );
      db.run(`UPDATE forest_supplies SET ${col} = ${col} + ? WHERE id = 1`, [qty]);
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    careForForestTree: async (plotId: string, action: ForestCareAction) => {
      const cleanPlot = plotId.trim();
      const existing = queryOne<Record<string, SqlValue>>(
        'SELECT * FROM forest_trees WHERE plot_id = ?',
        [cleanPlot]
      );
      if (!existing) {
        return { ok: false, error: 'No tree is planted in this plot.' };
      }
      const supplies = getForestSupplies();
      const today = formatLocalDate();
      if (action === 'water') {
        if (supplies.waterDrops < 1) {
          return { ok: false, error: 'Out of Water Drops.' };
        }
        const nextHydration = Math.min(100, Number(existing.hydration ?? 85) + 25);
        const nextXp = Number(existing.growth_xp ?? 0) + 20;
        db.run(
          'UPDATE forest_supplies SET water_drops = water_drops - 1 WHERE id = 1'
        );
        db.run(
          'UPDATE forest_trees SET hydration = ?, growth_xp = ?, last_cared_date = ? WHERE plot_id = ?',
          [nextHydration, nextXp, today, cleanPlot]
        );
      } else {
        if (supplies.fertilizerBags < 1) {
          return { ok: false, error: 'Out of Fertilizer Bags.' };
        }
        const nextXp = Number(existing.growth_xp ?? 0) + 45;
        db.run(
          'UPDATE forest_supplies SET fertilizer_bags = fertilizer_bags - 1 WHERE id = 1'
        );
        db.run(
          'UPDATE forest_trees SET fertilized = 1, growth_xp = ?, last_cared_date = ? WHERE plot_id = ?',
          [nextXp, today, cleanPlot]
        );
      }
      persist();
      return { ok: true, data: getBootstrapState() };
    },

    getSystemTheme: async (): Promise<SystemThemeState> => ({
      isDark:
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-color-scheme: dark)').matches
          : false,
      localHour: new Date().getHours(),
    }),

    onSystemThemeChanged: (cb: (state: SystemThemeState) => void) => {
      if (
        typeof window === 'undefined' ||
        typeof window.matchMedia !== 'function'
      ) {
        return () => {};
      }
      const mql = window.matchMedia('(prefers-color-scheme: dark)');
      const handler = (e: MediaQueryListEvent) => {
        cb({ isDark: e.matches, localHour: new Date().getHours() });
      };
      mql.addEventListener('change', handler);
      return () => mql.removeEventListener('change', handler);
    },

    onLanguageChanged: (cb: (language: AppLanguage) => void) => {
      languageListeners.add(cb);
      return () => languageListeners.delete(cb);
    },

    updateSetting: async (key: string, value: unknown) => {
      setSetting(key, value);
      if (key === 'language' && (value === 'en' || value === 'vi')) {
        for (const cb of languageListeners) cb(value);
      }
      return { ok: true };
    },

    updateSettings: async (patch: Partial<AppSettings>) => {
      for (const [k, v] of Object.entries(patch)) {
        if (v !== undefined) setSetting(k, v);
      }
      const updated = getSettings();
      if (patch.language === 'en' || patch.language === 'vi') {
        for (const cb of languageListeners) cb(updated.language);
      }
      return updated;
    },

    updateUserCustomParams: async (patch: CustomUserParamsPatch) => {
      const touchesEconomy =
        patch.socksBalance !== undefined ||
        patch.scarvesBalance !== undefined ||
        patch.currentStreak !== undefined;
      if (touchesEconomy && (patch.adminPin ?? '').trim() !== ADMIN_PIN) {
        throw new Error('Admin PIN required to modify Socks, Scarves, or Streak.');
      }
      const sets: string[] = [];
      const vals: SqlValue[] = [];
      if (patch.beanName !== undefined && patch.beanName.trim()) {
        sets.push('bean_name = ?');
        vals.push(patch.beanName.trim().slice(0, 32));
      }
      if (patch.socksBalance !== undefined && Number.isFinite(patch.socksBalance)) {
        sets.push('socks_balance = ?');
        vals.push(Math.max(0, Math.floor(patch.socksBalance)));
      }
      if (patch.scarvesBalance !== undefined && Number.isFinite(patch.scarvesBalance)) {
        sets.push('scarves_balance = ?');
        vals.push(Math.max(0, Math.floor(patch.scarvesBalance)));
      }
      if (patch.currentStreak !== undefined && Number.isFinite(patch.currentStreak)) {
        const s = Math.max(0, Math.floor(patch.currentStreak));
        sets.push('current_streak = ?');
        vals.push(s);
        sets.push('longest_streak = MAX(longest_streak, ?)');
        vals.push(s);
      }
      if (sets.length > 0) {
        db.run(`UPDATE user_profile SET ${sets.join(', ')} WHERE id = 1`, vals);
        persist();
      }
      return getProfile();
    },

    verifyAdminPin: async (pin: string) => pin.trim() === ADMIN_PIN,
    getSystemAccessStatus: async () => ({ isAdmin: true, isPackaged: true }),
    requestSystemAccess: async () => ({ ok: true, data: { relaunching: false } }),
    toggleMiniMode: async () => ({ ok: false, error: 'Mini widget is desktop-only.' }),
    windowControl: async () => {},

    exportBackup: async (): Promise<BackupResult> => {
      const payload = {
        app: 'Cozy Focus',
        version: 1,
        exportedAt: new Date().toISOString(),
        profile: getProfile(),
        unlockedRooms: getUnlockedRooms(),
        inventory: getInventory(),
        placements: getPlacements(),
        focusTags: getFocusTags(),
        brainDumps: getBrainDumps(),
        blockedApps: getBlockedApps(),
        musicPresets: getMusicPresets(),
        soundscapePresets: getSoundscapePresets(),
        settings: getSettings(),
        sessions: queryAll('SELECT * FROM focus_sessions'),
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `cozy-focus-backup-${formatLocalDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      return { ok: true, filePath: a.download };
    },

    importBackup: async (): Promise<BackupResult> => {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.json,application/json';
        input.onchange = async () => {
          const file = input.files?.[0];
          if (!file) {
            resolve({ ok: false, canceled: true });
            return;
          }
          try {
            const parsed = JSON.parse(await file.text()) as {
              profile?: Profile;
              settings?: AppSettings;
            };
            if (parsed.profile) {
              db.run(
                'UPDATE user_profile SET bean_name = ?, socks_balance = ?, scarves_balance = ?, current_room_id = ? WHERE id = 1',
                [
                  parsed.profile.beanName ?? 'Bean',
                  Number(parsed.profile.socksBalance ?? 5000),
                  Number(parsed.profile.scarvesBalance ?? 0),
                  parsed.profile.currentRoomId ?? 'office',
                ]
              );
            }
            if (parsed.settings) {
              for (const [k, v] of Object.entries(parsed.settings)) {
                setSetting(k, v);
              }
            }
            persist();
            resolve({ ok: true, filePath: file.name, bootstrap: getBootstrapState() });
          } catch (err) {
            resolve({
              ok: false,
              error: err instanceof Error ? err.message : 'Invalid backup JSON.',
            });
          }
        };
        input.click();
      });
    },
  };

  return api;
}
