import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  Bookmark,
  CloudRain,
  Coffee,
  Disc3,
  Flame,
  FolderOpen,
  Gauge,
  Headphones,
  Music,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Shuffle,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  TrainFront,
  Volume2,
  VolumeX,
  Waves,
  X,
} from 'lucide-react';
import {
  DEFAULT_SOUND_MIXER_STATE,
  type AmbientLayer,
  type BinauralMode,
  type MusicSourceType,
  type NoiseColor,
  type SoundMixerState,
  type SoundscapePreset,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import { soundEngine, type LocalPlaybackState } from '../../core/soundEngine';
import { useT, type Translations } from '../../core/i18n';

// ============================================================================
// Cozy Focus — 100% Offline Sound Mixer Popover / Drawer (Bilingual EN / VI)
// 8-Color Noise + 5 Ambient Foley + Binaural + SFX + 2-Tier Offline Music
// ============================================================================

export interface SoundMixerPopoverProps {
  /** Override open state; defaults to Zustand store activeSheet === 'sound' */
  isOpen?: boolean;
  /** Override close handler; defaults to Zustand store setActiveSheet('none') */
  onClose?: () => void;
}

type MixerTab = 'noise' | 'ambience' | 'music';

interface NoiseMeta {
  id: NoiseColor;
  labelKey: keyof Translations;
  hintKey: keyof Translations;
  swatch: string;
  border: string;
}

const NOISE_META: NoiseMeta[] = [
  {
    id: 'brown',
    labelKey: 'noiseBrown',
    hintKey: 'noiseBrownHint',
    swatch: '#8B5A3C',
    border: '#6E452C',
  },
  {
    id: 'pink',
    labelKey: 'noisePink',
    hintKey: 'noisePinkHint',
    swatch: '#E5989B',
    border: '#C97B7E',
  },
  {
    id: 'green',
    labelKey: 'noiseGreen',
    hintKey: 'noiseGreenHint',
    swatch: '#7B9E70',
    border: '#5F7F55',
  },
  {
    id: 'white',
    labelKey: 'noiseWhite',
    hintKey: 'noiseWhiteHint',
    swatch: '#F8F5F0',
    border: '#CFC3B2',
  },
  {
    id: 'black',
    labelKey: 'noiseBlack',
    hintKey: 'noiseBlackHint',
    swatch: '#2D2725',
    border: '#1A1615',
  },
  {
    id: 'grey',
    labelKey: 'noiseGrey',
    hintKey: 'noiseGreyHint',
    swatch: '#9A9691',
    border: '#78746F',
  },
  {
    id: 'blue',
    labelKey: 'noiseBlue',
    hintKey: 'noiseBlueHint',
    swatch: '#6FA3C7',
    border: '#5082A5',
  },
  {
    id: 'violet',
    labelKey: 'noiseViolet',
    hintKey: 'noiseVioletHint',
    swatch: '#9D82C4',
    border: '#7D63A3',
  },
];

interface AmbientMeta {
  id: AmbientLayer;
  labelKey: keyof Translations;
  hintEn: string;
  hintVi: string;
  icon: React.FC<{ className?: string }>;
}

const AMBIENT_META: AmbientMeta[] = [
  {
    id: 'rain',
    labelKey: 'ambientRain',
    hintEn: 'Soft rain bed with gentle glass droplet taps',
    hintVi: 'Tiếng mưa dịu nhẹ xen lẫn hạt mưa gõ cửa kính',
    icon: CloudRain,
  },
  {
    id: 'fireplace',
    labelKey: 'ambientFireplace',
    hintEn: 'Warm low hearth rumble with cozy ember pops',
    hintVi: 'Lửa sưởi trầm ấm cùng tiếng củi nổ tí tách êm tai',
    icon: Flame,
  },
  {
    id: 'ocean',
    labelKey: 'ambientOcean',
    hintEn: 'Slow 10-second coastal swells for steady breathing',
    hintVi: 'Nhịp sóng biển dâng chậm mỗi 10 giây giúp điều hòa hơi thở',
    icon: Waves,
  },
  {
    id: 'cafe',
    labelKey: 'ambientCafe',
    hintEn: 'Warm room tone — zero intelligible speech to protect focus',
    hintVi: 'Nền quán ấm áp — không có lời nói rõ chữ để bảo vệ trí nhớ',
    icon: Coffee,
  },
  {
    id: 'train',
    labelKey: 'ambientTrain',
    hintEn: 'Rhythmic soft rail clacks and warm cabin hum',
    hintVi: 'Nhịp bánh tàu đều đặn cùng tiếng khoang tàu êm ấm',
    icon: TrainFront,
  },
];

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 100 ? `${Math.round(mb)} MB` : `${mb.toFixed(1)} MB`;
}

function shortenFolderPath(folderPath: string, fallback: string): string {
  if (!folderPath) return fallback;
  if (folderPath.length <= 42) return folderPath;
  const parts = folderPath.split(/[\\/]/).filter(Boolean);
  if (parts.length <= 2) return folderPath;
  return `${parts[0]}\\…\\${parts[parts.length - 2]}\\${parts[parts.length - 1]}`;
}

