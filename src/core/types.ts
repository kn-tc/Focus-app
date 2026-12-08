// ============================================================================
// Cozy Focus — Complete Shared TypeScript Types (Phases 1–5)
// ============================================================================

export type InventoryItemType = 'furniture' | 'skin' | 'accessory';
export type CurrencyType = 'socks' | 'scarves';
export type AccessorySlot = 'head' | 'face' | 'body';
export type BeanState = 'IDLE' | 'KNITTING' | 'SAD' | 'HAPPY' | 'SLEEP';

export type FocusMode = 'COUNTDOWN' | 'FLOWTIME';
export type FocusPhase = 'IDLE' | 'FOCUSING' | 'BREAK' | 'COMPLETED' | 'FAILED';
export type FocusSessionStatus = 'COMPLETED' | 'FAILED' | 'MINDFUL_ABORT';
export type CancelSessionMode = 'GRACE' | 'GIVE_UP' | 'MINDFUL_ABORT';

export type AppLanguage = 'en' | 'vi';

export type MusicSourceType = 'NONE' | 'GENERATIVE_LOFI' | 'LOCAL_FOLDER';
export type CircadianOverride =
  | 'auto'
  | 'dawn'
  | 'morning'
  | 'afternoon'
  | 'golden'
  | 'night';

export type WeatherEffect =
  | 'auto'
  | 'clear'
  | 'rain'
  | 'snow'
  | 'sakura'
  | 'fireflies';

export type VfxQuality = 'minimal' | 'standard' | 'high';

export type TreeSpeciesId =
  | 'pine'
  | 'sakura'
  | 'ginkgo'
  | 'willow'
  | 'oak'
  | 'bamboo';

export type TreeGrowthStage = 0 | 1 | 2 | 3 | 4;
export type ForestSupplyType = 'water' | 'fertilizer';
export type ForestCareAction = 'water' | 'fertilize';

export interface PlantedTree {
  plotId: string;
  speciesId: TreeSpeciesId;
  growthXp: number;
  stage: TreeGrowthStage;
  hydration: number;
  fertilized: boolean;
  lastCaredDate: string;
  plantedAt: string;
}

export interface ForestSupplies {
  waterDrops: number;
  fertilizerBags: number;
}

export interface SystemThemeState {
  isDark: boolean;
  localHour: number;
}

export type NoiseColor =
  | 'white'
  | 'pink'
  | 'brown'
  | 'green'
  | 'black'
  | 'grey'
  | 'blue'
  | 'violet';

export type AmbientLayer = 'rain' | 'fireplace' | 'ocean' | 'cafe' | 'train';
export type BinauralMode = 'off' | 'beta14' | 'gamma40';

export type WindowControlAction = 'minimize' | 'maximize' | 'close' | 'hideToTray';

// ----------------------------------------------------------------------------
// Core Domain Models (Persisted in SQLite)
// ----------------------------------------------------------------------------

export interface Profile {
  id: number;
  beanName: string;
  socksBalance: number;
  scarvesBalance: number;
  currentRoomId: string;
  equippedSkinId: string;
  equippedHeadId: string | null;
  equippedFaceId: string | null;
  equippedBodyId: string | null;
  currentStreak: number;
  longestStreak: number;
  lastFocusDate: string | null;
  lastMindfulAbortDate: string | null;
  totalFocusMinutes: number;
}

export interface Room {
  roomId: string;
  unlockedAt: string;
  completionRewardClaimed: boolean;
}

export interface InventoryItem {
  itemId: string;
  itemType: InventoryItemType;
  purchasedAt: string;
}

export interface Placement {
  roomId: string;
  slotId: string;
  itemId: string;
}

export interface FocusTag {
  id: string;
  name: string;
  colorHex: string;
}

export interface FocusSession {
  sessionId: string;
  mode: FocusMode;
  tagId: string | null;
  microIntention: string | null;
  plannedMinutes: number;
  actualMinutes: number;
  status: FocusSessionStatus;
  deepFocusEnabled: boolean;
  contextSwitches: number;
  violationIncidents: number;
  integrityScore: number;
  socksEarned: number;
  scarvesEarned: number;
  startedAt: string;
  endedAt: string;
  localDate: string;
  startHour: number;
}

export interface BrainDump {
  id: string;
  content: string;
  isResolved: boolean;
  createdAt: string;
}

export interface BlockedAppRule {
  processName: string;
  displayName: string;
  matchWindowTitleRegex: string | null;
  isEnabled: boolean;
  isDefault?: boolean;
  defaultRegex?: string | null;
  disabledDefaultTokens?: string[];
  optionalTokens?: string[];
  freeUntilDate?: string | null;
  lastUpkeepDate?: string | null;
}

