import { useFocusStore } from './store';
import type {
  AppLanguage,
  TreeGrowthStage,
  TreeSpeciesId,
} from './types';

export type { AppLanguage };

export interface Translations {
  // Common
  save: string;
  cancel: string;
  close: string;
  back: string;
  delete: string;
  unlock: string;
  lock: string;
  saved: string;
  loading: string;
  enabled: string;
  disabled: string;
  socks: string;
  scarves: string;
  days: string;

  // TitleBar & Top HUD
  sound: string;
  analytics: string;
  settings: string;
  miniMode: string;
  hideToTray: string;
  minimize: string;
  maximize: string;
  languageToggle: string;
  streakTooltip: string;
  socksTooltip: string;
  scarvesTooltip: string;
  warmingUpRoom: string;

  // Dock & Session HUD
  wardrobe: string;
  focus: string;
  shopDecorate: string;
  forest3d: string;
  focusing: string;
  breakPhase: string;
  restorativeBreak: string;
  breakRestHint: string;
  elapsed: string;
  remaining: string;
  finishFlow: string;
  cancelGrace: string;
  mindfulAbort: string;
  mindfulAbortTooltip: string;
  giveUp: string;
  confirmGiveUp: string;
  breathing446: string;
  stopBreathing: string;
  skipBreak: string;
  completedTitle: string;
  completedSubtitle: string;
  failedTitle: string;
  failedSubtitle: string;
  startAnother: string;
  tryAgain: string;
  dismiss: string;
  integrity: string;
  intention: string;

  // First-Launch System Access Modal
  systemAccessModalTitle: string;
  systemAccessModalBody: string;
  continueStandardMode: string;
  grantSystemAccessBtn: string;
  requestingUac: string;

  // Shield & Mini Widget
  deepFocusShield: string;
  strictFocusLock: string;
  gentleDrift: string;
  blockedMinimized: string;
  yourIntention: string;
  switchBackWork: string;
  blockedStayMinimized: string;
  defaultIntentionFallback: string;
  distractingWindow: string;
  nudge: string;
  grace: string;
  miniExpand: string;
  miniMute: string;
  miniUnmute: string;

  // Focus Setup
  countdown: string;
  flowtime: string;
  duration: string;
  autoBreak: string;
  off: string;
  focusTag: string;
  newTag: string;
  microIntention: string;
  intentionPlaceholder: string;
  quickBrainDump: string;
  deepFocusLabel: string;
  softModeBadge: string;
  strictModeBadge: string;
  startSession: string;

  // Sound Mixer
  noiseTab: string;
  ambienceTab: string;
  musicTab: string;
  masterVolume: string;
  mute: string;
  unmute: string;
  resetMix: string;
  presets: string;
  savePreset: string;
  offlineLofi: string;
  localFolder: string;
  pickFolder: string;
  rescan: string;
  bpm: string;
  shuffle: string;
  crossfade2s: string;
  noiseWhite: string;
  noiseWhiteHint: string;
  noisePink: string;
  noisePinkHint: string;
  noiseBrown: string;
  noiseBrownHint: string;
  noiseGreen: string;
  noiseGreenHint: string;
  noiseBlack: string;
  noiseBlackHint: string;
  noiseGrey: string;
  noiseGreyHint: string;
  noiseBlue: string;
  noiseBlueHint: string;
  noiseViolet: string;
  noiseVioletHint: string;
  ambientRain: string;
  ambientFireplace: string;
  ambientOcean: string;
  ambientCafe: string;
  ambientTrain: string;
  binauralBeats: string;
  binauralOff: string;
  binauralBeta14: string;
  binauralGamma40: string;
  binauralHeadphoneHint: string;
  sfxKnitting: string;
  sfxChime: string;

