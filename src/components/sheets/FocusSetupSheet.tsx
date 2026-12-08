import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Flame,
  Infinity as InfinityIcon,
  Minus,
  Plus,
  Settings,
  Shield,
  Sparkles,
  StickyNote,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type { FocusMode } from '../../core/types';
import { useFocusStore } from '../../core/store';
import { useT } from '../../core/i18n';

export interface FocusSetupSheetProps {
  /** Override open state; defaults to Zustand activeSheet === 'focus'. */
  isOpen?: boolean;
  /** Override close callback; defaults to setActiveSheet('none'). */
  onClose?: () => void;
  /** Override settings navigation; defaults to setActiveSheet('settings'). */
  onOpenSettings?: () => void;
}

const QUICK_PRESETS = [25, 45, 90] as const;
const BASE_BREAK_OPTIONS = [0, 5, 10, 15] as const;

function clampFocusMinutes(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 25;
  const clamped = Math.max(5, Math.min(120, raw));
  return Math.max(5, Math.min(120, Math.round(clamped / 5) * 5));
}

function resolveDefaultBreak(rawDefault: unknown, rawAuto: unknown): number {
  const candidate =
    typeof rawDefault === 'number' && Number.isFinite(rawDefault)
      ? rawDefault
      : typeof rawAuto === 'number' && Number.isFinite(rawAuto)
        ? rawAuto
        : 5;
  return Math.max(0, Math.min(30, Math.round(candidate)));
}

function resolveFlowtimeRatio(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 5;
  return Math.max(2, Math.min(10, Math.round(raw)));
}
const TAG_COLOR_SWATCHES = [
  '#5E8C61',
  '#5C7AEA',
  '#E07A5F',
  '#D49A6A',
  '#9B72AA',
  '#5D8AA8',
  '#C97B84',
  '#8C7A5B',
];

