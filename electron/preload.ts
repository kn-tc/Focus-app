import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type {
  AddBlockedAppInput,
  AppLanguage,
  AppSettings,
  BeanStylePatch,
  BlockedAppRule,
  CancelSessionMode,
  CurrencyType,
  CustomUserParamsPatch,
  FocusApi,
  FocusTickPayload,
  ForestCareAction,
  ForestSupplyType,
  InventoryItemType,
  RuleMutationInput,
  SaveMusicPresetInput,
  SaveSoundscapePresetInput,
  ShieldUpdatePayload,
  StartSessionInput,
  SystemThemeState,
  TreeSpeciesId,
  WindowControlAction,
} from '../src/core/types';

const focusApi: FocusApi = {
  getBootstrapState: () => ipcRenderer.invoke('focus:getBootstrapState'),
  getAnalytics: (rangeDays: 7 | 30) =>
    ipcRenderer.invoke('focus:getAnalytics', rangeDays),

  startSession: (input: StartSessionInput) =>
    ipcRenderer.invoke('focus:startSession', input),
  finishFlowtime: () => ipcRenderer.invoke('focus:finishFlowtime'),
  cancelSession: (mode: CancelSessionMode) =>
    ipcRenderer.invoke('focus:cancelSession', mode),
  skipBreak: () => ipcRenderer.invoke('focus:skipBreak'),

  onFocusTick: (cb: (payload: FocusTickPayload) => void) => {
    const listener = (_event: IpcRendererEvent, payload: FocusTickPayload) => {
      cb(payload);
    };
    ipcRenderer.on('focus:tick', listener);
    return () => {
      ipcRenderer.removeListener('focus:tick', listener);
    };
  },

  onShieldUpdate: (cb: (payload: ShieldUpdatePayload) => void) => {
    const listener = (_event: IpcRendererEvent, payload: ShieldUpdatePayload) => {
      cb(payload);
    };
    ipcRenderer.on('focus:shieldUpdate', listener);
    return () => {
      ipcRenderer.removeListener('focus:shieldUpdate', listener);
    };
  },

  setAudioMuted: (muted: boolean) =>
    ipcRenderer.invoke('focus:setAudioMuted', muted),

  onAudioMuteChanged: (cb: (muted: boolean) => void) => {
    const listener = (_event: IpcRendererEvent, muted: boolean) => {
      cb(Boolean(muted));
    };
    ipcRenderer.on('focus:muteChanged', listener);
    return () => {
      ipcRenderer.removeListener('focus:muteChanged', listener);
    };
  },

  unlockRoom: (roomId: string, costSocks?: number) =>
    ipcRenderer.invoke('focus:unlockRoom', roomId, costSocks),
  switchRoom: (roomId: string) => ipcRenderer.invoke('focus:switchRoom', roomId),
  buyItem: (
    itemId: string,
    itemType?: InventoryItemType,
    cost?: number,
    currency?: CurrencyType
  ) => ipcRenderer.invoke('focus:buyItem', itemId, itemType, cost, currency),
  equipFurniture: (roomId: string, slotId: string, itemId: string | null) =>
    ipcRenderer.invoke('focus:equipFurniture', roomId, slotId, itemId),
  equipBeanStyle: (patch: BeanStylePatch) =>
    ipcRenderer.invoke('focus:equipBeanStyle', patch),

  createFocusTag: (name: string, colorHex: string) =>
    ipcRenderer.invoke('focus:createFocusTag', name, colorHex),
  deleteFocusTag: (id: string) => ipcRenderer.invoke('focus:deleteFocusTag', id),

  listOpenApps: () => ipcRenderer.invoke('focus:listOpenApps'),
  saveBlockedApps: (rules: BlockedAppRule[]) =>
    ipcRenderer.invoke('focus:saveBlockedApps', rules),
  addOrMergeBlockedApp: (input: AddBlockedAppInput) =>
    ipcRenderer.invoke('focus:addOrMergeBlockedApp', input),
  mutateBlockedRule: (input: RuleMutationInput) =>
    ipcRenderer.invoke('focus:mutateBlockedRule', input),
  saveBrainDump: (text: string) => ipcRenderer.invoke('focus:saveBrainDump', text),
  toggleBrainDump: (id: string) => ipcRenderer.invoke('focus:toggleBrainDump', id),
  deleteBrainDump: (id: string) => ipcRenderer.invoke('focus:deleteBrainDump', id),

  selectLocalMusicFolder: () =>
    ipcRenderer.invoke('focus:selectLocalMusicFolder'),
  listLocalMusicTracks: (folderPath?: string) =>
    ipcRenderer.invoke('focus:listLocalMusicTracks', folderPath),
  getMusicFolderPath: () => ipcRenderer.invoke('focus:getMusicFolderPath'),
  saveMusicPreset: (preset: SaveMusicPresetInput) =>
    ipcRenderer.invoke('focus:saveMusicPreset', preset),
  deleteMusicPreset: (id: string) =>
    ipcRenderer.invoke('focus:deleteMusicPreset', id),
  saveSoundscapePreset: (preset: SaveSoundscapePresetInput) =>
    ipcRenderer.invoke('focus:saveSoundscapePreset', preset),
  deleteSoundscapePreset: (id: string) =>
    ipcRenderer.invoke('focus:deleteSoundscapePreset', id),

  plantForestTree: (
    plotId: string,
    speciesId: TreeSpeciesId,
    costSocks: number
  ) => ipcRenderer.invoke('focus:plantForestTree', plotId, speciesId, costSocks),
  buyForestSupply: (
    supplyType: ForestSupplyType,
    quantity: number,
    costSocks: number
  ) =>
    ipcRenderer.invoke('focus:buyForestSupply', supplyType, quantity, costSocks),
  careForForestTree: (plotId: string, action: ForestCareAction) =>
    ipcRenderer.invoke('focus:careForForestTree', plotId, action),
  getSystemTheme: () => ipcRenderer.invoke('focus:getSystemTheme'),
  onSystemThemeChanged: (cb: (state: SystemThemeState) => void) => {
    const listener = (_event: IpcRendererEvent, state: SystemThemeState) => {
      cb(state);
    };
    ipcRenderer.on('focus:systemThemeChanged', listener);
    return () => {
      ipcRenderer.removeListener('focus:systemThemeChanged', listener);
    };
  },
  onLanguageChanged: (cb: (language: AppLanguage) => void) => {
    const listener = (_event: IpcRendererEvent, language: AppLanguage) => {
      cb(language === 'vi' ? 'vi' : 'en');
    };
    ipcRenderer.on('focus:languageChanged', listener);
    return () => {
      ipcRenderer.removeListener('focus:languageChanged', listener);
    };
  },

  updateSetting: (key: string, value: unknown) =>
    ipcRenderer.invoke('focus:updateSetting', key, value),
  updateSettings: (patch: Partial<AppSettings>) =>
    ipcRenderer.invoke('focus:updateSettings', patch),
  updateUserCustomParams: (patch: CustomUserParamsPatch) =>
    ipcRenderer.invoke('focus:updateUserCustomParams', patch),
  verifyAdminPin: (pin: string) =>
    ipcRenderer.invoke('focus:verifyAdminPin', pin),
  getSystemAccessStatus: () =>
    ipcRenderer.invoke('focus:getSystemAccessStatus'),
  requestSystemAccess: () =>
    ipcRenderer.invoke('focus:requestSystemAccess'),
  toggleMiniMode: (enable: boolean) =>
    ipcRenderer.invoke('focus:toggleMiniMode', enable),
  windowControl: (action: WindowControlAction) =>
    ipcRenderer.invoke('focus:windowControl', action),
  exportBackup: () => ipcRenderer.invoke('focus:exportBackup'),
  importBackup: () => ipcRenderer.invoke('focus:importBackup'),
};

contextBridge.exposeInMainWorld('focusApi', focusApi);
