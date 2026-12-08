import crypto from 'node:crypto';
import { DatabaseService, formatLocalDate } from './database';
import {
  calculateIntegrityScore,
  type IntegrityTelemetry,
} from './appMonitorWindows';
import {
  IDLE_FOCUS_TICK,
  type ActionResult,
  type CancelSessionMode,
  type FocusMode,
  type FocusPhase,
  type FocusSession,
  type FocusSessionStatus,
  type FocusTickPayload,
  type StartSessionInput,
} from '../../src/core/types';

export const FLOWTIME_MAX_MINUTES = 120;
export const GRACE_CANCEL_WINDOW_SECONDS = 30;
export const CHECKPOINT_INTERVAL_SECONDS = 10;
const CHECKPOINT_SETTING_KEY = 'active_session_checkpoint';

export interface PowerMonitorLike {
  on(event: 'suspend' | 'resume', listener: () => void): void;
  removeListener?(event: 'suspend' | 'resume', listener: () => void): void;
}

export interface TimerServiceCallbacks {
  onTick: (payload: FocusTickPayload) => void;
  onSessionStart?: (session: {
    sessionId: string;
    deepFocusEnabled: boolean;
    intention: string;
  }) => void;
  onSessionEnd?: (info: {
    sessionId: string;
    status: FocusSessionStatus | 'GRACE';
  }) => void;
}

interface ActiveSessionCheckpoint {
  sessionId: string;
  mode: FocusMode;
  tagId: string | null;
  microIntention: string;
  plannedMinutes: number;
  elapsedSeconds: number;
  deepFocusEnabled: boolean;
  contextSwitches: number;
  violationIncidents: number;
  integrityScore: number;
  startedAt: string;
  localDate: string;
  startHour: number;
  savedAt: string;
}

function getYesterdayLocalDate(now: Date = new Date()): string {
  const prev = new Date(now);
  prev.setDate(prev.getDate() - 1);
  return formatLocalDate(prev);
}

export function calculateStreakUpdate(
  currentStreak: number,
  longestStreak: number,
  lastFocusDate: string | null,
  now: Date = new Date()
): { nextStreak: number; nextLongestStreak: number; todayStr: string } {
  const todayStr = formatLocalDate(now);
  const yesterdayStr = getYesterdayLocalDate(now);

  let nextStreak: number;
  if (lastFocusDate === todayStr) {
    nextStreak = Math.max(1, currentStreak);
  } else if (lastFocusDate === yesterdayStr) {
    nextStreak = currentStreak + 1;
  } else {
    nextStreak = 1;
  }

  return {
    nextStreak,
    nextLongestStreak: Math.max(longestStreak, nextStreak),
    todayStr,
  };
}

export function calculateSessionRewards(
  actualMinutes: number,
  streakDays: number
): { socksEarned: number; scarvesEarned: number } {
  const safeMinutes = Math.max(0, Math.floor(actualMinutes));
  const multiplier = 1 + Math.min(0.5, Math.max(0, streakDays) * 0.1);
  const socksEarned = Math.round(safeMinutes * multiplier);
  const scarvesEarned = Math.floor(safeMinutes / 45);
  return { socksEarned, scarvesEarned };
}

export function calculateFlowtimeBreakMinutes(
  actualMinutes: number,
  ratio = 5
): number {
  const safeMinutes = Math.max(0, Math.floor(actualMinutes));
  if (safeMinutes < 5) return 0;
  const safeRatio = Math.max(2, Math.min(10, Math.round(ratio || 5)));
  return Math.max(1, Math.round(safeMinutes / safeRatio));
}

export class TimerService {
  private db: DatabaseService;
  private callbacks: TimerServiceCallbacks;
  private powerMonitor: PowerMonitorLike | null;

  private phase: FocusPhase = 'IDLE';
  private mode: FocusMode = 'COUNTDOWN';
  private sessionId: string | null = null;
  private tagId: string | null = null;
  private intention = '';
  private plannedMinutes = 25;
  private deepFocusEnabled = false;
  private autoBreakMinutes = 0;
  private breakSuggestedMinutes = 0;

  private startedAtIso = '';
  private localDate = '';
  private startHour = 0;

  private totalSeconds = 0;
  private segmentStartNs: bigint | null = null;
  private accumulatedSeconds = 0;
  private isSuspended = false;
  private lastCheckpointSecond = 0;

  private contextSwitches = 0;
  private violationIncidents = 0;
  private integrityScore = 100;