export interface AddBlockedAppInput {
  processName: string;
  displayName?: string;
  matchWindowTitleRegex?: string | null;
}

export type RuleMutationAction =
  | 'enable_rule'
  | 'disable_rule'
  | 'delete_rule'
  | 'remove_token'
  | 'restore_default';

export interface RuleMutationInput {
  processName: string;
  token?: string;
  action: RuleMutationAction;
}

export interface BlockedAppMutationResult {
  rules: BlockedAppRule[];
  profile?: Profile;
  message?: string;
  socksCharged?: number;
}

export interface MusicPreset {
  id: string;
  title: string;
  sourceType: MusicSourceType;
  sourceUri: string;
  createdAt: string;
}

export interface SaveMusicPresetInput {
  id?: string;
  title: string;
  sourceType: MusicSourceType;
  sourceUri: string;
}

// ----------------------------------------------------------------------------
// Audio, Sound Mixer & Local Tracks
// ----------------------------------------------------------------------------

export interface SoundMixerState {
  masterVolume: number;
  muted: boolean;
  noise: Record<NoiseColor, number>;
  ambient: Record<AmbientLayer, number>;
  binauralMode: BinauralMode;
  binauralVolume: number;
  knittingSfxEnabled: boolean;
  chimeSfxEnabled: boolean;
  sfxVolume: number;
  musicSource: MusicSourceType;
  activeMusicPresetId: string | null;
  musicVolume: number;
  musicPlaying: boolean;
  localShuffle: boolean;
  localTrackIndex: number;
}

export const DEFAULT_SOUND_MIXER_STATE: SoundMixerState = {
  masterVolume: 0.8,
  muted: false,
  noise: {
    white: 0,
    pink: 0,
    brown: 0,
    green: 0,
    black: 0,
    grey: 0,
    blue: 0,
    violet: 0,
  },
  ambient: {
    rain: 0,
    fireplace: 0,
    ocean: 0,
    cafe: 0,
    train: 0,
  },
  binauralMode: 'off',
  binauralVolume: 0.25,
  knittingSfxEnabled: true,
  chimeSfxEnabled: true,
  sfxVolume: 0.65,
  musicSource: 'GENERATIVE_LOFI',
  activeMusicPresetId: 'preset_offline_gen',
  musicVolume: 0.45,
  musicPlaying: true,
  localShuffle: false,
  localTrackIndex: 0,
};

export interface SoundscapePreset {
  id: string;
  name: string;
  mixer: SoundMixerState;
}

export interface SaveSoundscapePresetInput {
  id?: string;
  name: string;
  mixer: SoundMixerState;
}

export interface LocalAudioTrack {
  id: string;
  fileName: string;
  title: string;
  extension: '.mp3' | '.ogg' | '.wav' | '.m4a';
  filePath: string;
  mediaUrl: string;
  sizeBytes: number;
}

// ----------------------------------------------------------------------------
// Focus Timer, Shield & Telemetry Payloads
// ----------------------------------------------------------------------------

export interface StartSessionInput {
  mode: FocusMode;
  plannedMinutes: number;
  tagId: string | null;
  microIntention?: string;
  deepFocusEnabled: boolean;
  autoBreakMinutes?: number;
  brainDumpText?: string;
}

export interface FocusTickPayload {
  sessionId: string | null;
  phase: FocusPhase;
  mode: FocusMode;
  elapsedSeconds: number;
  remainingSeconds: number;
  totalSeconds: number;
  progress: number;
  intention: string;
  tagId: string | null;
  deepFocusEnabled: boolean;
  breakSuggestedMinutes: number;
  currentIntegrityScore: number;
  contextSwitches: number;
  violationIncidents: number;
  socksPreview: number;
  scarvesPreview: number;
  canGraceCancel: boolean;
  canMindfulAbort: boolean;
}

export const IDLE_FOCUS_TICK: FocusTickPayload = {
  sessionId: null,
  phase: 'IDLE',
  mode: 'COUNTDOWN',
  elapsedSeconds: 0,
  remainingSeconds: 0,
  totalSeconds: 0,
  progress: 0,
  intention: '',
  tagId: null,
  deepFocusEnabled: false,
  breakSuggestedMinutes: 0,
  currentIntegrityScore: 100,
  contextSwitches: 0,
  violationIncidents: 0,
  socksPreview: 0,
  scarvesPreview: 0,
  canGraceCancel: false,
  canMindfulAbort: true,
};

export interface ShieldUpdatePayload {
  visible: boolean;
  appName: string;
  windowTitle: string;
  intention: string;
  graceSecondsRemaining: number;
  violationCount: number;
  strictMode?: boolean;
}