export const SoundMixerPopover: React.FC<SoundMixerPopoverProps> = ({
  isOpen: isOpenProp,
  onClose: onCloseProp,
}) => {
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const mixer = useFocusStore((s) => s.mixer);
  const updateMixer = useFocusStore((s) => s.updateMixer);
  const settings = useFocusStore((s) => s.settings);
  const updateSettings = useFocusStore((s) => s.updateSettings);
  const localTracks = useFocusStore((s) => s.localTracks);
  const musicFolderPath = useFocusStore((s) => s.musicFolderPath);
  const selectLocalMusicFolder = useFocusStore((s) => s.selectLocalMusicFolder);
  const refreshLocalTracks = useFocusStore((s) => s.refreshLocalTracks);
  const soundscapePresets = useFocusStore((s) => s.soundscapePresets);
  const saveSoundscapePreset = useFocusStore((s) => s.saveSoundscapePreset);
  const deleteSoundscapePreset = useFocusStore((s) => s.deleteSoundscapePreset);

  const { lang, t } = useT();
  const isVi = lang === 'vi';

  const isOpen = isOpenProp ?? activeSheet === 'sound';
  const handleClose = useCallback(() => {
    if (onCloseProp) {
      onCloseProp();
    } else {
      setActiveSheet('none');
    }
  }, [onCloseProp, setActiveSheet]);

  const [tab, setTab] = useState<MixerTab>('music');
  const [localPlayback, setLocalPlayback] = useState<LocalPlaybackState>(() =>
    soundEngine.getLocalPlaybackState()
  );

  // Local slider draft for smooth live BPM dragging
  const [bpmDraft, setBpmDraft] = useState<number>(() => settings.lofiBpm || 70);

  // Save soundscape preset inline input
  const [presetName, setPresetName] = useState('');
  const [showPresetForm, setShowPresetForm] = useState(false);

  const persistTimerRef = useRef<number | null>(null);
  const bpmPersistTimerRef = useRef<number | null>(null);
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    const safeBpm = Math.max(60, Math.min(90, settings.lofiBpm || 70));
    setBpmDraft(safeBpm);
    soundEngine.setLofiBpm(safeBpm);
  }, [settings.lofiBpm]);

  useEffect(() => {
    soundEngine.setLocalTracks(localTracks);
  }, [localTracks]);

  useEffect(() => {
    const unsubPlayback = soundEngine.subscribeLocalPlayback((snapshot) => {
      setLocalPlayback(snapshot);
    });
    const unsubEngine = soundEngine.subscribe((engineState) => {
      const storeMixer = useFocusStore.getState().mixer;
      if (
        storeMixer.localTrackIndex !== engineState.localTrackIndex ||
        storeMixer.musicPlaying !== engineState.musicPlaying
      ) {
        updateMixer({
          localTrackIndex: engineState.localTrackIndex,
          musicPlaying: engineState.musicPlaying,
        });
      }
    });
    return () => {
      unsubPlayback();
      unsubEngine();
    };
  }, [updateMixer]);

  useEffect(() => {
    soundEngine.applyMixerState(mixer);

    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }

    if (persistTimerRef.current !== null) {
      window.clearTimeout(persistTimerRef.current);
    }
    persistTimerRef.current = window.setTimeout(() => {
      persistTimerRef.current = null;
      if (window.focusApi) {
        void window.focusApi.updateSetting('lastSoundMixer', {
          ...mixer,
          musicPlaying:
            mixer.musicSource === 'GENERATIVE_LOFI' ? mixer.musicPlaying : false,
        });
      }
    }, 650);

    return () => {
      if (persistTimerRef.current !== null) {
        window.clearTimeout(persistTimerRef.current);
      }
    };
  }, [mixer]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const activeLayerCount = useMemo(() => {
    let count = 0;
    for (const v of Object.values(mixer.noise)) {
      if (v > 0.01) count++;
    }
    for (const v of Object.values(mixer.ambient)) {
      if (v > 0.01) count++;
    }
    if (mixer.binauralMode !== 'off') count++;
    if (mixer.musicPlaying && mixer.musicSource !== 'NONE') count++;
    return count;
  }, [mixer]);

  const binauralOptions: { id: BinauralMode; label: string; desc: string }[] = [
    {
      id: 'off',
      label: t.binauralOff,
      desc: isVi ? 'Âm thanh thuần' : 'Pure acoustics',
    },
    {
      id: 'beta14',
      label: '14 Hz Beta',
      desc: isVi ? 'Logic & lập trình' : 'Logic & coding',
    },
    {
      id: 'gamma40',
      label: '40 Hz Gamma',
      desc: isVi ? 'Tổng hợp sâu' : 'Deep synthesis',
    },
  ];

  const setNoise = (color: NoiseColor, val: number) => {
    void soundEngine.unlock();
    updateMixer((prev) => ({
      ...prev,
      muted: false,
      noise: { ...prev.noise, [color]: val },
    }));
  };

  const setAmbient = (layer: AmbientLayer, val: number) => {
    void soundEngine.unlock();
    updateMixer((prev) => ({
      ...prev,
      muted: false,
      ambient: { ...prev.ambient, [layer]: val },
    }));
  };

  const selectMusicTier = (source: MusicSourceType) => {
    void soundEngine.unlock();
    updateMixer((prev) => ({
      ...prev,
      musicSource: source,
      muted: false,
    }));
  };

  const toggleMusicPlay = () => {
    void soundEngine.unlock();
    if (mixer.musicSource === 'LOCAL_FOLDER' && localTracks.length === 0) {
      return;
    }
    updateMixer((prev) => ({
      ...prev,
      muted: false,
      musicSource:
        prev.musicSource === 'NONE' ? 'GENERATIVE_LOFI' : prev.musicSource,
      musicPlaying: !prev.musicPlaying,
    }));
  };

  const handleLofiBpmChange = (bpm: number) => {
    const clamped = Math.max(60, Math.min(90, Math.round(bpm)));
    setBpmDraft(clamped);
    soundEngine.setLofiBpm(clamped);

    if (bpmPersistTimerRef.current !== null) {
      window.clearTimeout(bpmPersistTimerRef.current);
    }
    bpmPersistTimerRef.current = window.setTimeout(() => {
      bpmPersistTimerRef.current = null;
      void updateSettings({ lofiBpm: clamped });
    }, 350);
  };

  const handleResetMix = () => {
    updateMixer((prev) => ({
      ...prev,
      noise: { ...DEFAULT_SOUND_MIXER_STATE.noise },
      ambient: { ...DEFAULT_SOUND_MIXER_STATE.ambient },
      binauralMode: 'off',
      musicPlaying: false,
    }));
  };

  const handleApplySoundscape = (preset: SoundscapePreset) => {
    void soundEngine.unlock();
    const rawSource = preset.mixer.musicSource as string | undefined;
    const safeSource: MusicSourceType =
      rawSource === 'LOCAL_FOLDER' ||
      rawSource === 'NONE' ||
      rawSource === 'GENERATIVE_LOFI'
        ? rawSource
        : 'GENERATIVE_LOFI';

    const merged: SoundMixerState = {
      ...DEFAULT_SOUND_MIXER_STATE,
      ...preset.mixer,
      musicSource: safeSource,
      noise: {
        ...DEFAULT_SOUND_MIXER_STATE.noise,
        ...(preset.mixer.noise ?? {}),
      },
      ambient: {
        ...DEFAULT_SOUND_MIXER_STATE.ambient,
        ...(preset.mixer.ambient ?? {}),
      },
    };
    updateMixer(merged);
  };

  const handleSaveSoundscape = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = presetName.trim();
    if (!trimmed) return;
    await saveSoundscapePreset({
      name: trimmed,
      mixer,
    });
    setPresetName('');
    setShowPresetForm(false);
  };

  const failedTrackSet = useMemo(
    () => new Set(localPlayback.failedTrackIds),
    [localPlayback.failedTrackIds]
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-end p-4 sm:items-center sm:p-5">
          {/* Warm soft backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleClose}
            className="fixed inset-0 bg-espresso/25 backdrop-blur-[2px]"
          />

          {/* Cozy Drawer / Popover Panel */}
          <motion.aside
            role="dialog"
            aria-label={isVi ? 'Bộ trộn âm thanh' : 'Cozy Sound Mixer'}
            initial={{ opacity: 0, x: 24, scale: 0.98 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 24, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 360, damping: 32 }}
            className="relative z-10 flex h-[min(620px,calc(100vh-4.5rem))] w-full max-w-[460px] flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-2xl"
          >
            {/* Header */}
            <header className="border-b border-oak/80 bg-cream-soft/85 px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-terracotta/15 text-terracotta">
                    <Sliders className="h-4.5 w-4.5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-base font-bold text-espresso">
                        {isVi ? 'Bộ trộn Âm thanh & Nhạc' : 'Acoustic & Music Mixer'}
                      </h2>
                      <span className="rounded-full bg-sage/25 px-2 py-0.5 text-[11px] font-bold text-sage-dark">
                        {activeLayerCount} {isVi ? 'đang bật' : 'active'}
                      </span>
                    </div>
                    <p className="text-[11px] text-mocha">
                      {isVi
                        ? '100% âm thanh offline + Rhodes Lo-fi & nhạc máy'
                        : '100% offline acoustics + Rhodes Lo-fi & local music'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateMixer({ muted: !mixer.muted })}
                    title={mixer.muted ? t.unmute : t.mute}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border transition-colors ${
                      mixer.muted
                        ? 'border-terracotta/50 bg-terracotta text-white'
                        : 'border-oak bg-cream text-espresso hover:bg-oak/50'
                    }`}
                  >
                    {mixer.muted ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMix}
                    title={t.resetMix}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    title={t.close}
                    className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Master Volume Bar */}
              <div className="mt-3 flex items-center gap-3 rounded-2xl border border-oak/70 bg-cream px-3 py-2">
                <span className="text-[11px] font-bold uppercase tracking-wide text-mocha">
                  {isVi ? 'Tổng' : 'Master'}
                </span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={mixer.muted ? 0 : mixer.masterVolume}
                  onChange={(e) => {
                    void soundEngine.unlock();
                    const v = Number(e.target.value);
                    updateMixer({ masterVolume: v, muted: v === 0 });
                  }}
                  aria-label={t.masterVolume}
                  className="h-1.5 flex-1 cursor-pointer accent-terracotta"
                />
                <span className="w-11 text-right text-xs font-bold tabular-nums text-espresso">
                  {mixer.muted
                    ? t.mute
                    : `${Math.round(mixer.masterVolume * 100)}%`}
                </span>
              </div>

              {/* Soundscape Presets Bar */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                <span className="mr-0.5 flex items-center gap-1 text-[11px] font-bold text-mocha">
                  <Bookmark className="h-3 w-3" />
                  {t.presets}:
                </span>

                {soundscapePresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="group inline-flex items-center overflow-hidden rounded-full border border-oak bg-cream text-xs"
                  >
                    <button
                      type="button"
                      onClick={() => handleApplySoundscape(preset)}
                      className="px-2.5 py-0.5 font-semibold text-espresso transition-colors hover:bg-honey/35"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteSoundscapePreset(preset.id)}
                      title={`${t.delete} ${preset.name}`}
                      className="px-1.5 py-0.5 text-mocha/60 transition-colors hover:bg-terracotta/15 hover:text-terracotta"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}

                {soundscapePresets.length === 0 && !showPresetForm && (
                  <span className="text-[11px] italic text-mocha/80">
                    {isVi ? 'Chưa có preset' : 'None saved yet'}
                  </span>
                )}

                {!showPresetForm ? (
                  <button
                    type="button"
                    onClick={() => setShowPresetForm(true)}
                    className="inline-flex items-center gap-1 rounded-full border border-dashed border-oak-dark bg-cream/70 px-2.5 py-0.5 text-[11px] font-bold text-mocha transition-colors hover:border-terracotta hover:text-terracotta"
                  >
                    <Save className="h-3 w-3" />
                    {t.savePreset}
                  </button>
                ) : (
                  <form
                    onSubmit={(e) => void handleSaveSoundscape(e)}
                    className="mt-1 flex w-full items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder={
                        isVi ? 'VD: Code Ngày Mưa' : 'e.g. Rainy Deep Code'
                      }
                      maxLength={32}
                      autoFocus
                      className="flex-1 rounded-xl border border-oak bg-cream px-2.5 py-1 text-xs text-espresso outline-none focus:border-terracotta"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-terracotta px-2.5 py-1 text-xs font-bold text-white hover:bg-terracotta-dark"
                    >
                      {t.save}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowPresetForm(false);
                        setPresetName('');
                      }}
                      className="rounded-xl border border-oak px-2 py-1 text-xs font-semibold text-mocha hover:bg-oak/40"
                    >
                      {t.cancel}
                    </button>
                  </form>
                )}
              </div>
            </header>

            {/* 3 Crisp Navigation Tabs */}
            <nav
              aria-label={isVi ? 'Mục trộn âm' : 'Sound Mixer Sections'}
              className="grid grid-cols-3 gap-1.5 border-b border-oak/70 bg-cream-soft/50 px-4 py-2"
            >
              {(
                [
                  { id: 'music', label: t.musicTab, icon: Music },
                  { id: 'noise', label: t.noiseTab, icon: Sparkles },
                  { id: 'ambience', label: t.ambienceTab, icon: CloudRain },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = tab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex items-center justify-center gap-1.5 rounded-2xl px-3 py-2 font-display text-xs font-bold transition-all ${
                      active
                        ? 'bg-espresso text-cream shadow-xs'
                        : 'text-mocha hover:bg-oak/40 hover:text-espresso'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {/* TAB 1: 8-COLOR ACOUSTIC NOISE SPECTRUM */}
              {tab === 'noise' && (
                <div className="space-y-2.5">
                  {NOISE_META.map((item) => {
                    const value = mixer.noise[item.id] ?? 0;
                    const isActive = value > 0.01;
                    const label = t[item.labelKey];
                    const hint = t[item.hintKey];
                    return (
                      <div
                        key={item.id}
                        className={`rounded-2xl border p-3 transition-colors ${
                          isActive
                            ? 'border-terracotta/45 bg-cream-soft shadow-2xs'
                            : 'border-oak/75 bg-cream-soft/55'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-3.5 w-3.5 shrink-0 rounded-full border"
                              style={{
                                backgroundColor: item.swatch,
                                borderColor: item.border,
                              }}
                            />
                            <span className="font-display text-sm font-bold text-espresso">
                              {label}
                            </span>
                          </div>
                          <span
                            className={`text-xs font-bold tabular-nums ${
                              isActive ? 'text-terracotta-dark' : 'text-mocha/70'
                            }`}
                          >
                            {Math.round(value * 100)}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-mocha">
                          {hint}
                        </p>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={value}
                          onChange={(e) =>
                            setNoise(item.id, Number(e.target.value))
                          }
                          aria-label={label}
                          className="mt-2 h-1.5 w-full cursor-pointer accent-terracotta"
                        />
                      </div>
                    );
                  })}
                </div>
              )}

              {/* TAB 2: 5 FOLEY AMBIENCE + BINAURAL BEATS + SFX */}
              {tab === 'ambience' && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    {AMBIENT_META.map((item) => {
                      const Icon = item.icon;
                      const value = mixer.ambient[item.id] ?? 0;
                      const isActive = value > 0.01;
                      const label = t[item.labelKey];
                      return (
                        <div
                          key={item.id}
                          className={`rounded-2xl border p-3 transition-colors ${
                            isActive
                              ? 'border-sage-dark/50 bg-cream-soft shadow-2xs'
                              : 'border-oak/75 bg-cream-soft/55'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <Icon
                                className={`h-4 w-4 ${
                                  isActive ? 'text-sage-dark' : 'text-mocha'
                                }`}
                              />
                              <span className="font-display text-sm font-bold text-espresso">
                                {label}
                              </span>
                            </div>
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                isActive ? 'text-sage-dark' : 'text-mocha/70'
                              }`}
                            >
                              {Math.round(value * 100)}%
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] leading-snug text-mocha">
                            {isVi ? item.hintVi : item.hintEn}
                          </p>
                          <input
                            type="range"
                            min={0}
                            max={1}
                            step={0.01}
                            value={value}
                            onChange={(e) =>
                              setAmbient(item.id, Number(e.target.value))
                            }
                            aria-label={label}
                            className="mt-2 h-1.5 w-full cursor-pointer accent-sage-dark"
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Binaural Beats Section */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Headphones className="h-4 w-4 text-terracotta" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {t.binauralBeats}
                        </h3>
                      </div>
                      <span className="rounded-full bg-honey/45 px-2 py-0.5 text-[10px] font-bold text-espresso">
                        {isVi ? 'Tai nghe • -28 dB' : 'Headphones • -28 dB'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-mocha">
                      {t.binauralHeadphoneHint}
                    </p>

                    <div className="mt-2.5 grid grid-cols-3 gap-1.5">
                      {binauralOptions.map((opt) => {
                        const selected = mixer.binauralMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              void soundEngine.unlock();
                              updateMixer({
                                binauralMode: opt.id,
                                muted: opt.id !== 'off' ? false : mixer.muted,
                              });
                            }}
                            className={`rounded-xl border px-2 py-2 text-center transition-all ${
                              selected
                                ? 'border-terracotta bg-terracotta text-white shadow-xs'
                                : 'border-oak bg-cream text-espresso hover:bg-oak/40'
                            }`}
                          >
                            <div className="font-display text-xs font-bold">
                              {opt.label}
                            </div>
                            <div
                              className={`mt-0.5 text-[10px] ${
                                selected ? 'text-cream/90' : 'text-mocha'
                              }`}
                            >
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {mixer.binauralMode !== 'off' && (
                      <div className="mt-2.5 flex items-center gap-2.5">
                        <span className="text-[11px] font-semibold text-mocha">
                          {isVi ? 'Độ sâu' : 'Depth'}
                        </span>
                        <input
                          type="range"
                          min={0.05}
                          max={1}
                          step={0.01}
                          value={mixer.binauralVolume}
                          onChange={(e) =>
                            updateMixer({
                              binauralVolume: Number(e.target.value),
                            })
                          }
                          aria-label={isVi ? 'Độ sâu sóng não' : 'Binaural depth'}
                          className="h-1.5 flex-1 cursor-pointer accent-terracotta"
                        />
                        <span className="w-8 text-right text-[11px] font-bold tabular-nums text-espresso">
                          {Math.round(mixer.binauralVolume * 100)}%
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Micro-Interaction SFX Section */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Bell className="h-4 w-4 text-sage-dark" />
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {isVi ? 'Hiệu ứng Đồng hành (SFX)' : 'Cozy Companion SFX'}
                        </h3>
                      </div>
                      <span className="text-[11px] font-bold tabular-nums text-mocha">
                        {Math.round(mixer.sfxVolume * 100)}%
                      </span>
                    </div>

                    <div className="mt-2.5 space-y-2">
                      <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3 py-2">
                        <div>
                          <div className="text-xs font-bold text-espresso">
                            {t.sfxKnitting}
                          </div>
                          <div className="text-[11px] text-mocha">
                            {isVi
                              ? 'Tiếng kim đan tre êm nhẹ khi đang tập trung'
                              : 'Soft humanized bamboo clicks while focusing'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void soundEngine.unlock();
                              soundEngine.playKnittingClick(true);
                            }}
                            className="rounded-lg border border-oak px-2 py-1 text-[10px] font-bold text-mocha hover:bg-oak/40 hover:text-espresso"
                          >
                            {isVi ? 'Thử' : 'Test'}
                          </button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={mixer.knittingSfxEnabled}
                            onClick={() =>
                              updateMixer({
                                knittingSfxEnabled: !mixer.knittingSfxEnabled,
                              })
                            }
                            className={`relative h-5 w-9 rounded-full transition-colors ${
                              mixer.knittingSfxEnabled
                                ? 'bg-sage-dark'
                                : 'bg-oak-dark/60'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                                mixer.knittingSfxEnabled ? 'translate-x-4' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3 py-2">
                        <div>
                          <div className="text-xs font-bold text-espresso">
                            {t.sfxChime}
                          </div>
                          <div className="text-[11px] text-mocha">
                            {isVi
                              ? 'Âm đàn Kalimba ấm áp khi kết thúc phiên'
                              : 'Warm pentatonic pluck when a session ends'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              void soundEngine.unlock();
                              soundEngine.playKalimbaChime(true);
                            }}
                            className="rounded-lg border border-oak px-2 py-1 text-[10px] font-bold text-mocha hover:bg-oak/40 hover:text-espresso"
                          >
                            {isVi ? 'Thử' : 'Test'}
                          </button>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={mixer.chimeSfxEnabled}
                            onClick={() =>
                              updateMixer({
                                chimeSfxEnabled: !mixer.chimeSfxEnabled,
                              })
                            }
                            className={`relative h-5 w-9 rounded-full transition-colors ${
                              mixer.chimeSfxEnabled
                                ? 'bg-sage-dark'
                                : 'bg-oak-dark/60'
                            }`}
                          >
                            <span
                              className={`absolute top-0.5 left-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                                mixer.chimeSfxEnabled ? 'translate-x-4' : ''
                              }`}
                            />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 pt-1">
                        <span className="text-[11px] font-semibold text-mocha">
                          {isVi ? 'Mức SFX' : 'SFX Level'}
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={mixer.sfxVolume}
                          onChange={(e) =>
                            updateMixer({ sfxVolume: Number(e.target.value) })
                          }
                          aria-label={isVi ? 'Âm lượng SFX' : 'SFX Volume'}
                          className="h-1.5 flex-1 cursor-pointer accent-sage-dark"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: 2-TIER 100% OFFLINE MUSIC PLAYER */}
              {tab === 'music' && (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        {
                          id: 'GENERATIVE_LOFI',
                          title: t.offlineLofi,
                          sub: isVi
                            ? 'Mặc định • Synth 100% Offline'
                            : 'Default • 100% Offline Synth',
                          icon: Disc3,
                        },
                        {
                          id: 'LOCAL_FOLDER',
                          title: t.localFolder,
                          sub: isVi
                            ? `${localTracks.length} bài • Phát trực tiếp`
                            : `${localTracks.length} track${localTracks.length === 1 ? '' : 's'} • Byte-Range`,
                          icon: FolderOpen,
                        },
                      ] as const
                    ).map((tier) => {
                      const Icon = tier.icon;
                      const selected =
                        mixer.musicSource === tier.id ||
                        (tier.id === 'GENERATIVE_LOFI' &&
                          mixer.musicSource === 'NONE');
                      return (
                        <button
                          key={tier.id}
                          type="button"
                          onClick={() => selectMusicTier(tier.id)}
                          className={`flex flex-col items-start rounded-2xl border p-3 text-left transition-all ${
                            selected
                              ? 'border-terracotta bg-terracotta/12 text-espresso shadow-2xs'
                              : 'border-oak bg-cream-soft/70 text-mocha hover:bg-oak/35 hover:text-espresso'
                          }`}
                        >
                          <Icon
                            className={`h-4.5 w-4.5 ${
                              selected ? 'text-terracotta' : 'text-mocha'
                            }`}
                          />
                          <span className="mt-1.5 font-display text-xs font-bold leading-tight">
                            {tier.title}
                          </span>
                          <span className="mt-0.5 text-[10px] opacity-85">
                            {tier.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Shared Music Volume + Play/Pause Bar */}
                  <div className="flex items-center gap-2.5 rounded-2xl border border-oak bg-cream-soft px-3 py-2.5">
                    <button
                      type="button"
                      onClick={toggleMusicPlay}
                      disabled={
                        mixer.musicSource === 'LOCAL_FOLDER' &&
                        localTracks.length === 0
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-terracotta text-white shadow-xs transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-45"
                      title={
                        mixer.musicPlaying
                          ? isVi
                            ? 'Tạm dừng nhạc'
                            : 'Pause Music'
                          : isVi
                            ? 'Phát nhạc'
                            : 'Play Music'
                      }
                    >
                      {mixer.musicPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4" />
                      )}
                    </button>
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-espresso">
                          {isVi ? 'Âm lượng nhạc' : 'Music Level'}
                        </span>
                        <span className="font-bold tabular-nums text-mocha">
                          {Math.round(mixer.musicVolume * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={mixer.musicVolume}
                        onChange={(e) => {
                          void soundEngine.unlock();
                          updateMixer({ musicVolume: Number(e.target.value) });
                        }}
                        aria-label={isVi ? 'Âm lượng nhạc' : 'Music Volume'}
                        className="mt-1 h-1.5 w-full cursor-pointer accent-terracotta"
                      />
                    </div>
                  </div>

                  {/* TIER 1: OFFLINE GENERATIVE LO-FI SYNTH */}
                  {mixer.musicSource !== 'LOCAL_FOLDER' && (
                    <div className="space-y-3 rounded-2xl border border-oak bg-cream-soft p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-sage/25 px-2 py-0.5 text-[10px] font-bold text-sage-dark">
                            {isVi
                              ? 'Mặc định • 100% Offline'
                              : 'Default • 100% Offline Synth'}
                          </span>
                          <h3 className="mt-1.5 font-display text-sm font-bold text-espresso">
                            {t.offlineLofi} • {bpmDraft} {t.bpm}
                          </h3>
                          <p className="mt-1 text-xs leading-relaxed text-mocha">
                            {isVi
                              ? 'Đàn điện Rhodes ấm áp hòa âm 7th & 9th cùng tiếng băng đĩa than dịu nhẹ — chạy mượt mà không cần internet.'
                              : 'Procedural warm electric piano 7th & 9th chords with gentle tape echo, soft sub-bass, and subtle vinyl crackle — zero internet required.'}
                          </p>
                        </div>
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-oak bg-cream ${
                            mixer.musicPlaying && !mixer.muted
                              ? 'animate-spin'
                              : ''
                          }`}
                          style={{ animationDuration: '6s' }}
                        >
                          <Disc3 className="h-6 w-6 text-terracotta" />
                        </div>
                      </div>

                      {/* Live BPM Slider (60-90 BPM) */}
                      <div className="rounded-xl border border-oak/75 bg-cream px-3 py-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1.5 font-bold text-espresso">
                            <Gauge className="h-3.5 w-3.5 text-terracotta" />
                            {isVi ? 'Nhịp điệu (BPM)' : 'Tempo (BPM)'}
                          </span>
                          <span className="rounded-full bg-honey/45 px-2 py-0.5 text-[11px] font-bold tabular-nums text-espresso">
                            {bpmDraft} {t.bpm}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={60}
                          max={90}
                          step={1}
                          value={bpmDraft}
                          onChange={(e) =>
                            handleLofiBpmChange(Number(e.target.value))
                          }
                          aria-label="Lo-fi BPM"
                          className="mt-2 h-1.5 w-full cursor-pointer accent-terracotta"
                        />
                        <div className="mt-1 flex justify-between text-[10px] text-mocha">
                          <span>{isVi ? '60 Chậm rãi' : '60 Slow'}</span>
                          <span>{isVi ? '70 Êm dịu' : '70 Cozy'}</span>
                          <span>{isVi ? '90 Nhịp nhàng' : '90 Upbeat'}</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-oak/70 bg-cream px-3 py-2 text-xs">
                        <span className="font-semibold text-mocha">
                          {isVi ? 'Trạng thái: ' : 'Status: '}
                          <strong className="text-espresso">
                            {mixer.muted
                              ? t.mute
                              : mixer.musicPlaying
                                ? isVi
                                  ? 'Đang chơi hợp âm Rhodes ấm áp…'
                                  : 'Playing cozy Rhodes chords…'
                                : isVi
                                  ? 'Tạm dừng — nhấn Phát ở trên'
                                  : 'Paused — press Play above'}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={toggleMusicPlay}
                          className="rounded-lg bg-espresso px-2.5 py-1 text-[11px] font-bold text-cream hover:bg-espresso/90"
                        >
                          {mixer.musicPlaying
                            ? isVi
                              ? 'Tạm dừng'
                              : 'Pause'
                            : isVi
                              ? 'Phát Lo-fi'
                              : 'Play Lo-fi'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* TIER 2: LOCAL MUSIC FOLDER STREAMER */}
                  {mixer.musicSource === 'LOCAL_FOLDER' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 rounded-2xl border border-oak bg-cream-soft p-3">
                        <div className="min-w-0 flex-1">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-mocha">
                            {isVi
                              ? 'Thư mục nhạc máy (Phát Byte-Range nhẹ RAM)'
                              : 'Local Music Folder (Byte-Range Streaming)'}
                          </div>
                          <div
                            className="truncate text-xs font-semibold text-espresso"
                            title={musicFolderPath}
                          >
                            {shortenFolderPath(
                              musicFolderPath,
                              isVi ? 'Thư mục nhạc mặc định' : 'Default Music Folder'
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void refreshLocalTracks()}
                            title={t.rescan}
                            className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha hover:bg-oak/40 hover:text-espresso"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void selectLocalMusicFolder()}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-espresso px-3 py-1.5 text-xs font-bold text-cream hover:bg-espresso/90"
                          >
                            <FolderOpen className="h-3.5 w-3.5" />
                            {t.pickFolder}
                          </button>
                        </div>
                      </div>

                      {localPlayback.notice && (
                        <div className="flex items-start gap-2 rounded-2xl border border-terracotta/40 bg-terracotta/10 px-3 py-2.5 text-xs text-espresso">
                          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-terracotta" />
                          <p className="flex-1 leading-snug">
                            {localPlayback.notice}
                          </p>
                          <button
                            type="button"
                            onClick={() => soundEngine.clearLocalNotice()}
                            className="text-mocha hover:text-espresso"
                            title={t.dismiss}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}

                      {localTracks.length > 0 ? (
                        <div className="rounded-2xl border border-oak bg-cream-soft p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <div className="truncate font-display text-xs font-bold text-espresso">
                                {localPlayback.activeTrack?.title ??
                                  localTracks[0]?.title}
                              </div>
                              <div className="mt-0.5 flex items-center gap-2 text-[10px] text-mocha">
                                <span>
                                  {localPlayback.isCrossfading
                                    ? isVi
                                      ? 'Đang chuyển bài (2s)…'
                                      : 'Crossfading (2s)…'
                                    : localPlayback.isBuffering
                                      ? isVi
                                        ? 'Đang nạp luồng…'
                                        : 'Streaming…'
                                      : t.crossfade2s}
                                </span>
                                {localPlayback.activeTrack && (
                                  <span>
                                    •{' '}
                                    {formatSizeMb(
                                      localPlayback.activeTrack.sizeBytes
                                    )}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  updateMixer({
                                    localShuffle: !mixer.localShuffle,
                                  })
                                }
                                title={t.shuffle}
                                className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                                  mixer.localShuffle
                                    ? 'border-terracotta bg-terracotta/15 text-terracotta'
                                    : 'border-oak bg-cream text-mocha hover:text-espresso'
                                }`}
                              >
                                <Shuffle className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => soundEngine.prevLocalTrack()}
                                title={isVi ? 'Bài trước' : 'Previous track'}
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-oak bg-cream text-espresso hover:bg-oak/40"
                              >
                                <SkipBack className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => soundEngine.nextLocalTrack()}
                                title={
                                  isVi
                                    ? 'Bài tiếp (chuyển mượt 2s)'
                                    : 'Next track (2s crossfade)'
                                }
                                className="flex h-7 w-7 items-center justify-center rounded-lg border border-oak bg-cream text-espresso hover:bg-oak/40"
                              >
                                <SkipForward className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center gap-2">
                            <span className="w-11 text-[10px] font-bold tabular-nums text-mocha">
                              {formatClock(localPlayback.currentTime)}
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={
                                localPlayback.duration > 0
                                  ? localPlayback.duration
                                  : 100
                              }
                              step={1}
                              value={Math.min(
                                localPlayback.currentTime,
                                localPlayback.duration || 100
                              )}
                              disabled={localPlayback.duration <= 0}
                              onChange={(e) =>
                                soundEngine.seekLocalTrack(
                                  Number(e.target.value)
                                )
                              }
                              aria-label={isVi ? 'Tua bài nhạc' : 'Seek local track'}
                              className="h-1.5 flex-1 cursor-pointer accent-terracotta disabled:opacity-40"
                            />
                            <span className="w-11 text-right text-[10px] font-bold tabular-nums text-mocha">
                              {formatClock(localPlayback.duration)}
                            </span>
                          </div>

                          <div className="mt-3 max-h-48 space-y-1 overflow-y-auto pr-1">
                            {localTracks.map((track, idx) => {
                              const isCurrent =
                                idx === localPlayback.activeTrackIndex;
                              const isFailed = failedTrackSet.has(track.id);
                              return (
                                <button
                                  key={track.id}
                                  type="button"
                                  onClick={() => {
                                    void soundEngine.unlock();
                                    soundEngine.playLocalTrack(idx);
                                  }}
                                  className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition-colors ${
                                    isCurrent
                                      ? 'border-terracotta/50 bg-terracotta/12 font-bold text-espresso'
                                      : isFailed
                                        ? 'border-oak/50 bg-cream/40 text-mocha/60'
                                        : 'border-transparent bg-cream/75 text-espresso hover:border-oak hover:bg-cream'
                                  }`}
                                >
                                  <span className="min-w-0 flex-1 truncate">
                                    {isCurrent && localPlayback.isPlaying
                                      ? '▶ '
                                      : ''}
                                    {track.title}
                                  </span>
                                  <span className="shrink-0 rounded-md bg-oak/45 px-1.5 py-0.5 text-[10px] font-semibold text-mocha">
                                    {isFailed
                                      ? isVi
                                        ? 'bỏ qua'
                                        : 'skipped'
                                      : `${track.extension.replace('.', '')} • ${formatSizeMb(track.sizeBytes)}`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <div className="rounded-2xl border border-dashed border-oak-dark bg-cream-soft/60 p-5 text-center">
                          <p className="font-display text-xs font-bold text-espresso">
                            {isVi
                              ? 'Không tìm thấy file nhạc trong thư mục này'
                              : 'No local audio files found in this folder'}
                          </p>
                          <p className="mt-1 text-[11px] text-mocha">
                            {isVi ? (
                              <>
                                Nhấn <strong>{t.pickFolder}</strong> để chọn thư
                                mục chứa file <code>.mp3</code>,{' '}
                                <code>.ogg</code>, <code>.wav</code> hoặc{' '}
                                <code>.m4a</code>.
                              </>
                            ) : (
                              <>
                                Click <strong>{t.pickFolder}</strong> to select
                                any folder containing <code>.mp3</code>,{' '}
                                <code>.ogg</code>, <code>.wav</code>, or{' '}
                                <code>.m4a</code> mixes.
                              </>
                            )}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