  private finalSocksEarned = 0;
  private finalScarvesEarned = 0;

  private tickTimer: NodeJS.Timeout | null = null;

  private readonly onSuspendBound = () => this.handleSuspend();
  private readonly onResumeBound = () => this.handleResume();

  constructor(
    db: DatabaseService,
    callbacks: TimerServiceCallbacks,
    powerMonitor: PowerMonitorLike | null = null
  ) {
    this.db = db;
    this.callbacks = callbacks;
    this.powerMonitor = powerMonitor;

    if (this.powerMonitor) {
      this.powerMonitor.on('suspend', this.onSuspendBound);
      this.powerMonitor.on('resume', this.onResumeBound);
    }
  }

  public dispose(): void {
    this.stopTickLoop();
    if (this.phase === 'FOCUSING') {
      this.writeCheckpoint();
    }
    if (this.powerMonitor && this.powerMonitor.removeListener) {
      this.powerMonitor.removeListener('suspend', this.onSuspendBound);
      this.powerMonitor.removeListener('resume', this.onResumeBound);
    }
  }

  public updateTelemetry(telemetry: IntegrityTelemetry): void {
    if (this.phase !== 'FOCUSING') return;
    this.contextSwitches = telemetry.contextSwitches;
    this.violationIncidents = telemetry.violationIncidents;
    this.integrityScore = telemetry.integrityScore;
    this.broadcastTick();
  }

  public getCurrentPayload(): FocusTickPayload {
    if (this.phase === 'IDLE') {
      return {
        ...IDLE_FOCUS_TICK,
        canMindfulAbort: this.canUseMindfulAbortToday(),
      };
    }

    const elapsed = this.getElapsedSeconds();
    const clampedElapsed =
      this.totalSeconds > 0 ? Math.min(elapsed, this.totalSeconds) : elapsed;
    const remaining =
      this.phase === 'FOCUSING' && this.mode === 'FLOWTIME'
        ? Math.max(0, this.totalSeconds - clampedElapsed)
        : Math.max(0, this.totalSeconds - clampedElapsed);

    const progress =
      this.totalSeconds > 0
        ? Math.max(0, Math.min(1, clampedElapsed / this.totalSeconds))
        : 0;

    let socksPreview = this.finalSocksEarned;
    let scarvesPreview = this.finalScarvesEarned;

    if (this.phase === 'FOCUSING') {
      const profile = this.db.getProfile();
      const { nextStreak } = calculateStreakUpdate(
        profile.currentStreak,
        profile.longestStreak,
        profile.lastFocusDate
      );
      const liveMinutes = Math.floor(clampedElapsed / 60);
      const preview = calculateSessionRewards(liveMinutes, nextStreak);
      socksPreview = preview.socksEarned;
      scarvesPreview = preview.scarvesEarned;
    }

    return {
      sessionId: this.sessionId,
      phase: this.phase,
      mode: this.mode,
      elapsedSeconds: clampedElapsed,
      remainingSeconds: remaining,
      totalSeconds: this.totalSeconds,
      progress,
      intention: this.intention,
      tagId: this.tagId,
      deepFocusEnabled: this.deepFocusEnabled,
      breakSuggestedMinutes: this.breakSuggestedMinutes,
      currentIntegrityScore: this.integrityScore,
      contextSwitches: this.contextSwitches,
      violationIncidents: this.violationIncidents,
      socksPreview,
      scarvesPreview,
      canGraceCancel:
        this.phase === 'FOCUSING' &&
        clampedElapsed <= GRACE_CANCEL_WINDOW_SECONDS,
      canMindfulAbort:
        this.phase === 'FOCUSING' && this.canUseMindfulAbortToday(),
    };
  }