export interface OpenAppInfo {
  processName: string;
  windowTitle: string;
  pid?: number;
}

// ----------------------------------------------------------------------------
// Analytics
// ----------------------------------------------------------------------------

export interface AnalyticsKpis {
  todayFocusMinutes: number;
  weekFocusMinutes: number;
  allTimeFocusMinutes: number;
  currentStreak: number;
  longestStreak: number;
  averageIntegrityScore: number;
  completedSessions: number;
  totalSocksEarned: number;
  totalScarvesEarned: number;
}

export interface DailyFocusTotal {
  date: string; // YYYY-MM-DD
  minutes: number;
  sessions: number;
  averageIntegrity: number;
}

export interface TagDistributionItem {
  tagId: string | null;
  tagName: string;
  colorHex: string;
  minutes: number;
  sessions: number;
}

export interface PeakHourIntegrityItem {
  hour: number; // 0..23
  sessions: number;
  totalMinutes: number;
  averageIntegrity: number;
}

export interface AnalyticsData {
  rangeDays: 7 | 30;
  kpis: AnalyticsKpis;
  dailyTotals: DailyFocusTotal[];
  tagDistribution: TagDistributionItem[];
  peakHoursHeatmap: PeakHourIntegrityItem[];
  sessionHistory: FocusSession[];
}

// ----------------------------------------------------------------------------
// Catalog Definitions (Rooms, Furniture, Skins, Accessories)
// ----------------------------------------------------------------------------

export interface RoomSlotDef {
  slotId: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  category: string;
}

export interface RoomDef {
  id: string;
  name: string;
  description: string;
  unlockCostSocks: number;
  completionBonusScarves: number;
  themeColors: {
    wall: string;
    floor: string;
    accent: string;
    windowSky?: string;
  };
  slots: RoomSlotDef[];
}

export interface FurnitureDef {
  id: string;
  name: string;
  roomId: string;
  slotId: string;
  description: string;
  cost: number;
  currency: CurrencyType;
  isStandardSet: boolean;
  svgVariant: string;
  accentColor: string;
}

export interface SkinDef {
  id: string;
  name: string;
  description: string;
  cost: number;
  currency: CurrencyType;
  primaryColor: string;
  secondaryColor: string;
  pattern: 'solid' | 'spotted' | 'striped' | 'gradient' | 'speckled';
}

export interface AccessoryDef {
  id: string;
  name: string;
  slot: AccessorySlot;
  description: string;
  cost: number;
  currency: CurrencyType;
  svgVariant: string;
  primaryColor: string;
  accentColor?: string;
}

export interface BeanStylePatch {
  beanName?: string;
  equippedSkinId?: string;
  equippedHeadId?: string | null;
  equippedFaceId?: string | null;
  equippedBodyId?: string | null;
}

export interface CustomUserParamsPatch {
  beanName?: string;
  socksBalance?: number;
  scarvesBalance?: number;
  currentStreak?: number;
  adminPin?: string;
}

export interface SystemAccessStatus {
  isAdmin: boolean;
  isPackaged: boolean;
}

// ----------------------------------------------------------------------------
// App Settings, Bootstrap & IPC Contract
// ----------------------------------------------------------------------------

export interface AppSettings {
  language: AppLanguage;
  localMusicFolder: string | null;
  deepFocusDefault: boolean;
  strictBlockingMode: boolean;
  autoBreakMinutes: number;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  flowtimeBreakRatio: number;
  circadianOverride: CircadianOverride;
  roomBackgroundTheme: WeatherEffect;
  systemSyncBackground: boolean;
  vfxQuality?: VfxQuality;
  lofiBpm: number;
  autoPlayLofiOnFocus: boolean;
  minimizeToTray: boolean;
  ecoIdleEnabled: boolean;
  systemPermissionAsked?: boolean;
  lastSoundMixer?: SoundMixerState;
  [key: string]: unknown;
}

export interface BootstrapState {
  profile: Profile;
  unlockedRooms: Room[];
  inventory: InventoryItem[];
  placements: Placement[];
  focusTags: FocusTag[];
  brainDumps: BrainDump[];
  blockedApps: BlockedAppRule[];
  musicPresets: MusicPreset[];
  soundscapePresets: SoundscapePreset[];
  forestTrees: PlantedTree[];
  forestSupplies: ForestSupplies;
  settings: AppSettings;
  activeFocus: FocusTickPayload;
  isPortable: boolean;
  dataDirectory: string;
  defaultMusicFolder: string;
}

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export interface BackupResult {
  ok: boolean;
  canceled?: boolean;
  filePath?: string;
  error?: string;
  bootstrap?: BootstrapState;
}