export const FocusSetupSheet: React.FC<FocusSetupSheetProps> = ({
  isOpen,
  onClose,
  onOpenSettings,
}) => {
  const { lang, t } = useT();
  const isVi = lang === 'vi';
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const focusTags = useFocusStore((s) => s.focusTags);
  const brainDumps = useFocusStore((s) => s.brainDumps);
  const blockedApps = useFocusStore((s) => s.blockedApps);
  const settings = useFocusStore((s) => s.settings);
  const profile = useFocusStore((s) => s.profile);
  const focus = useFocusStore((s) => s.focus);

  const startSession = useFocusStore((s) => s.startSession);
  const createFocusTag = useFocusStore((s) => s.createFocusTag);
  const saveBrainDump = useFocusStore((s) => s.saveBrainDump);
  const toggleBrainDump = useFocusStore((s) => s.toggleBrainDump);
  const deleteBrainDump = useFocusStore((s) => s.deleteBrainDump);

  const visible = isOpen ?? activeSheet === 'focus';
  const handleClose = onClose ?? (() => setActiveSheet('none'));
  const handleOpenSettings =
    onOpenSettings ?? (() => setActiveSheet('settings'));

  const defaultFocusMins = clampFocusMinutes(settings.defaultFocusMinutes);
  const defaultBreakMins = resolveDefaultBreak(
    settings.defaultBreakMinutes,
    settings.autoBreakMinutes
  );
  const flowtimeRatio = resolveFlowtimeRatio(settings.flowtimeBreakRatio);

  const breakOptions = useMemo(() => {
    const set = new Set<number>(BASE_BREAK_OPTIONS);
    if (defaultBreakMins > 0) set.add(defaultBreakMins);
    return Array.from(set).sort((a, b) => a - b);
  }, [defaultBreakMins]);

  const enabledRulesCount = useMemo(
    () => blockedApps.filter((r) => r.isEnabled).length,
    [blockedApps]
  );

  const [mode, setMode] = useState<FocusMode>('COUNTDOWN');
  const [plannedMinutes, setPlannedMinutes] = useState<number>(defaultFocusMins);
  const [autoBreakMinutes, setAutoBreakMinutes] =
    useState<number>(defaultBreakMins);
  const [selectedTagId, setSelectedTagId] = useState<string | null>(
    focusTags[0]?.id ?? null
  );
  const [microIntention, setMicroIntention] = useState<string>('');
  const [deepFocusEnabled, setDeepFocusEnabled] = useState<boolean>(
    Boolean(settings.deepFocusDefault) || enabledRulesCount > 0
  );

  // Inline tag creator state
  const [showNewTag, setShowNewTag] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(TAG_COLOR_SWATCHES[0]);
  const [creatingTag, setCreatingTag] = useState(false);

  // Collapsible Quick Brain Dump state
  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [brainDumpInput, setBrainDumpInput] = useState('');
  const [savingDump, setSavingDump] = useState(false);

  // Submission feedback
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Sync user's custom defaults whenever opening FocusSetupSheet in IDLE
  useEffect(() => {
    if (!visible) return;
    setErrorMsg(null);
    if (focus.phase === 'IDLE') {
      setPlannedMinutes(defaultFocusMins);
      setAutoBreakMinutes(defaultBreakMins);
      setDeepFocusEnabled(
        Boolean(settings.deepFocusDefault) || enabledRulesCount > 0
      );
    }
    if (!selectedTagId && focusTags.length > 0) {
      setSelectedTagId(focusTags[0].id);
    }
  }, [
    visible,
    focus.phase,
    defaultFocusMins,
    defaultBreakMins,
    settings.deepFocusDefault,
    enabledRulesCount,
    focusTags,
    selectedTagId,
  ]);

  // Escape to close
  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, handleClose]);

  const unresolvedDumpCount = useMemo(
    () => brainDumps.filter((d) => !d.isResolved).length,
    [brainDumps]
  );

  // Reward preview (matches Section 4 economy: 1 Sock/min * streak bonus up to +50%, 1 Scarf/45m)
  const streakMultiplier = useMemo(() => {
    const streak = profile?.currentStreak ?? 0;
    return 1 + Math.min(0.5, streak * 0.1);
  }, [profile?.currentStreak]);

  const previewSocks = Math.round(plannedMinutes * streakMultiplier);
  const previewScarves = Math.floor(plannedMinutes / 45);

  const adjustMinutes = (delta: number) => {
    setPlannedMinutes((prev) => Math.max(5, Math.min(120, prev + delta)));
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTagName.trim();
    if (!trimmed || creatingTag) return;
    setCreatingTag(true);
    try {
      const ok = await createFocusTag(trimmed, newTagColor);
      if (ok) {
        setNewTagName('');
        setShowNewTag(false);
        // Select newly added tag if present in updated store
        const latest = useFocusStore
          .getState()
          .focusTags.find(
            (t) => t.name.toLowerCase() === trimmed.toLowerCase()
          );
        if (latest) setSelectedTagId(latest.id);
      }
    } finally {
      setCreatingTag(false);
    }
  };

  const handleAddBrainDump = async () => {
    const trimmed = brainDumpInput.trim();
    if (!trimmed || savingDump) return;
    setSavingDump(true);
    try {
      await saveBrainDump(trimmed);
      setBrainDumpInput('');
    } finally {
      setSavingDump(false);
    }
  };

  const handleStart = async () => {
    if (submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const pendingDump = brainDumpInput.trim();
      const res = await startSession({
        mode,
        plannedMinutes: mode === 'FLOWTIME' ? 120 : plannedMinutes,
        tagId: selectedTagId,
        microIntention: microIntention.trim() || undefined,
        deepFocusEnabled,
        autoBreakMinutes: mode === 'COUNTDOWN' ? autoBreakMinutes : undefined,
        brainDumpText: pendingDump || undefined,
      });

      if (!res.ok) {
        setErrorMsg(
          res.error ??
            (isVi
              ? 'Không thể bắt đầu phiên tập trung.'
              : 'Could not start focus session.')
        );
        return;
      }

      setBrainDumpInput('');
      setMicroIntention('');
      handleClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isVi
            ? 'Không thể bắt đầu phiên tập trung.'
            : 'Failed to start focus session.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isSessionActive = focus.phase === 'FOCUSING';

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          className="fixed inset-0 z-40 flex items-center justify-center bg-espresso/25 p-4 backdrop-blur-xs"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={isVi ? 'Thiết lập phiên tập trung' : 'Focus Session Setup'}
            className="flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-xl"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-oak/70 bg-cream-soft/80 px-6 py-4">
              <div>
                <h2 className="font-display text-lg font-bold text-espresso">
                  {isVi ? 'Nghi thức trước khi tập trung' : 'Pre-Focus Ritual'}
                </h2>
                <p className="text-xs text-mocha">
                  {isVi
                    ? 'Dọn sạch tạp niệm và bước vào khối làm việc êm ái.'
                    : 'Clear attention residue and settle into a calm work block.'}
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                className="flex h-8 w-8 items-center justify-center rounded-xl text-mocha transition-colors hover:bg-oak/50 hover:text-espresso"
                aria-label={t.close}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
              {/* Dual Mode Tabs */}
              <div className="grid grid-cols-2 gap-2 rounded-2xl border border-oak/80 bg-cream-soft p-1.5">
                <button
                  type="button"
                  onClick={() => setMode('COUNTDOWN')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                    mode === 'COUNTDOWN'
                      ? 'bg-cream text-espresso shadow-xs ring-1 ring-oak'
                      : 'text-mocha hover:text-espresso'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5 text-terracotta" />
                  {t.countdown} (Pomodoro)
                </button>
                <button
                  type="button"
                  onClick={() => setMode('FLOWTIME')}
                  className={`flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-all ${
                    mode === 'FLOWTIME'
                      ? 'bg-cream text-espresso shadow-xs ring-1 ring-oak'
                      : 'text-mocha hover:text-espresso'
                  }`}
                >
                  <InfinityIcon className="h-3.5 w-3.5 text-sage-dark" />
                  {t.flowtime}
                </button>
              </div>

              {/* Duration / Flowtime Config */}
              {mode === 'COUNTDOWN' ? (
                <div className="rounded-2xl border border-oak/80 bg-cream-soft/70 p-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-mocha">
                      {t.duration}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {QUICK_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => setPlannedMinutes(preset)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                            plannedMinutes === preset
                              ? 'bg-terracotta text-cream'
                              : 'bg-cream text-mocha hover:bg-oak/60 hover:text-espresso'
                          }`}
                        >
                          {preset}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Stepper + Slider */}
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => adjustMinutes(-5)}
                      disabled={plannedMinutes <= 5}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-oak bg-cream text-espresso transition-colors hover:bg-oak/50 disabled:opacity-40"
                      aria-label={isVi ? 'Giảm 5 phút' : 'Decrease 5 minutes'}
                    >
                      <Minus className="h-4 w-4" />
                    </button>

                    <div className="flex-1 space-y-1">
                      <input
                        type="range"
                        min={5}
                        max={120}
                        step={5}
                        value={plannedMinutes}
                        onChange={(e) =>
                          setPlannedMinutes(Number(e.target.value))
                        }
                        className="h-2 w-full cursor-pointer appearance-none rounded-full bg-oak accent-terracotta"
                      />
                      <div className="flex justify-between text-[10px] font-semibold text-mocha/80">
                        <span>5m</span>
                        <span>60m</span>
                        <span>120m</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => adjustMinutes(5)}
                      disabled={plannedMinutes >= 120}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-oak bg-cream text-espresso transition-colors hover:bg-oak/50 disabled:opacity-40"
                      aria-label={isVi ? 'Tăng 5 phút' : 'Increase 5 minutes'}
                    >
                      <Plus className="h-4 w-4" />
                    </button>

                    <div className="w-16 text-right font-display text-xl font-bold tabular-nums text-espresso">
                      {plannedMinutes}m
                    </div>
                  </div>

                  {/* Auto-Start Break + Reward Preview */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-oak/60 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-mocha">
                        {t.autoBreak}:
                      </span>
                      {breakOptions.map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => setAutoBreakMinutes(b)}
                          className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition-colors ${
                            autoBreakMinutes === b
                              ? 'bg-sage text-cream'
                              : 'bg-cream text-mocha hover:bg-oak/50'
                          }`}
                        >
                          {b === 0 ? t.off : `${b}m`}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2 text-xs font-semibold text-mocha">
                      <span className="rounded-full bg-honey/35 px-2.5 py-0.5 text-espresso">
                        ~{previewSocks} {t.socks}
                      </span>
                      {previewScarves > 0 && (
                        <span className="rounded-full bg-terracotta/15 px-2.5 py-0.5 text-terracotta-dark">
                          +{previewScarves}{' '}
                          {isVi
                            ? t.scarves
                            : previewScarves === 1
                              ? 'Scarf'
                              : t.scarves}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-sage/40 bg-sage/10 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-espresso">
                    <Flame className="h-4 w-4 text-sage-dark" />
                    {isVi
                      ? 'Flowtime liền mạch (tối đa 120 phút)'
                      : 'Uninterrupted Flowtime (up to 120m)'}
                  </div>
                  <p className="text-xs leading-relaxed text-mocha">
                    {isVi ? (
                      <>
                        Đếm xuôi nhẹ nhàng mà không cắt ngang mạch cảm hứng. Khi
                        bấm <strong className="text-espresso">{t.finishFlow}</strong>
                        , Cozy Focus tặng đủ {t.socks} &amp; {t.scarves} và gợi ý
                        nghỉ theo tỉ lệ{' '}
                        <strong className="text-espresso">
                          1:{flowtimeRatio}
                        </strong>{' '}
                        (VD: làm 50p &rarr; nghỉ{' '}
                        {Math.max(1, Math.round(50 / flowtimeRatio))}p, làm 90p
                        &rarr; nghỉ{' '}
                        {Math.max(1, Math.round(90 / flowtimeRatio))}p).
                      </>
                    ) : (
                      <>
                        Counts up quietly without breaking your momentum. Whenever
                        you click <strong className="text-espresso">Finish</strong>
                        , Cozy Focus awards Socks &amp; Scarves for your full block
                        and suggests a restorative{' '}
                        <strong className="text-espresso">
                          1:{flowtimeRatio} break
                        </strong>{' '}
                        (e.g. 50m work &rarr;{' '}
                        {Math.max(1, Math.round(50 / flowtimeRatio))}m break, 90m
                        work &rarr; {Math.max(1, Math.round(90 / flowtimeRatio))}m
                        break).
                      </>
                    )}
                  </p>
                </div>
              )}

              {/* Focus Tag Chips + Inline Creator */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-mocha">
                    {t.focusTag}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewTag((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-terracotta hover:text-terracotta-dark"
                  >
                    {showNewTag ? (
                      t.cancel
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        {t.newTag.replace(/^\+\s*/, '')}
                      </>
                    )}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {focusTags.map((tag) => {
                    const active = selectedTagId === tag.id;
                    return (
                      <button
                        key={tag.id}
                        type="button"
                        onClick={() =>
                          setSelectedTagId(active ? null : tag.id)
                        }
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-all ${
                          active
                            ? 'border-espresso bg-espresso text-cream shadow-xs'
                            : 'border-oak bg-cream-soft text-espresso hover:bg-oak/50'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full ring-1 ring-white/40"
                          style={{ backgroundColor: tag.colorHex }}
                        />
                        {tag.name}
                      </button>
                    );
                  })}
                </div>

                {/* Inline New Tag Form */}
                <AnimatePresence>
                  {showNewTag && (
                    <motion.form
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      onSubmit={(e) => void handleCreateTag(e)}
                      className="overflow-hidden"
                    >
                      <div className="mt-2 space-y-2.5 rounded-2xl border border-oak bg-cream-soft p-3">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            maxLength={24}
                            value={newTagName}
                            onChange={(e) => setNewTagName(e.target.value)}
                            placeholder={
                              isVi
                                ? 'Tên nhãn (VD: Nghiên cứu, Luận văn)...'
                                : 'Tag name (e.g. Research, Thesis)...'
                            }
                            className="flex-1 rounded-xl border border-oak bg-cream px-3 py-1.5 text-xs font-semibold text-espresso placeholder:text-mocha/60 focus:border-terracotta focus:outline-none"
                          />
                          <button
                            type="submit"
                            disabled={!newTagName.trim() || creatingTag}
                            className="rounded-xl bg-sage px-3.5 py-1.5 text-xs font-bold text-cream transition-colors hover:bg-sage-dark disabled:opacity-50"
                          >
                            {isVi ? 'Thêm' : 'Add'}
                          </button>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-mocha">
                            {isVi ? 'Màu:' : 'Color:'}
                          </span>
                          {TAG_COLOR_SWATCHES.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setNewTagColor(hex)}
                              className={`h-5 w-5 rounded-full transition-transform ${
                                newTagColor === hex
                                  ? 'scale-115 ring-2 ring-espresso ring-offset-2 ring-offset-cream-soft'
                                  : 'hover:scale-105'
                              }`}
                              style={{ backgroundColor: hex }}
                              aria-label={`Select color ${hex}`}
                            />
                          ))}
                        </div>
                      </div>
                    </motion.form>
                  )}
                </AnimatePresence>
              </div>

              {/* 1-Line Micro-Intention */}
              <div className="space-y-1.5">
                <label
                  htmlFor="cozy-micro-intention"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-mocha"
                >
                  <Target className="h-3.5 w-3.5 text-terracotta" />
                  {t.microIntention}{' '}
                  <span className="font-semibold normal-case opacity-75">
                    ({isVi ? 'Tùy chọn' : 'Optional'})
                  </span>
                </label>
                <input
                  id="cozy-micro-intention"
                  type="text"
                  maxLength={140}
                  value={microIntention}
                  onChange={(e) => setMicroIntention(e.target.value)}
                  placeholder={t.intentionPlaceholder}
                  className="w-full rounded-2xl border border-oak bg-cream-soft px-4 py-2.5 text-sm font-medium text-espresso placeholder:text-mocha/55 focus:border-terracotta focus:bg-cream focus:outline-none"
                />
                <p className="text-[11px] text-mocha/80">
                  {isVi
                    ? 'Hiển thị nhẹ nhàng trên Khiên Tập Trung nếu bạn bị xao nhãng.'
                    : 'Shown gently on the Deep Focus Shield if you drift away.'}
                </p>
              </div>

              {/* Deep Focus Shield Toggle */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-oak/80 bg-cream-soft/80 p-3.5">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      deepFocusEnabled
                        ? 'bg-terracotta/15 text-terracotta'
                        : 'bg-oak/50 text-mocha'
                    }`}
                  >
                    <Shield className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-espresso">
                        {t.deepFocusLabel}
                      </span>
                      <span className="rounded-full bg-cream px-2 py-0.5 text-[10px] font-bold text-mocha">
                        {isVi
                          ? `${enabledRulesCount} quy tắc đang bật`
                          : `${enabledRulesCount} ${enabledRulesCount === 1 ? 'rule' : 'rules'} enabled`}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          settings.strictBlockingMode
                            ? 'bg-terracotta/18 text-terracotta-dark'
                            : 'bg-sage/25 text-sage-dark'
                        }`}
                      >
                        {settings.strictBlockingMode
                          ? t.strictModeBadge
                          : t.softModeBadge}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-mocha">
                      {settings.strictBlockingMode
                        ? isVi
                          ? 'Chế độ Chặt: tự thu nhỏ ngay ứng dụng & tab bị chặn mà không tắt chúng. '
                          : 'Strict Mode: auto-minimizes blocked apps & browser tabs without closing them. '
                        : isVi
                          ? 'Chế độ Mềm (Mặc định): hiện Khiên nhắc ân hạn 10 giây nếu bạn chuyển sang app/tab bị chặn. '
                          : 'Soft Mode (Default): gentle 10s grace warning if you switch to blocked apps or tabs. '}
                      <button
                        type="button"
                        onClick={handleOpenSettings}
                        className="inline-flex items-center gap-0.5 font-bold text-terracotta underline-offset-2 hover:underline"
                      >
                        <Settings className="h-3 w-3" />
                        {isVi ? 'Cấu hình' : 'Configure'}
                      </button>
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={deepFocusEnabled}
                  onClick={() => setDeepFocusEnabled((v) => !v)}
                  className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
                    deepFocusEnabled ? 'bg-terracotta' : 'bg-oak-dark/60'
                  }`}
                >
                  <span
                    className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-cream shadow-xs transition-transform ${
                      deepFocusEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {/* Collapsible Quick Brain Dump */}
              <div className="rounded-2xl border border-oak/80 bg-cream-soft/60">
                <button
                  type="button"
                  onClick={() => setBrainDumpOpen((v) => !v)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-espresso">
                    <StickyNote className="h-4 w-4 text-mocha" />
                    {t.quickBrainDump}
                    {unresolvedDumpCount > 0 && (
                      <span className="rounded-full bg-honey/50 px-2 py-0.5 text-[10px] font-bold text-espresso">
                        {isVi
                          ? `${unresolvedDumpCount} đang lưu`
                          : `${unresolvedDumpCount} parked`}
                      </span>
                    )}
                  </span>
                  {brainDumpOpen ? (
                    <ChevronUp className="h-4 w-4 text-mocha" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-mocha" />
                  )}
                </button>

                <AnimatePresence>
                  {brainDumpOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="overflow-hidden border-t border-oak/60"
                    >
                      <div className="space-y-3 p-4">
                        <p className="text-[11px] text-mocha">
                          {isVi
                            ? 'Gửi tạm những việc lặt vặt hoặc lo lắng vào đây để đầu óc nhẹ tênh trong suốt phiên làm việc.'
                            : 'Park stray errands or worries here so your mind can stay clear until your session ends.'}
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={brainDumpInput}
                            onChange={(e) => setBrainDumpInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                void handleAddBrainDump();
                              }
                            }}
                            placeholder={
                              isVi
                                ? 'Ghi nhanh một suy nghĩ cần xử lý sau...'
                                : 'Park a distracting thought...'
                            }
                            className="flex-1 rounded-xl border border-oak bg-cream px-3 py-1.5 text-xs font-medium text-espresso placeholder:text-mocha/55 focus:border-terracotta focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleAddBrainDump()}
                            disabled={!brainDumpInput.trim() || savingDump}
                            className="rounded-xl bg-oak px-3 py-1.5 text-xs font-bold text-espresso transition-colors hover:bg-oak-dark/70 disabled:opacity-45"
                          >
                            {isVi ? 'Lưu tạm' : 'Park'}
                          </button>
                        </div>

                        {brainDumps.length > 0 && (
                          <ul className="max-h-36 space-y-1.5 overflow-y-auto pr-1">
                            {brainDumps.map((dump) => (
                              <li
                                key={dump.id}
                                className="flex items-center justify-between gap-2 rounded-xl border border-oak/60 bg-cream px-3 py-1.5 text-xs"
                              >
                                <button
                                  type="button"
                                  onClick={() => void toggleBrainDump(dump.id)}
                                  className="flex flex-1 items-center gap-2 text-left"
                                >
                                  <span
                                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-md border ${
                                      dump.isResolved
                                        ? 'border-sage bg-sage text-cream'
                                        : 'border-oak-dark bg-cream-soft'
                                    }`}
                                  >
                                    {dump.isResolved && (
                                      <Check className="h-3 w-3" />
                                    )}
                                  </span>
                                  <span
                                    className={
                                      dump.isResolved
                                        ? 'text-mocha/60 line-through'
                                        : 'text-espresso'
                                    }
                                  >
                                    {dump.content}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void deleteBrainDump(dump.id)}
                                  className="rounded-lg p-1 text-mocha/60 transition-colors hover:bg-terracotta/10 hover:text-terracotta"
                                  aria-label={t.delete}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {errorMsg && (
                <div className="rounded-2xl border border-terracotta/40 bg-terracotta/10 px-4 py-2.5 text-xs font-semibold text-terracotta-dark">
                  {errorMsg}
                </div>
              )}
            </div>

            {/* Footer CTA */}
            <div className="flex items-center justify-between gap-3 border-t border-oak/70 bg-cream-soft/80 px-6 py-4">
              <button
                type="button"
                onClick={handleClose}
                className="rounded-2xl border border-oak bg-cream px-4 py-2.5 text-xs font-bold text-mocha transition-colors hover:bg-oak/40 hover:text-espresso"
              >
                {t.cancel}
              </button>

              <button
                type="button"
                disabled={submitting || isSessionActive}
                onClick={() => void handleStart()}
                className="inline-flex items-center gap-2 rounded-2xl bg-terracotta px-6 py-2.5 font-display text-sm font-bold text-cream shadow-sm transition-all hover:bg-terracotta-dark active:scale-[0.98] disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {isSessionActive
                  ? isVi
                    ? 'Đang trong phiên tập trung'
                    : 'Session In Progress'
                  : submitting
                    ? isVi
                      ? 'Đang bắt đầu...'
                      : 'Starting...'
                    : mode === 'FLOWTIME'
                      ? isVi
                        ? 'Bắt đầu Flowtime'
                        : 'Start Flowtime Session'
                      : isVi
                        ? `Bắt đầu ${plannedMinutes} phút`
                        : `Start ${plannedMinutes}m Focus`}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