  // Settings
  personalizeTab: string;
  deepFocusTab: string;
  audioTab: string;
  backupTab: string;
  languageLabel: string;
  languageDesc: string;
  english: string;
  vietnamese: string;
  profileEconomy: string;
  beanName: string;
  currentStreak: string;
  socksBalance: string;
  scarvesBalance: string;
  economyLocked: string;
  adminUnlocked: string;
  enterAdminPin: string;
  focusDefaults: string;
  atmosphere: string;
  circadianMode: string;
  weatherTheme: string;
  systemSyncLabel: string;
  systemSyncDesc: string;
  vfxQualityLabel: string;
  vfxQualityDesc: string;
  vfxMinimal: string;
  vfxStandard: string;
  vfxHigh: string;
  strictModeLabel: string;
  strictModeDesc: string;
  systemAccessLabel: string;
  scanOpenApps: string;
  addRule: string;
  freeDaysLeft: string;
  upkeepPerDay: string;
  restore: string;
  cost2000: string;
  exportJson: string;
  importJson: string;
  licenseToastTitle: string;
  licenseToastBody: string;
  viewLicense: string;
  understood: string;
  licenseModalTitle: string;
  licenseModalSubtitle: string;
  licensePrivacyPoint: string;
  licenseFolderPoint: string;
  openSourceStack: string;

  // Stats Modal
  kpiToday: string;
  kpiWeek: string;
  kpiAllTime: string;
  kpiStreak: string;
  kpiIntegrity: string;
  kpiCompleted: string;
  chart7d: string;
  chart30d: string;
  tagDistribution: string;
  peakHours: string;
  sessionHistory: string;

  // Wardrobe, Shop & 3D Forest & Breathing
  skinsTab: string;
  accessoriesTab: string;
  equip: string;
  equipped: string;
  unequip: string;
  buy: string;
  unlockRoom: string;
  standardSet: string;
  forestTitle: string;
  waterDrops: string;
  fertilizerBags: string;
  buyWater: string;
  buyFertilizer: string;
  plantTree: string;
  waterTree: string;
  fertilizeTree: string;
  hydration: string;
  growthXp: string;
  thirsty: string;
  emptyPlot: string;
  plotLabel: string;
  softFascinationBreak: string;
  inhale: string;
  hold: string;
  exhale: string;
  breatheIn: string;
  holdSoftly: string;
  breatheOut: string;
}

