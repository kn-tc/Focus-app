import React from 'react';
import { motion } from 'framer-motion';
import { ShieldAlert, Sparkles, ArrowLeftRight, Lock } from 'lucide-react';
import { useFocusStore } from '../../core/store';

const TOTAL_GRACE_SECONDS = 10;

const GentleBeanBadge: React.FC = () => (
  <svg
    viewBox="0 0 96 96"
    className="h-16 w-16 shrink-0 drop-shadow-xs"
    aria-hidden="true"
  >
    {/* Soft cream halo */}
    <circle cx="48" cy="48" r="44" fill="#F4EDE2" stroke="#E6D5B8" strokeWidth="2.5" />
    {/* Bean body */}
    <path
      d="M32 68 C25 56, 26 34, 38 25 C49 17, 65 23, 68 38 C71 52, 65 68, 52 72 C42 75, 36 73, 32 68 Z"
      fill="#D99B72"
      stroke="#3D322C"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Cozy spots */}
    <ellipse cx="39" cy="36" rx="4.5" ry="3.2" fill="#C07E55" opacity="0.65" />
    <ellipse cx="60" cy="54" rx="5" ry="3.5" fill="#C07E55" opacity="0.55" />
    {/* Gentle worried-encouraging eyebrows */}
    <path d="M39 41 Q43 38 46 40" stroke="#3D322C" strokeWidth="2" strokeLinecap="round" fill="none" />
    <path d="M52 40 Q55 38 59 41" stroke="#3D322C" strokeWidth="2" strokeLinecap="round" fill="none" />
    {/* Eyes */}
    <circle cx="43.5" cy="46" r="2.4" fill="#3D322C" />
    <circle cx="55.5" cy="46" r="2.4" fill="#3D322C" />
    <circle cx="44.3" cy="45.2" r="0.8" fill="#FAF6F0" />
    <circle cx="56.3" cy="45.2" r="0.8" fill="#FAF6F0" />
    {/* Soft blush */}
    <ellipse cx="37.5" cy="50.5" rx="3.2" ry="1.8" fill="#E07A5F" opacity="0.45" />
    <ellipse cx="61" cy="50.5" rx="3.2" ry="1.8" fill="#E07A5F" opacity="0.45" />
    {/* Gentle small mouth */}
    <path d="M46.5 52.5 Q49.5 50.5 52.5 52.5" stroke="#3D322C" strokeWidth="2" strokeLinecap="round" fill="none" />
    {/* Cozy scarf */}
    <path
      d="M34 61 Q49 67 64 59 Q64 65 49 69 Q35 67 34 61 Z"
      fill="#A3B18A"
      stroke="#3D322C"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    {/* Tiny yarn ball */}
    <circle cx="71" cy="69" r="7" fill="#E07A5F" stroke="#3D322C" strokeWidth="2" />
    <path d="M66.5 67 Q71 64 75.5 68 M66 71 Q71 69 75 72" stroke="#FAF6F0" strokeWidth="1.2" fill="none" />
  </svg>
);

export const ShieldOverlayView: React.FC = () => {
  const shield = useFocusStore((s) => s.shield);
  const focus = useFocusStore((s) => s.focus);

  const graceSeconds = Math.max(
    0,
    Math.min(TOTAL_GRACE_SECONDS, shield?.graceSecondsRemaining ?? TOTAL_GRACE_SECONDS)
  );
  const progress = graceSeconds / TOTAL_GRACE_SECONDS;
  const isUrgent = graceSeconds <= 3;

  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progress);

  const intentionText =
    shield?.intention?.trim() ||
    focus.intention?.trim() ||
    'Stay with your current focus block — you are protecting your flow.';

  const appName = shield?.appName || 'Distracting Window';
  const windowTitle = shield?.windowTitle || '';
  const violationCount = shield?.violationCount ?? 1;
  const isStrict = Boolean(shield?.strictMode);

  return (
    <div className="flex h-full w-full items-center justify-center bg-transparent p-3 select-none">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: 'easeOut' }}
        className="flex h-full w-full flex-col justify-between rounded-3xl border-2 border-oak bg-cream/98 p-5 text-espresso shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <GentleBeanBadge />
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-terracotta/15 px-2.5 py-0.5 text-[11px] font-bold text-terracotta-dark">
                {isStrict ? (
                  <Lock className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                {isStrict ? 'Strict Focus Lock' : 'Deep Focus Shield'}
              </div>
              <h1 className="mt-1 font-display text-lg font-bold leading-tight text-espresso">
                {isStrict
                  ? 'Blocked window minimized'
                  : 'Gentle drift detected'}
              </h1>
              <p className="mt-0.5 max-w-[230px] truncate text-xs font-semibold text-mocha">
                {appName}
                {windowTitle && windowTitle !== appName ? ` • ${windowTitle}` : ''}
              </p>
            </div>
          </div>

          {/* Live Grace Countdown Ring OR Strict Lock Badge */}
          {isStrict ? (
            <div className="flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-terracotta/40 bg-terracotta/10 text-terracotta-dark">
              <Lock className="h-6 w-6" />
              <span className="mt-1 text-[10px] font-bold uppercase tracking-wider">
                Locked
              </span>
            </div>
          ) : (
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
              <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke="#E6D5B8"
                  strokeWidth="6"
                />
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  stroke={isUrgent ? '#E07A5F' : '#A3B18A'}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-all duration-300 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span
                  className={`font-display text-xl font-bold tabular-nums leading-none ${
                    isUrgent ? 'text-terracotta' : 'text-espresso'
                  }`}
                >
                  {graceSeconds}s
                </span>
                <span className="mt-0.5 text-[9px] font-bold uppercase tracking-wider text-mocha">
                  grace
                </span>
              </div>
            </div>
          )}
        </div>

        {/* 1-Line Micro-Intention Card */}
        <div className="my-3 rounded-2xl border border-oak bg-cream-soft/90 px-4 py-3.5 shadow-inner">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sage-dark">
            <Sparkles className="h-3.5 w-3.5" />
            Your Intention
          </div>
          <p className="mt-1.5 font-display text-base font-bold leading-snug text-espresso">
            “{intentionText}”
          </p>
        </div>

        {/* Linear Countdown Bar + Calm Instruction */}
        <div className="space-y-2.5">
          <div className="h-2 w-full overflow-hidden rounded-full bg-oak/60">
            <div
              className="h-full rounded-full transition-all duration-300 ease-linear"
              style={{
                width: `${Math.round(progress * 100)}%`,
                backgroundColor: isUrgent ? '#E07A5F' : '#F2CC8F',
              }}
            />
          </div>

          <div className="flex items-center justify-between text-xs text-mocha">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <ArrowLeftRight className="h-3.5 w-3.5 text-sage-dark" />
              {isStrict
                ? 'Blocked apps stay minimized until your session finishes'
                : 'Switch back to work to resume seamlessly'}
            </span>
            <span className="rounded-full bg-oak/50 px-2 py-0.5 text-[11px] font-bold text-espresso">
              Nudge #{violationCount}
            </span>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
