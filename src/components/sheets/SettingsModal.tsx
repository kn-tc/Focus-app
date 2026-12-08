import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  CloudRain,
  Copy,
  Database,
  Download,
  Flower2,
  FolderOpen,
  Gauge,
  Globe,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Sun,
  Trash2,
  Unlock,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  AppLanguage,
  BlockedAppRule,
  CircadianOverride,
  OpenAppInfo,
  VfxQuality,
  WeatherEffect,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import { soundEngine } from '../../core/soundEngine';
import { useT } from '../../core/i18n';
import { triggerOpenLicenseModal } from '../LicenseComplianceNotice';

// ============================================================================
// Cozy Focus — Settings Modal (Full Bilingual EN / VI)
// Personalize (Language + Custom Params), Deep Focus Shield, Offline Audio, Data
// ============================================================================

export interface SettingsModalProps {
  /** Override open state; defaults to Zustand activeSheet === 'settings' */
  isOpen?: boolean;
  /** Override close handler; defaults to Zustand setActiveSheet('none') */
  onClose?: () => void;
}

type SettingsTab = 'personalize' | 'shield' | 'audio' | 'data';

const BROWSER_PROCESSES = new Set([
  'chrome.exe',
  'msedge.exe',
  'firefox.exe',
  'brave.exe',
  'opera.exe',
  'vivaldi.exe',
  'arc.exe',
]);

const DEFAULT_BROWSER_REGEX = 'YouTube|Facebook|TikTok|Instagram|Reddit';
const FLOWTIME_RATIOS = [3, 4, 5, 6, 7, 8] as const;
const RULE_MUTATION_COST = 2000;

function parseRegexTokens(regex: string | null | undefined): string[] {
  if (!regex || !regex.trim()) return [];
  return regex
    .split('|')
    .map((t) => t.trim())
    .filter(Boolean);
}

function getLocalTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getRemainingFreeDays(freeUntilDate?: string | null): number | null {
  if (!freeUntilDate) return null;
  const todayStr = getLocalTodayIso();
  const [ty, tm, td] = todayStr.split('-').map(Number);
  const [fy, fm, fd] = freeUntilDate.split('-').map(Number);
  if (!ty || !tm || !td || !fy || !fm || !fd) return null;
  const todayUtc = Date.UTC(ty, tm - 1, td);
  const freeUtc = Date.UTC(fy, fm - 1, fd);
  return Math.round((freeUtc - todayUtc) / 86_400_000);
}

function normalizeProcessName(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return /\.exe$/i.test(trimmed) ? trimmed : `${trimmed}.exe`;
}