const EN: Translations = {
  // Common
  save: 'Save',
  cancel: 'Cancel',
  close: 'Close',
  back: 'Back',
  delete: 'Delete',
  unlock: 'Unlock',
  lock: 'Lock',
  saved: 'Saved',
  loading: 'Loading...',
  enabled: 'Enabled',
  disabled: 'Disabled',
  socks: 'Socks',
  scarves: 'Scarves',
  days: 'days',

  // TitleBar & Top HUD
  sound: 'Sound',
  analytics: 'Analytics',
  settings: 'Settings',
  miniMode: 'Mini Mode',
  hideToTray: 'Hide to System Tray',
  minimize: 'Minimize',
  maximize: 'Maximize',
  languageToggle: 'Switch language (EN / VI)',
  streakTooltip: 'Daily Focus Streak (+10% Socks/day, max +50%)',
  socksTooltip: 'Socks Balance (1 focused minute = 1 Sock + streak bonus)',
  scarvesTooltip: 'Scarves Balance (Deep Work Mastery: 1 Scarf per 45m block)',
  warmingUpRoom: 'Warming up your cozy study room...',

  // Dock & Session HUD
  wardrobe: 'Wardrobe',
  focus: 'Focus',
  shopDecorate: 'Shop / Decorate',
  forest3d: '3D Forest',
  focusing: 'Focusing',
  breakPhase: 'Break',
  restorativeBreak: 'Restorative Break',
  breakRestHint: 'Rest your eyes and let your mind settle',
  elapsed: 'Elapsed',
  remaining: 'Remaining',
  finishFlow: 'Finish',
  cancelGrace: 'Cancel (Grace)',
  mindfulAbort: 'Mindful Abort',
  mindfulAbortTooltip: 'Emergency stop once per day without breaking your streak',
  giveUp: 'Give Up',
  confirmGiveUp: 'Confirm Give Up',
  breathing446: '4-4-6 Breathing',
  stopBreathing: 'Stop Breathing',
  skipBreak: 'Skip Break',
  completedTitle: 'Cozy focus complete!',
  completedSubtitle: 'Bean finished knitting your cozy reward.',
  failedTitle: 'Session interrupted',
  failedSubtitle: 'No streak lost — take a breath and try again when ready.',
  startAnother: 'Start Another Session',
  tryAgain: 'Try Again',
  dismiss: 'Dismiss',
  integrity: 'Integrity',
  intention: 'Intention',

  // First-Launch System Access Modal
  systemAccessModalTitle: 'Windows System Access for Deep Focus',
  systemAccessModalBody:
    'To reliably detect distraction apps and show the Shield Overlay above elevated Windows apps and games, Cozy Focus recommends running with Windows Administrator access.',
  continueStandardMode: 'Continue in Standard Mode',
  grantSystemAccessBtn: 'Grant System Access (Recommended)',
  requestingUac: 'Requesting UAC…',

  // Shield & Mini Widget
  deepFocusShield: 'Deep Focus Shield',
  strictFocusLock: 'Strict Focus Lock',
  gentleDrift: 'Gentle drift detected',
  blockedMinimized: 'Blocked app minimized',
  yourIntention: 'Your Intention',
  switchBackWork: 'Switch back to work to resume seamlessly',
  blockedStayMinimized: 'Blocked apps stay minimized while focusing',
  defaultIntentionFallback:
    'Stay with your current focus block — you are protecting your flow.',
  distractingWindow: 'Distracting Window',
  nudge: 'Nudge',
  grace: 'grace',
  miniExpand: 'Expand to Main Window',
  miniMute: 'Mute Audio',
  miniUnmute: 'Unmute Audio',

  // Focus Setup
  countdown: 'Countdown',
  flowtime: 'Flowtime',
  duration: 'Duration',
  autoBreak: 'Auto-Break',
  off: 'Off',
  focusTag: 'Focus Tag',
  newTag: '+ New Tag',
  microIntention: '1-Line Micro-Intention',
  intentionPlaceholder: 'What is the one concrete thing to finish?',
  quickBrainDump: 'Quick Brain Dump',
  deepFocusLabel: 'Deep Focus Shield',
  softModeBadge: 'Soft Mode (10s Grace)',
  strictModeBadge: 'Strict Mode (Auto-Minimize)',
  startSession: 'Start Focus Session',

  // Sound Mixer
  noiseTab: 'Noise (8)',
  ambienceTab: 'Ambience',
  musicTab: 'Music (2)',
  masterVolume: 'Master Volume',
  mute: 'Mute',
  unmute: 'Unmute',
  resetMix: 'Reset',
  presets: 'Soundscape Presets',
  savePreset: 'Save Preset',
  offlineLofi: 'Offline Rhodes Lo-fi',
  localFolder: 'Local Folder',
  pickFolder: 'Pick Folder',
  rescan: 'Rescan',
  bpm: 'BPM',
  shuffle: 'Shuffle',
  crossfade2s: '2s Crossfade',
  noiseWhite: 'White Noise',
  noiseWhiteHint: 'Flat spectrum — masks sudden office/street noises',
  noisePink: 'Pink Noise',
  noisePinkHint: 'Balanced -3 dB/oct — gentle waterfall floor',
  noiseBrown: 'Brown Noise',
  noiseBrownHint: 'Deep warm -6 dB/oct — ideal for coding & ADHD focus',
  noiseGreen: 'Green Noise',
  noiseGreenHint: '500 Hz bandpass — calm forest wind',
  noiseBlack: 'Black Noise',
  noiseBlackHint: 'Sub-bass <120 Hz — silent-floor grounding',
  noiseGrey: 'Grey Noise',
  noiseGreyHint: 'Equal-loudness weighted across human hearing',
  noiseBlue: 'Blue Noise',
  noiseBlueHint: 'Crisp +3 dB/oct — gentle afternoon alertness',
  noiseViolet: 'Violet Noise',
  noiseVioletHint: 'Soft high shimmer +6 dB/oct — tinnitus masking',
  ambientRain: 'Slow Rain on Window',
  ambientFireplace: 'Fireplace Crackle',
  ambientOcean: 'Ocean Waves',
  ambientCafe: 'Distant Café Murmur',
  ambientTrain: 'Night Train Ride',
  binauralBeats: 'Binaural Beats',
  binauralOff: 'Off',
  binauralBeta14: '14Hz Beta (Focus)',
  binauralGamma40: '40Hz Gamma (Synthesis)',
  binauralHeadphoneHint: 'Best with stereo headphones (-28 dB)',
  sfxKnitting: 'Knitting Needle Clicks',
  sfxChime: 'Completion Kalimba Chime',

  // Settings
  personalizeTab: 'Personalize',
  deepFocusTab: 'Deep Focus',
  audioTab: 'Offline Audio',
  backupTab: 'Data & Backup',
  languageLabel: 'Display Language',
  languageDesc: 'Switch all menus, labels, and overlays between English and Vietnamese.',
  english: 'English',
  vietnamese: 'Tiếng Việt',
  profileEconomy: 'Profile & Economy',
  beanName: 'Bean Name',
  currentStreak: 'Current Streak',
  socksBalance: 'Socks Balance',
  scarvesBalance: 'Scarves Balance',
  economyLocked: 'Locked by Admin PIN',
  adminUnlocked: 'Admin Unlocked',
  enterAdminPin: 'Enter Admin PIN',
  focusDefaults: 'Focus & Break Defaults',
  atmosphere: 'Room Atmosphere & Offline Lo-fi',
  circadianMode: 'Circadian Lighting',
  weatherTheme: 'Room Weather & Background Animation',
  systemSyncLabel: 'Sync Background with System Theme & Clock',
  systemSyncDesc:
    'Room & 3D forest skies react automatically to OS Light/Dark mode and local time.',
  vfxQualityLabel: '3D & VFX Quality',
  vfxQualityDesc:
    'Balance visual depth (volumetric light, particles, rain glass) and GPU battery usage.',
  vfxMinimal: 'Minimal',
  vfxStandard: 'Standard',
  vfxHigh: 'High',
  strictModeLabel: 'Strict Mode (Auto-Minimize)',
  strictModeDesc:
    'Immediately minimize blocked apps/tabs instead of showing the Soft 10s Grace Shield.',
  systemAccessLabel: 'Windows Elevated System Access',
  scanOpenApps: 'Scan Open Apps',
  addRule: 'Add Rule',
  freeDaysLeft: 'Free left',
  upkeepPerDay: 'Upkeep: 500 Socks/day',
  restore: 'Restore',
  cost2000: '-2,000 Socks',
  exportJson: 'Export JSON Backup',
  importJson: 'Import JSON Backup',
  licenseToastTitle: 'MIT License & Offline Privacy Verified',
  licenseToastBody:
    'Open-source MIT License (© 2026 kn-tc) • 100% local SQLite storage, zero telemetry. Full LICENSE.txt is included in your app folder.',
  viewLicense: 'View License',
  understood: 'Got it',
  licenseModalTitle: 'License & Open-Source Compliance',
  licenseModalSubtitle: 'Cozy Focus v1.1.0 • MIT License & Zero-Telemetry Guarantee',
  licensePrivacyPoint:
    '100% Local & Offline: All focus sessions, notes, settings, and audio stay on your device. No analytics, tracking, or background data uploads.',
  licenseFolderPoint:
    'Installed Copy: LICENSE.txt and THIRD_PARTY_NOTICES.txt are placed directly inside the Cozy Focus installation folder.',
  openSourceStack: 'Open-Source Libraries (MIT / ISC / OFL-1.1)',

  // Stats Modal
  kpiToday: 'Today',
  kpiWeek: 'This Week',
  kpiAllTime: 'All-Time',
  kpiStreak: 'Streak',
  kpiIntegrity: 'Avg Integrity',
  kpiCompleted: 'Completed',
  chart7d: '7 Days',
  chart30d: '30 Days',
  tagDistribution: 'Tag Distribution',
  peakHours: 'Peak Focus Hours (24h Integrity)',
  sessionHistory: 'Session History',

  // Wardrobe, Shop & 3D Forest & Breathing
  skinsTab: 'Skins',
  accessoriesTab: 'Accessories',
  equip: 'Equip',
  equipped: 'Equipped',
  unequip: 'Take Off',
  buy: 'Buy',
  unlockRoom: 'Unlock Room',
  standardSet: 'Standard Set',
  forestTitle: '3D Whispering Forest',
  waterDrops: 'Water Drops',
  fertilizerBags: 'Fertilizer Bags',
  buyWater: 'Buy +3 Water',
  buyFertilizer: 'Buy +1 Fertilizer',
  plantTree: 'Plant Tree',
  waterTree: 'Water Tree',
  fertilizeTree: 'Fertilize',
  hydration: 'Hydration',
  growthXp: 'Growth XP',
  thirsty: 'Thirsty',
  emptyPlot: 'Empty Soil Plot',
  plotLabel: 'Plot',
  softFascinationBreak: 'Soft Fascination Break',
  inhale: 'Inhale',
  hold: 'Hold',
  exhale: 'Exhale',
  breatheIn: 'Breathe in slowly...',
  holdSoftly: 'Hold gently...',
  breatheOut: 'Exhale and soften your shoulders...',
};