  public startSession(input: StartSessionInput): ActionResult<FocusTickPayload> {
    if (this.phase === 'FOCUSING') {
      return {
        ok: false,
        error: 'A focus session is already in progress.',
        data: this.getCurrentPayload(),
      };
    }

    const now = new Date();
    const mode: FocusMode = input.mode === 'FLOWTIME' ? 'FLOWTIME' : 'COUNTDOWN';
    const plannedMinutes =
      mode === 'FLOWTIME'
        ? FLOWTIME_MAX_MINUTES
        : Math.max(5, Math.min(120, Math.round(input.plannedMinutes || 25)));

    const autoBreak =
      typeof input.autoBreakMinutes === 'number' && input.autoBreakMinutes >= 0
        ? Math.min(30, Math.round(input.autoBreakMinutes))
        : 0;

    if (input.brainDumpText && input.brainDumpText.trim()) {
      this.db.saveBrainDump(input.brainDumpText.trim());
    }

    this.sessionId = `sess_${crypto.randomUUID().slice(0, 12)}`;
    this.phase = 'FOCUSING';
    this.mode = mode;
    this.tagId = input.tagId ?? null;
    this.intention = (input.microIntention ?? '').trim();
    this.plannedMinutes = plannedMinutes;
    this.deepFocusEnabled = Boolean(input.deepFocusEnabled);
    this.autoBreakMinutes = autoBreak;
    this.breakSuggestedMinutes =
      mode === 'COUNTDOWN' ? autoBreak : 0;

    this.startedAtIso = now.toISOString();
    this.localDate = formatLocalDate(now);
    this.startHour = now.getHours();

    this.totalSeconds = plannedMinutes * 60;
    this.accumulatedSeconds = 0;
    this.segmentStartNs = process.hrtime.bigint();
    this.isSuspended = false;
    this.lastCheckpointSecond = 0;

    this.contextSwitches = 0;
    this.violationIncidents = 0;
    this.integrityScore = 100;
    this.finalSocksEarned = 0;
    this.finalScarvesEarned = 0;

    this.writeCheckpoint();
    this.startTickLoop();

    this.callbacks.onSessionStart?.({
      sessionId: this.sessionId,
      deepFocusEnabled: this.deepFocusEnabled,
      intention: this.intention,
    });

    const payload = this.getCurrentPayload();
    this.callbacks.onTick(payload);
    return { ok: true, data: payload };
  }

  public finishFlowtime(): ActionResult<FocusTickPayload> {
    if (this.phase !== 'FOCUSING' || this.mode !== 'FLOWTIME') {
      return {
        ok: false,
        error: 'No active Flowtime session to finish.',
        data: this.getCurrentPayload(),
      };
    }

    const elapsedSeconds = Math.min(
      this.getElapsedSeconds(),
      FLOWTIME_MAX_MINUTES * 60
    );
    const actualMinutes = Math.floor(elapsedSeconds / 60);
    const ratio = this.db.getSetting<number>('flowtimeBreakRatio', 5);
    const suggestedBreak = calculateFlowtimeBreakMinutes(actualMinutes, ratio);
    this.breakSuggestedMinutes = suggestedBreak;

    this.completeCurrentSession(actualMinutes, suggestedBreak);
    return { ok: true, data: this.getCurrentPayload() };
  }

  public cancelSession(
    mode: CancelSessionMode
  ): ActionResult<FocusTickPayload> {
    if (this.phase !== 'FOCUSING') {
      return {
        ok: false,
        error: 'No active focus session to cancel.',
        data: this.getCurrentPayload(),
      };
    }

    const elapsed = this.getElapsedSeconds();
    const endedSessionId = this.sessionId!;

    if (mode === 'GRACE') {
      if (elapsed > GRACE_CANCEL_WINDOW_SECONDS) {
        return {
          ok: false,
          error: 'Grace cancellation is only available within the first 30 seconds.',
          data: this.getCurrentPayload(),
        };
      }

      this.stopTickLoop();
      this.clearCheckpoint();
      this.resetToIdleState();
      this.callbacks.onSessionEnd?.({
        sessionId: endedSessionId,
        status: 'GRACE',
      });
      const payload = this.getCurrentPayload();
      this.callbacks.onTick(payload);
      return { ok: true, data: payload };
    }

    if (mode === 'MINDFUL_ABORT') {
      if (!this.canUseMindfulAbortToday()) {
        return {
          ok: false,
          error: 'Mindful Abort has already been used today.',
          data: this.getCurrentPayload(),
        };
      }

      const todayStr = formatLocalDate();
      this.db.updateProfileFields({ lastMindfulAbortDate: todayStr });
      this.persistSessionRecord('MINDFUL_ABORT', Math.floor(elapsed / 60), 0, 0);
      this.stopTickLoop();
      this.clearCheckpoint();
      this.resetToIdleState();
      this.callbacks.onSessionEnd?.({
        sessionId: endedSessionId,
        status: 'MINDFUL_ABORT',
      });
      const payload = this.getCurrentPayload();
      this.callbacks.onTick(payload);
      return { ok: true, data: payload };
    }

    // GIVE_UP
    this.failActiveSession();
    return { ok: true, data: this.getCurrentPayload() };
  }

