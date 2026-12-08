import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Copy,
  Database,
  Download,
  FolderOpen,
  Gauge,
  HardDrive,
  KeyRound,
  Loader2,
  Lock,
  Music,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Trash2,
  Unlock,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  BlockedAppRule,
  CircadianOverride,
  OpenAppInfo,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import { soundEngine } from '../../core/soundEngine';

// ============================================================================
// Cozy Focus — Settings Modal
// Personalize (User Custom Params), Deep Focus Shield, Offline Audio, Backup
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

const CIRCADIAN_OPTIONS: {
  id: CircadianOverride;
  label: string;
  sub: string;
}[] = [
  { id: 'auto', label: 'Auto', sub: 'Local time' },
  { id: 'dawn', label: 'Dawn', sub: 'Soft peach' },
  { id: 'morning', label: 'Morning', sub: 'Crisp sunlit' },
  { id: 'afternoon', label: 'Afternoon', sub: 'Warm daylight' },
  { id: 'golden', label: 'Golden Hour', sub: 'Amber glow' },
  { id: 'night', label: 'Cozy Night', sub: 'Lamp glow' },
];

const FLOWTIME_RATIOS = [3, 4, 5, 6, 7, 8] as const;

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
  const saveBlockedApps = useFocusStore((s) => s.saveBlockedApps);
  const musicFolderPath = useFocusStore((s) => s.musicFolderPath);
  const localTracks = useFocusStore((s) => s.localTracks);
  const selectLocalMusicFolder = useFocusStore((s) => s.selectLocalMusicFolder);
  const refreshLocalTracks = useFocusStore((s) => s.refreshLocalTracks);
  const settings = useFocusStore((s) => s.settings);
  const updateSetting = useFocusStore((s) => s.updateSetting);
  const updateSettings = useFocusStore((s) => s.updateSettings);
  const updateUserCustomParams = useFocusStore((s) => s.updateUserCustomParams);
  const isPortable = useFocusStore((s) => s.isPortable);
  const dataDirectory = useFocusStore((s) => s.dataDirectory);
  const applyBootstrap = useFocusStore((s) => s.applyBootstrap);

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
  const [socksDraft, setSocksDraft] = useState(String(profile?.socksBalance ?? 5000));
  const [scarvesDraft, setScarvesDraft] = useState(String(profile?.scarvesBalance ?? 0));
  const [streakDraft, setStreakDraft] = useState(String(profile?.currentStreak ?? 0));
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

  // Hydrate drafts whenever modal opens or profile/settings refresh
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

  // --- Personalize / Custom Params Handlers ---

  const handleUnlockAdmin = async () => {
    const trimmed = pinInput.trim();
    if (!trimmed) {
      setPinError('Enter Admin PIN.');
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
        setPinError('Incorrect Admin PIN.');
      }
    } catch {
      setPinError('Failed to verify Admin PIN.');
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
        setElevationMsg(res.error ?? 'Could not elevate app permissions.');
      } else if (!res.data?.relaunching) {
        setSystemStatus((prev) =>
          prev ? { ...prev, isAdmin: true } : { isAdmin: true, isPackaged: true }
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
        err instanceof Error ? err.message : 'Failed to save profile changes.'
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

  // --- Deep Focus Rules Handlers ---

  const handleToggleRule = async (processName: string) => {
    const next = blockedApps.map((rule) =>
      rule.processName.toLowerCase() === processName.toLowerCase()
        ? { ...rule, isEnabled: !rule.isEnabled }
        : rule
    );
    await saveBlockedApps(next);
  };

  const handleDeleteRule = async (processName: string) => {
    const next = blockedApps.filter(
      (rule) => rule.processName.toLowerCase() !== processName.toLowerCase()
    );
    await saveBlockedApps(next);
  };

  const handleAddRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setRuleError(null);

    const normalized = normalizeProcessName(newExe);
    if (!normalized) {
      setRuleError('Enter a Windows process name (e.g. Discord.exe).');
      return;
    }

    const regexErr = validateRegexPattern(newTitleRegex);
    if (regexErr) {
      setRuleError(`Invalid tab-title regex: ${regexErr}`);
      return;
    }

    const displayName =
      newDisplayName.trim() || normalized.replace(/\.exe$/i, '');
    const regexClean = newTitleRegex.trim() || null;

    const existingIdx = blockedApps.findIndex(
      (r) => r.processName.toLowerCase() === normalized.toLowerCase()
    );

    const newRule: BlockedAppRule = {
      processName: normalized,
      displayName,
      matchWindowTitleRegex: regexClean,
      isEnabled: true,
    };

    const next =
      existingIdx >= 0
        ? blockedApps.map((r, i) => (i === existingIdx ? newRule : r))
        : [...blockedApps, newRule];

    await saveBlockedApps(next);
    setNewExe('');
    setNewDisplayName('');
    setNewTitleRegex('');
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
        err instanceof Error ? err.message : 'Could not scan open Windows apps.'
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
      await handleToggleRule(existing.processName);
      return;
    }

    const baseName = normalized.replace(/\.exe$/i, '');
    const nextRule: BlockedAppRule = {
      processName: normalized,
      displayName: isBrowser ? `${baseName} Distraction Tabs` : baseName,
      matchWindowTitleRegex: isBrowser ? DEFAULT_BROWSER_REGEX : null,
      isEnabled: true,
    };

    await saveBlockedApps([...blockedApps, nextRule]);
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
          message: `Backup saved cleanly to ${res.filePath ?? 'disk'}.`,
        });
      } else {
        setBackupBanner({
          kind: 'error',
          message: res.error ?? 'Failed to export backup.',
        });
      }
    } catch (err) {
      setBackupBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Export failed.',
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
          message:
            'Backup restored! Your profile, rooms, inventory, and focus history are updated.',
        });
      } else {
        setBackupBanner({
          kind: 'error',
          message: res.error ?? 'Failed to import backup JSON.',
        });
      }
    } catch (err) {
      setBackupBanner({
        kind: 'error',
        message: err instanceof Error ? err.message : 'Import failed.',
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
            aria-label="Cozy Focus Settings"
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
                    Settings & Custom Parameters
                  </h2>
                  <p className="text-xs text-mocha">
                    Tune your profile, timer defaults, room lighting, offline
                    audio & Deep Focus rules
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
                title="Close Settings"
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
                    label: 'Personalize',
                    icon: SlidersHorizontal,
                  },
                  {
                    id: 'shield',
                    label: `Deep Focus (${enabledRulesCount})`,
                    icon: Shield,
                  },
                  { id: 'audio', label: 'Offline Audio', icon: Music },
                  { id: 'data', label: 'Data & Backup', icon: Database },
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
                  TAB 1: PERSONALIZE / CUSTOM PARAMETERS (Tùy chỉnh thông số)
                 ============================================================ */}
              {tab === 'personalize' && (
                <div className="space-y-4">
                  {/* Profile & Economy Card */}
                  <form
                    onSubmit={(e) => void handleSaveProfileParams(e)}
                    className="space-y-3.5 rounded-2xl border border-oak bg-cream-soft p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <User className="h-4 w-4 text-terracotta" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          Profile & Economy Parameters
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
                            Admin Unlocked (Lock)
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full border border-oak bg-cream px-2.5 py-0.5 text-[11px] font-bold text-mocha">
                            <Lock className="h-3 w-3" />
                            Economy Locked
                          </span>
                        )}
                        {profileSavedToast && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sage/25 px-2.5 py-0.5 text-[11px] font-bold text-sage-dark">
                            <CheckCircle2 className="h-3 w-3" />
                            Saved!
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

                    {/* Bean Name (Always editable by any user) */}
                    <label className="block">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                        Bean Companion Name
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
                              Editing <strong>Socks</strong>,{' '}
                              <strong>Scarves</strong>, and{' '}
                              <strong>Streak</strong> requires Admin PIN.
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
                              placeholder="Admin PIN"
                              className="w-24 rounded-xl border border-oak bg-cream px-2.5 py-1.5 text-xs font-bold text-espresso outline-none focus:border-terracotta"
                            />
                            <button
                              type="button"
                              onClick={() => void handleUnlockAdmin()}
                              disabled={verifyingPin}
                              className="inline-flex items-center gap-1 rounded-xl bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90 disabled:opacity-55"
                            >
                              <Unlock className="h-3 w-3" />
                              Unlock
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
                        {/* Current Streak */}
                        <label className="block">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                            Current Streak (Days)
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

                        {/* Socks Balance */}
                        <div>
                          <label className="block">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                              Socks Balance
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
                              Set 5,000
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

                        {/* Scarves Balance */}
                        <div>
                          <label className="block">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                              Scarves Balance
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
                              +5 Scarves
                            </button>
                            <button
                              type="button"
                              onClick={() => adjustScarvesDraft(20)}
                              className="rounded-lg border border-oak bg-cream px-2 py-0.5 text-[10px] font-bold text-terracotta-dark hover:bg-terracotta/15"
                            >
                              +20 Scarves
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
                        Save Profile & Economy
                      </button>
                    </div>
                  </form>

                  {/* Focus & Break Defaults Card */}
                  <div className="space-y-3.5 rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center gap-2">
                      <Clock className="h-4 w-4 text-sage-dark" />
                      <h3 className="font-display text-sm font-bold text-espresso">
                        Focus & Break Timer Defaults
                      </h3>
                    </div>

                    {/* Default Focus Duration */}
                    <div className="rounded-xl border border-oak/75 bg-cream p-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-espresso">
                          Default Focus Duration
                        </span>
                        <span className="rounded-full bg-terracotta/15 px-2.5 py-0.5 font-display text-xs font-bold tabular-nums text-terracotta-dark">
                          {focusMinDraft} min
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
                        aria-label="Default focus duration"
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
                            {m}m
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Default Break Duration + Flowtime Ratio */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-espresso">
                            Default Break Duration
                          </span>
                          <span className="font-display font-bold tabular-nums text-sage-dark">
                            {breakMinDraft} min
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
                          aria-label="Default break duration"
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
                              {m}m
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-espresso">
                            Flowtime Break Ratio
                          </span>
                          <span className="font-display font-bold text-espresso">
                            1 : {activeRatio}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[10px] text-mocha">
                          e.g. 50m flow → {Math.max(1, Math.round(50 / activeRatio))}m
                          restorative break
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
                        Room Atmosphere & Offline Lo-fi
                      </h3>
                    </div>

                    {/* Circadian Lighting Override */}
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                        Circadian Lighting Mood
                      </span>
                      <div className="mt-2 grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                        {CIRCADIAN_OPTIONS.map((opt) => {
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

                    {/* Lo-fi BPM + Auto-play toggle */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-espresso">
                            <Gauge className="h-3.5 w-3.5 text-terracotta" />
                            Lo-fi Synth Tempo
                          </span>
                          <span className="font-display font-bold tabular-nums text-terracotta-dark">
                            {lofiBpmDraft} BPM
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
                          <span>70 Default</span>
                          <span>90 BPM</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-oak/75 bg-cream p-3">
                        <div className="pr-2">
                          <div className="text-xs font-bold text-espresso">
                            Auto-play Lo-fi on Focus
                          </div>
                          <div className="mt-0.5 text-[11px] text-mocha">
                            Gently starts offline music when a focus session
                            begins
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
                          systemStatus?.isAdmin ? 'text-sage-dark' : 'text-terracotta'
                        }`}
                      />
                      <div>
                        <h3 className="font-display text-xs font-bold text-espresso">
                          Windows System Access:{' '}
                          {systemStatus?.isAdmin
                            ? 'Administrator (Full Shield)'
                            : 'Standard User Mode'}
                        </h3>
                        <p className="text-[11px] text-mocha">
                          {systemStatus?.isAdmin
                            ? 'Shield Overlay can monitor and sit above elevated apps and games.'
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
                        Grant Admin Access
                      </button>
                    )}
                  </div>

                  {elevationMsg && (
                    <div className="flex items-center gap-2 rounded-2xl border border-terracotta/40 bg-terracotta/10 px-3.5 py-2.5 text-xs text-terracotta-dark">
                      <AlertCircle className="h-4 w-4 shrink-0" />
                      {elevationMsg}
                    </div>
                  )}

                  {/* Strict Mode (Type 1 — Auto-Minimize Blocked Windows) */}
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div>
                      <h3 className="font-display text-xs font-bold text-espresso">
                        Strict Mode (Auto-Minimize Blocked Windows)
                      </h3>
                      <p className="text-[11px] text-mocha">
                        ON: Automatically minimizes blocked apps/tabs so you
                        cannot use them without losing open tabs. OFF: Soft 10s
                        grace warning.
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

                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div>
                      <h3 className="font-display text-sm font-bold text-espresso">
                        Windows Foreground Monitor Rules
                      </h3>
                      <p className="text-xs text-mocha">
                        Block full <code>.exe</code> processes or specific
                        browser tabs via title Regex (3s debounce, 10s grace).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleScanOpenApps()}
                      disabled={isScanningApps}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-terracotta px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-60"
                    >
                      {isScanningApps ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                      Scan Open Apps
                    </button>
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
                          Currently Open Windows Apps ({openApps.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => setOpenApps(null)}
                          className="text-xs font-semibold text-mocha hover:text-espresso"
                        >
                          Hide
                        </button>
                      </div>
                      {openApps.length === 0 ? (
                        <p className="mt-2 text-xs text-mocha">
                          No foreground windowed apps detected right now.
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
                                    {app.windowTitle || 'Active window'}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleQuickBlockOpenApp(app)
                                  }
                                  className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                    existing?.isEnabled
                                      ? 'bg-sage/25 text-sage-dark'
                                      : 'bg-espresso text-cream hover:bg-espresso/90'
                                  }`}
                                >
                                  {existing?.isEnabled
                                    ? 'Blocking'
                                    : existing
                                      ? 'Enable Rule'
                                      : '+ Block'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Existing Rules List */}
                  <div className="space-y-2">
                    {blockedApps.map((rule) => (
                      <div
                        key={rule.processName}
                        className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 transition-colors ${
                          rule.isEnabled
                            ? 'border-terracotta/45 bg-cream-soft'
                            : 'border-oak/70 bg-cream-soft/50 opacity-85'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-display text-sm font-bold text-espresso">
                              {rule.displayName}
                            </span>
                            <code className="rounded-md bg-oak/50 px-1.5 py-0.5 text-[11px] font-semibold text-espresso">
                              {rule.processName}
                            </code>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-mocha">
                            {rule.matchWindowTitleRegex ? (
                              <>
                                Tab title regex:{' '}
                                <code className="text-espresso">
                                  /{rule.matchWindowTitleRegex}/i
                                </code>
                              </>
                            ) : (
                              'Blocks entire application window'
                            )}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={rule.isEnabled}
                            onClick={() =>
                              void handleToggleRule(rule.processName)
                            }
                            className={`relative h-5 w-9 rounded-full transition-colors ${
                              rule.isEnabled
                                ? 'bg-terracotta'
                                : 'bg-oak-dark/60'
                            }`}
                            title={
                              rule.isEnabled ? 'Disable rule' : 'Enable rule'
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
                            onClick={() =>
                              void handleDeleteRule(rule.processName)
                            }
                            title={`Remove ${rule.displayName}`}
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-mocha/70 hover:bg-terracotta/15 hover:text-terracotta"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}

                    {blockedApps.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-oak-dark/60 bg-cream-soft/50 p-5 text-center text-xs text-mocha">
                        No distraction rules configured yet. Add one below or
                        scan your open apps.
                      </div>
                    )}
                  </div>

                  {/* Add Custom Rule Form */}
                  <form
                    onSubmit={(e) => void handleAddRule(e)}
                    className="space-y-2.5 rounded-2xl border border-oak bg-cream-soft p-4"
                  >
                    <h4 className="font-display text-xs font-bold uppercase tracking-wider text-mocha">
                      Add Custom Rule
                    </h4>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={newExe}
                        onChange={(e) => setNewExe(e.target.value)}
                        placeholder="Process name (e.g. Discord.exe)"
                        className="rounded-xl border border-oak bg-cream px-3 py-2 text-xs text-espresso outline-none focus:border-terracotta"
                      />
                      <input
                        type="text"
                        value={newDisplayName}
                        onChange={(e) => setNewDisplayName(e.target.value)}
                        placeholder="Friendly label (optional)"
                        className="rounded-xl border border-oak bg-cream px-3 py-2 text-xs text-espresso outline-none focus:border-terracotta"
                      />
                    </div>
                    <input
                      type="text"
                      value={newTitleRegex}
                      onChange={(e) => setNewTitleRegex(e.target.value)}
                      placeholder="Optional window title Regex (e.g. YouTube|Reddit — leave blank to block entire app)"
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
                        className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3.5 py-2 text-xs font-bold text-cream hover:bg-espresso/90"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Rule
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
                  {/* Local Music Folder */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <FolderOpen className="h-4 w-4 text-terracotta" />
                          <h3 className="font-display text-sm font-bold text-espresso">
                            Local Music Folder (Byte-Range Streaming)
                          </h3>
                        </div>
                        <p className="mt-1 text-xs text-mocha">
                          Streams <code>.mp3</code>, <code>.ogg</code>,{' '}
                          <code>.wav</code>, and <code>.m4a</code> directly from
                          disk with tiny RAM usage and 2-second crossfades.
                        </p>
                      </div>
                      <span className="rounded-full bg-honey/45 px-2.5 py-0.5 text-xs font-bold text-espresso">
                        {localTracks.length} track
                        {localTracks.length === 1 ? '' : 's'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-oak/75 bg-cream px-3 py-2">
                      <code className="min-w-0 flex-1 truncate text-xs text-espresso">
                        {musicFolderPath || 'Auto-detects Sound/ folder'}
                      </code>
                      <button
                        type="button"
                        onClick={() => void refreshLocalTracks()}
                        title="Rescan tracks"
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-oak bg-cream-soft text-mocha hover:text-espresso"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void selectLocalMusicFolder()}
                        className="rounded-lg bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90"
                      >
                        Change Folder
                      </button>
                    </div>
                  </div>

                  {/* Offline Audio Architecture Note */}
                  <div className="rounded-2xl border border-sage/50 bg-sage/12 p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      100% Offline Acoustic Engine
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-mocha">
                      Cozy Focus runs completely offline with zero third-party
                      streams, zero network requests, and zero distractions:
                      built-in Rhodes Lo-fi synthesis, 8-color procedural noise,
                      5 cozy foley layers, stereo binaural beats, and your own
                      local music folder.
                    </p>
                  </div>

                  {/* General Desktop Behavior */}
                  <div className="space-y-2 rounded-2xl border border-oak bg-cream-soft p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      Desktop & Battery Comfort
                    </h3>

                    <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3.5 py-2.5">
                      <div>
                        <div className="text-xs font-bold text-espresso">
                          Minimize to System Tray on Close
                        </div>
                        <div className="text-[11px] text-mocha">
                          Keeps active timers and soundscapes alive in the tray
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
                          Eco Idle Mode
                        </div>
                        <div className="text-[11px] text-mocha">
                          Pauses decorative SVG animations when minimized or
                          hidden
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
                  {/* Active SQLite Storage Path */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <HardDrive className="h-4 w-4 text-sage-dark" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          Local SQLite Database
                        </h3>
                      </div>
                      <span className="rounded-full bg-sage/25 px-2.5 py-0.5 text-[11px] font-bold text-sage-dark">
                        {isPortable ? 'Portable Mode' : 'AppData Install'}
                      </span>
                    </div>

                    <p className="mt-1.5 text-xs text-mocha">
                      100% offline storage using atomic writes — your progress
                      never leaves your Windows PC.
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
                          {copiedPath ? 'Copied!' : 'Copy Path'}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Export / Import JSON Backup */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <h3 className="font-display text-sm font-bold text-espresso">
                      JSON Backup & Restore
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-mocha">
                      Export your entire Cozy Focus profile, unlocked rooms,
                      furniture placements, custom soundscapes, and focus
                      session history as a single portable <code>.json</code>{' '}
                      file.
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
                        Export JSON Backup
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
                        Import JSON Backup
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
                </div>
              )}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
};