const VI: Translations = {
  // Common
  save: 'Lưu',
  cancel: 'Hủy',
  close: 'Đóng',
  back: 'Quay lại',
  delete: 'Xóa',
  unlock: 'Mở khóa',
  lock: 'Khóa',
  saved: 'Đã lưu',
  loading: 'Đang tải...',
  enabled: 'Đang bật',
  disabled: 'Đang tắt',
  socks: 'Tất',
  scarves: 'Khăn',
  days: 'ngày',

  // TitleBar & Top HUD
  sound: 'Âm thanh',
  analytics: 'Thống kê',
  settings: 'Cài đặt',
  miniMode: 'Cửa sổ nhỏ',
  hideToTray: 'Ẩn xuống khay hệ thống',
  minimize: 'Thu nhỏ',
  maximize: 'Phóng to',
  languageToggle: 'Chuyển ngôn ngữ (EN / VI)',
  streakTooltip: 'Chuỗi ngày tập trung (+10% Tất/ngày, tối đa +50%)',
  socksTooltip: 'Số dư Tất (1 phút tập trung = 1 Tất + thưởng chuỗi)',
  scarvesTooltip: 'Số dư Khăn (Chuyên sâu: 1 Khăn mỗi block 45 phút)',
  warmingUpRoom: 'Đang làm ấm căn phòng học tập của bạn...',

  // Dock & Session HUD
  wardrobe: 'Tủ đồ',
  focus: 'Tập trung',
  shopDecorate: 'Cửa hàng / Decor',
  forest3d: 'Rừng 3D',
  focusing: 'Đang tập trung',
  breakPhase: 'Nghỉ ngơi',
  restorativeBreak: 'Nghỉ phục hồi',
  breakRestHint: 'Thư giãn đôi mắt và để tâm trí lắng dịu',
  elapsed: 'Đã trôi qua',
  remaining: 'Còn lại',
  finishFlow: 'Hoàn thành',
  cancelGrace: 'Hủy (Miễn phạt)',
  mindfulAbort: 'Dừng chánh niệm',
  mindfulAbortTooltip: 'Dừng khẩn cấp 1 lần/ngày mà không mất chuỗi',
  giveUp: 'Bỏ cuộc',
  confirmGiveUp: 'Xác nhận bỏ cuộc',
  breathing446: 'Thở 4-4-6',
  stopBreathing: 'Dừng bài thở',
  skipBreak: 'Bỏ qua nghỉ',
  completedTitle: 'Hoàn thành phiên tập trung!',
  completedSubtitle: 'Bean đã đan xong phần thưởng ấm áp cho bạn.',
  failedTitle: 'Phiên tập trung bị gián đoạn',
  failedSubtitle: 'Không mất chuỗi ngày — hãy hít thở sâu và thử lại khi sẵn sàng.',
  startAnother: 'Bắt đầu phiên mới',
  tryAgain: 'Thử lại',
  dismiss: 'Đóng lại',
  integrity: 'Độ tập trung',
  intention: 'Mục tiêu',

  // First-Launch System Access Modal
  systemAccessModalTitle: 'Cấp quyền hệ thống Windows cho Deep Focus',
  systemAccessModalBody:
    'Để phát hiện ổn định các ứng dụng gây xao nhãng và hiển thị Khiên nhắc trên cả ứng dụng/game chạy quyền cao, Cozy Focus khuyến nghị chạy với quyền Quản trị Windows (Admin).',
  continueStandardMode: 'Tiếp tục chế độ Thường',
  grantSystemAccessBtn: 'Cấp quyền hệ thống (Khuyên dùng)',
  requestingUac: 'Đang yêu cầu UAC…',

  // Shield & Mini Widget
  deepFocusShield: 'Khiên Tập Trung Sâu',
  strictFocusLock: 'Khóa Tập Trung Nghiêm Ngặt',
  gentleDrift: 'Phát hiện xao nhãng nhẹ',
  blockedMinimized: 'Đã thu nhỏ ứng dụng bị chặn',
  yourIntention: 'Mục tiêu của bạn',
  switchBackWork: 'Quay lại cửa sổ làm việc để tiếp tục êm ái',
  blockedStayMinimized: 'Ứng dụng bị chặn sẽ tự ẩn trong lúc tập trung',
  defaultIntentionFallback:
    'Quay lại khối tập trung hiện tại — bạn đang bảo vệ trạng thái dòng chảy.',
  distractingWindow: 'Cửa sổ gây xao nhãng',
  nudge: 'Nhắc lần',
  grace: 'ân hạn',
  miniExpand: 'Mở rộng cửa sổ chính',
  miniMute: 'Tắt tiếng',
  miniUnmute: 'Bật tiếng',

  // Focus Setup
  countdown: 'Đếm ngược',
  flowtime: 'Flowtime (Đếm xuôi)',
  duration: 'Thời lượng',
  autoBreak: 'Tự nghỉ giải lao',
  off: 'Tắt',
  focusTag: 'Nhãn công việc',
  newTag: '+ Nhãn mới',
  microIntention: 'Mục tiêu cụ thể (1 dòng)',
  intentionPlaceholder: 'Một việc cụ thể bạn muốn hoàn thành xong là gì?',
  quickBrainDump: 'Ghi chú xả đầu nhanh',
  deepFocusLabel: 'Khiên Tập Trung Sâu',
  softModeBadge: 'Chế độ Mềm (Ân hạn 10s)',
  strictModeBadge: 'Chế độ Chặt (Tự ẩn app)',
  startSession: 'Bắt đầu tập trung',

  // Sound Mixer
  noiseTab: 'Nhiễu (8)',
  ambienceTab: 'Môi trường',
  musicTab: 'Nhạc (2)',
  masterVolume: 'Âm lượng tổng',
  mute: 'Tắt tiếng',
  unmute: 'Bật tiếng',
  resetMix: 'Đặt lại',
  presets: 'Preset âm thanh',
  savePreset: 'Lưu Preset',
  offlineLofi: 'Nhạc Rhodes Lo-fi Offline',
  localFolder: 'Thư mục nhạc máy',
  pickFolder: 'Chọn thư mục',
  rescan: 'Quét lại',
  bpm: 'BPM',
  shuffle: 'Trộn bài',
  crossfade2s: 'Chuyển mượt 2s',
  noiseWhite: 'Nhiễu Trắng (White)',
  noiseWhiteHint: 'Phổ phẳng — che lấp tiếng ồn văn phòng/đường phố đột ngột',
  noisePink: 'Nhiễu Hồng (Pink)',
  noisePinkHint: 'Cân bằng -3 dB/oct — cảm giác như thác nước dịu nhẹ',
  noiseBrown: 'Nhiễu Nâu (Brown)',
  noiseBrownHint: 'Trầm ấm -6 dB/oct — lý tưởng cho lập trình & tập trung sâu',
  noiseGreen: 'Nhiễu Xanh Lá (Green)',
  noiseGreenHint: 'Lọc dải 500 Hz — tiếng gió rừng êm ái',
  noiseBlack: 'Nhiễu Đen (Black)',
  noiseBlackHint: 'Siêu trầm <120 Hz — nền êm sâu không có tiếng rít',
  noiseGrey: 'Nhiễu Xám (Grey)',
  noiseGreyHint: 'Cân bằng theo thính giác người nghe ở mọi tần số',
  noiseBlue: 'Nhiễu Xanh Dương (Blue)',
  noiseBlueHint: 'Sắc nét +3 dB/oct — giữ tỉnh táo cho buổi chiều buồn ngủ',
  noiseViolet: 'Nhiễu Tím (Violet)',
  noiseVioletHint: 'Dải cao mượt +6 dB/oct — hỗ trợ che tiếng ù tai',
  ambientRain: 'Mưa rơi nhẹ bên cửa sổ',
  ambientFireplace: 'Lò sưởi tí tách',
  ambientOcean: 'Sóng biển rì rào',
  ambientCafe: 'Quán cà phê xa xăm',
  ambientTrain: 'Chuyến tàu đêm',
  binauralBeats: 'Sóng não Binaural',
  binauralOff: 'Tắt',
  binauralBeta14: '14Hz Beta (Tư duy)',
  binauralGamma40: '40Hz Gamma (Tổng hợp)',
  binauralHeadphoneHint: 'Hiệu quả nhất khi dùng tai nghe stereo (-28 dB)',
  sfxKnitting: 'Tiếng kim đan len',
  sfxChime: 'Chuông Kalimba hoàn thành',

  // Settings
  personalizeTab: 'Cá nhân hóa',
  deepFocusTab: 'Chặn xao nhãng',
  audioTab: 'Âm thanh Offline',
  backupTab: 'Dữ liệu & Sao lưu',
  languageLabel: 'Ngôn ngữ hiển thị',
  languageDesc: 'Chuyển đổi toàn bộ giao diện giữa Tiếng Anh và Tiếng Việt.',
  english: 'English',
  vietnamese: 'Tiếng Việt',
  profileEconomy: 'Hồ sơ & Tài nguyên',
  beanName: 'Tên bé Bean',
  currentStreak: 'Chuỗi ngày hiện tại',
  socksBalance: 'Số dư Tất',
  scarvesBalance: 'Số dư Khăn',
  economyLocked: 'Đã khóa bằng PIN Admin',
  adminUnlocked: 'Đã mở khóa Admin',
  enterAdminPin: 'Nhập mã PIN Admin',
  focusDefaults: 'Mặc định Tập trung & Nghỉ',
  atmosphere: 'Không gian phòng & Nhạc Lo-fi',
  circadianMode: 'Ánh sáng theo giờ',
  weatherTheme: 'Thời tiết & Hiệu ứng nền động',
  systemSyncLabel: 'Đồng bộ nền theo Hệ thống & Giờ máy',
  systemSyncDesc:
    'Ánh sáng phòng và bầu trời Rừng 3D tự động đổi theo Dark/Light Mode của máy và giờ địa phương.',
  vfxQualityLabel: 'Chất lượng đồ họa 3D & Hiệu ứng',
  vfxQualityDesc:
    'Cân bằng chiều sâu 3D (tia nắng, hạt bụi, kính mưa) và hiệu năng GPU.',
  vfxMinimal: 'Tối giản',
  vfxStandard: 'Tiêu chuẩn',
  vfxHigh: 'Cao',
  strictModeLabel: 'Chế độ Chặt (Tự thu nhỏ app)',
  strictModeDesc:
    'Tự động thu nhỏ ngay ứng dụng/tab bị chặn thay vì chỉ hiện Khiên nhắc mềm 10 giây.',
  systemAccessLabel: 'Quyền Hệ thống Windows (Admin)',
  scanOpenApps: 'Quét ứng dụng đang mở',
  addRule: 'Thêm quy tắc',
  freeDaysLeft: 'Còn miễn phí',
  upkeepPerDay: 'Duy trì: 500 Tất/ngày',
  restore: 'Khôi phục',
  cost2000: '-2.000 Tất',
  exportJson: 'Xuất file sao lưu JSON',
  importJson: 'Nhập file sao lưu JSON',
  licenseToastTitle: 'Tuân thủ Giấy phép MIT & Bảo mật Offline',
  licenseToastBody:
    'Giấy phép mã nguồn mở MIT (© 2026 kn-tc) • Lưu trữ SQLite cục bộ 100%, không thu thập dữ liệu. Tệp LICENSE.txt nằm ngay trong thư mục cài đặt.',
  viewLicense: 'Xem Giấy phép',
  understood: 'Đã hiểu',
  licenseModalTitle: 'Giấy phép & Tuân thủ Mã nguồn mở',
  licenseModalSubtitle:
    'Cozy Focus v1.1.0 • Giấy phép MIT & Cam kết không thu thập dữ liệu',
  licensePrivacyPoint:
    '100% Cục bộ & Ngoại tuyến: Mọi phiên tập trung, ghi chú, cài đặt và nhạc đều lưu trên máy bạn. Không theo dõi, không gửi dữ liệu ra ngoài.',
  licenseFolderPoint:
    'Bản lưu tại máy: Tệp LICENSE.txt và THIRD_PARTY_NOTICES.txt được đặt trực tiếp trong thư mục cài đặt Cozy Focus.',
  openSourceStack: 'Thư viện Mã nguồn mở tuân thủ (MIT / ISC / OFL-1.1)',

  // Stats Modal
  kpiToday: 'Hôm nay',
  kpiWeek: 'Tuần này',
  kpiAllTime: 'Tổng cộng',
  kpiStreak: 'Chuỗi ngày',
  kpiIntegrity: 'Độ tập trung TB',
  kpiCompleted: 'Phiên xong',
  chart7d: '7 ngày',
  chart30d: '30 ngày',
  tagDistribution: 'Phân bổ theo Nhãn',
  peakHours: 'Khung giờ Vàng (24h)',
  sessionHistory: 'Lịch sử phiên tập trung',

  // Wardrobe, Shop & 3D Forest & Breathing
  skinsTab: 'Trang phục',
  accessoriesTab: 'Phụ kiện',
  equip: 'Đeo',
  equipped: 'Đang dùng',
  unequip: 'Tháo ra',
  buy: 'Mua',
  unlockRoom: 'Mở khóa phòng',
  standardSet: 'Bộ tiêu chuẩn',
  forestTitle: 'Rừng Thì Thầm 3D',
  waterDrops: 'Giọt nước',
  fertilizerBags: 'Bao phân bón',
  buyWater: 'Mua +3 Nước',
  buyFertilizer: 'Mua +1 Phân bón',
  plantTree: 'Trồng cây',
  waterTree: 'Tưới nước',
  fertilizeTree: 'Bón phân',
  hydration: 'Độ ẩm',
  growthXp: 'Điểm lớn (XP)',
  thirsty: 'Đang khát nước',
  emptyPlot: 'Ô đất trống',
  plotLabel: 'Ô đất',
  softFascinationBreak: 'Thở thư giãn phục hồi',
  inhale: 'Hít vào',
  hold: 'Giữ nhẹ',
  exhale: 'Thở ra',
  breatheIn: 'Hít vào thật chậm...',
  holdSoftly: 'Giữ hơi thở êm ái...',
  breatheOut: 'Thở ra chậm rãi, thả lỏng đôi vai...',
};

