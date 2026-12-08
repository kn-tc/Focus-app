import {
  DEFAULT_SOUND_MIXER_STATE,
  type AmbientLayer,
  type BinauralMode,
  type LocalAudioTrack,
  type MusicSourceType,
  type NoiseColor,
  type SoundMixerState,
} from './types';

// ============================================================================
// Cozy Focus — Procedural Web Audio Engine & 3-Tier Music Core
// ============================================================================

export interface LocalPlaybackState {
  isPlaying: boolean;
  isBuffering: boolean;
  isCrossfading: boolean;
  currentTime: number;
  duration: number;
  activeTrackIndex: number;
  activeTrack: LocalAudioTrack | null;
  trackCount: number;
  shuffle: boolean;
  notice: string | null;
  failedTrackIds: string[];
}

interface NoiseNodeChain {
  source: AudioBufferSourceNode;
  gain: GainNode;
  nodes: AudioNode[];
}

interface AmbientNodeChain {
  gain: GainNode;
  nodes: AudioNode[];
  sources: AudioScheduledSourceNode[];
  timers: number[];
  active: boolean;
}

interface LocalDeck {
  id: 'A' | 'B';
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode | null;
  gain: GainNode | null;
  trackIndex: number;
  trackId: string | null;
  crossfadeTriggered: boolean;
}

const NOISE_COLORS: NoiseColor[] = [
  'white',
  'pink',
  'brown',
  'green',
  'black',
  'grey',
  'blue',
  'violet',
];

const AMBIENT_LAYERS: AmbientLayer[] = [
  'rain',
  'fireplace',
  'ocean',
  'cafe',
  'train',
];

// Ear-safe gain ceilings per noise color so high-frequency colors never sound harsh
const NOISE_GAIN_CEILING: Record<NoiseColor, number> = {
  white: 0.22,
  pink: 0.32,
  brown: 0.45,
  green: 0.42,
  black: 0.62,
  grey: 0.28,
  blue: 0.13,
  violet: 0.08,
};

const AMBIENT_GAIN_CEILING: Record<AmbientLayer, number> = {
  rain: 0.48,
  fireplace: 0.5,
  ocean: 0.46,
  cafe: 0.44,
  train: 0.46,
};

// Cozy 70 BPM Rhodes chord progressions (MIDI notes)
const LOFI_PROGRESSIONS: number[][][] = [
  // Progression 1: Fmaj9 -> Dm9 -> Bbmaj7 -> C13sus4
  [
    [53, 57, 60, 64, 67],
    [50, 53, 57, 60, 64],
    [46, 50, 53, 57, 60],
    [48, 53, 57, 58, 62],
  ],
  // Progression 2: Cmaj9 -> Am9 -> Fmaj7 -> G13
  [
    [48, 52, 55, 59, 62],
    [45, 48, 52, 55, 59],
    [53, 57, 60, 64, 67],
    [43, 47, 53, 57, 60],
  ],
  // Progression 3: Dm9 -> G13 -> Cmaj9 -> A7alt-ish cozy
  [
    [50, 53, 57, 60, 64],
    [43, 47, 53, 57, 62],
    [48, 52, 55, 59, 64],
    [45, 52, 55, 57, 61],
  ],
];