  public failActiveSession(): void {
    if (this.phase !== 'FOCUSING') return;
    const elapsed = this.getElapsedSeconds();
    const endedSessionId = this.sessionId!;

    this.finalSocksEarned = 0;
    this.finalScarvesEarned = 0;
    this.persistSessionRecord('FAILED', Math.floor(elapsed / 60), 0, 0);
    this.stopTickLoop();
    this.clearCheckpoint();

    this.accumulatedSeconds = elapsed;
    this.segmentStartNs = null;
    this.phase = 'FAILED';

    this.callbacks.onSessionEnd?.({
      sessionId: endedSessionId,
      status: 'FAILED',
    });
    this.broadcastTick();
  }

  public skipBreak(): ActionResult<FocusTickPayload> {
    if (
      this.phase !== 'BREAK' &&
      this.phase !== 'COMPLETED' &&
      this.phase !== 'FAILED'
    ) {
      return {
        ok: false,
        error: 'Not currently in a break or post-session state.',
        data: this.getCurrentPayload(),
      };
    }

    this.stopTickLoop();
    this.resetToIdleState();
    const payload = this.getCurrentPayload();
    this.callbacks.onTick(payload);
    return { ok: true, data: payload };
  }

  private completeCurrentSession(
    actualMinutes: number,
    breakMinutes: number
  ): void {
    const endedSessionId = this.sessionId!;
    const profile = this.db.getProfile();
    const now = new Date();
    const { nextStreak, nextLongestStreak, todayStr } = calculateStreakUpdate(
      profile.currentStreak,
      profile.longestStreak,
      profile.lastFocusDate,
      now
    );

    const { socksEarned, scarvesEarned } = calculateSessionRewards(
      actualMinutes,
      nextStreak
    );

    this.finalSocksEarned = socksEarned;
    this.finalScarvesEarned = scarvesEarned;

    this.persistSessionRecord(
      'COMPLETED',
      actualMinutes,
      socksEarned,
      scarvesEarned
    );

    if (actualMinutes > 0) {
      this.db.updateProfileFields({
        socksBalance: profile.socksBalance + socksEarned,
        scarvesBalance: profile.scarvesBalance + scarvesEarned,
        currentStreak: nextStreak,
        longestStreak: nextLongestStreak,
        lastFocusDate: todayStr,
        totalFocusMinutes: profile.totalFocusMinutes + actualMinutes,
      });
    }

    if (actualMinutes >= 10) {
      this.db.addFocusForestGrowth(actualMinutes);
    }

    this.clearCheckpoint();
    this.callbacks.onSessionEnd?.({
      sessionId: endedSessionId,
      status: 'COMPLETED',
    });

    if (breakMinutes > 0) {
      this.phase = 'BREAK';
      this.breakSuggestedMinutes = breakMinutes;
      this.totalSeconds = breakMinutes * 60;
      this.accumulatedSeconds = 0;
      this.segmentStartNs = process.hrtime.bigint();
      this.isSuspended = false;
      this.startTickLoop();
    } else {
      this.stopTickLoop();
      this.accumulatedSeconds = this.totalSeconds;
      this.segmentStartNs = null;
      this.phase = 'COMPLETED';
    }

    this.broadcastTick();
  }

  private persistSessionRecord(
    status: FocusSessionStatus,
    actualMinutes: number,
    socksEarned: number,
    scarvesEarned: number
  ): void {
    if (!this.sessionId) return;
    const score = calculateIntegrityScore(
      this.contextSwitches,
      this.violationIncidents
    );
    this.integrityScore = score;

    const record: FocusSession = {
      sessionId: this.sessionId,
      mode: this.mode,
      tagId: this.tagId,
      microIntention: this.intention || null,
      plannedMinutes: this.plannedMinutes,
      actualMinutes: Math.max(0, Math.floor(actualMinutes)),
      status,
      deepFocusEnabled: this.deepFocusEnabled,
      contextSwitches: this.contextSwitches,
      violationIncidents: this.violationIncidents,
      integrityScore: score,
      socksEarned,
      scarvesEarned,
      startedAt: this.startedAtIso,
      endedAt: new Date().toISOString(),
      localDate: this.localDate || formatLocalDate(),
      startHour: this.startHour,
    };

    this.db.upsertFocusSession(record);
  }

  private canUseMindfulAbortToday(): boolean {
    const profile = this.db.getProfile();
    return profile.lastMindfulAbortDate !== formatLocalDate();
  }