const DICTIONARIES: Record<AppLanguage, Translations> = {
  en: EN,
  vi: VI,
};

const ROOM_NAMES_VI: Record<string, string> = {
  office: 'Phòng Làm Việc',
  forest_3d: 'Rừng Thì Thầm 3D',
  living_room: 'Phòng Khách Ấm',
  garden: 'Khu Vườn Nhỏ',
  cafe_corner: 'Góc Cà Phê',
  library: 'Thư Viện Ấm Cúng',
  rooftop_loft: 'Gác Mái Ngày Mưa',
  sakura_courtyard: 'Sân Vườn Hoa Anh Đào',
};

const TREE_SPECIES_VI: Record<TreeSpeciesId, string> = {
  pine: 'Thông Xanh Ấm Áp',
  sakura: 'Hoa Anh Đào',
  ginkgo: 'Bạch Quả Vàng',
  willow: 'Liễu Rủ Bờ Hồ',
  oak: 'Sồi Cổ Thụ',
  bamboo: 'Rừng Trúc Xanh',
};

const STAGE_LABELS: Record<AppLanguage, Record<TreeGrowthStage, string>> = {
  en: {
    0: 'Seedling',
    1: 'Sprout',
    2: 'Sapling',
    3: 'Blooming',
    4: 'Ancient Spirit',
  },
  vi: {
    0: 'Hạt mầm',
    1: 'Chồi non',
    2: 'Cây con',
    3: 'Đơm hoa',
    4: 'Cổ thụ Linh thiêng',
  },
};

export function getTranslations(lang: AppLanguage): Translations {
  return DICTIONARIES[lang] ?? EN;
}

export function localizeRoomName(
  roomId: string,
  fallback: string,
  lang: AppLanguage
): string {
  if (lang === 'vi' && ROOM_NAMES_VI[roomId]) {
    return ROOM_NAMES_VI[roomId];
  }
  return fallback;
}

export function localizeTreeSpecies(
  speciesId: TreeSpeciesId,
  fallback: string,
  lang: AppLanguage
): string {
  if (lang === 'vi' && TREE_SPECIES_VI[speciesId]) {
    return TREE_SPECIES_VI[speciesId];
  }
  return fallback;
}

export function localizeStageLabel(
  stage: TreeGrowthStage,
  lang: AppLanguage
): string {
  return STAGE_LABELS[lang]?.[stage] ?? STAGE_LABELS.en[stage];
}

export function useTranslation(): {
  lang: AppLanguage;
  t: Translations;
} {
  const lang = useFocusStore((s) => s.settings.language ?? 'en');
  return {
    lang,
    t: getTranslations(lang),
  };
}

export const useT = useTranslation;