const LOFI_MELODY_SCALE = [69, 72, 74, 76, 79, 81]; // A4, C5, D5, E5, G5, A5 pentatonic
const KALIMBA_NOTES_HZ = [587.33, 739.99, 880.0, 987.77, 1174.66]; // D5, F#5, A5, B5, D6
const CROSSFADE_SECONDS = 2.0;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function perceptualCurve(value: number): number {
  const clamped = clamp01(value);
  return Math.pow(clamped, 1.55);
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function cloneMixerState(state: SoundMixerState): SoundMixerState {
  return {
    ...state,
    noise: { ...state.noise },
    ambient: { ...state.ambient },
  };
}

function rampGain(
  param: AudioParam,
  target: number,
  ctx: AudioContext,
  timeConstant = 0.028
): void {
  const now = ctx.currentTime;
  const safe = Math.max(0, Math.min(2, Number.isFinite(target) ? target : 0));
  try {
    param.cancelScheduledValues(now);
    param.setTargetAtTime(safe, now, timeConstant);
  } catch {
    param.value = safe;
  }
}

/**
 * Generates a click-free looping AudioBuffer by crossfading an extra overlap tail
 * back into the beginning of the buffer.
 */
function createSeamlessBuffer(
  ctx: AudioContext,
  durationSec: number,
  fillSample: (index: number) => number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * durationSec);
  const fadeLen = Math.min(Math.floor(sampleRate * 0.12), Math.floor(length / 4));
  const total = length + fadeLen;
  const raw = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    raw[i] = fillSample(i);
  }

  const buffer = ctx.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    if (i < fadeLen) {
      const t = i / fadeLen;
      const headWeight = Math.sin(t * Math.PI * 0.5);
      const tailWeight = Math.cos(t * Math.PI * 0.5);
      out[i] = raw[i] * headWeight + raw[length + i] * tailWeight;
    } else {
      out[i] = raw[i];
    }
  }

  return buffer;
}

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private limiter: DynamicsCompressorNode | null = null;
  private noiseBus: GainNode | null = null;
  private ambientBus: GainNode | null = null;
  private binauralBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;

  private sharedWhiteBuffer: AudioBuffer | null = null;
  private sharedPinkBuffer: AudioBuffer | null = null;
  private sharedBrownBuffer: AudioBuffer | null = null;
  private sharedBlueBuffer: AudioBuffer | null = null;
  private sharedVioletBuffer: AudioBuffer | null = null;

  private noiseChains = new Map<NoiseColor, NoiseNodeChain>();
  private ambientChains = new Map<AmbientLayer, AmbientNodeChain>();

  // Binaural nodes
  private binauralLeftOsc: OscillatorNode | null = null;
  private binauralRightOsc: OscillatorNode | null = null;
  private binauralMerger: ChannelMergerNode | null = null;
  private binauralStopTimer: number | null = null;

  // Knitting SFX loop
  private knittingLoopWanted = false;
  private knittingTimer: number | null = null;

  // Tier 1: Generative Lo-fi Synth
  private genLofiGain: GainNode | null = null;
  private genLofiFilter: BiquadFilterNode | null = null;
  private genLofiTremoloLfo: OscillatorNode | null = null;
  private genLofiVinylSource: AudioBufferSourceNode | null = null;
  private genLofiNodes: AudioNode[] = [];
  private genLofiTimer: number | null = null;
  private genLofiCrackleTimer: number | null = null;
  private genLofiStep = 0;
  private genLofiProgIndex = 0;
  private genLofiRunning = false;
  private lofiBpm = 70;
  private gestureUnlockBound = false;

  // Tier 2: Dual HTML5 <audio> streaming decks for huge local mixes
  private localTracks: LocalAudioTrack[] = [];
  private failedTrackIds = new Set<string>();
  private shuffleHistory: number[] = [];
  private decks: [LocalDeck, LocalDeck] | null = null;
  private activeDeckIdx: 0 | 1 = 0;
  private isCrossfading = false;
  private isBuffering = false;
  private crossfadeCleanupTimer: number | null = null;
  private localNotice: string | null = null;

  // State & listeners
  private state: SoundMixerState = cloneMixerState(DEFAULT_SOUND_MIXER_STATE);
  private stateListeners = new Set<(state: SoundMixerState) => void>();
  private playbackListeners = new Set<(state: LocalPlaybackState) => void>();

  constructor() {
    this.bindGestureAutoUnlock();
  }

  private bindGestureAutoUnlock(): void {
    if (typeof window === 'undefined' || this.gestureUnlockBound) return;
    this.gestureUnlockBound = true;

    const handleGesture = () => {
      void this.unlock().then(() => {
        if (this.ctx && this.ctx.state === 'running') {
          window.removeEventListener('pointerdown', handleGesture);
          window.removeEventListener('keydown', handleGesture);
        }
      });
    };

    window.addEventListener('pointerdown', handleGesture, { passive: true });
    window.addEventListener('keydown', handleGesture, { passive: true });
  }

  // --------------------------------------------------------------------------
  // Context & Lifecycle
  // --------------------------------------------------------------------------

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;

    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      const masterGain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -3;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.003;
      limiter.release.value = 0.15;

      masterGain.gain.value = this.state.muted ? 0 : this.state.masterVolume;
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.masterGain = masterGain;
      this.limiter = limiter;

      this.noiseBus = ctx.createGain();
      this.noiseBus.gain.value = 1;
      this.noiseBus.connect(masterGain);

      this.ambientBus = ctx.createGain();
      this.ambientBus.gain.value = 1;
      this.ambientBus.connect(masterGain);

      this.binauralBus = ctx.createGain();
      this.binauralBus.gain.value = 0;
      this.binauralBus.connect(masterGain);

      this.sfxBus = ctx.createGain();
      this.sfxBus.gain.value = perceptualCurve(this.state.sfxVolume);
      this.sfxBus.connect(masterGain);

      this.musicBus = ctx.createGain();
      this.musicBus.gain.value = perceptualCurve(this.state.musicVolume);
      this.musicBus.connect(masterGain);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // Browser autoplay policy until first user gesture
      });
    }

    return this.ctx;
  }

  public async unlock(): Promise<void> {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // Ignore if not yet inside a gesture
      }
    }
    if (ctx.state === 'running') {
      this.syncAllAudioNodes(ctx, this.state, this.state);
    }
  }

  // --------------------------------------------------------------------------
  // State Subscription & Bulk Sync
  // --------------------------------------------------------------------------

  public getMixerState(): SoundMixerState {
    return cloneMixerState(this.state);
  }

  public subscribe(listener: (state: SoundMixerState) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.getMixerState());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  private emitState(): void {
    const snapshot = this.getMixerState();
    for (const listener of this.stateListeners) {
      listener(snapshot);
    }
  }

  public getLocalPlaybackState(): LocalPlaybackState {
    const deck = this.decks ? this.decks[this.activeDeckIdx] : null;
    const trackIdx =
      this.localTracks.length > 0
        ? Math.max(0, Math.min(this.state.localTrackIndex, this.localTracks.length - 1))
        : -1;
    const activeTrack = trackIdx >= 0 ? this.localTracks[trackIdx] ?? null : null;

    const audio = deck?.audio ?? null;
    const rawDuration = audio && Number.isFinite(audio.duration) ? audio.duration : 0;
    const rawCurrent = audio && Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

    return {
      isPlaying:
        this.state.musicSource === 'LOCAL_FOLDER' &&
        this.state.musicPlaying &&
        Boolean(audio && !audio.paused),
      isBuffering: this.isBuffering,
      isCrossfading: this.isCrossfading,
      currentTime: rawCurrent,
      duration: rawDuration,
      activeTrackIndex: trackIdx,
      activeTrack,
      trackCount: this.localTracks.length,
      shuffle: this.state.localShuffle,
      notice: this.localNotice,
      failedTrackIds: Array.from(this.failedTrackIds),
    };
  }

  public subscribeLocalPlayback(
    listener: (state: LocalPlaybackState) => void
  ): () => void {
    this.playbackListeners.add(listener);
    listener(this.getLocalPlaybackState());
    return () => {
      this.playbackListeners.delete(listener);
    };
  }

  private emitLocalPlayback(): void {
    const snapshot = this.getLocalPlaybackState();
    for (const listener of this.playbackListeners) {
      listener(snapshot);
    }
  }

  public applyMixerState(partial: Partial<SoundMixerState>): void {
    const prev = this.state;
    const next: SoundMixerState = {
      ...prev,
      ...partial,
      masterVolume:
        partial.masterVolume !== undefined
          ? clamp01(partial.masterVolume)
          : prev.masterVolume,
      binauralVolume:
        partial.binauralVolume !== undefined
          ? clamp01(partial.binauralVolume)
          : prev.binauralVolume,
      sfxVolume:
        partial.sfxVolume !== undefined
          ? clamp01(partial.sfxVolume)
          : prev.sfxVolume,
      musicVolume:
        partial.musicVolume !== undefined
          ? clamp01(partial.musicVolume)
          : prev.musicVolume,
      noise: partial.noise
        ? {
            ...prev.noise,
            ...Object.fromEntries(
              Object.entries(partial.noise).map(([k, v]) => [k, clamp01(v)])
            ),
          }
        : { ...prev.noise },
      ambient: partial.ambient
        ? {
            ...prev.ambient,
            ...Object.fromEntries(
              Object.entries(partial.ambient).map(([k, v]) => [k, clamp01(v)])
            ),
          }
        : { ...prev.ambient },
    };

    this.state = next;

    const hasActiveSound =
      !next.muted &&
      (NOISE_COLORS.some((c) => next.noise[c] > 0) ||
        AMBIENT_LAYERS.some((a) => next.ambient[a] > 0) ||
        next.binauralMode !== 'off' ||
        (next.musicPlaying &&
          (next.musicSource === 'GENERATIVE_LOFI' ||
            next.musicSource === 'LOCAL_FOLDER')));

    // Only lazily initialize AudioContext when audio is actually needed or already created
    if (hasActiveSound || this.ctx) {
      const ctx = this.ensureContext();
      if (ctx) {
        this.syncAllAudioNodes(ctx, prev, next);
      }
    }

    this.emitState();
    this.emitLocalPlayback();
  }

  private syncAllAudioNodes(
    ctx: AudioContext,
    prev: SoundMixerState,
    next: SoundMixerState
  ): void {
    // Master & Buses
    if (this.masterGain) {
      rampGain(
        this.masterGain.gain,
        next.muted ? 0 : next.masterVolume,
        ctx,
        0.025
      );
    }
    if (this.sfxBus) {
      rampGain(this.sfxBus.gain, perceptualCurve(next.sfxVolume), ctx, 0.025);
    }
    if (this.musicBus) {
      rampGain(
        this.musicBus.gain,
        perceptualCurve(next.musicVolume),
        ctx,
        0.03
      );
    }

    // 8 Noise Colors
    for (const color of NOISE_COLORS) {
      this.applyNoiseGain(ctx, color, next.noise[color]);
    }

    // 5 Ambient Layers
    for (const layer of AMBIENT_LAYERS) {
      this.applyAmbientGain(ctx, layer, next.ambient[layer]);
    }

    // Binaural Beats
    this.syncBinaural(ctx, next.binauralMode, next.binauralVolume);

    // Knitting loop respects toggle
    if (!next.knittingSfxEnabled && this.knittingTimer !== null) {
      window.clearTimeout(this.knittingTimer);
      this.knittingTimer = null;
    } else if (
      next.knittingSfxEnabled &&
      this.knittingLoopWanted &&
      this.knittingTimer === null
    ) {
      this.scheduleNextKnittingClick();
    }

    // Tier 1 Generative Lo-fi
    const shouldRunGenLofi =
      next.musicSource === 'GENERATIVE_LOFI' && next.musicPlaying;
    if (shouldRunGenLofi) {
      this.startGenerativeLofi(ctx);
    } else if (this.genLofiRunning) {
      this.stopGenerativeLofi(ctx);
    }

    // Tier 2 Local Music Folder
    const shouldPlayLocal =
      next.musicSource === 'LOCAL_FOLDER' && next.musicPlaying;
    const trackChanged = prev.localTrackIndex !== next.localTrackIndex;
    const sourceChangedToLocal =
      prev.musicSource !== 'LOCAL_FOLDER' && next.musicSource === 'LOCAL_FOLDER';

    if (shouldPlayLocal) {
      if (this.localTracks.length > 0) {
        if (sourceChangedToLocal || trackChanged || !this.isActiveDeckPlaying()) {
          this.playLocalTrackInternal(next.localTrackIndex, !sourceChangedToLocal && trackChanged);
        }
      }
    } else if (this.decks) {
      this.pauseLocalDecks(ctx);
    }
  }

  // --------------------------------------------------------------------------
  // Granular Setters
  // --------------------------------------------------------------------------

  public setMasterVolume(volume: number): void {
    this.applyMixerState({ masterVolume: clamp01(volume) });
  }

  public setMuted(muted: boolean): void {
    this.applyMixerState({ muted });
  }

  public toggleMute(): boolean {
    const nextMuted = !this.state.muted;
    this.applyMixerState({ muted: nextMuted });
    return nextMuted;
  }

  public setNoiseLevel(color: NoiseColor, level: number): void {
    this.applyMixerState({
      noise: { ...this.state.noise, [color]: clamp01(level) },
    });
  }

  public setAmbientLevel(layer: AmbientLayer, level: number): void {
    this.applyMixerState({
      ambient: { ...this.state.ambient, [layer]: clamp01(level) },
    });
  }

  public setBinauralMode(mode: BinauralMode): void {
    this.applyMixerState({ binauralMode: mode });
  }

  public setBinauralVolume(volume: number): void {
    this.applyMixerState({ binauralVolume: clamp01(volume) });
  }

  public setKnittingSfxEnabled(enabled: boolean): void {
    this.applyMixerState({ knittingSfxEnabled: enabled });
  }

  public setChimeSfxEnabled(enabled: boolean): void {
    this.applyMixerState({ chimeSfxEnabled: enabled });
  }

  public setSfxVolume(volume: number): void {
    this.applyMixerState({ sfxVolume: clamp01(volume) });
  }

  public setMusicSource(source: MusicSourceType): void {
    this.applyMixerState({ musicSource: source });
  }

  public setLofiBpm(bpm: number): void {
    const clamped = Math.max(60, Math.min(90, Math.round(Number.isFinite(bpm) ? bpm : 70)));
    this.lofiBpm = clamped;
  }

  public getLofiBpm(): number {
    return this.lofiBpm;
  }

  public isLofiPlaying(): boolean {
    return (
      this.state.musicSource === 'GENERATIVE_LOFI' &&
      this.state.musicPlaying &&
      this.genLofiRunning
    );
  }

  public startLofi(): void {
    void this.unlock();
    this.applyMixerState({
      musicSource: 'GENERATIVE_LOFI',
      musicPlaying: true,
      muted: false,
    });
  }

  public stopLofi(): void {
    if (this.state.musicSource === 'GENERATIVE_LOFI') {
      this.applyMixerState({ musicPlaying: false });
    }
  }

  public toggleLofi(): boolean {
    const nextPlaying = !(
      this.state.musicSource === 'GENERATIVE_LOFI' && this.state.musicPlaying
    );
    void this.unlock();
    this.applyMixerState({
      musicSource: 'GENERATIVE_LOFI',
      musicPlaying: nextPlaying,
      muted: nextPlaying ? false : this.state.muted,
    });
    return nextPlaying;
  }

  public setMusicVolume(volume: number): void {
    this.applyMixerState({ musicVolume: clamp01(volume) });
  }

  public setMusicPlaying(playing: boolean): void {
    this.applyMixerState({ musicPlaying: playing });
  }

  public setLocalShuffle(shuffle: boolean): void {
    this.applyMixerState({ localShuffle: shuffle });
  }

  public clearLocalNotice(): void {
    this.localNotice = null;
    this.emitLocalPlayback();
  }

  public resetAll(): void {
    this.applyMixerState({
      noise: { ...DEFAULT_SOUND_MIXER_STATE.noise },
      ambient: { ...DEFAULT_SOUND_MIXER_STATE.ambient },
      binauralMode: 'off',
      musicPlaying: false,
    });
  }

  // --------------------------------------------------------------------------
  // Shared Procedural Noise Buffers (Seamless 4s Loops)
  // --------------------------------------------------------------------------

  private getWhiteBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.sharedWhiteBuffer) {
      this.sharedWhiteBuffer = createSeamlessBuffer(
        ctx,
        4.0,
        () => Math.random() * 2 - 1
      );
    }
    return this.sharedWhiteBuffer;
  }

  private getPinkBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.sharedPinkBuffer) {
      // Paul Kellet's 7-stage -3 dB/octave pink noise approximation
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      let b3 = 0;
      let b4 = 0;
      let b5 = 0;
      let b6 = 0;

      const step = () => {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.969 * b2 + white * 0.153852;
        b3 = 0.8665 * b3 + white * 0.3104856;
        b4 = 0.55 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.016898;
        const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
        b6 = white * 0.115926;
        return Math.max(-1, Math.min(1, pink));
      };

      // Warm up IIR states
      for (let i = 0; i < 1024; i++) step();
      this.sharedPinkBuffer = createSeamlessBuffer(ctx, 4.0, () => step());
    }
    return this.sharedPinkBuffer;
  }

  private getBrownBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.sharedBrownBuffer) {
      // Leaky integrator (-6 dB/octave)
      let lastOut = 0;
      const step = () => {
        const white = Math.random() * 2 - 1;
        lastOut = (lastOut + 0.02 * white) / 1.02;
        return Math.max(-1, Math.min(1, lastOut * 3.2));
      };
      for (let i = 0; i < 1024; i++) step();
      this.sharedBrownBuffer = createSeamlessBuffer(ctx, 4.0, () => step());
    }
    return this.sharedBrownBuffer;
  }

  private getBlueBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.sharedBlueBuffer) {
      // +3 dB/octave gentle differentiated spectrum
      let prev = 0;
      this.sharedBlueBuffer = createSeamlessBuffer(ctx, 4.0, () => {
        const w = Math.random() * 2 - 1;
        const diff = (w - prev * 0.65) * 0.55;
        prev = w;
        return Math.max(-1, Math.min(1, diff));
      });
    }
    return this.sharedBlueBuffer;
  }

  private getVioletBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.sharedVioletBuffer) {
      // +6 dB/octave second-order differentiated shimmer
      let p1 = 0;
      let p2 = 0;
      this.sharedVioletBuffer = createSeamlessBuffer(ctx, 4.0, () => {
        const w = Math.random() * 2 - 1;
        const d1 = w - p1;
        const d2 = d1 - p2;
        p1 = w;
        p2 = d1;
        return Math.max(-1, Math.min(1, d2 * 0.28));
      });
    }
    return this.sharedVioletBuffer;
  }

  // --------------------------------------------------------------------------
  // 8-Color Procedural Noise Spectrum
  // --------------------------------------------------------------------------

  private ensureNoiseChain(ctx: AudioContext, color: NoiseColor): NoiseNodeChain {
    const existing = this.noiseChains.get(color);
    if (existing) return existing;

    const source = ctx.createBufferSource();
    source.loop = true;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    const nodes: AudioNode[] = [];

    let tail: AudioNode = source;

    switch (color) {
      case 'white': {
        source.buffer = this.getWhiteBuffer(ctx);
        const safetyLp = ctx.createBiquadFilter();
        safetyLp.type = 'lowpass';
        safetyLp.frequency.value = 15000;
        tail.connect(safetyLp);
        tail = safetyLp;
        nodes.push(safetyLp);
        break;
      }

      case 'pink': {
        source.buffer = this.getPinkBuffer(ctx);
        break;
      }

      case 'brown': {
        source.buffer = this.getBrownBuffer(ctx);
        const warmLp = ctx.createBiquadFilter();
        warmLp.type = 'lowpass';
        warmLp.frequency.value = 900;
        tail.connect(warmLp);
        tail = warmLp;
        nodes.push(warmLp);
        break;
      }

      case 'green': {
        // Bandpass ~500 Hz Q~0.85 over pink noise -> calm forest wind
        source.buffer = this.getPinkBuffer(ctx);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 500;
        bp.Q.value = 0.85;
        const smoothLp = ctx.createBiquadFilter();
        smoothLp.type = 'lowpass';
        smoothLp.frequency.value = 1900;
        tail.connect(bp);
        bp.connect(smoothLp);
        tail = smoothLp;
        nodes.push(bp, smoothLp);
        break;
      }

      case 'black': {
        // Ultra-lowpass <120 Hz deep dark sub-rumble, near-silent high floor
        source.buffer = this.getBrownBuffer(ctx);
        const lp1 = ctx.createBiquadFilter();
        lp1.type = 'lowpass';
        lp1.frequency.value = 115;
        lp1.Q.value = 0.7;
        const lp2 = ctx.createBiquadFilter();
        lp2.type = 'lowpass';
        lp2.frequency.value = 95;
        lp2.Q.value = 0.5;
        tail.connect(lp1);
        lp1.connect(lp2);
        tail = lp2;
        nodes.push(lp1, lp2);
        break;
      }

      case 'grey': {
        // Psychoacoustic inverse A-weighting equal-loudness EQ cascade over white noise
        source.buffer = this.getWhiteBuffer(ctx);
        const lowBoost = ctx.createBiquadFilter();
        lowBoost.type = 'lowshelf';
        lowBoost.frequency.value = 140;
        lowBoost.gain.value = 8.5;

        const midScoop = ctx.createBiquadFilter();
        midScoop.type = 'peaking';
        midScoop.frequency.value = 2800;
        midScoop.Q.value = 0.85;
        midScoop.gain.value = -7.5;

        const highAir = ctx.createBiquadFilter();
        highAir.type = 'highshelf';
        highAir.frequency.value = 8800;
        highAir.gain.value = 4.0;

        const capLp = ctx.createBiquadFilter();
        capLp.type = 'lowpass';
        capLp.frequency.value = 15500;

        tail.connect(lowBoost);
        lowBoost.connect(midScoop);
        midScoop.connect(highAir);
        highAir.connect(capLp);
        tail = capLp;
        nodes.push(lowBoost, midScoop, highAir, capLp);
        break;
      }

      case 'blue': {
        // +3 dB/oct gentle crisp hiss with safe frequency ceiling
        source.buffer = this.getBlueBuffer(ctx);
        const highShelf = ctx.createBiquadFilter();
        highShelf.type = 'highshelf';
        highShelf.frequency.value = 1500;
        highShelf.gain.value = 3.5;

        const safetyLp = ctx.createBiquadFilter();
        safetyLp.type = 'lowpass';
        safetyLp.frequency.value = 13500;

        tail.connect(highShelf);
        highShelf.connect(safetyLp);
        tail = safetyLp;
        nodes.push(highShelf, safetyLp);
        break;
      }

      case 'violet': {
        // +6 dB/oct high-frequency shimmer capped at gentle ear-safe ceiling
        source.buffer = this.getVioletBuffer(ctx);
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800;
        hp.Q.value = 0.6;

        const safetyLp = ctx.createBiquadFilter();
        safetyLp.type = 'lowpass';
        safetyLp.frequency.value = 14500;

        tail.connect(hp);
        hp.connect(safetyLp);
        tail = safetyLp;
        nodes.push(hp, safetyLp);
        break;
      }
    }

    tail.connect(gain);
    if (this.noiseBus) {
      gain.connect(this.noiseBus);
    }
    source.start();

    const chain: NoiseNodeChain = { source, gain, nodes };
    this.noiseChains.set(color, chain);
    return chain;
  }

  private applyNoiseGain(ctx: AudioContext, color: NoiseColor, level: number): void {
    const existing = this.noiseChains.get(color);
    if (level <= 0 && !existing) return;

    const chain = existing ?? this.ensureNoiseChain(ctx, color);
    const targetGain = perceptualCurve(level) * NOISE_GAIN_CEILING[color];
    rampGain(chain.gain.gain, targetGain, ctx, 0.028);
  }

  // --------------------------------------------------------------------------
  // 5 Cozy Environmental Foley Layers (100% Offline Procedural)
  // --------------------------------------------------------------------------

  private ensureAmbientChain(
    ctx: AudioContext,
    layer: AmbientLayer
  ): AmbientNodeChain {
    const existing = this.ambientChains.get(layer);
    if (existing) return existing;

    const gain = ctx.createGain();
    gain.gain.value = 0;
    if (this.ambientBus) {
      gain.connect(this.ambientBus);
    }

    const chain: AmbientNodeChain = {
      gain,
      nodes: [],
      sources: [],
      timers: [],
      active: false,
    };

    switch (layer) {
      case 'rain': {
        // Filtered pink rain bed + subtle randomized glass droplets
        const src = ctx.createBufferSource();
        src.buffer = this.getPinkBuffer(ctx);
        src.loop = true;

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1150;
        bp.Q.value = 0.45;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 3300;

        const bedGain = ctx.createGain();
        bedGain.gain.value = 0.65;

        src.connect(bp);
        bp.connect(lp);
        lp.connect(bedGain);
        bedGain.connect(gain);
        src.start();

        chain.sources.push(src);
        chain.nodes.push(bp, lp, bedGain);

        const scheduleDrop = () => {
          if (!chain.active || !this.ctx || this.state.muted) return;
          const delayMs = 150 + Math.random() * 380;
          const timerId = window.setTimeout(() => {
            if (!chain.active || !this.ctx) return;
            this.triggerRainDroplet(this.ctx, gain);
            scheduleDrop();
          }, delayMs);
          chain.timers = [timerId];
        };

        // Start loop trigger stored on chain activation below
        (chain as AmbientNodeChain & { startScheduler?: () => void }).startScheduler =
          scheduleDrop;
        break;
      }

      case 'fireplace': {
        // Warm brown rumble with subtle flame LFO + stochastic crackle pops
        const src = ctx.createBufferSource();
        src.buffer = this.getBrownBuffer(ctx);
        src.loop = true;

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 190;

        const flameVca = ctx.createGain();
        flameVca.gain.value = 0.78;

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.26;
        const lfoDepth = ctx.createGain();
        lfoDepth.gain.value = 0.16;

        lfo.connect(lfoDepth);
        lfoDepth.connect(flameVca.gain);

        src.connect(lp);
        lp.connect(flameVca);
        flameVca.connect(gain);
        src.start();
        lfo.start();

        chain.sources.push(src, lfo);
        chain.nodes.push(lp, flameVca, lfoDepth);

        const scheduleCrackle = () => {
          if (!chain.active || !this.ctx || this.state.muted) return;
          const delayMs = 85 + Math.random() * 390;
          const timerId = window.setTimeout(() => {
            if (!chain.active || !this.ctx) return;
            this.triggerFireplaceCrackle(this.ctx, gain);
            scheduleCrackle();
          }, delayMs);
          chain.timers = [timerId];
        };

        (chain as AmbientNodeChain & { startScheduler?: () => void }).startScheduler =
          scheduleCrackle;
        break;
      }

      case 'ocean': {
        // Pink + brown wave bed modulated by slow 0.08-0.12 Hz LFO swell (8-12s)
        const pinkSrc = ctx.createBufferSource();
        pinkSrc.buffer = this.getPinkBuffer(ctx);
        pinkSrc.loop = true;

        const brownSrc = ctx.createBufferSource();
        brownSrc.buffer = this.getBrownBuffer(ctx);
        brownSrc.loop = true;

        const pinkMix = ctx.createGain();
        pinkMix.gain.value = 0.55;
        const brownMix = ctx.createGain();
        brownMix.gain.value = 0.6;

        const waveFilter = ctx.createBiquadFilter();
        waveFilter.type = 'lowpass';
        waveFilter.frequency.value = 620;
        waveFilter.Q.value = 0.7;

        const waveVca = ctx.createGain();
        waveVca.gain.value = 0.55;

        // Primary ~10.2s wave swell LFO
        const lfo1 = ctx.createOscillator();
        lfo1.type = 'sine';
        lfo1.frequency.value = 0.098;

        const lfo1FreqDepth = ctx.createGain();
        lfo1FreqDepth.gain.value = 390;
        const lfo1AmpDepth = ctx.createGain();
        lfo1AmpDepth.gain.value = 0.32;

        // Secondary gentle irregular harmonic swell
        const lfo2 = ctx.createOscillator();
        lfo2.type = 'sine';
        lfo2.frequency.value = 0.061;
        const lfo2FreqDepth = ctx.createGain();
        lfo2FreqDepth.gain.value = 140;

        lfo1.connect(lfo1FreqDepth);
        lfo1FreqDepth.connect(waveFilter.frequency);
        lfo1.connect(lfo1AmpDepth);
        lfo1AmpDepth.connect(waveVca.gain);
        lfo2.connect(lfo2FreqDepth);
        lfo2FreqDepth.connect(waveFilter.frequency);

        pinkSrc.connect(pinkMix);
        brownSrc.connect(brownMix);
        pinkMix.connect(waveFilter);
        brownMix.connect(waveFilter);
        waveFilter.connect(waveVca);
        waveVca.connect(gain);

        pinkSrc.start();
        brownSrc.start();
        lfo1.start();
        lfo2.start();

        chain.sources.push(pinkSrc, brownSrc, lfo1, lfo2);
        chain.nodes.push(
          pinkMix,
          brownMix,
          waveFilter,
          waveVca,
          lfo1FreqDepth,
          lfo1AmpDepth,
          lfo2FreqDepth
        );
        break;
      }

      case 'cafe': {
        // Formant-bandpassed low-level room tone (zero intelligible speech)
        const src = ctx.createBufferSource();
        src.buffer = this.getPinkBuffer(ctx);
        src.loop = true;

        const roomLp = ctx.createBiquadFilter();
        roomLp.type = 'lowpass';
        roomLp.frequency.value = 2100;

        const formants = [
          { freq: 340, q: 2.2, lfoHz: 0.13, base: 0.34 },
          { freq: 760, q: 2.5, lfoHz: 0.19, base: 0.24 },
          { freq: 1420, q: 2.8, lfoHz: 0.27, base: 0.15 },
        ];

        for (const f of formants) {
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.value = f.freq;
          bp.Q.value = f.q;

          const fGain = ctx.createGain();
          fGain.gain.value = f.base;

          const lfo = ctx.createOscillator();
          lfo.type = 'sine';
          lfo.frequency.value = f.lfoHz;
          const depth = ctx.createGain();
          depth.gain.value = f.base * 0.38;

          lfo.connect(depth);
          depth.connect(fGain.gain);

          src.connect(bp);
          bp.connect(fGain);
          fGain.connect(roomLp);

          lfo.start();
          chain.sources.push(lfo);
          chain.nodes.push(bp, fGain, depth);
        }

        // Subtle warm room floor
        const floorLp = ctx.createBiquadFilter();
        floorLp.type = 'lowpass';
        floorLp.frequency.value = 280;
        const floorGain = ctx.createGain();
        floorGain.gain.value = 0.25;
        src.connect(floorLp);
        floorLp.connect(floorGain);
        floorGain.connect(roomLp);

        roomLp.connect(gain);
        src.start();
        chain.sources.push(src);
        chain.nodes.push(roomLp, floorLp, floorGain);

        const scheduleCupClink = () => {
          if (!chain.active || !this.ctx || this.state.muted) return;
          const delayMs = 6500 + Math.random() * 9500;
          const timerId = window.setTimeout(() => {
            if (!chain.active || !this.ctx) return;
            this.triggerCafeCupClink(this.ctx, gain);
            scheduleCupClink();
          }, delayMs);
          chain.timers = [timerId];
        };

        (chain as AmbientNodeChain & { startScheduler?: () => void }).startScheduler =
          scheduleCupClink;
        break;
      }

      case 'train': {
        // Warm brown cabin rumble + rhythmic low-frequency rail clack-clack
        const src = ctx.createBufferSource();
        src.buffer = this.getBrownBuffer(ctx);
        src.loop = true;

        const cabinLp = ctx.createBiquadFilter();
        cabinLp.type = 'lowpass';
        cabinLp.frequency.value = 250;

        const cabinGain = ctx.createGain();
        cabinGain.gain.value = 0.72;

        // Subtle carriage hum
        const humOsc = ctx.createOscillator();
        humOsc.type = 'triangle';
        humOsc.frequency.value = 62;
        const humLp = ctx.createBiquadFilter();
        humLp.type = 'lowpass';
        humLp.frequency.value = 110;
        const humGain = ctx.createGain();
        humGain.gain.value = 0.06;

        src.connect(cabinLp);
        cabinLp.connect(cabinGain);
        cabinGain.connect(gain);

        humOsc.connect(humLp);
        humLp.connect(humGain);
        humGain.connect(gain);

        src.start();
        humOsc.start();
        chain.sources.push(src, humOsc);
        chain.nodes.push(cabinLp, cabinGain, humLp, humGain);

        const scheduleRailCycle = () => {
          if (!chain.active || !this.ctx || this.state.muted) return;
          const now = this.ctx.currentTime;
          // Classic night-train double rail joint cadence: ba-dum ... ba-dum
          this.triggerTrainClack(this.ctx, gain, now + 0.02, 0.24);
          this.triggerTrainClack(this.ctx, gain, now + 0.23, 0.19);
          this.triggerTrainClack(this.ctx, gain, now + 0.72, 0.22);
          this.triggerTrainClack(this.ctx, gain, now + 0.93, 0.17);

          const nextCycleMs = 1520 + Math.random() * 140;
          const timerId = window.setTimeout(scheduleRailCycle, nextCycleMs);
          chain.timers = [timerId];
        };

        (chain as AmbientNodeChain & { startScheduler?: () => void }).startScheduler =
          scheduleRailCycle;
        break;
      }
    }

    this.ambientChains.set(layer, chain);
    return chain;
  }

  private applyAmbientGain(
    ctx: AudioContext,
    layer: AmbientLayer,
    level: number
  ): void {
    const existing = this.ambientChains.get(layer);
    if (level <= 0 && !existing) return;

    const chain = existing ?? this.ensureAmbientChain(ctx, layer);
    const targetGain = perceptualCurve(level) * AMBIENT_GAIN_CEILING[layer];
    rampGain(chain.gain.gain, targetGain, ctx, 0.035);

    const shouldBeActive = level > 0 && !this.state.muted;
    const sched = (
      chain as AmbientNodeChain & { startScheduler?: () => void }
    ).startScheduler;

    if (shouldBeActive && !chain.active) {
      chain.active = true;
      sched?.();
    } else if (!shouldBeActive && chain.active) {
      chain.active = false;
      for (const id of chain.timers) {
        window.clearTimeout(id);
      }
      chain.timers = [];
    }
  }

  private triggerRainDroplet(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner();

    const baseFreq = 950 + Math.random() * 1450;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * 0.85, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.25, now + 0.032);

    const peak = 0.02 + Math.random() * 0.035;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(peak, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.045 + Math.random() * 0.025);

    pan.pan.value = Math.random() * 1.4 - 0.7;

    osc.connect(g);
    g.connect(pan);
    pan.connect(dest);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  private triggerFireplaceCrackle(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const dur = 0.015 + Math.random() * 0.025;
    const bufLen = Math.max(64, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      const env = Math.pow(1 - i / bufLen, 2.6);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const isDeepPop = Math.random() < 0.25;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = isDeepPop
      ? 650 + Math.random() * 550
      : 2300 + Math.random() * 3000;
    bp.Q.value = isDeepPop ? 1.8 : 2.6;

    const g = ctx.createGain();
    g.gain.value = (isDeepPop ? 0.22 : 0.14) * (0.4 + Math.random() * 0.6);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 0.9 - 0.45;

    src.connect(bp);
    bp.connect(g);
    g.connect(pan);
    pan.connect(dest);
    src.start(now);
  }

  private triggerCafeCupClink(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const freqs = [2650 + Math.random() * 300, 4120 + Math.random() * 450];
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 1.2 - 0.6;
    pan.connect(dest);

    for (let i = 0; i < freqs.length; i++) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freqs[i];

      const peak = i === 0 ? 0.014 : 0.008;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(peak, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);

      osc.connect(g);
      g.connect(pan);
      osc.start(now);
      osc.stop(now + 0.22);
    }
  }

  private triggerTrainClack(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    intensity: number
  ): void {
    // Low thump oscillator
    const osc = ctx.createOscillator();
    const oscGain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(86, time);
    osc.frequency.exponentialRampToValueAtTime(42, time + 0.085);

    oscGain.gain.setValueAtTime(0.0001, time);
    oscGain.gain.linearRampToValueAtTime(intensity * 0.55, time + 0.008);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.11);

    osc.connect(oscGain);
    oscGain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.12);

    // Muted metallic rail burst
    const len = Math.floor(ctx.sampleRate * 0.055);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 185;

    const ng = ctx.createGain();
    ng.gain.value = intensity * 0.65;

    noise.connect(lp);
    lp.connect(ng);
    ng.connect(dest);
    noise.start(time);
  }

  // --------------------------------------------------------------------------
  // Binaural Beats (-28 dB Stereo Carrier)
  // --------------------------------------------------------------------------

  private syncBinaural(
    ctx: AudioContext,
    mode: BinauralMode,
    volume: number
  ): void {
    if (!this.binauralBus) return;

    if (mode === 'off') {
      rampGain(this.binauralBus.gain, 0, ctx, 0.04);
      if (this.binauralLeftOsc && this.binauralStopTimer === null) {
        this.binauralStopTimer = window.setTimeout(() => {
          this.binauralStopTimer = null;
          if (this.state.binauralMode === 'off') {
            this.teardownBinauralOscs();
          }
        }, 260);
      }
      return;
    }

    if (this.binauralStopTimer !== null) {
      window.clearTimeout(this.binauralStopTimer);
      this.binauralStopTimer = null;
    }

    const deltaHz = mode === 'beta14' ? 14 : 40;
    const carrierHz = 200;

    if (!this.binauralLeftOsc || !this.binauralRightOsc || !this.binauralMerger) {
      const merger = ctx.createChannelMerger(2);
      const leftOsc = ctx.createOscillator();
      const rightOsc = ctx.createOscillator();
      leftOsc.type = 'sine';
      rightOsc.type = 'sine';
      leftOsc.frequency.value = carrierHz;
      rightOsc.frequency.value = carrierHz + deltaHz;

      leftOsc.connect(merger, 0, 0);
      rightOsc.connect(merger, 0, 1);
      merger.connect(this.binauralBus);

      leftOsc.start();
      rightOsc.start();

      this.binauralLeftOsc = leftOsc;
      this.binauralRightOsc = rightOsc;
      this.binauralMerger = merger;
    } else {
      const now = ctx.currentTime;
      this.binauralLeftOsc.frequency.setTargetAtTime(carrierHz, now, 0.05);
      this.binauralRightOsc.frequency.setTargetAtTime(
        carrierHz + deltaHz,
        now,
        0.05
      );
    }

    // Default binauralVolume=0.25 lands right around -28 dB (~0.04), max ~0.075
    const targetGain = 0.015 + clamp01(volume) * 0.065;
    rampGain(this.binauralBus.gain, targetGain, ctx, 0.06);
  }

  private teardownBinauralOscs(): void {
    try {
      this.binauralLeftOsc?.stop();
      this.binauralLeftOsc?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.binauralRightOsc?.stop();
      this.binauralRightOsc?.disconnect();
    } catch {
      // ignore
    }
    try {
      this.binauralMerger?.disconnect();
    } catch {
      // ignore
    }
    this.binauralLeftOsc = null;
    this.binauralRightOsc = null;
    this.binauralMerger = null;
  }

  // --------------------------------------------------------------------------
  // Micro-Interaction SFX (Humanized Knitting Click + Kalimba Chime)
  // --------------------------------------------------------------------------

  public startKnittingLoop(): void {
    this.knittingLoopWanted = true;
    if (this.knittingTimer !== null) return;
    if (!this.state.knittingSfxEnabled) return;
    this.scheduleNextKnittingClick();
  }

  public stopKnittingLoop(): void {
    this.knittingLoopWanted = false;
    if (this.knittingTimer !== null) {
      window.clearTimeout(this.knittingTimer);
      this.knittingTimer = null;
    }
  }

  private scheduleNextKnittingClick(): void {
    if (!this.knittingLoopWanted || !this.state.knittingSfxEnabled) {
      this.knittingTimer = null;
      return;
    }
    // Cozy humanized bamboo needle rhythm (~540-900ms)
    const delayMs = 540 + Math.random() * 360;
    this.knittingTimer = window.setTimeout(() => {
      this.knittingTimer = null;
      if (!this.knittingLoopWanted || !this.state.knittingSfxEnabled) return;
      if (!this.state.muted && this.state.sfxVolume > 0) {
        this.playKnittingClick(false);
        // Occasional soft second stitch tap
        if (Math.random() < 0.42) {
          window.setTimeout(() => {
            if (this.knittingLoopWanted && this.state.knittingSfxEnabled && !this.state.muted) {
              this.playKnittingClick(false, 0.72);
            }
          }, 125 + Math.random() * 45);
        }
      }
      this.scheduleNextKnittingClick();
    }, delayMs);
  }

  public playKnittingClick(forcePreview = true, velocityScale = 1): void {
    if (!forcePreview && (!this.state.knittingSfxEnabled || this.state.muted)) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.018);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650 + Math.random() * 650;
    bp.Q.value = 3.2;

    const clickGain = ctx.createGain();
    clickGain.gain.value = 0.09 * velocityScale * (0.8 + Math.random() * 0.35);

    // Subtle wooden needle resonance
    const woodOsc = ctx.createOscillator();
    woodOsc.type = 'triangle';
    woodOsc.frequency.value = 1050 + Math.random() * 260;

    const woodGain = ctx.createGain();
    woodGain.gain.setValueAtTime(0.0001, now);
    woodGain.gain.linearRampToValueAtTime(0.025 * velocityScale, now + 0.002);
    woodGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.022);

    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.random() * 0.35 - 0.175;

    noise.connect(bp);
    bp.connect(clickGain);
    clickGain.connect(pan);

    woodOsc.connect(woodGain);
    woodGain.connect(pan);

    pan.connect(this.sfxBus);

    noise.start(now);
    woodOsc.start(now);
    woodOsc.stop(now + 0.028);
  }

  public playKalimbaChime(forcePreview = false): void {
    if (!forcePreview && (!this.state.chimeSfxEnabled || this.state.muted)) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxBus) return;

    const start = ctx.currentTime + 0.02;

    KALIMBA_NOTES_HZ.forEach((freq, idx) => {
      const t = start + idx * 0.115;

      // Fundamental warm tine
      const osc1 = ctx.createOscillator();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, t);

      // Gentle woody 2nd & 3rd overtone
      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(freq * 2, t);

      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(0.0001, t);
      g1.gain.linearRampToValueAtTime(0.16, t + 0.008);
      g1.gain.exponentialRampToValueAtTime(0.0001, t + 1.45);

      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.linearRampToValueAtTime(0.045, t + 0.004);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);

      const pan = ctx.createStereoPanner();
      pan.pan.value = -0.35 + idx * 0.175;

      osc1.connect(g1);
      g1.connect(pan);
      osc2.connect(g2);
      g2.connect(pan);
      pan.connect(this.sfxBus!);

      osc1.start(t);
      osc1.stop(t + 1.55);
      osc2.start(t);
      osc2.stop(t + 0.28);
    });
  }

  // --------------------------------------------------------------------------
  // Tier 1 — Built-in Offline Generative Lo-fi Synth (70 BPM Warm Rhodes)
  // --------------------------------------------------------------------------

  private ensureGenLofiGraph(ctx: AudioContext): void {
    if (this.genLofiGain) return;

    const genGain = ctx.createGain();
    genGain.gain.value = 0;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 1650;
    filter.Q.value = 0.7;

    const tremoloGain = ctx.createGain();
    tremoloGain.gain.value = 0.92;

    const tremoloLfo = ctx.createOscillator();
    tremoloLfo.type = 'sine';
    tremoloLfo.frequency.value = 2.9;
    const tremoloDepth = ctx.createGain();
    tremoloDepth.gain.value = 0.07;
    tremoloLfo.connect(tremoloDepth);
    tremoloDepth.connect(tremoloGain.gain);
    tremoloLfo.start();

    // Warm tape-echo delay for cozy room ambience
    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.31;
    const delayLp = ctx.createBiquadFilter();
    delayLp.type = 'lowpass';
    delayLp.frequency.value = 1050;
    const delayFb = ctx.createGain();
    delayFb.gain.value = 0.25;
    const delayWet = ctx.createGain();
    delayWet.gain.value = 0.22;

    filter.connect(tremoloGain);
    tremoloGain.connect(genGain);

    // Delay feedback send
    tremoloGain.connect(delay);
    delay.connect(delayLp);
    delayLp.connect(delayFb);
    delayFb.connect(delay);
    delayLp.connect(delayWet);
    delayWet.connect(genGain);

    // Subtle warm vinyl noise bed
    const vinylSrc = ctx.createBufferSource();
    vinylSrc.buffer = this.getPinkBuffer(ctx);
    vinylSrc.loop = true;
    const vinylHp = ctx.createBiquadFilter();
    vinylHp.type = 'highpass';
    vinylHp.frequency.value = 2400;
    const vinylLp = ctx.createBiquadFilter();
    vinylLp.type = 'lowpass';
    vinylLp.frequency.value = 7200;
    const vinylGain = ctx.createGain();
    vinylGain.gain.value = 0.012;

    vinylSrc.connect(vinylHp);
    vinylHp.connect(vinylLp);
    vinylLp.connect(vinylGain);
    vinylGain.connect(genGain);
    vinylSrc.start();

    if (this.musicBus) {
      genGain.connect(this.musicBus);
    }

    this.genLofiGain = genGain;
    this.genLofiFilter = filter;
    this.genLofiTremoloLfo = tremoloLfo;
    this.genLofiVinylSource = vinylSrc;
    this.genLofiNodes = [
      genGain,
      filter,
      tremoloGain,
      tremoloDepth,
      delay,
      delayLp,
      delayFb,
      delayWet,
      vinylHp,
      vinylLp,
      vinylGain,
    ];
  }

  private startGenerativeLofi(ctx: AudioContext): void {
    this.ensureGenLofiGraph(ctx);
    if (this.genLofiGain) {
      rampGain(this.genLofiGain.gain, 0.85, ctx, 0.08);
    }
    if (this.genLofiRunning) return;
    this.genLofiRunning = true;

    const triggerBar = () => {
      if (!this.genLofiRunning || !this.ctx || !this.genLofiFilter) return;

      const beatMs = (60 / this.lofiBpm) * 1000; // Dynamic 60-90 BPM (default 70 BPM)
      const barMs = beatMs * 4;

      const prog = LOFI_PROGRESSIONS[this.genLofiProgIndex % LOFI_PROGRESSIONS.length];
      const chord = prog[this.genLofiStep % prog.length];
      const now = this.ctx.currentTime + 0.03;
      const barSec = barMs / 1000;

      // Play Rhodes chord with warm strummed humanization
      chord.forEach((midi, idx) => {
        const strumOffset = idx * 0.022 + Math.random() * 0.012;
        const vel = 0.068 + Math.random() * 0.018;
        this.playRhodesNote(this.ctx!, this.genLofiFilter!, midi, now + strumOffset, barSec * 0.92, vel);
      });

      // Soft warm bass note on beat 1 and gentle syncopated passing bass on beat 3.5
      const rootMidi = chord[0] - 12;
      this.playLofiBass(this.ctx, this.genLofiFilter, rootMidi, now, barSec * 0.55, 0.14);
      if (Math.random() < 0.65) {
        this.playLofiBass(
          this.ctx,
          this.genLofiFilter,
          rootMidi + (Math.random() < 0.5 ? 7 : 0),
          now + (beatMs * 2.5) / 1000,
          barSec * 0.35,
          0.1
        );
      }

      // Gentle sparse Rhodes top melody shimmer on beat 2.5 or 3.5
      if (Math.random() < 0.7) {
        const melodyMidi =
          LOFI_MELODY_SCALE[Math.floor(Math.random() * LOFI_MELODY_SCALE.length)];
        const melBeat = Math.random() < 0.5 ? 2.0 : 2.5;
        this.playRhodesNote(
          this.ctx,
          this.genLofiFilter,
          melodyMidi,
          now + (beatMs * melBeat) / 1000,
          (beatMs * 1.4) / 1000,
          0.048
        );
      }

      this.genLofiStep += 1;
      if (this.genLofiStep >= prog.length) {
        this.genLofiStep = 0;
        if (Math.random() < 0.55) {
          this.genLofiProgIndex =
            (this.genLofiProgIndex + 1) % LOFI_PROGRESSIONS.length;
        }
      }

      this.genLofiTimer = window.setTimeout(triggerBar, barMs);
    };

    const scheduleVinylDust = () => {
      if (!this.genLofiRunning || !this.ctx || !this.genLofiGain) return;
      const delayMs = 320 + Math.random() * 1400;
      this.genLofiCrackleTimer = window.setTimeout(() => {
        if (!this.genLofiRunning || !this.ctx || !this.genLofiGain) return;
        this.triggerVinylTick(this.ctx, this.genLofiGain);
        scheduleVinylDust();
      }, delayMs);
    };

    triggerBar();
    scheduleVinylDust();
  }

  private stopGenerativeLofi(ctx: AudioContext): void {
    this.genLofiRunning = false;
    if (this.genLofiTimer !== null) {
      window.clearTimeout(this.genLofiTimer);
      this.genLofiTimer = null;
    }
    if (this.genLofiCrackleTimer !== null) {
      window.clearTimeout(this.genLofiCrackleTimer);
      this.genLofiCrackleTimer = null;
    }
    if (this.genLofiGain) {
      rampGain(this.genLofiGain.gain, 0, ctx, 0.08);
    }
  }

  private playRhodesNote(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    time: number,
    durationSec: number,
    velocity: number
  ): void {
    const freq = midiToHz(midi);
    const detuneCents = (Math.random() - 0.5) * 6;

    // Warm electric piano body (fundamental sine + 2nd harmonic)
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime(freq, time);
    body.detune.setValueAtTime(detuneCents, time);

    const overtone = ctx.createOscillator();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2, time);
    overtone.detune.setValueAtTime(detuneCents * 1.2, time);

    // Classic Rhodes tine attack (soft bell transient)
    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 3, time);

    const bodyEnv = ctx.createGain();
    bodyEnv.gain.setValueAtTime(0.0001, time);
    bodyEnv.gain.linearRampToValueAtTime(velocity, time + 0.018);
    bodyEnv.gain.exponentialRampToValueAtTime(velocity * 0.45, time + durationSec * 0.55);
    bodyEnv.gain.exponentialRampToValueAtTime(0.0001, time + durationSec);

    const overEnv = ctx.createGain();
    overEnv.gain.setValueAtTime(0.0001, time);
    overEnv.gain.linearRampToValueAtTime(velocity * 0.22, time + 0.014);
    overEnv.gain.exponentialRampToValueAtTime(0.0001, time + durationSec * 0.45);

    const tineEnv = ctx.createGain();
    tineEnv.gain.setValueAtTime(0.0001, time);
    tineEnv.gain.linearRampToValueAtTime(velocity * 0.14, time + 0.006);
    tineEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.14);

    body.connect(bodyEnv);
    bodyEnv.connect(dest);
    overtone.connect(overEnv);
    overEnv.connect(dest);
    tine.connect(tineEnv);
    tineEnv.connect(dest);

    body.start(time);
    overtone.start(time);
    tine.start(time);

    const stopAt = time + durationSec + 0.05;
    body.stop(stopAt);
    overtone.stop(stopAt);
    tine.stop(time + 0.18);
  }

  private playLofiBass(
    ctx: AudioContext,
    dest: AudioNode,
    midi: number,
    time: number,
    durationSec: number,
    velocity: number
  ): void {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToHz(midi), time);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(velocity, time + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, time + durationSec);

    osc.connect(env);
    env.connect(dest);
    osc.start(time);
    osc.stop(time + durationSec + 0.05);
  }

  private triggerVinylTick(ctx: AudioContext, dest: AudioNode): void {
    const now = ctx.currentTime;
    const len = Math.max(16, Math.floor(ctx.sampleRate * 0.004));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 3200;

    const g = ctx.createGain();
    g.gain.value = 0.018 + Math.random() * 0.025;

    src.connect(hp);
    hp.connect(g);
    g.connect(dest);
    src.start(now);
  }

  // --------------------------------------------------------------------------
  // Tier 2 — Local Music Folder Dual-Deck <audio> Streamer (2s Crossfade)
  // Zero decodeAudioData — streams 200-900MB mixes via media:// Byte-Ranges
  // --------------------------------------------------------------------------

  private ensureLocalDecks(): [LocalDeck, LocalDeck] {
    if (this.decks) {
      this.connectDecksToAudioContext();
      return this.decks;
    }

    const createDeck = (id: 'A' | 'B'): LocalDeck => {
      const audio = new Audio();
      audio.crossOrigin = 'anonymous';
      audio.preload = 'metadata';

      const deck: LocalDeck = {
        id,
        audio,
        source: null,
        gain: null,
        trackIndex: -1,
        trackId: null,
        crossfadeTriggered: false,
      };

      audio.addEventListener('timeupdate', () => {
        if (this.decks && this.decks[this.activeDeckIdx] === deck) {
          // Trigger seamless 2-second crossfade near end of track
          if (
            this.state.musicSource === 'LOCAL_FOLDER' &&
            this.state.musicPlaying &&
            !deck.crossfadeTriggered &&
            this.localTracks.length > 1 &&
            Number.isFinite(audio.duration) &&
            audio.duration > 8 &&
            audio.duration - audio.currentTime <= CROSSFADE_SECONDS + 0.3
          ) {
            deck.crossfadeTriggered = true;
            this.nextLocalTrack();
          }
          this.emitLocalPlayback();
        }
      });

      audio.addEventListener('loadedmetadata', () => {
        if (this.decks && this.decks[this.activeDeckIdx] === deck) {
          this.isBuffering = false;
          this.emitLocalPlayback();
        }
      });

      audio.addEventListener('canplay', () => {
        if (this.decks && this.decks[this.activeDeckIdx] === deck) {
          this.isBuffering = false;
          this.emitLocalPlayback();
        }
      });

      audio.addEventListener('waiting', () => {
        if (this.decks && this.decks[this.activeDeckIdx] === deck) {
          this.isBuffering = true;
          this.emitLocalPlayback();
        }
      });

      audio.addEventListener('playing', () => {
        if (this.decks && this.decks[this.activeDeckIdx] === deck) {
          this.isBuffering = false;
          this.emitLocalPlayback();
        }
      });

      audio.addEventListener('ended', () => {
        if (
          this.decks &&
          this.decks[this.activeDeckIdx] === deck &&
          this.state.musicSource === 'LOCAL_FOLDER' &&
          this.state.musicPlaying
        ) {
          if (this.localTracks.length === 1) {
            audio.currentTime = 0;
            void audio.play().catch(() => {});
          } else if (!deck.crossfadeTriggered) {
            this.nextLocalTrack();
          }
        }
      });

      audio.addEventListener('error', () => {
        if (!deck.trackId) return;
        this.handleLocalDeckError(deck);
      });

      return deck;
    };

    this.decks = [createDeck('A'), createDeck('B')];
    this.connectDecksToAudioContext();
    return this.decks;
  }

  private connectDecksToAudioContext(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.musicBus || !this.decks) return;

    for (const deck of this.decks) {
      if (!deck.source) {
        try {
          deck.source = ctx.createMediaElementSource(deck.audio);
          deck.gain = ctx.createGain();
          deck.gain.gain.value = 0;
          deck.source.connect(deck.gain);
          deck.gain.connect(this.musicBus);
        } catch {
          // If already bound or unsupported, fall back cleanly
        }
      }
    }
  }

  private isActiveDeckPlaying(): boolean {
    if (!this.decks) return false;
    const deck = this.decks[this.activeDeckIdx];
    return Boolean(deck.trackId && !deck.audio.paused);
  }

  public setLocalTracks(tracks: LocalAudioTrack[]): void {
    const prevIds = this.localTracks.map((t) => t.id).join('|');
    const nextIds = tracks.map((t) => t.id).join('|');
    if (prevIds === nextIds) return;

    this.localTracks = [...tracks];
    this.failedTrackIds.clear();
    this.shuffleHistory = [];
    this.localNotice = null;

    if (this.localTracks.length === 0) {
      this.state = { ...this.state, localTrackIndex: 0 };
      if (this.decks && this.ctx) {
        this.pauseLocalDecks(this.ctx);
      }
    } else if (this.state.localTrackIndex >= this.localTracks.length) {
      this.state = { ...this.state, localTrackIndex: 0 };
    }

    this.emitState();
    this.emitLocalPlayback();
  }

  public playLocalTrack(index: number): void {
    if (this.localTracks.length === 0) return;
    const clampedIndex =
      ((index % this.localTracks.length) + this.localTracks.length) %
      this.localTracks.length;

    // Allow manual retry of a previously failed track
    const targetTrack = this.localTracks[clampedIndex];
    if (targetTrack) {
      this.failedTrackIds.delete(targetTrack.id);
    }

    this.state = {
      ...this.state,
      musicSource: 'LOCAL_FOLDER',
      musicPlaying: true,
      localTrackIndex: clampedIndex,
    };

    const ctx = this.ensureContext();
    if (ctx && this.genLofiRunning) {
      this.stopGenerativeLofi(ctx);
    }
    if (ctx && this.masterGain) {
      rampGain(
        this.masterGain.gain,
        this.state.muted ? 0 : this.state.masterVolume,
        ctx,
        0.025
      );
    }
    if (ctx && this.musicBus) {
      rampGain(
        this.musicBus.gain,
        perceptualCurve(this.state.musicVolume),
        ctx,
        0.03
      );
    }

    this.playLocalTrackInternal(clampedIndex, true);
    this.emitState();
    this.emitLocalPlayback();
  }

  public nextLocalTrack(): void {
    if (this.localTracks.length === 0) return;
    const nextIdx = this.pickNextPlayableIndex(1);
    if (nextIdx === -1) {
      this.handleAllLocalTracksFailed();
      return;
    }
    this.playLocalTrack(nextIdx);
  }

  public prevLocalTrack(): void {
    if (this.localTracks.length === 0) return;
    const deck = this.decks ? this.decks[this.activeDeckIdx] : null;
    if (deck && deck.audio.currentTime > 4) {
      this.seekLocalTrack(0);
      return;
    }
    const prevIdx = this.pickNextPlayableIndex(-1);
    if (prevIdx === -1) {
      this.handleAllLocalTracksFailed();
      return;
    }
    this.playLocalTrack(prevIdx);
  }

  public seekLocalTrack(seconds: number): void {
    if (!this.decks) return;
    const deck = this.decks[this.activeDeckIdx];
    if (!deck.audio || !Number.isFinite(deck.audio.duration)) return;
    const clamped = Math.max(0, Math.min(seconds, deck.audio.duration));
    try {
      deck.audio.currentTime = clamped;
      deck.crossfadeTriggered = false;
    } catch {
      // ignore seek before metadata ready
    }
    this.emitLocalPlayback();
  }

  private pickNextPlayableIndex(direction: 1 | -1): number {
    const total = this.localTracks.length;
    if (total === 0) return -1;

    const playableIndices: number[] = [];
    for (let i = 0; i < total; i++) {
      if (!this.failedTrackIds.has(this.localTracks[i].id)) {
        playableIndices.push(i);
      }
    }
    if (playableIndices.length === 0) return -1;
    if (playableIndices.length === 1) return playableIndices[0];

    if (this.state.localShuffle) {
      let candidates = playableIndices.filter(
        (idx) =>
          idx !== this.state.localTrackIndex &&
          !this.shuffleHistory.includes(idx)
      );
      if (candidates.length === 0) {
        this.shuffleHistory = [];
        candidates = playableIndices.filter(
          (idx) => idx !== this.state.localTrackIndex
        );
      }
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      this.shuffleHistory.push(chosen);
      if (this.shuffleHistory.length > Math.max(2, playableIndices.length - 1)) {
        this.shuffleHistory.shift();
      }
      return chosen;
    }

    for (let step = 1; step <= total; step++) {
      const idx =
        (((this.state.localTrackIndex + direction * step) % total) + total) %
        total;
      if (!this.failedTrackIds.has(this.localTracks[idx].id)) {
        return idx;
      }
    }
    return -1;
  }

  private playLocalTrackInternal(index: number, useCrossfade: boolean): void {
    const track = this.localTracks[index];
    if (!track) return;

    const decks = this.ensureLocalDecks();
    const ctx = this.ensureContext();
    const oldDeck = decks[this.activeDeckIdx];

    // Resuming the same already-loaded paused track
    if (
      oldDeck.trackId === track.id &&
      oldDeck.audio.src &&
      oldDeck.audio.paused &&
      !oldDeck.audio.error
    ) {
      this.isBuffering = false;
      if (ctx && oldDeck.gain) {
        rampGain(oldDeck.gain.gain, 1, ctx, 0.05);
      }
      void oldDeck.audio.play().catch(() => {
        this.handleLocalDeckError(oldDeck);
      });
      this.emitLocalPlayback();
      return;
    }

    const shouldCrossfade =
      useCrossfade && Boolean(oldDeck.trackId && !oldDeck.audio.paused);

    const nextDeckIdx: 0 | 1 = shouldCrossfade
      ? this.activeDeckIdx === 0
        ? 1
        : 0
      : this.activeDeckIdx;
    const incomingDeck = decks[nextDeckIdx];

    if (this.crossfadeCleanupTimer !== null) {
      window.clearTimeout(this.crossfadeCleanupTimer);
      this.crossfadeCleanupTimer = null;
    }

    incomingDeck.trackIndex = index;
    incomingDeck.trackId = track.id;
    incomingDeck.crossfadeTriggered = false;
    this.activeDeckIdx = nextDeckIdx;
    this.isBuffering = true;

    // Load via media:// streaming URL (never fetch/arrayBuffer/decodeAudioData)
    incomingDeck.audio.src = track.mediaUrl;
    incomingDeck.audio.currentTime = 0;

    const fadeSec = shouldCrossfade ? CROSSFADE_SECONDS : 0.12;
    this.isCrossfading = shouldCrossfade;

    if (ctx && incomingDeck.gain) {
      const now = ctx.currentTime;
      incomingDeck.gain.gain.cancelScheduledValues(now);
      incomingDeck.gain.gain.setValueAtTime(0.0001, now);
      incomingDeck.gain.gain.linearRampToValueAtTime(1, now + fadeSec);
    }

    if (shouldCrossfade && oldDeck !== incomingDeck) {
      if (ctx && oldDeck.gain) {
        const now = ctx.currentTime;
        oldDeck.gain.gain.cancelScheduledValues(now);
        oldDeck.gain.gain.setValueAtTime(
          Math.max(0.0001, oldDeck.gain.gain.value),
          now
        );
        oldDeck.gain.gain.linearRampToValueAtTime(0, now + CROSSFADE_SECONDS);
      }

      this.crossfadeCleanupTimer = window.setTimeout(() => {
        this.crossfadeCleanupTimer = null;
        oldDeck.audio.pause();
        oldDeck.trackId = null;
        oldDeck.trackIndex = -1;
        this.isCrossfading = false;
        this.emitLocalPlayback();
      }, (CROSSFADE_SECONDS + 0.15) * 1000);
    } else if (oldDeck !== incomingDeck) {
      oldDeck.audio.pause();
      oldDeck.trackId = null;
    }

    void incomingDeck.audio.play().catch((err) => {
      // AbortError happens naturally if user rapidly switches tracks; ignore it
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      this.handleLocalDeckError(incomingDeck);
    });

    this.emitLocalPlayback();
  }

  private pauseLocalDecks(ctx: AudioContext): void {
    if (!this.decks) return;
    if (this.crossfadeCleanupTimer !== null) {
      window.clearTimeout(this.crossfadeCleanupTimer);
      this.crossfadeCleanupTimer = null;
    }
    this.isCrossfading = false;
    this.isBuffering = false;

    for (const deck of this.decks) {
      if (deck.gain) {
        rampGain(deck.gain.gain, 0, ctx, 0.035);
      }
      if (!deck.audio.paused) {
        window.setTimeout(() => {
          if (
            this.state.musicSource !== 'LOCAL_FOLDER' ||
            !this.state.musicPlaying
          ) {
            deck.audio.pause();
            this.emitLocalPlayback();
          }
        }, 120);
      }
    }
  }

  private handleLocalDeckError(deck: LocalDeck): void {
    const failedTrack = this.localTracks.find((t) => t.id === deck.trackId);
    if (!failedTrack) return;

    this.failedTrackIds.add(failedTrack.id);
    this.isBuffering = false;
    deck.audio.pause();
    deck.trackId = null;

    const extHint =
      failedTrack.extension === '.m4a'
        ? ' (.m4a/AAC codec may be unsupported in this Electron build)'
        : ' (unsupported codec or unreadable file)';

    const nextIdx = this.pickNextPlayableIndex(1);
    if (nextIdx === -1) {
      this.handleAllLocalTracksFailed(failedTrack.title, extHint);
      return;
    }

    this.localNotice = `Skipped "${failedTrack.title}"${extHint} — playing next track.`;
    this.state = {
      ...this.state,
      localTrackIndex: nextIdx,
    };

    if (this.state.musicSource === 'LOCAL_FOLDER' && this.state.musicPlaying) {
      this.playLocalTrackInternal(nextIdx, false);
    }

    this.emitState();
    this.emitLocalPlayback();
  }

  private handleAllLocalTracksFailed(
    lastTitle?: string,
    extHint = ''
  ): void {
    this.localNotice = lastTitle
      ? `Could not play "${lastTitle}"${extHint}. No remaining playable audio tracks found in this folder.`
      : 'No playable audio tracks found in this folder (.mp3, .wav, .ogg recommended).';

    this.state = {
      ...this.state,
      musicPlaying: false,
    };
    this.isBuffering = false;
    this.isCrossfading = false;
    this.emitState();
    this.emitLocalPlayback();
  }

  // --------------------------------------------------------------------------
  // Teardown
  // --------------------------------------------------------------------------

  public dispose(): void {
    this.stopKnittingLoop();

    if (this.ctx) {
      this.stopGenerativeLofi(this.ctx);
    }
    this.teardownBinauralOscs();

    for (const chain of this.noiseChains.values()) {
      try {
        chain.source.stop();
        chain.source.disconnect();
        chain.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.noiseChains.clear();

    for (const chain of this.ambientChains.values()) {
      chain.active = false;
      for (const id of chain.timers) window.clearTimeout(id);
      for (const s of chain.sources) {
        try {
          s.stop();
          s.disconnect();
        } catch {
          // ignore
        }
      }
      try {
        chain.gain.disconnect();
      } catch {
        // ignore
      }
    }
    this.ambientChains.clear();

    if (this.decks) {
      for (const deck of this.decks) {
        deck.audio.pause();
        deck.audio.src = '';
      }
      this.decks = null;
    }

    if (this.genLofiTremoloLfo) {
      try {
        this.genLofiTremoloLfo.stop();
      } catch {
        // ignore
      }
    }
    if (this.genLofiVinylSource) {
      try {
        this.genLofiVinylSource.stop();
      } catch {
        // ignore
      }
    }
    for (const node of this.genLofiNodes) {
      try {
        node.disconnect();
      } catch {
        // ignore
      }
    }
    this.genLofiNodes = [];
    this.genLofiGain = null;
    this.genLofiFilter = null;
    this.genLofiTremoloLfo = null;
    this.genLofiVinylSource = null;

    try {
      this.limiter?.disconnect();
    } catch {
      // ignore
    }

    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.masterGain = null;
    this.limiter = null;
    this.noiseBus = null;
    this.ambientBus = null;
    this.binauralBus = null;
    this.sfxBus = null;
    this.musicBus = null;
  }
}

export const soundEngine = new SoundEngine();
