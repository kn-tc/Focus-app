import { create } from 'zustand';
import {
  DEFAULT_SOUND_MIXER_STATE,
  IDLE_FOCUS_TICK,
  type ActionResult,
  type AddBlockedAppInput,
  type AppSettings,
  type BeanStylePatch,
  type BlockedAppMutationResult,
  type BlockedAppRule,
  type BootstrapState,
  type BrainDump,
  type CancelSessionMode,
  type CurrencyType,
  type CustomUserParamsPatch,
  type FocusTag,
  type FocusTickPayload,
  type ForestCareAction,
  type ForestSupplies,
  type ForestSupplyType,
  type InventoryItem,
  type InventoryItemType,
  type LocalAudioTrack,
  type MusicPreset,
  type OpenAppInfo,
  type Placement,
  type PlantedTree,
  type Profile,
  type Room,
  type RuleMutationInput,
  type SaveMusicPresetInput,
  type SaveSoundscapePresetInput,
  type ShieldUpdatePayload,
  type SoundMixerState,
  type SoundscapePreset,
  type StartSessionInput,
  type SystemThemeState,
  type TreeSpeciesId,
} from './types';

export type ActiveSheet =
  | 'none'
  | 'focus'
  | 'shop'
  | 'wardrobe'
  | 'stats'
  | 'settings'
  | 'sound'
  | 'forest';

interface FocusStoreState {
  isLoading: boolean;
  isReady: boolean;
  error: string | null;

  profile: Profile | null;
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
  systemTheme: SystemThemeState;
  settings: AppSettings;

  isPortable: boolean;
  dataDirectory: string;
  defaultMusicFolder: string;
  musicFolderPath: string;
  localTracks: LocalAudioTrack[];

  focus: FocusTickPayload;
  shield: ShieldUpdatePayload | null;
  mixer: SoundMixerState;
  activeSheet: ActiveSheet;

  bootstrap: () => Promise<void>;
  applyBootstrap: (data: BootstrapState) => void;
  setFocusTick: (payload: FocusTickPayload) => void;
  setShieldUpdate: (payload: ShieldUpdatePayload) => void;
  setSystemTheme: (state: SystemThemeState) => void;
  setActiveSheet: (sheet: ActiveSheet) => void;
  updateMixer: (
    patch:
      | Partial<SoundMixerState>
      | ((prev: SoundMixerState) => SoundMixerState)
  ) => void;

  refreshLocalTracks: (folderPath?: string) => Promise<void>;
  selectLocalMusicFolder: () => Promise<void>;

  startSession: (input: StartSessionInput) => Promise<ActionResult<FocusTickPayload>>;
  finishFlowtime: () => Promise<ActionResult<FocusTickPayload>>;
  cancelSession: (mode: CancelSessionMode) => Promise<ActionResult<FocusTickPayload>>;
  skipBreak: () => Promise<ActionResult<FocusTickPayload>>;
  listOpenApps: () => Promise<OpenAppInfo[]>;

  unlockRoom: (roomId: string, costSocks?: number) => Promise<boolean>;
  switchRoom: (roomId: string) => Promise<boolean>;
  buyItem: (
    itemId: string,
    itemType?: InventoryItemType,
    cost?: number,
    currency?: CurrencyType
  ) => Promise<boolean>;
  equipFurniture: (
    roomId: string,
    slotId: string,
    itemId: string | null
  ) => Promise<boolean>;
  equipBeanStyle: (patch: BeanStylePatch) => Promise<boolean>;

  createFocusTag: (name: string, colorHex: string) => Promise<boolean>;
  deleteFocusTag: (id: string) => Promise<void>;

  saveBlockedApps: (rules: BlockedAppRule[]) => Promise<void>;
  addOrMergeBlockedApp: (
    input: AddBlockedAppInput
  ) => Promise<ActionResult<BlockedAppMutationResult>>;
  mutateBlockedRule: (
    input: RuleMutationInput
  ) => Promise<ActionResult<BlockedAppMutationResult>>;
  saveBrainDump: (text: string) => Promise<void>;
  toggleBrainDump: (id: string) => Promise<void>;
  deleteBrainDump: (id: string) => Promise<void>;

  saveMusicPreset: (preset: SaveMusicPresetInput) => Promise<void>;
  deleteMusicPreset: (id: string) => Promise<void>;
  saveSoundscapePreset: (preset: SaveSoundscapePresetInput) => Promise<void>;
  deleteSoundscapePreset: (id: string) => Promise<void>;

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

