import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  Check,
  ChevronDown,
  Flame,
  Globe,
  HeartHandshake,
  Home,
  Lock,
  PictureInPicture2,
  Play,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Shirt,
  ShoppingBag,
  SkipForward,
  Sparkles,
  Square,
  Trees,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import { CustomTitleBar } from './components/CustomTitleBar';
import { RoomCanvas } from './components/diorama/RoomCanvas';
import {
  Forest3DCanvas,
  type ForestCareBurst,
} from './components/diorama/Forest3DCanvas';
import { SoundMixerPopover } from './components/audio/SoundMixerPopover';
import { FocusSetupSheet } from './components/sheets/FocusSetupSheet';
import { ForestGardenSheet } from './components/sheets/ForestGardenSheet';
import { ShopDecorateSheet } from './components/sheets/ShopDecorateSheet';
import { WardrobeSheet } from './components/sheets/WardrobeSheet';
import { StatsModal } from './components/sheets/StatsModal';
import { SettingsModal } from './components/sheets/SettingsModal';
import { LicenseComplianceNotice } from './components/LicenseComplianceNotice';
import { MiniWidgetView } from './components/mini/MiniWidgetView';
import { ShieldOverlayView } from './components/shield/ShieldOverlayView';
import { ROOMS, getRoomById } from './data/catalog';
import { localizeRoomName, useT } from './core/i18n';
import { soundEngine } from './core/soundEngine';
import { isElectronRuntime } from './core/platformBridge';
import { useFocusStore } from './core/store';
import type { BeanState, FocusPhase } from './core/types';

type HashRoute = 'main' | 'mini' | 'shield';

