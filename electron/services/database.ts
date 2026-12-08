import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import initSqlJs, { type Database as SqlJsDatabase, type SqlValue } from 'sql.js';
import {
  DEFAULT_SOUND_MIXER_STATE,
  IDLE_FOCUS_TICK,
  type AnalyticsData,
  type AppSettings,
  type BeanStylePatch,
  type BlockedAppRule,
  type BootstrapState,
  type BrainDump,
  type CurrencyType,
  type CustomUserParamsPatch,
  type DailyFocusTotal,
  type FocusSession,
  type FocusTag,
  type FocusTickPayload,
  type InventoryItem,
  type InventoryItemType,
  type MusicPreset,
  type PeakHourIntegrityItem,
  type Placement,
  type Profile,
  type Room,
  type SaveMusicPresetInput,
  type SaveSoundscapePresetInput,
  type SoundMixerState,
  type SoundscapePreset,
  type TagDistributionItem,
} from '../../src/core/types';

export interface DataPathInfo {
  isPortable: boolean;
  dataDir: string;
  dbPath: string;
  defaultMusicDir: string;
}

const DEFAULT_ROOM_COSTS: Record<string, number> = {
  office: 0,
  living_room: 600,
  garden: 1500,
  cafe_corner: 3000,
};

const DEFAULT_APP_SETTINGS: AppSettings = {
  localMusicFolder: null,
  deepFocusDefault: false,
  strictBlockingMode: true,
  autoBreakMinutes: 5,
  defaultFocusMinutes: 25,
  defaultBreakMinutes: 5,
  flowtimeBreakRatio: 5,
  circadianOverride: 'auto',
  lofiBpm: 70,
  autoPlayLofiOnFocus: true,
  minimizeToTray: true,
  ecoIdleEnabled: true,
  systemPermissionAsked: false,
};

const ADMIN_PIN = '4117';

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
  is_enabled INTEGER NOT NULL DEFAULT 1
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
`;

const SEED_SQL = `
INSERT OR IGNORE INTO user_profile (id, bean_name, socks_balance, scarves_balance, current_room_id, equipped_skin_id)
VALUES (1, 'Bean', 5000, 0, 'office', 'skin_pinto');

INSERT OR IGNORE INTO unlocked_rooms (room_id, completion_reward_claimed)
VALUES ('office', 0);

INSERT OR IGNORE INTO user_inventory (item_id, item_type)
VALUES ('skin_pinto', 'skin');

INSERT OR IGNORE INTO focus_tags (id, name, color_hex) VALUES
  ('tag_coding', 'Coding', '#5E8C61'),
  ('tag_study', 'Study', '#5C7AEA'),
  ('tag_writing', 'Writing', '#E07A5F'),
  ('tag_reading', 'Reading', '#D49A6A'),
  ('tag_design', 'Design', '#9B72AA');

INSERT OR IGNORE INTO blocked_apps (process_name, display_name, match_window_title_regex, is_enabled) VALUES
  ('chrome.exe', 'Chrome Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 0),
  ('msedge.exe', 'Edge Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 0),
  ('LeagueClient.exe', 'League of Legends', NULL, 0);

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
    this.db.run(SEED_SQL);
    this.save();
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
  // Blocked Apps
  // --------------------------------------------------------------------------

  public getBlockedApps(): BlockedAppRule[] {
    return this.queryAll<Record<string, SqlValue>>(
      'SELECT process_name, display_name, match_window_title_regex, is_enabled FROM blocked_apps ORDER BY display_name ASC'
    ).map((r) => ({
      processName: String(r.process_name),
      displayName: String(r.display_name),
      matchWindowTitleRegex: r.match_window_title_regex
        ? String(r.match_window_title_regex)
        : null,
      isEnabled: Number(r.is_enabled) === 1,
    }));
  }

  public saveBlockedApps(rules: BlockedAppRule[]): BlockedAppRule[] {
    const db = this.getDb();
    db.run('BEGIN TRANSACTION');
    try {
      db.run('DELETE FROM blocked_apps');
      for (const rule of rules) {
        const proc = rule.processName.trim();
        if (!proc) continue;
        db.run(
          `INSERT OR REPLACE INTO blocked_apps (process_name, display_name, match_window_title_regex, is_enabled)
           VALUES (?, ?, ?, ?)`,
          [
            proc,
            rule.displayName.trim() || proc,
            rule.matchWindowTitleRegex?.trim() || null,
            rule.isEnabled ? 1 : 0,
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