  private getElapsedSeconds(): number {
    if (this.isSuspended || this.segmentStartNs === null) {
      return Math.floor(this.accumulatedSeconds);
    }
    const deltaNs = process.hrtime.bigint() - this.segmentStartNs;
    const deltaSec = Number(deltaNs) / 1e9;
    return Math.floor(this.accumulatedSeconds + Math.max(0, deltaSec));
  }

  private handleSuspend(): void {
    if (this.phase !== 'FOCUSING' && this.phase !== 'BREAK') return;
    if (this.isSuspended) return;

    if (this.segmentStartNs !== null) {
      const deltaSec = Number(process.hrtime.bigint() - this.segmentStartNs) / 1e9;
      this.accumulatedSeconds += Math.max(0, deltaSec);
      this.segmentStartNs = null;
    }
    this.isSuspended = true;
    if (this.phase === 'FOCUSING') {
      this.writeCheckpoint();
    }
  }

  private handleResume(): void {
    if (this.phase !== 'FOCUSING' && this.phase !== 'BREAK') return;
    if (!this.isSuspended) return;

    this.segmentStartNs = process.hrtime.bigint();
    this.isSuspended = false;
    this.broadcastTick();
  }

  private startTickLoop(): void {
    this.stopTickLoop();
    this.tickTimer = setInterval(() => this.onIntervalTick(), 1000);
  }

  private stopTickLoop(): void {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private onIntervalTick(): void {
    if (this.isSuspended) return;

    const elapsed = this.getElapsedSeconds();

    if (this.phase === 'FOCUSING') {
      if (
        elapsed > 0 &&
        elapsed - this.lastCheckpointSecond >= CHECKPOINT_INTERVAL_SECONDS
      ) {
        this.lastCheckpointSecond = elapsed;
        this.writeCheckpoint();
      }

      if (this.mode === 'COUNTDOWN' && elapsed >= this.totalSeconds) {
        this.completeCurrentSession(this.plannedMinutes, this.autoBreakMinutes);
        return;
      }

      if (
        this.mode === 'FLOWTIME' &&
        elapsed >= FLOWTIME_MAX_MINUTES * 60
      ) {
        const ratio = this.db.getSetting<number>('flowtimeBreakRatio', 5);
        const breakMins = calculateFlowtimeBreakMinutes(
          FLOWTIME_MAX_MINUTES,
          ratio
        );
        this.completeCurrentSession(FLOWTIME_MAX_MINUTES, breakMins);
        return;
      }

      this.broadcastTick();
      return;
    }

    if (this.phase === 'BREAK') {
      if (elapsed >= this.totalSeconds) {
        this.stopTickLoop();
        this.accumulatedSeconds = this.totalSeconds;
        this.segmentStartNs = null;
        this.phase = 'COMPLETED';
        this.broadcastTick();
        return;
      }
      this.broadcastTick();
    }
  }

  private writeCheckpoint(): void {
    if (!this.sessionId || this.phase !== 'FOCUSING') return;
    const checkpoint: ActiveSessionCheckpoint = {
      sessionId: this.sessionId,
      mode: this.mode,
      tagId: this.tagId,
      microIntention: this.intention,
      plannedMinutes: this.plannedMinutes,
      elapsedSeconds: this.getElapsedSeconds(),
      deepFocusEnabled: this.deepFocusEnabled,
      contextSwitches: this.contextSwitches,
      violationIncidents: this.violationIncidents,
      integrityScore: this.integrityScore,
      startedAt: this.startedAtIso,
      localDate: this.localDate,
      startHour: this.startHour,
      savedAt: new Date().toISOString(),
    };
    this.db.setSetting(CHECKPOINT_SETTING_KEY, checkpoint);
  }

  private clearCheckpoint(): void {
    this.db.setSetting(CHECKPOINT_SETTING_KEY, null);
  }

  private resetToIdleState(): void {
    this.phase = 'IDLE';
    this.sessionId = null;
    this.tagId = null;
    this.intention = '';
    this.plannedMinutes = 25;
    this.deepFocusEnabled = false;
    this.autoBreakMinutes = 0;
    this.breakSuggestedMinutes = 0;
    this.totalSeconds = 0;
    this.accumulatedSeconds = 0;
    this.segmentStartNs = null;
    this.isSuspended = false;
    this.lastCheckpointSecond = 0;
    this.contextSwitches = 0;
    this.violationIncidents = 0;
    this.integrityScore = 100;
    this.finalSocksEarned = 0;
    this.finalScarvesEarned = 0;
  }

  private broadcastTick(): void {
    this.callbacks.onTick(this.getCurrentPayload());
  }
}