  updateSetting: (key: string, value: unknown) => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings | null>;
  updateUserCustomParams: (patch: CustomUserParamsPatch) => Promise<Profile | null>;
  toggleMiniMode: (enable: boolean) => Promise<void>;
}

const INITIAL_SETTINGS: AppSettings = {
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
};

export const useFocusStore = create<FocusStoreState>((set, get) => ({
  isLoading: false,
  isReady: false,
  error: null,

  profile: null,
  unlockedRooms: [],
  inventory: [],
  placements: [],
  focusTags: [],
  brainDumps: [],
  blockedApps: [],
  musicPresets: [],
  soundscapePresets: [],
  forestTrees: [],
  forestSupplies: { waterDrops: 3, fertilizerBags: 1 },
  systemTheme: {
    isDark:
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-color-scheme: dark)').matches
        : false,
    localHour: new Date().getHours(),
  },
  settings: INITIAL_SETTINGS,

  isPortable: false,
  dataDirectory: '',
  defaultMusicFolder: '',
  musicFolderPath: '',
  localTracks: [],

  focus: { ...IDLE_FOCUS_TICK },
  shield: null,
  mixer: { ...DEFAULT_SOUND_MIXER_STATE },
  activeSheet: 'none',

  applyBootstrap: (data: BootstrapState) => {
    const savedMixer = data.settings.lastSoundMixer;
    const shouldHydrateMixer = !get().isReady && Boolean(savedMixer);
    const rawMusicSource = savedMixer?.musicSource as string | undefined;
    const sanitizedMusicSource: SoundMixerState['musicSource'] =
      rawMusicSource === 'LOCAL_FOLDER' ||
      rawMusicSource === 'NONE' ||
      rawMusicSource === 'GENERATIVE_LOFI'
        ? rawMusicSource
        : 'GENERATIVE_LOFI';

    const mergedMixer: SoundMixerState =
      shouldHydrateMixer && savedMixer
        ? {
            ...DEFAULT_SOUND_MIXER_STATE,
            ...savedMixer,
            musicSource: sanitizedMusicSource,
            noise: {
              ...DEFAULT_SOUND_MIXER_STATE.noise,
              ...(savedMixer.noise ?? {}),
            },
            ambient: {
              ...DEFAULT_SOUND_MIXER_STATE.ambient,
              ...(savedMixer.ambient ?? {}),
            },
          }
        : get().mixer;

    set({
      profile: data.profile,
      unlockedRooms: data.unlockedRooms,
      inventory: data.inventory,
      placements: data.placements,
      focusTags: data.focusTags,
      brainDumps: data.brainDumps,
      blockedApps: data.blockedApps,
      musicPresets: data.musicPresets,
      soundscapePresets: data.soundscapePresets,
      forestTrees: data.forestTrees ?? [],
      forestSupplies: data.forestSupplies ?? { waterDrops: 3, fertilizerBags: 1 },
      settings: data.settings,
      focus: data.activeFocus,
      isPortable: data.isPortable,
      dataDirectory: data.dataDirectory,
      defaultMusicFolder: data.defaultMusicFolder,
      musicFolderPath: data.defaultMusicFolder,
      mixer: mergedMixer,
      isReady: true,
      isLoading: false,
      error: null,
    });
  },

  bootstrap: async () => {
    if (!window.focusApi) {
      set({
        isLoading: false,
        error: 'Cozy Focus desktop bridge (window.focusApi) is unavailable.',
      });
      return;
    }

    set({ isLoading: true, error: null });
    try {
      const data = await window.focusApi.getBootstrapState();
      get().applyBootstrap(data);
      const tracks = await window.focusApi.listLocalMusicTracks();
      const folderPath = await window.focusApi.getMusicFolderPath();
      set({ localTracks: tracks, musicFolderPath: folderPath });
    } catch (err) {
      set({
        isLoading: false,
        error:
          err instanceof Error ? err.message : 'Failed to load Cozy Focus data.',
      });
    }
  },

  setFocusTick: (payload) => {
    const prevPhase = get().focus.phase;
    set({ focus: payload });
    if (
      prevPhase === 'FOCUSING' &&
      payload.phase !== 'FOCUSING' &&
      window.focusApi
    ) {
      void window.focusApi.getBootstrapState().then((data) => {
        get().applyBootstrap(data);
      });
    }
  },
  setShieldUpdate: (payload) => set({ shield: payload }),
  setSystemTheme: (state) => set({ systemTheme: state }),
  setActiveSheet: (sheet) => set({ activeSheet: sheet }),

  updateMixer: (patch) => {
    set((state) => ({
      mixer:
        typeof patch === 'function'
          ? patch(state.mixer)
          : { ...state.mixer, ...patch },
    }));
  },

  refreshLocalTracks: async (folderPath) => {
    if (!window.focusApi) return;
    const tracks = await window.focusApi.listLocalMusicTracks(folderPath);
    const activeFolder = folderPath ?? (await window.focusApi.getMusicFolderPath());
    set({ localTracks: tracks, musicFolderPath: activeFolder });
  },

  selectLocalMusicFolder: async () => {
    if (!window.focusApi) return;
    const res = await window.focusApi.selectLocalMusicFolder();
    if (!res.canceled && res.folderPath) {
      set((state) => ({
        musicFolderPath: res.folderPath!,
        localTracks: res.tracks,
        settings: { ...state.settings, localMusicFolder: res.folderPath },
      }));
    }
  },

  startSession: async (input) => {
    const res = await window.focusApi.startSession(input);
    if (res.data) {
      set({ focus: res.data });
    }
    if (res.ok && input.brainDumpText?.trim()) {
      const data = await window.focusApi.getBootstrapState();
      get().applyBootstrap(data);
    }
    return res;
  },

  finishFlowtime: async () => {
    const res = await window.focusApi.finishFlowtime();
    if (res.data) {
      set({ focus: res.data });
    }
    if (res.ok) {
      const data = await window.focusApi.getBootstrapState();
      get().applyBootstrap(data);
    }
    return res;
  },

  cancelSession: async (mode) => {
    const res = await window.focusApi.cancelSession(mode);
    if (res.data) {
      set({ focus: res.data });
    }
    if (res.ok) {
      const data = await window.focusApi.getBootstrapState();
      get().applyBootstrap(data);
    }
    return res;
  },

  skipBreak: async () => {
    const res = await window.focusApi.skipBreak();
    if (res.data) {
      set({ focus: res.data });
    }
    return res;
  },

  listOpenApps: async () => {
    if (!window.focusApi) return [];
    return window.focusApi.listOpenApps();
  },

  unlockRoom: async (roomId, costSocks) => {
    const res = await window.focusApi.unlockRoom(roomId, costSocks);
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
      return true;
    }
    return false;
  },

  switchRoom: async (roomId) => {
    const res = await window.focusApi.switchRoom(roomId);
    if (res.ok && res.data) {
      set({ profile: res.data });
      return true;
    }
    return false;
  },

  buyItem: async (itemId, itemType, cost, currency) => {
    const res = await window.focusApi.buyItem(itemId, itemType, cost, currency);
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
      return true;
    }
    return false;
  },

  equipFurniture: async (roomId, slotId, itemId) => {
    const res = await window.focusApi.equipFurniture(roomId, slotId, itemId);
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
      return true;
    }
    return false;
  },

  equipBeanStyle: async (patch) => {
    const res = await window.focusApi.equipBeanStyle(patch);
    if (res.ok && res.data) {
      set({ profile: res.data });
      return true;
    }
    return false;
  },

  createFocusTag: async (name, colorHex) => {
    const res = await window.focusApi.createFocusTag(name, colorHex);
    if (res.ok && res.data) {
      set((state) => ({
        focusTags: [...state.focusTags, res.data!].sort((a, b) =>
          a.name.localeCompare(b.name)
        ),
      }));
      return true;
    }
    return false;
  },

  deleteFocusTag: async (id) => {
    const res = await window.focusApi.deleteFocusTag(id);
    if (res.ok) {
      set((state) => ({
        focusTags: state.focusTags.filter((t) => t.id !== id),
      }));
    }
  },

  saveBlockedApps: async (rules) => {
    const res = await window.focusApi.saveBlockedApps(rules);
    if (res.ok && res.data) {
      set({ blockedApps: res.data });
    }
  },

  addOrMergeBlockedApp: async (input) => {
    if (!window.focusApi) {
      return { ok: false, error: 'Focus API is unavailable.' };
    }
    const res = await window.focusApi.addOrMergeBlockedApp(input);
    if (res.ok && res.data) {
      set((state) => ({
        blockedApps: res.data!.rules,
        profile: res.data!.profile ?? state.profile,
      }));
    }
    return res;
  },

  mutateBlockedRule: async (input) => {
    if (!window.focusApi) {
      return { ok: false, error: 'Focus API is unavailable.' };
    }
    const res = await window.focusApi.mutateBlockedRule(input);
    if (res.ok && res.data) {
      set((state) => ({
        blockedApps: res.data!.rules,
        profile: res.data!.profile ?? state.profile,
      }));
    }
    return res;
  },

  saveBrainDump: async (text) => {
    const res = await window.focusApi.saveBrainDump(text);
    if (res.ok && res.data) {
      set((state) => ({ brainDumps: [res.data!, ...state.brainDumps] }));
    }
  },

  toggleBrainDump: async (id) => {
    const res = await window.focusApi.toggleBrainDump(id);
    if (res.ok && res.data) {
      set((state) => ({
        brainDumps: state.brainDumps.map((d) => (d.id === id ? res.data! : d)),
      }));
    }
  },

  deleteBrainDump: async (id) => {
    const res = await window.focusApi.deleteBrainDump(id);
    if (res.ok) {
      set((state) => ({
        brainDumps: state.brainDumps.filter((d) => d.id !== id),
      }));
    }
  },

  saveMusicPreset: async (preset) => {
    const res = await window.focusApi.saveMusicPreset(preset);
    if (res.ok && res.data) {
      set((state) => {
        const exists = state.musicPresets.some((p) => p.id === res.data!.id);
        return {
          musicPresets: exists
            ? state.musicPresets.map((p) =>
                p.id === res.data!.id ? res.data! : p
              )
            : [...state.musicPresets, res.data!],
        };
      });
    }
  },

  deleteMusicPreset: async (id) => {
    const res = await window.focusApi.deleteMusicPreset(id);
    if (res.ok) {
      set((state) => ({
        musicPresets: state.musicPresets.filter((p) => p.id !== id),
      }));
    }
  },

  saveSoundscapePreset: async (preset) => {
    const res = await window.focusApi.saveSoundscapePreset(preset);
    if (res.ok && res.data) {
      set((state) => {
        const exists = state.soundscapePresets.some(
          (p) => p.id === res.data!.id
        );
        return {
          soundscapePresets: exists
            ? state.soundscapePresets.map((p) =>
                p.id === res.data!.id ? res.data! : p
              )
            : [...state.soundscapePresets, res.data!],
        };
      });
    }
  },

  deleteSoundscapePreset: async (id) => {
    const res = await window.focusApi.deleteSoundscapePreset(id);
    if (res.ok) {
      set((state) => ({
        soundscapePresets: state.soundscapePresets.filter((p) => p.id !== id),
      }));
    }
  },

  plantForestTree: async (plotId, speciesId, costSocks) => {
    if (!window.focusApi) {
      return { ok: false, error: 'Focus API is unavailable.' };
    }
    const res = await window.focusApi.plantForestTree(
      plotId,
      speciesId,
      costSocks
    );
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
    }
    return res;
  },

  buyForestSupply: async (supplyType, quantity, costSocks) => {
    if (!window.focusApi) {
      return { ok: false, error: 'Focus API is unavailable.' };
    }
    const res = await window.focusApi.buyForestSupply(
      supplyType,
      quantity,
      costSocks
    );
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
    }
    return res;
  },

  careForForestTree: async (plotId, action) => {
    if (!window.focusApi) {
      return { ok: false, error: 'Focus API is unavailable.' };
    }
    const res = await window.focusApi.careForForestTree(plotId, action);
    if (res.ok && res.data) {
      get().applyBootstrap(res.data);
    }
    return res;
  },

  updateSetting: async (key, value) => {
    await window.focusApi.updateSetting(key, value);
    set((state) => ({
      settings: { ...state.settings, [key]: value },
    }));
  },

  updateSettings: async (patch) => {
    if (!window.focusApi) return null;
    const updated = await window.focusApi.updateSettings(patch);
    set({ settings: updated });
    return updated;
  },

  updateUserCustomParams: async (patch) => {
    if (!window.focusApi) return null;
    const updated = await window.focusApi.updateUserCustomParams(patch);
    set({ profile: updated });
    return updated;
  },

  toggleMiniMode: async (enable) => {
    await window.focusApi.toggleMiniMode(enable);
  },
}));