function parseHashRoute(hash: string): HashRoute {
  const cleaned = hash.replace(/^#/, '').split('?')[0];
  if (cleaned === '/mini') return 'mini';
  if (cleaned === '/shield') return 'shield';
  return 'main';
}

function mapPhaseToBeanState(phase: FocusPhase): BeanState {
  switch (phase) {
    case 'FOCUSING':
      return 'KNITTING';
    case 'BREAK':
      return 'SLEEP';
    case 'COMPLETED':
      return 'HAPPY';
    case 'FAILED':
      return 'SAD';
    case 'IDLE':
    default:
      return 'IDLE';
  }
}

function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const MainShellView: React.FC = () => {
  const { lang, t } = useT();
  const {
    isLoading,
    error,
    profile,
    unlockedRooms,
    placements,
    focusTags,
    forestTrees,
    systemTheme,
    settings,
    localTracks,
    focus,
    mixer,
    activeSheet,
    setActiveSheet,
    updateMixer,
    switchRoom,
    finishFlowtime,
    cancelSession,
    skipBreak,
    toggleMiniMode,
    updateSettings,
  } = useFocusStore();

  const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
  const [selectedPlotId, setSelectedPlotId] = useState<string | null>(null);
  const [lastCareBurst, setLastCareBurst] = useState<ForestCareBurst | null>(
    null
  );
  const [isBreakBreathing, setIsBreakBreathing] = useState(false);
  const [roomMenuOpen, setRoomMenuOpen] = useState(false);
  const [confirmGiveUp, setConfirmGiveUp] = useState(false);
  const [showPermissionModal, setShowPermissionModal] = useState(false);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);
  const [isDocHidden, setIsDocHidden] = useState<boolean>(
    typeof document !== 'undefined' ? document.hidden : false
  );

  const prevPhaseRef = useRef<FocusPhase>(focus.phase);
  const roomMenuRef = useRef<HTMLDivElement | null>(null);

  // First-launch Windows System Access prompt (Option A)
  useEffect(() => {
    if (isLoading || settings.systemPermissionAsked) return;
    let cancelled = false;
    void window.focusApi
      ?.getSystemAccessStatus?.()
      .then((status) => {
        if (cancelled) return;
        if (status && !status.isAdmin) {
          setShowPermissionModal(true);
        } else if (status?.isAdmin) {
          void updateSettings({ systemPermissionAsked: true });
        }
      })
      .catch(() => {
        // Ignore if unavailable
      });
    return () => {
      cancelled = true;
    };
  }, [isLoading, settings.systemPermissionAsked, updateSettings]);

  const handleGrantSystemAccess = async () => {
    setPermissionBusy(true);
    setPermissionError(null);
    try {
      const res = await window.focusApi.requestSystemAccess();
      if (!res.ok) {
        setPermissionError(
          res.error ?? 'Could not elevate permissions. You can continue in Standard Mode.'
        );
      } else if (!res.data?.relaunching) {
        setShowPermissionModal(false);
      }
    } catch (err) {
      setPermissionError(err instanceof Error ? err.message : String(err));
    } finally {
      setPermissionBusy(false);
    }
  };

  const handleContinueStandardMode = async () => {
    setPermissionBusy(true);
    try {
      await updateSettings({ systemPermissionAsked: true });
      setShowPermissionModal(false);
    } finally {
      setPermissionBusy(false);
    }
  };

  // Eco Idle visibility listener
  useEffect(() => {
    const onVisChange = () => setIsDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisChange);
    return () => document.removeEventListener('visibilitychange', onVisChange);
  }, []);

  // Close room switcher dropdown on outside click
  useEffect(() => {
    if (!roomMenuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (
        roomMenuRef.current &&
        !roomMenuRef.current.contains(event.target as Node)
      ) {
        setRoomMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [roomMenuOpen]);

  // Keep local track playlist synchronized with soundEngine
  useEffect(() => {
    soundEngine.setLocalTracks(localTracks);
  }, [localTracks]);

  // Keep saved Lo-fi tempo synchronized with soundEngine on startup & settings change
  useEffect(() => {
    if (typeof settings.lofiBpm === 'number') {
      soundEngine.setLofiBpm(settings.lofiBpm);
    }
  }, [settings.lofiBpm]);

  // Synchronize Main Window mute changes to Electron Main Process & Mini Window
  useEffect(() => {
    soundEngine.setMuted(mixer.muted);
    void window.focusApi?.setAudioMuted(mixer.muted);
  }, [mixer.muted]);

  // Auto-unlock Web Audio on first user interaction so default offline Lo-fi starts smoothly
  useEffect(() => {
    const unlockDefaultAudio = () => {
      const state = useFocusStore.getState();
      soundEngine.applyMixerState(state.mixer);
      window.removeEventListener('pointerdown', unlockDefaultAudio);
      window.removeEventListener('keydown', unlockDefaultAudio);
    };
    window.addEventListener('pointerdown', unlockDefaultAudio, { passive: true });
    window.addEventListener('keydown', unlockDefaultAudio, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockDefaultAudio);
      window.removeEventListener('keydown', unlockDefaultAudio);
    };
  }, []);

  // Sync knitting click loop + completion/break kalimba chime + auto-play Lo-fi on focus
  useEffect(() => {
    const prevPhase = prevPhaseRef.current;
    prevPhaseRef.current = focus.phase;

    if (focus.phase === 'FOCUSING') {
      soundEngine.startKnittingLoop();
      if (
        prevPhase !== 'FOCUSING' &&
        settings.autoPlayLofiOnFocus &&
        !mixer.muted &&
        (mixer.musicSource === 'GENERATIVE_LOFI' ||
          mixer.musicSource === 'LOCAL_FOLDER')
      ) {
        if (!mixer.musicPlaying) {
          updateMixer({ musicPlaying: true });
        }
        soundEngine.applyMixerState({
          ...mixer,
          musicPlaying: true,
        });
      }
    } else {
      soundEngine.stopKnittingLoop();
      setConfirmGiveUp(false);
    }

    if (
      prevPhase === 'FOCUSING' &&
      (focus.phase === 'COMPLETED' || focus.phase === 'BREAK')
    ) {
      soundEngine.playKalimbaChime();
    }

    if (focus.phase !== 'BREAK') {
      setIsBreakBreathing(false);
    }
  }, [focus.phase, settings.autoPlayLofiOnFocus, mixer, updateMixer]);

  // Stop knitting clicks cleanly on unmount
  useEffect(() => {
    return () => {
      soundEngine.stopKnittingLoop();
    };
  }, []);

  // Clear selected slot when closing Shop/Decorate drawer
  useEffect(() => {
    if (activeSheet !== 'shop') {
      setSelectedSlotId(null);
    }
  }, [activeSheet]);

  const unlockedRoomIds = useMemo(
    () => new Set(unlockedRooms.map((r) => r.roomId)),
    [unlockedRooms]
  );

  const currentRoomId = profile?.currentRoomId ?? 'office';
  const currentRoomDef = useMemo(
    () => getRoomById(currentRoomId) ?? ROOMS[0],
    [currentRoomId]
  );

  const activeFocusTag = useMemo(
    () => focusTags.find((t) => t.id === focus.tagId) ?? null,
    [focusTags, focus.tagId]
  );

  const hasAnySoundActive = useMemo(() => {
    if (mixer.muted) return false;
    const anyNoise = Object.values(mixer.noise).some((v) => v > 0.01);
    const anyAmbient = Object.values(mixer.ambient).some((v) => v > 0.01);
    const binauralOn = mixer.binauralMode !== 'off' && mixer.binauralVolume > 0.01;
    const musicOn = mixer.musicSource !== 'NONE' && mixer.musicPlaying;
    return anyNoise || anyAmbient || binauralOn || musicOn;
  }, [mixer]);

  const beanState = mapPhaseToBeanState(focus.phase);
  const knittingProgress =
    focus.phase === 'FOCUSING'
      ? focus.progress
      : focus.phase === 'COMPLETED'
        ? 1
        : 0;

  const displaySeconds =
    focus.phase === 'FOCUSING' && focus.mode === 'FLOWTIME'
      ? focus.elapsedSeconds
      : focus.remainingSeconds;

  const toggleSheet = (
    target:
      | 'focus'
      | 'shop'
      | 'wardrobe'
      | 'stats'
      | 'settings'
      | 'sound'
      | 'forest'
  ) => {
    setRoomMenuOpen(false);
    setActiveSheet(activeSheet === target ? 'none' : target);
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-cream text-espresso">
      {/* Full-viewport Cozy Diorama / 3D Forest Stage (100% edge-to-edge) */}
      <main className="relative h-full w-full overflow-hidden bg-cream">
        {/* Background Canvas (3D Forest WebGL vs 2D Cozy Room) */}
        <div className="absolute inset-0">
          {currentRoomId === 'forest_3d' ? (
            <Forest3DCanvas
              trees={forestTrees}
              selectedPlotId={selectedPlotId}
              onSelectPlot={(plotId) => {
                setSelectedPlotId(plotId);
                if (activeSheet !== 'forest') {
                  setActiveSheet('forest');
                }
              }}
              weatherEffect={settings.roomBackgroundTheme}
              circadianOverride={settings.circadianOverride}
              systemIsDark={systemTheme.isDark}
              systemSyncBackground={settings.systemSyncBackground}
              vfxQuality={settings.vfxQuality ?? 'standard'}
              ecoPaused={Boolean(settings.ecoIdleEnabled && isDocHidden)}
              lastCareBurst={lastCareBurst}
              className="h-full w-full"
            />
          ) : (
            <RoomCanvas
              roomId={currentRoomId}
              placements={placements}
              beanState={beanState}
              knittingProgress={knittingProgress}
              equippedSkinId={profile?.equippedSkinId ?? 'skin_pinto'}
              equippedHeadId={profile?.equippedHeadId ?? null}
              equippedFaceId={profile?.equippedFaceId ?? null}
              equippedBodyId={profile?.equippedBodyId ?? null}
              decorateMode={activeSheet === 'shop'}
              selectedSlotId={selectedSlotId}
              onSelectSlot={(slotId) => setSelectedSlotId(slotId)}
              isBreakBreathing={focus.phase === 'BREAK' && isBreakBreathing}
              ecoPaused={Boolean(settings.ecoIdleEnabled && isDocHidden)}
              circadianOverride={settings.circadianOverride}
              weatherEffect={settings.roomBackgroundTheme}
              vfxQuality={settings.vfxQuality ?? 'standard'}
              systemIsDark={systemTheme.isDark}
              systemSyncBackground={settings.systemSyncBackground}
              className="h-full w-full"
            />
          )}
        </div>

        {/* Floating Transparent Title Bar Overlay */}
        <CustomTitleBar
          subtitle={
            profile
              ? `${profile.beanName} • ${localizeRoomName(currentRoomDef.id, currentRoomDef.name, lang)}`
              : undefined
          }
        />

        {/* Loading / Error Banner (if applicable) */}
        {isLoading && (
          <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-cream/65 backdrop-blur-xs">
            <div className="rounded-2xl border border-oak bg-cream px-5 py-3 font-display text-sm font-bold text-espresso shadow-md">
              {t.warmingUpRoom}
            </div>
          </div>
        )}
        {error && (
          <div className="absolute top-20 left-1/2 z-30 -translate-x-1/2 rounded-2xl border border-terracotta/50 bg-cream px-4 py-2 text-xs font-semibold text-terracotta-dark shadow-lg">
            {error}
          </div>
        )}

        {/* Floating Top HUD (spaced cleanly below floating titlebar pills) */}
        <div className="pointer-events-none absolute inset-x-4 top-11 z-20 flex flex-wrap items-center justify-between gap-2">
          {/* Left Balances, Streak & Room Selector */}
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            <div
              title={t.socksTooltip}
              className="flex items-center gap-1.5 rounded-2xl border border-oak/90 bg-cream/92 px-3 py-1.5 shadow-sm backdrop-blur-sm"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                {t.socks}
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-espresso">
                {profile?.socksBalance ?? 0}
              </span>
            </div>

            <div
              title={t.scarvesTooltip}
              className="flex items-center gap-1.5 rounded-2xl border border-oak/90 bg-cream/92 px-3 py-1.5 shadow-sm backdrop-blur-sm"
            >
              <span className="text-[11px] font-bold uppercase tracking-wider text-mocha">
                {t.scarves}
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-terracotta">
                {profile?.scarvesBalance ?? 0}
              </span>
            </div>

            <div
              title={t.streakTooltip}
              className="flex items-center gap-1.5 rounded-2xl border border-oak/90 bg-cream/92 px-3 py-1.5 shadow-sm backdrop-blur-sm"
            >
              <Flame className="h-3.5 w-3.5 text-terracotta" />
              <span className="font-display text-sm font-bold tabular-nums text-espresso">
                {profile?.currentStreak ?? 0}d
              </span>
            </div>

            {/* Room Selector Pill */}
            <div ref={roomMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setRoomMenuOpen((v) => !v)}
                className="flex items-center gap-1.5 rounded-2xl border border-oak/90 bg-cream/92 px-3 py-1.5 text-xs font-bold text-espresso shadow-sm backdrop-blur-sm transition-colors hover:bg-cream-soft"
              >
                {currentRoomId === 'forest_3d' ? (
                  <Trees className="h-3.5 w-3.5 text-sage-dark" />
                ) : (
                  <Home className="h-3.5 w-3.5 text-sage-dark" />
                )}
                <span>
                  {localizeRoomName(currentRoomDef.id, currentRoomDef.name, lang)}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-mocha" />
              </button>

              <AnimatePresence>
                {roomMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -4, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute left-0 mt-1.5 max-h-72 w-56 overflow-y-auto rounded-2xl border border-oak bg-cream/98 p-1.5 shadow-xl backdrop-blur-md"
                  >
                    {ROOMS.map((room) => {
                      const isUnlocked = unlockedRoomIds.has(room.id);
                      const isCurrent = room.id === currentRoomId;
                      return (
                        <button
                          key={room.id}
                          type="button"
                          onClick={() => {
                            setRoomMenuOpen(false);
                            if (isUnlocked) {
                              void switchRoom(room.id);
                            } else {
                              setActiveSheet('shop');
                            }
                          }}
                          className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                            isCurrent
                              ? 'bg-sage/20 text-espresso'
                              : 'text-mocha hover:bg-oak/40 hover:text-espresso'
                          }`}
                        >
                          <span className="flex items-center gap-2">
                            {room.id === 'forest_3d' ? (
                              <Trees className="h-3.5 w-3.5 text-sage-dark" />
                            ) : isUnlocked ? (
                              <Home className="h-3.5 w-3.5 text-sage-dark" />
                            ) : (
                              <Lock className="h-3.5 w-3.5 text-mocha/70" />
                            )}
                            {localizeRoomName(room.id, room.name, lang)}
                          </span>
                          {isCurrent ? (
                            <Check className="h-3.5 w-3.5 text-sage-dark" />
                          ) : !isUnlocked ? (
                            <span className="text-[10px] font-semibold text-terracotta">
                              {room.unlockCostSocks.toLocaleString()} {t.socks}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Quick Actions (EN/VI, Sound, Stats, Settings, Mini Mode) */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                void updateSettings({ language: lang === 'en' ? 'vi' : 'en' })
              }
              title={t.languageToggle}
              className="flex items-center gap-1 rounded-2xl border border-oak/90 bg-cream/92 px-2.5 py-1.5 text-[11px] font-extrabold tracking-wide text-espresso shadow-sm backdrop-blur-sm transition-colors hover:bg-cream-soft"
            >
              <Globe className="h-3.5 w-3.5 text-sage-dark" />
              <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleSheet('sound')}
              title={t.sound}
              className={`relative flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold shadow-sm backdrop-blur-sm transition-colors ${
                activeSheet === 'sound'
                  ? 'border-terracotta bg-terracotta text-white'
                  : 'border-oak/90 bg-cream/92 text-espresso hover:bg-cream-soft'
              }`}
            >
              {mixer.muted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>{t.sound}</span>
              {hasAnySoundActive && activeSheet !== 'sound' && (
                <span className="h-2 w-2 rounded-full bg-sage-dark" />
              )}
            </button>

            <button
              type="button"
              onClick={() => toggleSheet('stats')}
              title={t.analytics}
              className={`flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold shadow-sm backdrop-blur-sm transition-colors ${
                activeSheet === 'stats'
                  ? 'border-sage-dark bg-sage text-white'
                  : 'border-oak/90 bg-cream/92 text-espresso hover:bg-cream-soft'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{t.analytics}</span>
            </button>

            <button
              type="button"
              onClick={() => toggleSheet('settings')}
              title={t.settings}
              className={`flex h-8 w-8 items-center justify-center rounded-2xl border shadow-sm backdrop-blur-sm transition-colors ${
                activeSheet === 'settings'
                  ? 'border-espresso bg-espresso text-cream'
                  : 'border-oak/90 bg-cream/92 text-espresso hover:bg-cream-soft'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {isElectronRuntime() && (
              <button
                type="button"
                onClick={() => void toggleMiniMode(true)}
                title={t.miniMode}
                className="flex h-8 w-8 items-center justify-center rounded-2xl border border-oak/90 bg-cream/92 text-espresso shadow-sm backdrop-blur-sm transition-colors hover:bg-cream-soft"
              >
                <PictureInPicture2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Floating Bottom Area: Action Dock OR Active Session / Break / Summary HUD */}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 z-20 flex flex-col items-center">
          <AnimatePresence mode="wait">
            {/* IDLE -> Bottom Action Dock */}
            {focus.phase === 'IDLE' && (
              <motion.footer
                key="dock-idle"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex items-center gap-2.5 rounded-3xl border border-oak/90 bg-cream/92 p-2 shadow-lg backdrop-blur-md"
              >
                <button
                  type="button"
                  onClick={() => toggleSheet('wardrobe')}
                  className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-colors ${
                    activeSheet === 'wardrobe'
                      ? 'bg-oak/80 text-espresso'
                      : 'text-mocha hover:bg-oak/45 hover:text-espresso'
                  }`}
                >
                  <Shirt className="h-4 w-4" />
                  <span>{t.wardrobe}</span>
                </button>

                <button
                  type="button"
                  onClick={() => toggleSheet('focus')}
                  className="flex items-center gap-2 rounded-2xl bg-terracotta px-7 py-2.5 font-display text-base font-bold text-white shadow-md transition-transform hover:scale-[1.02] hover:bg-terracotta-dark active:scale-[0.98]"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{t.focus}</span>
                </button>

                {currentRoomId === 'forest_3d' ? (
                  <button
                    type="button"
                    onClick={() => toggleSheet('forest')}
                    className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-colors ${
                      activeSheet === 'forest'
                        ? 'bg-sage/30 text-espresso'
                        : 'text-mocha hover:bg-oak/45 hover:text-espresso'
                    }`}
                  >
                    <Trees className="h-4 w-4 text-sage-dark" />
                    <span>{t.forest3d}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggleSheet('shop')}
                    className={`flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold transition-colors ${
                      activeSheet === 'shop'
                        ? 'bg-oak/80 text-espresso'
                        : 'text-mocha hover:bg-oak/45 hover:text-espresso'
                    }`}
                  >
                    <ShoppingBag className="h-4 w-4" />
                    <span>{t.shopDecorate}</span>
                  </button>
                )}
              </motion.footer>
            )}

            {/* FOCUSING -> Live Session HUD */}
            {focus.phase === 'FOCUSING' && (
              <motion.section
                key="hud-focusing"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex w-full max-w-2xl flex-col gap-2.5 rounded-3xl border border-oak/90 bg-cream/94 px-5 py-3.5 shadow-xl backdrop-blur-md"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {/* Timer + Mode + Tag */}
                  <div className="flex items-center gap-3">
                    <span className="font-display text-3xl font-bold tabular-nums tracking-tight text-espresso">
                      {formatClock(displaySeconds)}
                    </span>
                    <div className="flex flex-col gap-0.5">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded-full bg-terracotta/15 px-2 py-0.5 text-[11px] font-bold text-terracotta-dark">
                          {focus.mode === 'FLOWTIME' ? t.flowtime : t.countdown}
                        </span>
                        {activeFocusTag && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-oak/80 bg-cream-soft px-2 py-0.5 text-[11px] font-bold text-espresso">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: activeFocusTag.colorHex }}
                            />
                            {activeFocusTag.name}
                          </span>
                        )}
                      </div>
                      {focus.intention && (
                        <p className="max-w-[290px] truncate text-xs font-semibold text-mocha">
                          “{focus.intention}”
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Integrity Telemetry + Controls */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div
                      title={`Integrity Score: ${focus.currentIntegrityScore}% (${focus.contextSwitches} switches, ${focus.violationIncidents} nudges)`}
                      className="flex items-center gap-1 rounded-xl border border-sage/50 bg-sage/15 px-2.5 py-1 text-xs font-bold text-sage-dark"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span className="tabular-nums">
                        {focus.currentIntegrityScore}%
                      </span>
                    </div>

                    {focus.mode === 'FLOWTIME' && (
                      <button
                        type="button"
                        onClick={() => void finishFlowtime()}
                        className="flex items-center gap-1.5 rounded-xl bg-terracotta px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{t.finishFlow}</span>
                      </button>
                    )}

                    {focus.canGraceCancel ? (
                      <button
                        type="button"
                        onClick={() => void cancelSession('GRACE')}
                        className="flex items-center gap-1 rounded-xl border border-oak bg-cream-soft px-3 py-1.5 text-xs font-bold text-mocha transition-colors hover:bg-oak/60 hover:text-espresso"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{t.cancelGrace}</span>
                      </button>
                    ) : (
                      <>
                        {focus.canMindfulAbort && (
                          <button
                            type="button"
                            onClick={() => void cancelSession('MINDFUL_ABORT')}
                            title={t.mindfulAbortTooltip}
                            className="flex items-center gap-1 rounded-xl border border-sage/60 bg-sage/15 px-3 py-1.5 text-xs font-bold text-sage-dark transition-colors hover:bg-sage/25"
                          >
                            <HeartHandshake className="h-3.5 w-3.5" />
                            <span>{t.mindfulAbort}</span>
                          </button>
                        )}

                        {confirmGiveUp ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmGiveUp(false);
                              void cancelSession('GIVE_UP');
                            }}
                            onMouseLeave={() => setConfirmGiveUp(false)}
                            className="flex items-center gap-1 rounded-xl bg-terracotta px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-terracotta-dark"
                          >
                            <Square className="h-3 w-3 fill-current" />
                            <span>{t.confirmGiveUp}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmGiveUp(true)}
                            className="flex items-center gap-1 rounded-xl border border-oak bg-cream-soft px-3 py-1.5 text-xs font-bold text-mocha transition-colors hover:border-terracotta/50 hover:text-terracotta-dark"
                          >
                            <Square className="h-3 w-3" />
                            <span>{t.giveUp}</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Knitting Progress Bar */}
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-oak/60">
                  <div
                    className="h-full rounded-full bg-terracotta transition-all duration-500"
                    style={{ width: `${Math.round(focus.progress * 100)}%` }}
                  />
                </div>
              </motion.section>
            )}

            {/* BREAK -> Restorative Break HUD */}
            {focus.phase === 'BREAK' && (
              <motion.section
                key="hud-break"
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 14 }}
                transition={{ duration: 0.2 }}
                className="pointer-events-auto flex w-full max-w-xl items-center justify-between gap-4 rounded-3xl border border-sage/60 bg-cream/94 px-5 py-3.5 shadow-xl backdrop-blur-md"
              >
                <div className="flex items-center gap-3">
                  <span className="font-display text-2xl font-bold tabular-nums text-sage-dark">
                    {formatClock(focus.remainingSeconds)}
                  </span>
                  <div>
                    <p className="font-display text-sm font-bold text-espresso">
                      {t.restorativeBreak}
                    </p>
                    <p className="text-xs font-semibold text-mocha">
                      {focus.socksPreview > 0
                        ? `+${focus.socksPreview} ${t.socks}${
                            focus.scarvesPreview > 0
                              ? ` & +${focus.scarvesPreview} ${t.scarves}`
                              : ''
                          }`
                        : t.breakRestHint}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsBreakBreathing((v) => !v)}
                    className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors ${
                      isBreakBreathing
                        ? 'bg-sage text-white shadow-xs'
                        : 'border border-sage/60 bg-sage/15 text-sage-dark hover:bg-sage/25'
                    }`}
                  >
                    <Wind className="h-3.5 w-3.5" />
                    <span>
                      {isBreakBreathing ? t.stopBreathing : t.breathing446}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void skipBreak()}
                    className="flex items-center gap-1 rounded-xl border border-oak bg-cream-soft px-3.5 py-2 text-xs font-bold text-mocha transition-colors hover:bg-oak/60 hover:text-espresso"
                  >
                    <SkipForward className="h-3.5 w-3.5" />
                    <span>{t.skipBreak}</span>
                  </button>
                </div>
              </motion.section>
            )}

            {/* COMPLETED / FAILED -> Post-Session Summary Card */}
            {(focus.phase === 'COMPLETED' || focus.phase === 'FAILED') && (
              <motion.section
                key="hud-summary"
                initial={{ opacity: 0, y: 14, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 14, scale: 0.98 }}
                transition={{ duration: 0.22 }}
                className="pointer-events-auto flex w-full max-w-lg flex-col gap-3 rounded-3xl border border-oak bg-cream/96 p-5 shadow-2xl backdrop-blur-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-2xl ${
                        focus.phase === 'COMPLETED'
                          ? 'bg-sage/20 text-sage-dark'
                          : 'bg-terracotta/15 text-terracotta'
                      }`}
                    >
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-lg font-bold text-espresso">
                        {focus.phase === 'COMPLETED'
                          ? t.completedTitle
                          : t.failedTitle}
                      </h2>
                      <p className="text-xs font-semibold text-mocha">
                        {focus.phase === 'COMPLETED'
                          ? t.completedSubtitle
                          : t.failedSubtitle}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void skipBreak()}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-mocha hover:bg-oak/50 hover:text-espresso"
                    aria-label={t.dismiss}
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-2xl border border-oak/80 bg-cream-soft px-3 py-2 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-mocha">
                      {t.socks}
                    </div>
                    <div className="font-display text-base font-bold text-espresso">
                      +{focus.phase === 'COMPLETED' ? focus.socksPreview : 0}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-oak/80 bg-cream-soft px-3 py-2 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-mocha">
                      {t.scarves}
                    </div>
                    <div className="font-display text-base font-bold text-terracotta">
                      +{focus.phase === 'COMPLETED' ? focus.scarvesPreview : 0}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-oak/80 bg-cream-soft px-3 py-2 text-center">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-mocha">
                      {t.integrity}
                    </div>
                    <div className="font-display text-base font-bold text-sage-dark">
                      {focus.currentIntegrityScore}%
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => void skipBreak()}
                    className="rounded-xl border border-oak bg-cream-soft px-4 py-2 text-xs font-bold text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
                  >
                    {t.dismiss}
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await skipBreak();
                      setActiveSheet('focus');
                    }}
                    className="rounded-xl bg-terracotta px-4 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark"
                  >
                    {focus.phase === 'COMPLETED' ? t.startAnother : t.tryAgain}
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>

        {/* Persistent Offline Audio Drawer & Sheets/Modals */}
        <SoundMixerPopover />
        <FocusSetupSheet />
        <ShopDecorateSheet
          selectedSlotId={selectedSlotId}
          onSelectSlot={setSelectedSlotId}
        />
        <ForestGardenSheet
          selectedPlotId={selectedPlotId}
          onSelectPlot={setSelectedPlotId}
          onCareBurst={(plotId, kind) =>
            setLastCareBurst({ plotId, kind, ts: Date.now() })
          }
        />
        <WardrobeSheet />
        <StatsModal />
        <SettingsModal />
        <LicenseComplianceNotice
          isReady={!isLoading}
          blockedByOtherModal={showPermissionModal}
        />

        {/* First-Launch Windows System Access Prompt (Option A) */}
        <AnimatePresence>
          {showPermissionModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-espresso/45 p-4 backdrop-blur-xs">
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.16 }}
                className="w-full max-w-md rounded-3xl border border-oak bg-cream p-5 shadow-2xl"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-terracotta/15 text-terracotta">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-espresso">
                      {t.systemAccessModalTitle}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-mocha">
                      {t.systemAccessModalBody}
                    </p>
                  </div>
                </div>

                {permissionError && (
                  <div className="mt-3 rounded-xl border border-terracotta/40 bg-terracotta/10 px-3 py-2 text-xs text-terracotta-dark">
                    {permissionError}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    disabled={permissionBusy}
                    onClick={() => void handleContinueStandardMode()}
                    className="rounded-xl border border-oak bg-cream-soft px-3.5 py-2 text-xs font-bold text-mocha transition-colors hover:bg-oak/40 hover:text-espresso disabled:opacity-55"
                  >
                    {t.continueStandardMode}
                  </button>
                  <button
                    type="button"
                    disabled={permissionBusy}
                    onClick={() => void handleGrantSystemAccess()}
                    className="rounded-xl bg-terracotta px-4 py-2 font-display text-xs font-bold text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:opacity-55"
                  >
                    {permissionBusy ? t.requestingUac : t.grantSystemAccessBtn}
                  </button>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </main>
    </div>
  );
};

export const App: React.FC = () => {
  const [route, setRoute] = useState<HashRoute>(() =>
    parseHashRoute(window.location.hash)
  );
  const bootstrap = useFocusStore((s) => s.bootstrap);
  const setFocusTick = useFocusStore((s) => s.setFocusTick);
  const setShieldUpdate = useFocusStore((s) => s.setShieldUpdate);
  const setSystemTheme = useFocusStore((s) => s.setSystemTheme);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHashRoute(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    void bootstrap();
    if (!window.focusApi) return;
    void window.focusApi.getSystemTheme?.().then((theme) => {
      if (theme) setSystemTheme(theme);
    });
    const unsubTick = window.focusApi.onFocusTick(setFocusTick);
    const unsubShield = window.focusApi.onShieldUpdate(setShieldUpdate);
    const unsubTheme = window.focusApi.onSystemThemeChanged?.(setSystemTheme);
    const unsubLang = window.focusApi.onLanguageChanged?.((language) => {
      useFocusStore.setState((state) => ({
        settings: { ...state.settings, language },
      }));
    });
    const unsubMute = window.focusApi.onAudioMuteChanged((muted) => {
      const store = useFocusStore.getState();
      if (store.mixer.muted !== muted) {
        store.updateMixer({ muted });
      }
      soundEngine.setMuted(muted);
    });
    return () => {
      unsubTick();
      unsubShield();
      unsubTheme?.();
      unsubLang?.();
      unsubMute();
    };
  }, [bootstrap, setFocusTick, setShieldUpdate, setSystemTheme]);

  useEffect(() => {
    const isTransparentOverlay = route === 'shield' || route === 'mini';
    document.documentElement.style.background = isTransparentOverlay
      ? 'transparent'
      : '';
    document.body.style.background = isTransparentOverlay ? 'transparent' : '';
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.background = isTransparentOverlay ? 'transparent' : '';
    }
  }, [route]);

  if (route === 'mini') return <MiniWidgetView />;
  if (route === 'shield') return <ShieldOverlayView />;
  return <MainShellView />;
};