function validateRegexPattern(pattern: string): string | null {
  if (!pattern.trim()) return null;
  try {
    new RegExp(pattern, 'i');
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : 'Invalid regular expression.';
  }
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen: isOpenProp,
  onClose: onCloseProp,
}) => {
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const profile = useFocusStore((s) => s.profile);
  const blockedApps = useFocusStore((s) => s.blockedApps);
  const addOrMergeBlockedApp = useFocusStore((s) => s.addOrMergeBlockedApp);
  const mutateBlockedRule = useFocusStore((s) => s.mutateBlockedRule);
  const musicFolderPath = useFocusStore((s) => s.musicFolderPath);
  const localTracks = useFocusStore((s) => s.localTracks);
  const selectLocalMusicFolder = useFocusStore((s) => s.selectLocalMusicFolder);
  const refreshLocalTracks = useFocusStore((s) => s.refreshLocalTracks);
  const settings = useFocusStore((s) => s.settings);
  const systemTheme = useFocusStore((s) => s.systemTheme);
  const updateSetting = useFocusStore((s) => s.updateSetting);
  const updateSettings = useFocusStore((s) => s.updateSettings);
  const updateUserCustomParams = useFocusStore((s) => s.updateUserCustomParams);
  const isPortable = useFocusStore((s) => s.isPortable);
  const dataDirectory = useFocusStore((s) => s.dataDirectory);
  const applyBootstrap = useFocusStore((s) => s.applyBootstrap);

  const { lang, t } = useT();
  const isVi = lang === 'vi';

  const isOpen = isOpenProp ?? activeSheet === 'settings';
  const handleClose = useCallback(() => {
    if (onCloseProp) {
      onCloseProp();
    } else {
      setActiveSheet('none');
    }
  }, [onCloseProp, setActiveSheet]);

  const [tab, setTab] = useState<SettingsTab>('personalize');

  // Personalize / Custom User Parameters draft state
  const [beanNameDraft, setBeanNameDraft] = useState(profile?.beanName ?? 'Bean');
  const [socksDraft, setSocksDraft] = useState(
    String(profile?.socksBalance ?? 5000)
  );
  const [scarvesDraft, setScarvesDraft] = useState(
    String(profile?.scarvesBalance ?? 0)
  );
  const [streakDraft, setStreakDraft] = useState(
    String(profile?.currentStreak ?? 0)
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedToast, setProfileSavedToast] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Admin PIN (4117) lock for Economy & Streak overrides
  const [adminUnlockedPin, setAdminUnlockedPin] = useState<string | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [verifyingPin, setVerifyingPin] = useState(false);

  // Windows System Access status
  const [systemStatus, setSystemStatus] = useState<{
    isAdmin: boolean;
    isPackaged: boolean;
  } | null>(null);
  const [requestingElevation, setRequestingElevation] = useState(false);
  const [elevationMsg, setElevationMsg] = useState<string | null>(null);

  // Focus/Break/Lo-fi defaults draft
  const [focusMinDraft, setFocusMinDraft] = useState(
    settings.defaultFocusMinutes || 25
  );
  const [breakMinDraft, setBreakMinDraft] = useState(
    settings.defaultBreakMinutes || 5
  );
  const [lofiBpmDraft, setLofiBpmDraft] = useState(settings.lofiBpm || 70);

  // Deep Focus Shield state
  const [newExe, setNewExe] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newTitleRegex, setNewTitleRegex] = useState('');
  const [ruleError, setRuleError] = useState<string | null>(null);
  const [ruleBanner, setRuleBanner] = useState<{
    kind: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);
  const [ruleBusyKey, setRuleBusyKey] = useState<string | null>(null);
  const [isScanningApps, setIsScanningApps] = useState(false);
  const [openApps, setOpenApps] = useState<OpenAppInfo[] | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // Backup feedback state
  const [backupBusy, setBackupBusy] = useState<'export' | 'import' | null>(
    null
  );
  const [backupBanner, setBackupBanner] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const [copiedPath, setCopiedPath] = useState(false);

  const circadianOptions: {
    id: CircadianOverride;
    label: string;
    sub: string;
  }[] = [
    { id: 'auto', label: isVi ? 'Tự động' : 'Auto', sub: isVi ? 'Theo giờ' : 'Local time' },
    { id: 'dawn', label: isVi ? 'Bình minh' : 'Dawn', sub: isVi ? 'Hồng đào' : 'Soft peach' },
    { id: 'morning', label: isVi ? 'Sáng' : 'Morning', sub: isVi ? 'Nắng sớm' : 'Crisp sunlit' },
    { id: 'afternoon', label: isVi ? 'Chiều' : 'Afternoon', sub: isVi ? 'Nắng ấm' : 'Warm daylight' },
    { id: 'golden', label: isVi ? 'Hoàng hôn' : 'Golden Hour', sub: isVi ? 'Hổ phách' : 'Amber glow' },
    { id: 'night', label: isVi ? 'Đêm ấm' : 'Cozy Night', sub: isVi ? 'Đèn ngủ' : 'Lamp glow' },
  ];

  const weatherOptions: {
    id: WeatherEffect;
    label: string;
    sub: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { id: 'auto', label: isVi ? 'Tự động' : 'Auto', sub: isVi ? 'Theo phòng' : 'By room', icon: Sparkles },
    { id: 'clear', label: isVi ? 'Trong lành' : 'Clear', sub: isVi ? 'Nắng dịu' : 'Calm sunlit', icon: Sun },
    { id: 'rain', label: isVi ? 'Mưa' : 'Rain', sub: isVi ? 'Hạt mưa' : 'Cozy streaks', icon: CloudRain },
    { id: 'snow', label: isVi ? 'Tuyết' : 'Snow', sub: isVi ? 'Tuyết rơi' : 'Soft drift', icon: Snowflake },
    { id: 'sakura', label: isVi ? 'Anh đào' : 'Sakura', sub: isVi ? 'Cánh hoa' : 'Petals', icon: Flower2 },
    { id: 'fireflies', label: isVi ? 'Đom đóm' : 'Fireflies', sub: isVi ? 'Lấp lánh' : 'Night glow', icon: Sparkles },
  ];

  useEffect(() => {
    if (!isOpen) return;
    if (profile) {
      setBeanNameDraft(profile.beanName);
      setSocksDraft(String(profile.socksBalance));
      setScarvesDraft(String(profile.scarvesBalance));
      setStreakDraft(String(profile.currentStreak));
    }
    setFocusMinDraft(settings.defaultFocusMinutes || 25);
    setBreakMinDraft(settings.defaultBreakMinutes || 5);
    setLofiBpmDraft(settings.lofiBpm || 70);
    setProfileError(null);
    setElevationMsg(null);
    void window.focusApi?.getSystemAccessStatus?.().then(setSystemStatus);
  }, [isOpen, profile, settings]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const enabledRulesCount = useMemo(
    () => blockedApps.filter((r) => r.isEnabled).length,
    [blockedApps]
  );

  // --- Personalize / Language / Custom Params Handlers ---

  const handleLanguageChange = (nextLang: AppLanguage) => {
    void updateSettings({ language: nextLang });
  };

  const handleUnlockAdmin = async () => {
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setPinError(isVi ? 'Vui lòng nhập mã PIN Admin.' : 'Enter Admin PIN.');
      return;
    }
    setVerifyingPin(true);
    setPinError(null);
    try {
      const valid = await window.focusApi.verifyAdminPin(trimmed);
      if (valid) {
        setAdminUnlockedPin(trimmed);
        setPinInput('');
      } else {
        setPinError(isVi ? 'Mã PIN Admin không đúng.' : 'Incorrect Admin PIN.');
      }
    } catch {
      setPinError(
        isVi ? 'Không thể xác thực mã PIN.' : 'Failed to verify Admin PIN.'
      );
    } finally {
      setVerifyingPin(false);
    }
  };

  const handleLockAdmin = () => {
    setAdminUnlockedPin(null);
    setPinInput('');
    setPinError(null);
    if (profile) {
      setSocksDraft(String(profile.socksBalance));
      setScarvesDraft(String(profile.scarvesBalance));
      setStreakDraft(String(profile.currentStreak));
    }
  };

  const handleRequestSystemAccess = async () => {
    setRequestingElevation(true);
    setElevationMsg(null);
    try {
      const res = await window.focusApi.requestSystemAccess();
      if (!res.ok) {
        setElevationMsg(
          res.error ??
            (isVi
              ? 'Không thể nâng quyền quản trị.'
              : 'Could not elevate app permissions.')
        );
      } else if (!res.data?.relaunching) {
        setSystemStatus((prev) =>
          prev
            ? { ...prev, isAdmin: true }
            : { isAdmin: true, isPackaged: true }
        );
      }
    } catch (err) {
      setElevationMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setRequestingElevation(false);
    }
  };

  const handleSaveProfileParams = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedToast(false);
    setProfileError(null);
    try {
      const trimmedName = beanNameDraft.trim() || 'Bean';
      if (adminUnlockedPin) {
        const socksVal = Math.max(
          0,
          Math.min(9999999, Math.floor(Number.parseInt(socksDraft, 10) || 0))
        );
        const scarvesVal = Math.max(
          0,
          Math.min(999999, Math.floor(Number.parseInt(scarvesDraft, 10) || 0))
        );
        const streakVal = Math.max(
          0,
          Math.min(9999, Math.floor(Number.parseInt(streakDraft, 10) || 0))
        );

        await updateUserCustomParams({
          beanName: trimmedName,
          socksBalance: socksVal,
          scarvesBalance: scarvesVal,
          currentStreak: streakVal,
          adminPin: adminUnlockedPin,
        });

        setSocksDraft(String(socksVal));
        setScarvesDraft(String(scarvesVal));
        setStreakDraft(String(streakVal));
      } else {
        await updateUserCustomParams({
          beanName: trimmedName,
        });
      }

      setProfileSavedToast(true);
      window.setTimeout(() => setProfileSavedToast(false), 2200);
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Lưu thay đổi thất bại.'
            : 'Failed to save profile changes.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const adjustSocksDraft = (mode: 'set' | 'add', amount: number) => {
    const current = Math.max(0, Number.parseInt(socksDraft, 10) || 0);
    const next = mode === 'set' ? amount : current + amount;
    setSocksDraft(String(Math.max(0, next)));
  };

  const adjustScarvesDraft = (delta: number) => {
    const current = Math.max(0, Number.parseInt(scarvesDraft, 10) || 0);
    setScarvesDraft(String(Math.max(0, current + delta)));
  };

  const handleFocusDefaultChange = (mins: number) => {
    const clamped = Math.max(5, Math.min(120, Math.round(mins / 5) * 5));
    setFocusMinDraft(clamped);
    void updateSettings({ defaultFocusMinutes: clamped });
  };

  const handleBreakDefaultChange = (mins: number) => {
    const clamped = Math.max(5, Math.min(30, Math.round(mins)));
    setBreakMinDraft(clamped);
    void updateSettings({
      defaultBreakMinutes: clamped,
      autoBreakMinutes: clamped,
    });
  };

  const handleFlowtimeRatioChange = (ratio: number) => {
    const clamped = Math.max(3, Math.min(8, Math.round(ratio)));
    void updateSettings({ flowtimeBreakRatio: clamped });
  };

  const handleCircadianChange = (override: CircadianOverride) => {
    void updateSettings({ circadianOverride: override });
  };

  const handleWeatherChange = (effect: WeatherEffect) => {
    void updateSettings({ roomBackgroundTheme: effect });
  };

  const handleLofiBpmChange = (bpm: number) => {
    const clamped = Math.max(60, Math.min(90, Math.round(bpm)));
    setLofiBpmDraft(clamped);
    soundEngine.setLofiBpm(clamped);
  };

  const commitLofiBpm = (bpm: number) => {
    const clamped = Math.max(60, Math.min(90, Math.round(bpm)));
    soundEngine.setLofiBpm(clamped);
    void updateSettings({ lofiBpm: clamped });
  };

  // --- Deep Focus Rules Handlers (Rule Commitment & Upkeep) ---

  const socksBalance = profile?.socksBalance ?? 0;

  const runRuleMutation = async (
    key: string,
    input: Parameters<typeof mutateBlockedRule>[0]
  ) => {
    if (ruleBusyKey) return;
    setRuleError(null);
    setRuleBanner(null);

    const isPaidAction =
      input.action === 'disable_rule' ||
      input.action === 'delete_rule' ||
      input.action === 'remove_token';

    if (isPaidAction && socksBalance < RULE_MUTATION_COST) {
      setRuleBanner({
        kind: 'error',
        message: isVi
          ? `Cần ${RULE_MUTATION_COST.toLocaleString()} ${t.socks} để tắt hoặc xóa quy tắc/từ khóa chặn (hiện bạn có ${socksBalance.toLocaleString()} ${t.socks}).`
          : `Need ${RULE_MUTATION_COST.toLocaleString()} Socks to disable or remove a blocking rule/keyword (you currently have ${socksBalance.toLocaleString()} Socks).`,
      });
      return;
    }

    setRuleBusyKey(key);
    try {
      const res = await mutateBlockedRule(input);
      if (!res.ok) {
        setRuleBanner({
          kind: 'error',
          message:
            res.error ??
            (isVi
              ? 'Không thể cập nhật quy tắc chặn.'
              : 'Could not update blocking rule.'),
        });
        return;
      }
      const charged = res.data?.socksCharged ?? 0;
      const defaultMsg =
        res.data?.message ||
        (charged > 0
          ? isVi
            ? `Đã cập nhật quy tắc (-${charged.toLocaleString()} ${t.socks}).`
            : `Updated rule (-${charged.toLocaleString()} Socks).`
          : isVi
            ? 'Đã cập nhật quy tắc (Miễn phí).'
            : 'Rule updated (Free).');
      setRuleBanner({
        kind: charged > 0 ? 'info' : 'success',
        message: defaultMsg,
      });
    } catch (err) {
      setRuleBanner({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : isVi
              ? 'Cập nhật quy tắc thất bại.'
              : 'Failed to update blocking rule.',
      });
    } finally {
      setRuleBusyKey(null);
    }
  };

  const handleToggleRule = async (rule: BlockedAppRule) => {
    await runRuleMutation(`toggle:${rule.processName}`, {
      processName: rule.processName,
      action: rule.isEnabled ? 'disable_rule' : 'enable_rule',
    });
  };

  const handleDeleteRule = async (processName: string) => {
    await runRuleMutation(`delete:${processName}`, {
      processName,
      action: 'delete_rule',
    });
  };

  const handleRemoveToken = async (processName: string, token: string) => {
    await runRuleMutation(`token:${processName}:${token}`, {
      processName,
      token,
      action: 'remove_token',
    });
  };

  const handleRestoreDefault = async (processName: string) => {
    await runRuleMutation(`restore:${processName}`, {
      processName,
      action: 'restore_default',
    });
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError(null);
    setRuleBanner(null);

    const normalized = normalizeProcessName(newExe);
    if (!normalized) {
      setRuleError(
        isVi
          ? 'Nhập tên tiến trình Windows (VD: Discord.exe).'
          : 'Enter a Windows process name (e.g. Discord.exe).'
      );
      return;
    }

    const regexErr = validateRegexPattern(newTitleRegex);
    if (regexErr) {
      setRuleError(
        isVi
          ? `Biểu thức từ khóa không hợp lệ: ${regexErr}`
          : `Invalid tab-title regex: ${regexErr}`
      );
      return;
    }

    const displayName =
      newDisplayName.trim() || normalized.replace(/\.exe$/i, '');
    const regexClean = newTitleRegex.trim() || null;

    setRuleBusyKey('add:form');
    try {
      const res = await addOrMergeBlockedApp({
        processName: normalized,
        displayName,
        matchWindowTitleRegex: regexClean,
      });
      if (!res.ok) {
        setRuleError(
          res.error ??
            (isVi
              ? 'Không thể thêm quy tắc chặn.'
              : 'Could not add blocking rule.')
        );
        return;
      }
      setRuleBanner({
        kind: 'success',
        message:
          res.data?.message ||
          (isVi
            ? `Đã thêm quy tắc chặn cho ${normalized}.`
            : `Added blocking rule for ${normalized}.`),
      });
      setNewExe('');
      setNewDisplayName('');
      setNewTitleRegex('');
    } finally {
      setRuleBusyKey(null);
    }
  };

  const handleScanOpenApps = async () => {
    if (!window.focusApi) return;
    setIsScanningApps(true);
    setScanError(null);
    try {
      const apps = await window.focusApi.listOpenApps();
      const deduped = new Map<string, OpenAppInfo>();
      for (const app of apps) {
        const key = app.processName.toLowerCase();
        if (!deduped.has(key)) {
          deduped.set(key, app);
        }
      }
      setOpenApps(Array.from(deduped.values()));
    } catch (err) {
      setScanError(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể quét ứng dụng đang mở.'
            : 'Could not scan open Windows apps.'
      );
    } finally {
      setIsScanningApps(false);
    }
  };

  const handleQuickBlockOpenApp = async (app: OpenAppInfo) => {
    const normalized = normalizeProcessName(app.processName);
    const isBrowser = BROWSER_PROCESSES.has(normalized.toLowerCase());
    const existing = blockedApps.find(
      (r) => r.processName.toLowerCase() === normalized.toLowerCase()
    );

    if (existing) {
      if (!existing.isEnabled) {
        await runRuleMutation(`enable:${existing.processName}`, {
          processName: existing.processName,
          action: 'enable_rule',
        });
      } else {
        setRuleBanner({
          kind: 'info',
          message: isVi
            ? `${existing.processName} hiện đã được chặn.`
            : `${existing.processName} is already actively blocked.`,
        });
      }
      return;
    }

    const baseName = normalized.replace(/\.exe$/i, '');
    setRuleBusyKey(`scan:${normalized}`);
    try {
      const res = await addOrMergeBlockedApp({
        processName: normalized,
        displayName: isBrowser ? `${baseName} Distraction Tabs` : baseName,
        matchWindowTitleRegex: isBrowser ? DEFAULT_BROWSER_REGEX : null,
      });
      if (res.ok) {
        setRuleBanner({
          kind: 'success',
          message:
            res.data?.message ||
            (isVi
              ? `Đã chặn ${normalized} (Miễn phí).`
              : `Blocked ${normalized} (Free).`),
        });
      } else {
        setRuleBanner({
          kind: 'error',
          message:
            res.error ??
            (isVi ? 'Không thể thêm quy tắc.' : 'Could not add rule.'),
        });
      }
    } finally {
      setRuleBusyKey(null);
    }
  };

  // --- Backup Handlers ---

  const handleExportBackup = async () => {
    if (!window.focusApi) return;
    setBackupBusy('export');
    setBackupBanner(null);
    try {
      const res = await window.focusApi.exportBackup();
      if (res.canceled) {
        setBackupBusy(null);
        return;
      }
      if (res.ok) {
        setBackupBanner({
          kind: 'success',
          message: isVi
            ? `Đã xuất sao lưu thành công tại ${res.filePath ?? 'ổ đĩa'}.`
            : `Backup saved cleanly to ${res.filePath ?? 'disk'}.`,
        });
      } else {
        setBackupBanner({
          kind: 'error',
          message:
            res.error ??
            (isVi ? 'Xuất sao lưu thất bại.' : 'Failed to export backup.'),
        });
      }
    } catch (err) {
      setBackupBanner({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : isVi
              ? 'Xuất file thất bại.'
              : 'Export failed.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleImportBackup = async () => {
    if (!window.focusApi) return;
    setBackupBusy('import');
    setBackupBanner(null);
    try {
      const res = await window.focusApi.importBackup();
      if (res.canceled) {
        setBackupBusy(null);
        return;
      }
      if (res.ok) {
        if (res.bootstrap) {
          applyBootstrap(res.bootstrap);
        }
        setBackupBanner({
          kind: 'success',
          message: isVi
            ? 'Khôi phục thành công! Hồ sơ, phòng, đồ đạc và lịch sử tập trung đã được cập nhật.'
            : 'Backup restored! Your profile, rooms, inventory, and focus history are updated.',
        });
      } else {
        setBackupBanner({
          kind: 'error',
          message:
            res.error ??
            (isVi
              ? 'Không thể nhập file sao lưu JSON.'
              : 'Failed to import backup JSON.'),
        });
      }
    } catch (err) {
      setBackupBanner({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : isVi
              ? 'Nhập file thất bại.'
              : 'Import failed.',
      });
    } finally {
      setBackupBusy(null);
    }
  };

  const handleCopyDataDir = async () => {
    if (!dataDirectory) return;
    try {
      await navigator.clipboard.writeText(dataDirectory);
      setCopiedPath(true);
      window.setTimeout(() => setCopiedPath(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const activeRatio = settings.flowtimeBreakRatio || 5;

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleClose}
            className="fixed inset-0 bg-espresso/30 backdrop-blur-[2px]"
          />

          <motion.section
            role="dialog"
            aria-label={t.settings}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            className="relative z-10 flex h-[min(640px,calc(100vh-3.5rem))] w-full max-w-[760px] flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-2xl"
          >
            {/* Header */}
            <header className="flex items-center justify-between gap-3 border-b border-oak/80 bg-cream-soft/90 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-oak/65 text-espresso">
                  <Settings className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-espresso">
                    {isVi
                      ? 'Cài đặt & Tùy chỉnh Thông số'
                      : 'Settings & Custom Parameters'}
                  </h2>
                  <p className="text-xs text-mocha">
                    {isVi
                      ? 'Ngôn ngữ, hồ sơ, bộ đếm, ánh sáng phòng, âm thanh offline & quy tắc chặn'
                      : 'Language, profile, timer defaults, room lighting, offline audio & Deep Focus rules'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                title={t.close}
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha hover:bg-oak/45 hover:text-espresso"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {/* 4 Crisp Tabs */}
            <nav className="grid grid-cols-4 gap-1.5 border-b border-oak/70 bg-cream-soft/50 px-5 py-2.5">
              {(
                [
                  {
                    id: 'personalize',
                    label: t.personalizeTab,
                    icon: SlidersHorizontal,
                  },
                  {
                    id: 'shield',
                    label: `${t.deepFocusTab} (${enabledRulesCount})`,
                    icon: Shield,
                  },
                  { id: 'audio', label: t.audioTab, icon: Music },
                  { id: 'data', label: t.backupTab, icon: Database },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl px-2.5 py-2 font-display text-xs font-bold transition-colors ${
                      active
                        ? 'bg-espresso text-cream shadow-2xs'
                        : 'text-mocha hover:bg-oak/40 hover:text-espresso'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {/* ============================================================
                  TAB 1: PERSONALIZE (Language + Custom Params)
                 ============================================================ */}
              {tab === 'personalize' && (
                <div className="space-y-4">
                  {/* Language Switcher Card */}
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sage/25 text-sage-dark">
                        <Globe className="h-4 w-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {t.languageLabel} /{' '}
                          {isVi ? 'Language' : 'Ngôn ngữ'}
                        </h3>
                        <p className="text-[11px] text-mocha">
                          {t.languageDesc}
                        </p>
                      </div>
                    </div>

                    <div className="flex rounded-2xl border border-oak bg-cream p-1">
                      {(
                        [
                          { id: 'en', label: t.english },
                          { id: 'vi', label: t.vietnamese },
                        ] as const
                      ).map((opt) => {
                        const selected = lang === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleLanguageChange(opt.id)}
                            className={`rounded-xl px-3.5 py-1.5 font-display text-xs font-bold transition-colors ${
                              selected
                                ? 'bg-terracotta text-white shadow-2xs'
                                : 'text-mocha hover:text-espresso'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Profile & Economy Card */}
                  <form
                    onSubmit={(e) => void handleSaveProfileParams(e)}
                    className="space-y-3.5 rounded-2xl border border-oak bg-cream-soft p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-terracotta" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {t.profileEconomy}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        {adminUnlockedPin ? (
                          <button
                            type="button"
                            onClick={handleLockAdmin}
                            className="inline-flex items-center gap-1 rounded-full border border-sage/60 bg-sage/20 px-2.5 py-0.5 text-[11px] font-bold text-sage-dark hover:bg-sage/30"
                          >
                            <Unlock className="h-3 w-3" />
                            {t.adminUnlocked} ({t.lock})
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-oak bg-cream px-2.5 py-0.5 text-[11px] font-bold text-mocha">
                            <Lock className="h-3 w-3" />
                            {t.economyLocked}
                          </span>
                        )}
                        {profileSavedToast && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sage/25 px-2.5 py-0.5 text-[11px] font-bold text-sage-dark">
                            <CheckCircle2 className="h-3 w-3" />
                            {t.saved}!
                          </span>
                        )}
                      </div>
                    </div>

                    {profileError && (
                      <div className="flex items-center gap-2 rounded-xl border border-terracotta/40 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-dark">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                        {profileError}
                      </div>
                    )}

                    {/* Bean Name */}
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                        {t.beanName}
                      </span>
                      <input
                        type="text"
                        value={beanNameDraft}
                        onChange={(e) => setBeanNameDraft(e.target.value)}
                        maxLength={28}
                        placeholder="Bean"
                        className="mt-1 w-full rounded-xl border border-oak bg-cream px-3 py-2 text-xs font-semibold text-espresso outline-none focus:border-terracotta"
                      />
                    </label>

                    {/* Admin-Only Economy & Streak Controls */}
                    {!adminUnlockedPin ? (
                      <div className="rounded-2xl border border-dashed border-oak-dark/70 bg-cream/80 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs text-mocha">
                            <KeyRound className="h-4 w-4 text-terracotta" />
                            <span>
                              {isVi ? (
                                <>
                                  Chỉnh sửa <strong>{t.socks}</strong>,{' '}
                                  <strong>{t.scarves}</strong> và{' '}
                                  <strong>Chuỗi ngày</strong> cần mã PIN Admin.
                                </>
                              ) : (
                                <>
                                  Editing <strong>Socks</strong>,{' '}
                                  <strong>Scarves</strong>, and{' '}
                                  <strong>Streak</strong> requires Admin PIN.
                                </>
                              )}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="password"
                              inputMode="numeric"
                              maxLength={8}
                              value={pinInput}
                              onChange={(e) => {
                                setPinInput(e.target.value);
                                setPinError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleUnlockAdmin();
                                }
                              }}
                              placeholder={t.enterAdminPin}
                              className="w-28 rounded-xl border border-oak bg-cream px-2.5 py-1.5 text-xs font-bold text-espresso outline-none focus:border-terracotta"
                            />
                            <button
                              type="button"
                              onClick={() => void handleUnlockAdmin()}
                              disabled={verifyingPin}
                              className="inline-flex items-center gap-1 rounded-xl bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90 disabled:opacity-55"
                            >
                              <Unlock className="h-3 w-3" />
                              {t.unlock}
                            </button>
                          </div>
                        </div>
                        {pinError && (
                          <p className="mt-1.5 text-[11px] font-semibold text-terracotta-dark">
                            {pinError}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <label className="block">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                            {t.currentStreak} ({t.days})
                          </span>
                          <input
                            type="number"
                            min={0}
                            max={9999}
                            value={streakDraft}
                            onChange={(e) => setStreakDraft(e.target.value)}
                            className="mt-1 w-full rounded-xl border border-oak bg-cream px-3 py-2 text-xs font-semibold tabular-nums text-espresso outline-none focus:border-terracotta"
                          />
                        </label>

                        <div>
                          <label className="block">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                              {t.socksBalance}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={9999999}
                              value={socksDraft}
                              onChange={(e) => setSocksDraft(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-oak bg-cream px-3 py-2 text-xs font-bold tabular-nums text-espresso outline-none focus:border-terracotta"
                            />
                          </label>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => adjustSocksDraft('set', 5000)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-espresso hover:bg-honey/40"
                            >
                              {isVi ? 'Đặt 5.000' : 'Set 5,000'}
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustSocksDraft('add', 1000)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-mocha hover:bg-oak/40 hover:text-espresso"
                            >
                              +1,000
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustSocksDraft('add', 5000)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-terracotta-dark hover:bg-terracotta/15"
                            >
                              +5,000
                            </button>
                          </div>
                        </div>

                        <div>
                          <label className="block">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                              {t.scarvesBalance}
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={999999}
                              value={scarvesDraft}
                              onChange={(e) => setScarvesDraft(e.target.value)}
                              className="mt-1 w-full rounded-xl border border-oak bg-cream px-3 py-2 text-xs font-bold tabular-nums text-terracotta-dark outline-none focus:border-terracotta"
                            />
                          </label>
                          <div className="mt-1.5 flex flex-wrap gap-1">
                            <button
                              type="button"
                              onClick={() => adjustScarvesDraft(5)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-mocha hover:bg-oak/40 hover:text-espresso"
                            >
                              +5 {t.scarves}
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustScarvesDraft(20)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-terracotta-dark hover:bg-terracotta/15"
                            >
                              +20 {t.scarves}
                            </button>
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-1">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-4 py-2 font-display text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-55"
                      >
                        {savingProfile ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Save className="h-3.5 w-3.5" />
                        )}
                        {isVi ? 'Lưu Hồ sơ & Tài nguyên' : 'Save Profile & Economy'}
                      </button>
                    </div>
                  </form>

                  {/* Focus & Break Defaults Card */}
                  <div className="space-y-3.5 rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-sage-dark" />
                      <h3 className="font-display text-sm font-bold text-espresso">
                        {t.focusDefaults}
                      </h3>
                    </div>

                    <div className="rounded-xl border border-oak/75 bg-cream p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-espresso">
                          {isVi
                            ? 'Thời lượng tập trung mặc định'
                            : 'Default Focus Duration'}
                        </span>
                        <span className="rounded-full bg-terracotta/15 px-2.5 py-0.5 font-display text-xs font-bold tabular-nums text-terracotta-dark">
                          {focusMinDraft} {isVi ? 'phút' : 'min'}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={120}
                        step={5}
                        value={focusMinDraft}
                        onChange={(e) =>
                          handleFocusDefaultChange(Number(e.target.value))
                        }
                        aria-label={t.duration}
                        className="mt-2 h-1.5 w-full cursor-pointer accent-terracotta"
                      />
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {[25, 45, 60, 90].map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => handleFocusDefaultChange(m)}
                            className={`rounded-lg border px-2.5 py-0.5 text-[11px] font-bold transition-colors ${
                              focusMinDraft === m
                                ? 'border-terracotta bg-terracotta text-white'
                                : 'border-oak bg-cream-soft text-mocha hover:text-espresso'
                            }`}
                          >
                            {m}
                            {isVi ? 'p' : 'm'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-espresso">
                            {isVi ? 'Thời gian nghỉ mặc định' : 'Default Break Duration'}
                          </span>
                          <span className="font-display font-bold tabular-nums text-sage-dark">
                            {breakMinDraft} {isVi ? 'phút' : 'min'}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={30}
                          step={1}
                          value={breakMinDraft}
                          onChange={(e) =>
                            handleBreakDefaultChange(Number(e.target.value))
                          }
                          aria-label={t.autoBreak}
                          className="mt-2 h-1.5 w-full cursor-pointer accent-sage-dark"
                        />
                        <div className="mt-2 flex gap-1">
                          {[5, 10, 15, 20].map((m) => (
                            <button
                              key={m}
                              type="button"
                              onClick={() => handleBreakDefaultChange(m)}
                              className={`rounded-lg border px-2 py-0.5 text-[10px] font-bold ${
                                breakMinDraft === m
                                  ? 'border-sage-dark bg-sage-dark text-white'
                                  : 'border-oak bg-cream-soft text-mocha hover:text-espresso'
                              }`}
                            >
                              {m}
                              {isVi ? 'p' : 'm'}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-espresso">
                            {isVi ? 'Tỷ lệ nghỉ Flowtime' : 'Flowtime Break Ratio'}
                          </span>
                          <span className="font-display font-bold text-espresso">
                            1 : {activeRatio}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-mocha">
                          {isVi
                            ? `VD: 50p tập trung → nghỉ ${Math.max(1, Math.round(50 / activeRatio))}p`
                            : `e.g. 50m flow → ${Math.max(1, Math.round(50 / activeRatio))}m restorative break`}
                        </p>
                        <div className="mt-2 grid grid-cols-6 gap-1">
                          {FLOWTIME_RATIOS.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => handleFlowtimeRatioChange(r)}
                              className={`rounded-lg border py-1 text-[11px] font-bold transition-colors ${
                                activeRatio === r
                                  ? 'border-espresso bg-espresso text-cream'
                                  : 'border-oak bg-cream-soft text-mocha hover:text-espresso'
                              }`}
                            >
                              1:{r}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Atmosphere & Lo-fi Card */}
                  <div className="space-y-3.5 rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center gap-2">
                      <Sun className="h-4 w-4 text-terracotta" />
                      <h3 className="font-display text-sm font-bold text-espresso">
                        {t.atmosphere}
                      </h3>
                    </div>

                    {/* Circadian Lighting Override */}
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                        {t.circadianMode}
                      </span>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {circadianOptions.map((opt) => {
                          const selected =
                            (settings.circadianOverride || 'auto') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleCircadianChange(opt.id)}
                              className={`rounded-xl border px-2 py-2 text-center transition-all ${
                                selected
                                  ? 'border-terracotta bg-terracotta text-white shadow-2xs'
                                  : 'border-oak bg-cream text-espresso hover:bg-oak/40'
                              }`}
                            >
                              <div className="font-display text-[11px] font-bold leading-tight">
                                {opt.label}
                              </div>
                              <div
                                className={`mt-0.5 text-[9px] ${
                                  selected ? 'text-cream/90' : 'text-mocha'
                                }`}
                              >
                                {opt.sub}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Room Weather & Background Animation Selector */}
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                        {t.weatherTheme}
                      </span>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {weatherOptions.map((opt) => {
                          const Icon = opt.icon;
                          const selected =
                            (settings.roomBackgroundTheme || 'auto') === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => handleWeatherChange(opt.id)}
                              className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-all ${
                                selected
                                  ? 'border-sage-dark bg-sage-dark text-white shadow-2xs'
                                  : 'border-oak bg-cream text-espresso hover:bg-oak/40'
                              }`}
                            >
                              <Icon
                                className={`h-3.5 w-3.5 ${
                                  selected ? 'text-cream' : 'text-sage-dark'
                                }`}
                              />
                              <div className="mt-1 font-display text-[11px] font-bold leading-tight">
                                {opt.label}
                              </div>
                              <div
                                className={`mt-0.5 text-[9px] ${
                                  selected ? 'text-cream/90' : 'text-mocha'
                                }`}
                              >
                                {opt.sub}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sync Background with System Theme & Clock */}
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-oak/75 bg-cream p-3">
                      <div className="pr-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-bold text-espresso">
                            {t.systemSyncLabel}
                          </span>
                          <span className="rounded-full bg-oak/45 px-2 py-0.5 text-[10px] font-bold text-mocha">
                            {isVi
                              ? `Hệ thống: ${systemTheme.isDark ? 'Chế độ Tối' : 'Chế độ Sáng'}`
                              : `OS: ${systemTheme.isDark ? 'Dark Mode' : 'Light Mode'}`}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-mocha">
                          {t.systemSyncDesc}
                        </p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(settings.systemSyncBackground)}
                        onClick={() =>
                          void updateSettings({
                            systemSyncBackground: !settings.systemSyncBackground,
                          })
                        }
                        className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                          settings.systemSyncBackground
                            ? 'bg-sage-dark'
                            : 'bg-oak-dark/60'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.systemSyncBackground ? 'translate-x-4' : ''
                          }`}
                        />
                      </button>
                    </div>

                    {/* 3D & VFX Quality Selector */}
                    <div className="rounded-xl border border-oak/75 bg-cream p-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-bold text-espresso">
                            <Sparkles className="h-3.5 w-3.5 text-terracotta" />
                            <span>{t.vfxQualityLabel}</span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-mocha">
                            {t.vfxQualityDesc}
                          </p>
                        </div>
                        <div className="grid shrink-0 grid-cols-3 gap-1 rounded-xl border border-oak bg-cream-soft p-1">
                          {(
                            [
                              { id: 'minimal', label: t.vfxMinimal },
                              { id: 'standard', label: t.vfxStandard },
                              { id: 'high', label: t.vfxHigh },
                            ] as Array<{ id: VfxQuality; label: string }>
                          ).map((opt) => {
                            const active =
                              (settings.vfxQuality ?? 'standard') === opt.id;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() =>
                                  void updateSettings({ vfxQuality: opt.id })
                                }
                                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  active
                                    ? 'bg-terracotta text-white shadow-2xs'
                                    : 'text-mocha hover:text-espresso'
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Lo-fi BPM + Auto-play toggle */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-espresso">
                            <Gauge className="h-3.5 w-3.5 text-terracotta" />
                            {isVi ? 'Nhịp nhạc Lo-fi' : 'Lo-fi Synth Tempo'}
                          </span>
                          <span className="font-display font-bold tabular-nums text-terracotta-dark">
                            {lofiBpmDraft} {t.bpm}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={90}
                          step={1}
                          value={lofiBpmDraft}
                          onChange={(e) =>
                            handleLofiBpmChange(Number(e.target.value))
                          }
                          onMouseUp={(e) =>
                            commitLofiBpm(
                              Number((e.target as HTMLInputElement).value)
                            )
                          }
                          onTouchEnd={(e) =>
                            commitLofiBpm(
                              Number((e.target as HTMLInputElement).value)
                            )
                          }
                          onKeyUp={(e) =>
                            commitLofiBpm(
                              Number((e.target as HTMLInputElement).value)
                            )
                          }
                          aria-label="Lo-fi Synth BPM"
                          className="mt-2 h-1.5 w-full cursor-pointer accent-terracotta"
                        />
                        <div className="mt-1 flex justify-between text-[10px] text-mocha">
                          <span>60 BPM</span>
                          <span>{isVi ? '70 Mặc định' : '70 Default'}</span>
                          <span>90 BPM</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="pr-2">
                          <div className="text-xs font-bold text-espresso">
                            {isVi
                              ? 'Tự phát Lo-fi khi bắt đầu tập trung'
                              : 'Auto-play Lo-fi on Focus'}
                          </div>
                          <div className="mt-0.5 text-[11px] text-mocha">
                            {isVi
                              ? 'Tự động phát nhẹ nhạc offline khi vào phiên học/làm việc'
                              : 'Gently starts offline music when a focus session begins'}
                          </div>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(settings.autoPlayLofiOnFocus)}
                          onClick={() =>
                            void updateSettings({
                              autoPlayLofiOnFocus: !settings.autoPlayLofiOnFocus,
                            })
                          }
                          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                            settings.autoPlayLofiOnFocus
                              ? 'bg-sage-dark'
                              : 'bg-oak-dark/60'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                              settings.autoPlayLofiOnFocus
                                ? 'translate-x-4'
                                : ''
                            }`}
                          />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 2: WINDOWS DEEP FOCUS SHIELD RULES
                 ============================================================ */}
              {tab === 'shield' && (
                <div className="space-y-4">
                  {/* Windows System Access / Elevation Status */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div className="flex items-start gap-2.5">
                      <ShieldCheck
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          systemStatus?.isAdmin
                            ? 'text-sage-dark'
                            : 'text-terracotta'
                        }`}
                      />
                      <div>
                        <h3 className="font-display text-xs font-bold text-espresso">
                          {t.systemAccessLabel}:{' '}
                          {systemStatus?.isAdmin
                            ? isVi
                              ? 'Quản trị viên (Toàn quyền)'
                              : 'Administrator (Full Shield)'
                            : isVi
                              ? 'Chế độ Thường'
                              : 'Standard User Mode'}
                        </h3>
                        <p className="text-[11px] text-mocha">
                          {systemStatus?.isAdmin
                            ? isVi
                              ? 'Khiên tập trung có thể giám sát và đè trên cả ứng dụng/game quyền cao.'
                              : 'Shield Overlay can monitor and sit above elevated apps and games.'
                            : isVi
                              ? 'Cấp quyền Admin để Khiên chặn ổn định cả ứng dụng/game chạy quyền cao.'
                              : 'Grant Admin permission so the Shield Overlay can also block elevated apps/games.'}
                        </p>
                      </div>
                    </div>
                    {!systemStatus?.isAdmin && (
                      <button
                        type="button"
                        onClick={() => void handleRequestSystemAccess()}
                        disabled={requestingElevation}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90 disabled:opacity-55"
                      >
                        {requestingElevation ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Shield className="h-3.5 w-3.5" />
                        )}
                        {isVi ? 'Cấp quyền Admin' : 'Grant Admin Access'}
                      </button>
                    )}
                  </div>

                  {elevationMsg && (
                    <div className="flex items-center gap-2 rounded-2xl border border-terracotta/40 bg-terracotta/10 px-3.5 py-2.5 text-xs text-terracotta-dark">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {elevationMsg}
                    </div>
                  )}

                  {/* Soft Mode (Default) vs Optional Strict Mode */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-xs font-bold text-espresso">
                          {t.strictModeLabel}
                        </h3>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            settings.strictBlockingMode
                              ? 'bg-terracotta/15 text-terracotta-dark'
                              : 'bg-sage/25 text-sage-dark'
                          }`}
                        >
                          {settings.strictBlockingMode
                            ? t.strictModeBadge
                            : t.softModeBadge}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-mocha">
                        {t.strictModeDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(settings.strictBlockingMode)}
                      onClick={() =>
                        void updateSettings({
                          strictBlockingMode: !settings.strictBlockingMode,
                        })
                      }
                      className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                        settings.strictBlockingMode
                          ? 'bg-terracotta'
                          : 'bg-oak-dark/60'
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                          settings.strictBlockingMode ? 'translate-x-4' : ''
                        }`}
                      />
                    </button>
                  </div>

                  {/* Rule Commitment Policy + Scan Open Apps */}
                  <div className="space-y-2.5 rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {isVi
                            ? 'Cam kết Quy tắc Chặn & Ứng dụng'
                            : 'Rule Commitment & Blocked Apps'}
                        </h3>
                        <p className="text-xs text-mocha">
                          {isVi ? (
                            <>
                              Thêm/khôi phục quy tắc{' '}
                              <strong className="text-sage-dark">Miễn phí</strong>
                              . Tắt, xóa quy tắc hoặc gỡ từ khóa tốn{' '}
                              <strong className="text-terracotta-dark">
                                {t.cost2000}
                              </strong>{' '}
                              (quy tắc mặc định miễn phí 3 ngày đầu, sau đó 500
                              Tất/ngày).
                            </>
                          ) : (
                            <>
                              Adding/restoring rules is{' '}
                              <strong className="text-sage-dark">Free</strong>.
                              Disabling, deleting, or removing a keyword costs{' '}
                              <strong className="text-terracotta-dark">
                                {t.cost2000}
                              </strong>{' '}
                              (default rules get 3 free days, then 500 Socks/day
                              upkeep).
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full border border-oak bg-cream px-2.5 py-1 text-[11px] font-bold text-espresso">
                          {t.socks}: {socksBalance.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleScanOpenApps()}
                          disabled={isScanningApps}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-3 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-60"
                        >
                          {isScanningApps ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Search className="h-3.5 w-3.5" />
                          )}
                          {t.scanOpenApps}
                        </button>
                      </div>
                    </div>

                    {ruleBanner && (
                      <div
                        className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                          ruleBanner.kind === 'error'
                            ? 'border-terracotta/45 bg-terracotta/12 text-terracotta-dark'
                            : ruleBanner.kind === 'success'
                              ? 'border-sage/50 bg-sage/15 text-sage-dark'
                              : 'border-honey bg-honey/30 text-espresso'
                        }`}
                      >
                        {ruleBanner.kind === 'error' ? (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                        ) : (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-dark" />
                        )}
                        <span className="flex-1 leading-snug">
                          {ruleBanner.message}
                        </span>
                        <button
                          type="button"
                          onClick={() => setRuleBanner(null)}
                          className="text-mocha hover:text-espresso"
                          aria-label={t.dismiss}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {scanError && (
                    <div className="flex items-center gap-2 rounded-2xl border border-terracotta/40 bg-terracotta/10 px-3.5 py-2.5 text-xs text-terracotta-dark">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {scanError}
                    </div>
                  )}

                  {openApps !== null && (
                    <div className="rounded-2xl border border-sage/60 bg-sage/10 p-3.5">
                      <div className="flex items-center justify-between">
                        <span className="font-display text-xs font-bold text-espresso">
                          {isVi
                            ? `Ứng dụng đang mở (${openApps.length})`
                            : `Currently Open Windows Apps (${openApps.length})`}
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenApps(null)}
                          className="text-xs font-semibold text-mocha hover:text-espresso"
                        >
                          {isVi ? 'Ẩn' : 'Hide'}
                        </button>
                      </div>
                      {openApps.length === 0 ? (
                        <p className="mt-2 text-xs text-mocha">
                          {isVi
                            ? 'Chưa phát hiện cửa sổ ứng dụng nào đang mở.'
                            : 'No foreground windowed apps detected right now.'}
                        </p>
                      ) : (
                        <div className="mt-2 max-h-40 space-y-1.5 overflow-y-auto pr-1">
                          {openApps.map((app) => {
                            const norm = normalizeProcessName(app.processName);
                            const existing = blockedApps.find(
                              (r) =>
                                r.processName.toLowerCase() ===
                                norm.toLowerCase()
                            );
                            return (
                              <div
                                key={`${app.processName}-${app.pid ?? ''}`}
                                className="flex items-center justify-between gap-2 rounded-xl border border-oak/70 bg-cream px-3 py-1.5"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="truncate text-xs font-bold text-espresso">
                                    {norm}
                                  </div>
                                  <div className="truncate text-[10px] text-mocha">
                                    {app.windowTitle ||
                                      (isVi
                                        ? 'Cửa sổ đang mở'
                                        : 'Active window')}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  disabled={ruleBusyKey !== null}
                                  onClick={() =>
                                    void handleQuickBlockOpenApp(app)
                                  }
                                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors disabled:opacity-50 ${
                                    existing?.isEnabled
                                      ? 'bg-sage/25 text-sage-dark'
                                      : 'bg-espresso text-cream hover:bg-espresso/90'
                                  }`}
                                >
                                  {existing?.isEnabled
                                    ? isVi
                                      ? 'Đang chặn'
                                      : 'Blocking'
                                    : existing
                                      ? isVi
                                        ? 'Bật lại (Miễn phí)'
                                        : 'Re-enable (Free)'
                                      : isVi
                                        ? '+ Chặn (Miễn phí)'
                                        : '+ Block (Free)'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Existing Rules List with Keyword Chips, Cost & Upkeep Badges */}
                  <div className="space-y-2.5">
                    {blockedApps.map((rule) => {
                      const activeTokens = parseRegexTokens(
                        rule.matchWindowTitleRegex
                      );
                      const disabledDefaultTokens =
                        rule.disabledDefaultTokens ?? [];
                      const optionalTokenSet = new Set(
                        (rule.optionalTokens ?? []).map((tok) =>
                          tok.toLowerCase()
                        )
                      );
                      const hasDisabledDefaults =
                        Boolean(rule.isDefault) &&
                        (!rule.isEnabled || disabledDefaultTokens.length > 0);
                      const freeDaysLeft = getRemainingFreeDays(
                        rule.freeUntilDate
                      );
                      const isRuleBusy = ruleBusyKey !== null;

                      return (
                        <div
                          key={rule.processName}
                          className={`rounded-2xl border px-4 py-3 transition-colors ${
                            rule.isEnabled
                              ? 'border-terracotta/45 bg-cream-soft'
                              : 'border-oak/75 bg-cream-soft/55'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-display text-sm font-bold text-espresso">
                                  {rule.displayName}
                                </span>
                                <code className="rounded-md bg-oak/50 px-1.5 py-0.5 text-[11px] font-semibold text-espresso">
                                  {rule.processName}
                                </code>
                                {rule.isDefault && (
                                  <span className="rounded-full bg-espresso/10 px-2 py-0.5 text-[10px] font-bold text-espresso">
                                    {isVi ? 'Mặc định' : 'Default'}
                                  </span>
                                )}
                                {hasDisabledDefaults && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      freeDaysLeft !== null && freeDaysLeft > 0
                                        ? 'bg-honey/55 text-espresso'
                                        : 'bg-terracotta/18 text-terracotta-dark'
                                    }`}
                                  >
                                    {freeDaysLeft !== null && freeDaysLeft > 0
                                      ? `${t.freeDaysLeft}: ${freeDaysLeft}${isVi ? ' ngày' : 'd'}`
                                      : t.upkeepPerDay}
                                  </span>
                                )}
                              </div>

                              {activeTokens.length === 0 &&
                                disabledDefaultTokens.length === 0 && (
                                  <p className="mt-1 text-[11px] text-mocha">
                                    {isVi
                                      ? 'Chặn toàn bộ cửa sổ ứng dụng này'
                                      : 'Blocks entire application window'}
                                  </p>
                                )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {hasDisabledDefaults && (
                                <button
                                  type="button"
                                  disabled={isRuleBusy}
                                  onClick={() =>
                                    void handleRestoreDefault(rule.processName)
                                  }
                                  title={
                                    isVi
                                      ? 'Khôi phục quy tắc mặc định miễn phí'
                                      : 'Restore default blocking rule for free'
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg bg-sage px-2.5 py-1 text-[11px] font-bold text-cream shadow-2xs transition-colors hover:bg-sage-dark disabled:opacity-50"
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  {t.restore}
                                </button>
                              )}

                              <button
                                type="button"
                                role="switch"
                                aria-checked={rule.isEnabled}
                                disabled={isRuleBusy}
                                onClick={() => void handleToggleRule(rule)}
                                className={`relative h-5 w-9 rounded-full transition-colors disabled:opacity-50 ${
                                  rule.isEnabled
                                    ? 'bg-terracotta'
                                    : 'bg-oak-dark/60'
                                }`}
                                title={
                                  rule.isEnabled
                                    ? isVi
                                      ? `Tắt quy tắc (${t.cost2000})`
                                      : `Disable rule (${t.cost2000})`
                                    : isVi
                                      ? 'Bật lại quy tắc (Miễn phí)'
                                      : 'Enable rule (Free)'
                                }
                              >
                                <span
                                  className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                                    rule.isEnabled ? 'translate-x-4' : ''
                                  }`}
                                />
                              </button>

                              <button
                                type="button"
                                disabled={isRuleBusy}
                                onClick={() =>
                                  void handleDeleteRule(rule.processName)
                                }
                                title={`${t.delete} ${rule.displayName} (${t.cost2000})`}
                                className="inline-flex items-center gap-1 rounded-lg border border-terracotta/30 bg-cream px-2 py-1 text-[10px] font-bold text-terracotta-dark transition-colors hover:bg-terracotta/15 disabled:opacity-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>-2,000</span>
                              </button>
                            </div>
                          </div>

                          {/* Individual Keyword Chips */}
                          {(activeTokens.length > 0 ||
                            disabledDefaultTokens.length > 0) && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                              {activeTokens.map((token) => {
                                const isOptional = optionalTokenSet.has(
                                  token.toLowerCase()
                                );
                                return (
                                  <span
                                    key={token}
                                    className={`inline-flex items-center gap-1 rounded-full border pl-2.5 pr-1 py-0.5 text-[11px] font-semibold ${
                                      isOptional
                                        ? 'border-sage/50 bg-sage/12 text-espresso'
                                        : 'border-oak bg-cream text-espresso'
                                    }`}
                                  >
                                    <span>{token}</span>
                                    <button
                                      type="button"
                                      disabled={isRuleBusy}
                                      onClick={() =>
                                        void handleRemoveToken(
                                          rule.processName,
                                          token
                                        )
                                      }
                                      title={
                                        isVi
                                          ? `Xóa từ khóa "${token}" (${t.cost2000})`
                                          : `Remove "${token}" (${t.cost2000})`
                                      }
                                      aria-label={`Remove keyword ${token}`}
                                      className="flex h-4 w-4 items-center justify-center rounded-full text-mocha/75 transition-colors hover:bg-terracotta/20 hover:text-terracotta-dark disabled:opacity-40"
                                    >
                                      <X className="h-3 w-3" />
                                    </button>
                                  </span>
                                );
                              })}

                              {disabledDefaultTokens.map((token) => (
                                <span
                                  key={`disabled-${token}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-oak-dark/60 bg-cream/60 px-2.5 py-0.5 text-[11px] font-medium text-mocha/70 line-through"
                                  title={
                                    isVi
                                      ? 'Từ khóa mặc định đang tạm dừng — nhấn Khôi phục để bật miễn phí'
                                      : 'Paused default keyword — click Restore above to re-enable free'
                                  }
                                >
                                  {token}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}

                    {blockedApps.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-oak-dark/60 bg-cream-soft/50 p-5 text-center text-xs text-mocha">
                        {isVi
                          ? 'Chưa có quy tắc chặn nào. Hãy thêm bên dưới hoặc quét ứng dụng đang mở.'
                          : 'No distraction rules configured yet. Add one below or scan your open apps.'}
                      </div>
                    )}
                  </div>

                  {/* Add / Merge Custom Rule Form (FREE) */}
                  <form
                    onSubmit={(e) => void handleAddRule(e)}
                    className="space-y-2.5 rounded-2xl border border-oak bg-cream-soft p-4"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-xs font-bold uppercase tracking-wider text-mocha">
                        {isVi
                          ? 'Thêm ứng dụng hoặc gộp từ khóa tab (Miễn phí)'
                          : 'Add App or Append Tab Keywords (Free)'}
                      </h4>
                      <span className="text-[10px] font-semibold text-sage-dark">
                        {isVi
                          ? 'Tự gộp từ khóa mới vào trình duyệt sẵn có'
                          : 'Merges new keywords into existing browser rules'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newExe}
                        onChange={(e) => setNewExe(e.target.value)}
                        placeholder={
                          isVi
                            ? 'Tên tiến trình (VD: chrome.exe hoặc Zalo.exe)'
                            : 'Process name (e.g. chrome.exe or Zalo.exe)'
                        }
                        className="rounded-xl border border-oak bg-cream px-3 py-2 text-xs text-espresso outline-none focus:border-terracotta"
                      />
                      <input
                        type="text"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder={
                          isVi
                            ? 'Tên gợi nhớ (không bắt buộc)'
                            : 'Friendly label (optional)'
                        }
                        className="rounded-xl border border-oak bg-cream px-3 py-2 text-xs text-espresso outline-none focus:border-terracotta"
                      />
                    </div>
                    <input
                      type="text"
                      value={newTitleRegex}
                      onChange={(e) => setNewTitleRegex(e.target.value)}
                      placeholder={
                        isVi
                          ? 'Từ khóa tiêu đề tab cách nhau bằng | (VD: metatft|Twitch — để trống để chặn cả app)'
                          : 'Optional tab keywords separated by | (e.g. metatft|Twitch — blank blocks whole app)'
                      }
                      className="w-full rounded-xl border border-oak bg-cream px-3 py-2 text-xs text-espresso outline-none focus:border-terracotta"
                    />
                    {ruleError && (
                      <p className="text-xs font-semibold text-terracotta-dark">
                        {ruleError}
                      </p>
                    )}
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={ruleBusyKey !== null}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3.5 py-2 text-xs font-bold text-cream hover:bg-espresso/90 disabled:opacity-55"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {isVi ? `${t.addRule} (Miễn phí)` : `${t.addRule} (Free)`}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* ============================================================
                  TAB 3: 100% OFFLINE AUDIO & DESKTOP COMFORT
                 ============================================================ */}
              {tab === 'audio' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <FolderOpen className="h-4 w-4 text-terracotta" />
                          <h3 className="font-display text-sm font-bold text-espresso">
                            {isVi
                              ? 'Thư mục Nhạc máy (Phát Byte-Range)'
                              : 'Local Music Folder (Byte-Range Streaming)'}
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-mocha">
                          {isVi ? (
                            <>
                              Phát trực tiếp file <code>.mp3</code>,{' '}
                              <code>.ogg</code>, <code>.wav</code>,{' '}
                              <code>.m4a</code> từ ổ cứng siêu nhẹ RAM với
                              chuyển bài mượt 2 giây.
                            </>
                          ) : (
                            <>
                              Streams <code>.mp3</code>, <code>.ogg</code>,{' '}
                              <code>.wav</code>, and <code>.m4a</code> directly
                              from disk with tiny RAM usage and 2-second
                              crossfades.
                            </>
                          )}
                        </p>
                      </div>
                      <span className="rounded-full bg-honey/45 px-2.5 py-0.5 text-xs font-bold text-espresso">
                        {localTracks.length}{' '}
                        {isVi
                          ? 'bài'
                          : `track${localTracks.length === 1 ? '' : 's'}`}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-oak/75 bg-cream px-3 py-2">
                      <code className="min-w-0 flex-1 truncate text-xs text-espresso">
                        {musicFolderPath ||
                          (isVi
                            ? 'Tự động tìm thư mục Sound/'
                            : 'Auto-detects Sound/ folder')}
                      </code>
                      <button
                        type="button"
                        onClick={() => void refreshLocalTracks()}
                        title={t.rescan}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-oak bg-cream-soft text-mocha hover:text-espresso"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void selectLocalMusicFolder()}
                        className="rounded-lg bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90"
                      >
                        {t.pickFolder}
                      </button>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-sage/50 bg-sage/12 p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      {isVi
                        ? 'Động cơ Âm thanh 100% Offline'
                        : '100% Offline Acoustic Engine'}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-mocha">
                      {isVi
                        ? 'Cozy Focus hoạt động hoàn toàn ngoại tuyến, không gọi mạng ngoài hay theo dõi dữ liệu: tích hợp Rhodes Lo-fi, 8 màu nhiễu, 5 lớp âm thanh thiên nhiên, sóng não Binaural và thư mục nhạc máy của riêng bạn.'
                        : 'Cozy Focus runs completely offline with zero third-party streams, zero network requests, and zero distractions: built-in Rhodes Lo-fi synthesis, 8-color procedural noise, 5 cozy foley layers, stereo binaural beats, and your own local music folder.'}
                    </p>
                  </div>

                  <div className="space-y-2 rounded-2xl border border-oak bg-cream-soft p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      {isVi
                        ? 'Tiện ích Desktop & Tiết kiệm Pin'
                        : 'Desktop & Battery Comfort'}
                    </h3>

                    <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3.5 py-2.5">
                      <div>
                        <div className="text-xs font-bold text-espresso">
                          {isVi
                            ? 'Ẩn xuống khay hệ thống khi đóng'
                            : 'Minimize to System Tray on Close'}
                        </div>
                        <div className="text-[11px] text-mocha">
                          {isVi
                            ? 'Giữ bộ đếm và âm thanh tiếp tục chạy nền êm ái'
                            : 'Keeps active timers and soundscapes alive in the tray'}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(settings.minimizeToTray)}
                        onClick={() =>
                          void updateSetting(
                            'minimizeToTray',
                            !settings.minimizeToTray
                          )
                        }
                        className={`relative h-5 w-9 rounded-full transition-colors ${
                          settings.minimizeToTray
                            ? 'bg-sage-dark'
                            : 'bg-oak-dark/60'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.minimizeToTray ? 'translate-x-4' : ''
                          }`}
                        />
                      </button>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3.5 py-2.5">
                      <div>
                        <div className="text-xs font-bold text-espresso">
                          {isVi ? 'Chế độ Tiết kiệm (Eco Idle)' : 'Eco Idle Mode'}
                        </div>
                        <div className="text-[11px] text-mocha">
                          {isVi
                            ? 'Tạm dừng hoạt ảnh 2D/3D khi thu nhỏ hoặc ẩn cửa sổ'
                            : 'Pauses decorative animations when minimized or hidden'}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(settings.ecoIdleEnabled)}
                        onClick={() =>
                          void updateSetting(
                            'ecoIdleEnabled',
                            !settings.ecoIdleEnabled
                          )
                        }
                        className={`relative h-5 w-9 rounded-full transition-colors ${
                          settings.ecoIdleEnabled
                            ? 'bg-sage-dark'
                            : 'bg-oak-dark/60'
                        }`}
                      >
                        <span
                          className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                            settings.ecoIdleEnabled ? 'translate-x-4' : ''
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* ============================================================
                  TAB 4: DATA STORAGE & JSON BACKUP
                 ============================================================ */}
              {tab === 'data' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-sage-dark" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {isVi
                            ? 'Cơ sở dữ liệu SQLite Cục bộ'
                            : 'Local SQLite Database'}
                        </h3>
                      </div>
                      <span className="rounded-full bg-sage/25 px-2.5 py-0.5 text-[11px] font-bold text-sage-dark">
                        {isPortable
                          ? isVi
                            ? 'Chế độ Portable'
                            : 'Portable Mode'
                          : isVi
                            ? 'Bản cài AppData'
                            : 'AppData Install'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-mocha">
                      {isVi
                        ? 'Lưu trữ 100% trên máy cá nhân với cơ chế ghi nguyên tử an toàn — dữ liệu không bao giờ gửi ra ngoài.'
                        : '100% offline storage using atomic writes — your progress never leaves your PC.'}
                    </p>

                    <div className="mt-3 flex items-center gap-2 rounded-xl border border-oak/75 bg-cream px-3 py-2">
                      <code className="min-w-0 flex-1 truncate text-xs text-espresso">
                        {dataDirectory
                          ? `${dataDirectory}\\cozyfocus.sqlite`
                          : 'AppData / Portable data folder'}
                      </code>
                      {dataDirectory && (
                        <button
                          type="button"
                          onClick={() => void handleCopyDataDir()}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-oak bg-cream-soft px-2.5 py-1 text-[11px] font-bold text-espresso hover:bg-oak/45"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedPath
                            ? isVi
                              ? 'Đã chép!'
                              : 'Copied!'
                            : isVi
                              ? 'Sao chép'
                              : 'Copy Path'}
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      {isVi ? 'Sao lưu & Khôi phục JSON' : 'JSON Backup & Restore'}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-mocha">
                      {isVi ? (
                        <>
                          Xuất toàn bộ hồ sơ Cozy Focus, phòng đã mở, nội thất,
                          Rừng 3D, preset âm thanh và lịch sử tập trung thành 1
                          file <code>.json</code> gọn nhẹ.
                        </>
                      ) : (
                        <>
                          Export your entire Cozy Focus profile, unlocked rooms,
                          furniture placements, 3D Forest, custom soundscapes,
                          and focus history as a single portable{' '}
                          <code>.json</code> file.
                        </>
                      )}
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => void handleExportBackup()}
                        disabled={backupBusy !== null}
                        className="flex items-center justify-center gap-2 rounded-2xl bg-espresso px-4 py-3 font-display text-xs font-bold text-cream shadow-xs transition-colors hover:bg-espresso/90 disabled:opacity-55"
                      >
                        {backupBusy === 'export' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        {t.exportJson}
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleImportBackup()}
                        disabled={backupBusy !== null}
                        className="flex items-center justify-center gap-2 rounded-2xl border border-oak-dark bg-cream px-4 py-3 font-display text-xs font-bold text-espresso transition-colors hover:bg-oak/45 disabled:opacity-55"
                      >
                        {backupBusy === 'import' ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Upload className="h-4 w-4" />
                        )}
                        {t.importJson}
                      </button>
                    </div>

                    {backupBanner && (
                      <div
                        className={`mt-3 flex items-start gap-2 rounded-2xl border px-3.5 py-2.5 text-xs ${
                          backupBanner.kind === 'success'
                            ? 'border-sage/50 bg-sage/15 text-espresso'
                            : 'border-terracotta/45 bg-terracotta/10 text-terracotta-dark'
                        }`}
                      >
                        {backupBanner.kind === 'success' ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-sage-dark" />
                        ) : (
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                        )}
                        <p className="flex-1 leading-snug">
                          {backupBanner.message}
                        </p>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-oak bg-cream-soft p-4">
                    <div>
                      <h3 className="font-display text-sm font-bold text-espresso">
                        {t.licenseModalTitle}
                      </h3>
                      <p className="mt-0.5 text-[11px] text-mocha">
                        {t.licenseModalSubtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerOpenLicenseModal()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-oak-dark bg-cream px-3.5 py-2 font-display text-xs font-bold text-espresso transition-colors hover:bg-oak/45"
                    >
                      <ShieldCheck className="h-3.5 w-3.5 text-sage-dark" />
                      {t.viewLicense}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
};