export interface SelectMusicFolderResult {
  canceled: boolean;
  folderPath: string | null;
  tracks: LocalAudioTrack[];
}

export interface FocusApi {
  getBootstrapState: () => Promise<BootstrapState>;
  getAnalytics: (rangeDays: 7 | 30) => Promise<AnalyticsData>;

  startSession: (input: StartSessionInput) => Promise<ActionResult<FocusTickPayload>>;
  finishFlowtime: () => Promise<ActionResult<FocusTickPayload>>;
  cancelSession: (mode: CancelSessionMode) => Promise<ActionResult<FocusTickPayload>>;
  skipBreak: () => Promise<ActionResult<FocusTickPayload>>;

  onFocusTick: (cb: (payload: FocusTickPayload) => void) => () => void;
  onShieldUpdate: (cb: (payload: ShieldUpdatePayload) => void) => () => void;
  setAudioMuted: (muted: boolean) => Promise<boolean>;
  onAudioMuteChanged: (cb: (muted: boolean) => void) => () => void;

  unlockRoom: (roomId: string, costSocks?: number) => Promise<ActionResult<BootstrapState>>;
  switchRoom: (roomId: string) => Promise<ActionResult<Profile>>;
  buyItem: (
    itemId: string,
    itemType?: InventoryItemType,
    cost?: number,
    currency?: CurrencyType
  ) => Promise<ActionResult<BootstrapState>>;
  equipFurniture: (
    roomId: string,
    slotId: string,
    itemId: string | null
  ) => Promise<ActionResult<BootstrapState>>;
  equipBeanStyle: (patch: BeanStylePatch) => Promise<ActionResult<Profile>>;

  createFocusTag: (name: string, colorHex: string) => Promise<ActionResult<FocusTag>>;
  deleteFocusTag: (id: string) => Promise<ActionResult>;

  listOpenApps: () => Promise<OpenAppInfo[]>;
  saveBlockedApps: (rules: BlockedAppRule[]) => Promise<ActionResult<BlockedAppRule[]>>;
  addOrMergeBlockedApp: (
    input: AddBlockedAppInput
  ) => Promise<ActionResult<BlockedAppMutationResult>>;
  mutateBlockedRule: (
    input: RuleMutationInput
  ) => Promise<ActionResult<BlockedAppMutationResult>>;
  saveBrainDump: (text: string) => Promise<ActionResult<BrainDump>>;
  toggleBrainDump: (id: string) => Promise<ActionResult<BrainDump>>;
  deleteBrainDump: (id: string) => Promise<ActionResult>;

  selectLocalMusicFolder: () => Promise<SelectMusicFolderResult>;
  listLocalMusicTracks: (folderPath?: string) => Promise<LocalAudioTrack[]>;
  getMusicFolderPath: () => Promise<string>;
  saveMusicPreset: (preset: SaveMusicPresetInput) => Promise<ActionResult<MusicPreset>>;
  deleteMusicPreset: (id: string) => Promise<ActionResult>;
  saveSoundscapePreset: (
    preset: SaveSoundscapePresetInput
  ) => Promise<ActionResult<SoundscapePreset>>;
  deleteSoundscapePreset: (id: string) => Promise<ActionResult>;

  plantForestTree: (
    plotId: string,
    speciesId: TreeSpeciesId,
    costSocks: number
  ) => Promise<ActionResult<BootstrapState>>;
  buyForestSupply: (
    supplyType: ForestSupplyType,
    quantity: number,
    costSocks: number
  ) => Promise<ActionResult<BootstrapState>>;
  careForForestTree: (
    plotId: string,
    action: ForestCareAction
  ) => Promise<ActionResult<BootstrapState>>;
  getSystemTheme: () => Promise<SystemThemeState>;
  onSystemThemeChanged: (cb: (state: SystemThemeState) => void) => () => void;
  onLanguageChanged?: (cb: (language: AppLanguage) => void) => () => void;

  updateSetting: (key: string, value: unknown) => Promise<ActionResult>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  updateUserCustomParams: (patch: CustomUserParamsPatch) => Promise<Profile>;
  verifyAdminPin: (pin: string) => Promise<boolean>;
  getSystemAccessStatus: () => Promise<SystemAccessStatus>;
  requestSystemAccess: () => Promise<ActionResult<{ relaunching: boolean }>>;
  toggleMiniMode: (enable: boolean) => Promise<ActionResult>;
  windowControl: (action: WindowControlAction) => Promise<void>;
  exportBackup: () => Promise<BackupResult>;
  importBackup: () => Promise<BackupResult>;
}

declare global {
  interface Window {
    focusApi: FocusApi;
  }
}
