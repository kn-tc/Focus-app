import React, { useMemo, useState } from 'react';
import {
  Check,
  Maximize2,
  SkipForward,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { BeanState, FocusPhase } from '../../core/types';
import { useFocusStore } from '../../core/store';
import { soundEngine } from '../../core/soundEngine';
import { useT } from '../../core/i18n';
import { BeanActor } from '../diorama/BeanActor';

// ============================================================================
// Cozy Focus — Compact 280x140 Always-on-Top Mini Focus Widget (#/mini)
// ============================================================================

export interface MiniWidgetViewProps {
  /** Optional custom expand handler; defaults to window.focusApi.toggleMiniMode(false) */
  onExpand?: () => void;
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

function formatTimerClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const MiniWidgetView: React.FC<MiniWidgetViewProps> = ({ onExpand }) => {
  const focus = useFocusStore((s) => s.focus);
  const profile = useFocusStore((s) => s.profile);
  const mixer = useFocusStore((s) => s.mixer);
  const settings = useFocusStore((s) => s.settings);
  const updateMixer = useFocusStore((s) => s.updateMixer);
  const setFocusTick = useFocusStore((s) => s.setFocusTick);
  const toggleMiniMode = useFocusStore((s) => s.toggleMiniMode);
  const { lang, t } = useT();
  const isVi = lang === 'vi';

  const [actionBusy, setActionBusy] = useState(false);

  const beanState = useMemo(
    () => mapPhaseToBeanState(focus.phase),
    [focus.phase]
  );

  const displaySeconds =
    focus.phase === 'FOCUSING' && focus.mode === 'FLOWTIME'
      ? focus.elapsedSeconds
      : focus.phase === 'IDLE'
        ? 0
        : focus.remainingSeconds;

  const progressPct = useMemo(() => {
    const raw = Number.isFinite(focus.progress) ? focus.progress : 0;
    return Math.max(0, Math.min(100, Math.round(raw * 100)));
  }, [focus.progress]);

  const phaseBadge = useMemo(() => {
    switch (focus.phase) {
      case 'FOCUSING':
        return {
          label: focus.mode === 'FLOWTIME' ? (isVi ? 'Flow' : 'Flow') : t.focus,
          className: 'bg-terracotta/15 text-terracotta-dark',
        };
      case 'BREAK':
        return {
          label: t.breakPhase,
          className: 'bg-sage/25 text-sage-dark',
        };
      case 'COMPLETED':
        return {
          label: isVi ? 'Xong' : 'Done',
          className: 'bg-sage/30 text-sage-dark',
        };
      case 'FAILED':
        return {
          label: isVi ? 'Đã dừng' : 'Paused',
          className: 'bg-oak/60 text-mocha',
        };
      case 'IDLE':
      default:
        return {
          label: isVi ? 'Sẵn sàng' : 'Ready',
          className: 'bg-honey/40 text-espresso',
        };
    }
  }, [focus.phase, focus.mode, isVi, t]);

  const handleToggleMute = () => {
    const nextMuted = soundEngine.toggleMute();
    updateMixer({ muted: nextMuted });
  };

  const handleExpand = () => {
    if (onExpand) {
      onExpand();
    } else {
      void toggleMiniMode(false);
    }
  };

  const handleFinishFlowtime = async () => {
    if (!window.focusApi || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await window.focusApi.finishFlowtime();
      if (res.ok && res.data) {
        setFocusTick(res.data);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleGraceCancelOrExpand = async () => {
    if (!window.focusApi || actionBusy) return;
    if (focus.canGraceCancel) {
      setActionBusy(true);
      try {
        const res = await window.focusApi.cancelSession('GRACE');
        if (res.ok && res.data) {
          setFocusTick(res.data);
        }
      } finally {
        setActionBusy(false);
      }
    } else {
      handleExpand();
    }
  };

  const handleSkipBreak = async () => {
    if (!window.focusApi || actionBusy) return;
    setActionBusy(true);
    try {
      const res = await window.focusApi.skipBreak();
      if (res.ok && res.data) {
        setFocusTick(res.data);
      }
    } finally {
      setActionBusy(false);
    }
  };

  const beanName = profile?.beanName ?? 'Bean';
  const subtitle =
    focus.intention?.trim() ||
    (focus.phase === 'BREAK'
      ? t.breakRestHint
      : focus.phase === 'FOCUSING'
        ? isVi
          ? `${beanName} đang đan len cùng bạn`
          : `${beanName} is knitting with you`
        : isVi
          ? `${beanName} sẵn sàng tập trung`
          : `${beanName} is ready to focus`);

  return (
    <div className="app-drag flex h-full w-full flex-col justify-between overflow-hidden rounded-2xl border border-oak bg-cream px-3 py-2.5 text-espresso select-none shadow-lg">
      {/* Main Row: Bean Companion + Timer + Controls */}
      <div className="flex flex-1 items-center gap-2.5 overflow-hidden">
        {/* Compact Knitting Bean */}
        <div className="relative flex h-[78px] w-[78px] shrink-0 items-center justify-center rounded-2xl border border-oak/75 bg-cream-soft/90">
          <BeanActor
            state={beanState}
            progress={focus.progress}
            equippedSkinId={profile?.equippedSkinId}
            equippedHeadId={profile?.equippedHeadId}
            equippedFaceId={profile?.equippedFaceId}
            equippedBodyId={profile?.equippedBodyId}
            size="sm"
            ecoPaused={Boolean(settings.ecoIdleEnabled) && focus.phase === 'IDLE'}
            className="h-[74px] w-[74px]"
          />
        </div>

        {/* Right Info & Action Column */}
        <div className="flex min-w-0 flex-1 flex-col justify-between self-stretch py-0.5">
          {/* Top Row: Phase badge + Mini buttons */}
          <div className="flex items-center justify-between gap-1">
            <span
              className={`rounded-full px-2 py-0.5 font-display text-[10px] font-bold uppercase tracking-wide ${phaseBadge.className}`}
            >
              {phaseBadge.label}
            </span>

            <div className="app-no-drag flex items-center gap-1">
              <button
                type="button"
                onClick={handleToggleMute}
                title={mixer.muted ? t.miniUnmute : t.miniMute}
                className={`flex h-6 w-6 items-center justify-center rounded-lg border transition-colors ${
                  mixer.muted
                    ? 'border-terracotta/50 bg-terracotta text-white'
                    : 'border-oak bg-cream-soft text-mocha hover:bg-oak/55 hover:text-espresso'
                }`}
              >
                {mixer.muted ? (
                  <VolumeX className="h-3.5 w-3.5" />
                ) : (
                  <Volume2 className="h-3.5 w-3.5" />
                )}
              </button>

              {focus.phase === 'FOCUSING' && focus.mode === 'FLOWTIME' && (
                <button
                  type="button"
                  onClick={() => void handleFinishFlowtime()}
                  disabled={actionBusy}
                  title={
                    isVi
                      ? 'Hoàn thành Flowtime & nhận thưởng'
                      : 'Finish Flowtime & collect rewards'
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-lg bg-sage-dark text-white transition-colors hover:bg-sage disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                </button>
              )}

              {focus.phase === 'FOCUSING' && focus.mode === 'COUNTDOWN' && (
                <button
                  type="button"
                  onClick={() => void handleGraceCancelOrExpand()}
                  disabled={actionBusy}
                  title={
                    focus.canGraceCancel
                      ? t.cancelGrace
                      : isVi
                        ? 'Mở cửa sổ chính để dừng phiên'
                        : 'Open main window to pause/stop'
                  }
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-oak bg-cream-soft text-terracotta hover:bg-terracotta/15 disabled:opacity-50"
                >
                  <Square className="h-3 w-3 fill-current" />
                </button>
              )}

              {focus.phase === 'BREAK' && (
                <button
                  type="button"
                  onClick={() => void handleSkipBreak()}
                  disabled={actionBusy}
                  title={t.skipBreak}
                  className="flex h-6 w-6 items-center justify-center rounded-lg border border-oak bg-cream-soft text-sage-dark hover:bg-sage/20 disabled:opacity-50"
                >
                  <SkipForward className="h-3.5 w-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleExpand}
                title={t.miniExpand}
                className="flex h-6 w-6 items-center justify-center rounded-lg border border-oak bg-cream-soft text-espresso transition-colors hover:bg-oak/65"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Center Timer Readout */}
          <div className="my-0.5 flex items-baseline justify-between gap-1">
            <span className="font-display text-[28px] leading-none font-bold tracking-tight tabular-nums text-espresso">
              {formatTimerClock(displaySeconds)}
            </span>
            {focus.phase === 'FOCUSING' && (
              <span className="text-[10px] font-bold text-sage-dark">
                {focus.currentIntegrityScore}%
              </span>
            )}
          </div>

          {/* Intention / Companion Subtitle */}
          <p
            className="truncate text-[11px] font-semibold text-mocha"
            title={focus.intention || undefined}
          >
            {subtitle}
          </p>
        </div>
      </div>

      {/* Bottom Yarn Progress Bar */}
      <div className="mt-2 flex items-center gap-2">
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-oak/55">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              focus.phase === 'BREAK'
                ? 'bg-sage-dark'
                : focus.phase === 'COMPLETED'
                  ? 'bg-sage'
                  : 'bg-terracotta'
            }`}
            style={{
              width: `${focus.phase === 'IDLE' ? 0 : Math.max(4, progressPct)}%`,
            }}
          />
        </div>
        <span className="w-8 text-right text-[10px] font-bold tabular-nums text-mocha">
          {progressPct}%
        </span>
      </div>
    </div>
  );
};
