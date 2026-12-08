import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import type {
  AnalyticsData,
  DailyFocusTotal,
  FocusSessionStatus,
  PeakHourIntegrityItem,
} from '../../core/types';
import { useFocusStore } from '../../core/store';
import { useT } from '../../core/i18n';

// ============================================================================
// Cozy Focus — Deep Work Analytics Dashboard Modal (Bilingual EN / VI)
// ============================================================================

export interface StatsModalProps {
  /** Override open state; defaults to Zustand activeSheet === 'stats' */
  isOpen?: boolean;
  /** Override close handler; defaults to Zustand setActiveSheet('none') */
  onClose?: () => void;
}

function formatMinutesShort(minutes: number, isVi: boolean): string {
  const safe = Math.max(0, Math.round(minutes));
  const mUnit = isVi ? 'p' : 'm';
  const hUnit = isVi ? 'g' : 'h';
  if (safe < 60) return `${safe}${mUnit}`;
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return m === 0 ? `${h}${hUnit}` : `${h}${hUnit} ${m}${mUnit}`;
}

function formatHoursDecimal(minutes: number, isVi: boolean): string {
  const safe = Math.max(0, minutes);
  const mUnit = isVi ? 'p' : 'm';
  const hUnit = isVi ? 'g' : 'h';
  if (safe === 0) return `0${hUnit}`;
  if (safe < 60) return `${Math.round(safe)}${mUnit}`;
  return `${(safe / 60).toFixed(1)}${hUnit}`;
}

function formatShortDate(isoDate: string, isVi: boolean): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  const mIdx = Number.parseInt(parts[1], 10) - 1;
  const day = Number.parseInt(parts[2], 10);
  if (isVi) {
    return `${day}/${mIdx + 1}`;
  }
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  return `${monthNames[mIdx] ?? parts[1]} ${day}`;
}

function formatHourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function getIntegrityTone(
  score: number,
  isVi: boolean
): {
  label: string;
  badgeClass: string;
  textClass: string;
} {
  if (score >= 85) {
    return {
      label: isVi ? 'Tập trung sâu' : 'Deep Flow',
      badgeClass: 'bg-sage/25 text-sage-dark',
      textClass: 'text-sage-dark',
    };
  }
  if (score >= 65) {
    return {
      label: isVi ? 'Ổn định' : 'Steady',
      badgeClass: 'bg-honey/45 text-espresso',
      textClass: 'text-espresso',
    };
  }
  return {
    label: isVi ? 'Phân tán' : 'Fragmented',
    badgeClass: 'bg-terracotta/20 text-terracotta-dark',
    textClass: 'text-terracotta-dark',
  };
}

function getStatusPill(
  status: FocusSessionStatus,
  isVi: boolean
): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'COMPLETED':
      return {
        label: isVi ? 'Hoàn thành' : 'Completed',
        className: 'bg-sage/25 text-sage-dark border-sage/40',
      };
    case 'MINDFUL_ABORT':
      return {
        label: isVi ? 'Dừng chánh niệm' : 'Mindful Abort',
        className: 'bg-honey/40 text-espresso border-honey',
      };
    case 'FAILED':
      return {
        label: isVi ? 'Gián đoạn' : 'Interrupted',
        className: 'bg-terracotta/15 text-terracotta-dark border-terracotta/30',
      };
  }
}

function getHeatmapCellStyle(item: PeakHourIntegrityItem): {
  bg: string;
  text: string;
  border: string;
} {
  if (item.sessions === 0) {
    return {
      bg: '#FAF6F0',
      text: '#9B8C81',
      border: '#E6D5B8',
    };
  }
  if (item.averageIntegrity >= 88) {
    return {
      bg: item.sessions >= 3 ? '#6E8056' : '#8DA074',
      text: '#FAF6F0',
      border: '#5E6F49',
    };
  }
  if (item.averageIntegrity >= 72) {
    return {
      bg: '#A3B18A',
      text: '#3D322C',
      border: '#7B8B63',
    };
  }
  if (item.averageIntegrity >= 55) {
    return {
      bg: '#F2CC8F',
      text: '#3D322C',
      border: '#D7AE6E',
    };
  }
  return {
    bg: '#E89B84',
    text: '#3D322C',
    border: '#E07A5F',
  };
}

export const StatsModal: React.FC<StatsModalProps> = ({
  isOpen: isOpenProp,
  onClose: onCloseProp,
}) => {
  const activeSheet = useFocusStore((s) => s.activeSheet);
  const setActiveSheet = useFocusStore((s) => s.setActiveSheet);
  const focusTags = useFocusStore((s) => s.focusTags);
  const { lang, t } = useT();
  const isVi = lang === 'vi';

  const isOpen = isOpenProp ?? activeSheet === 'stats';
  const handleClose = useCallback(() => {
    if (onCloseProp) {
      onCloseProp();
    } else {
      setActiveSheet('none');
    }
  }, [onCloseProp, setActiveSheet]);

  const [rangeDays, setRangeDays] = useState<7 | 30>(7);
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<DailyFocusTotal | null>(null);
  const [hoveredHour, setHoveredHour] = useState<PeakHourIntegrityItem | null>(
    null
  );

  const fetchAnalytics = useCallback(async (days: 7 | 30) => {
    if (!window.focusApi) {
      setError('Desktop analytics bridge is unavailable.');
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      const result = await window.focusApi.getAnalytics(days);
      setData(result);
      setHoveredDay(null);
      setHoveredHour(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to load analytics data.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      void fetchAnalytics(rangeDays);
    }
  }, [isOpen, rangeDays, fetchAnalytics]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleClose]);

  const tagMap = useMemo(() => {
    const map = new Map<string, { name: string; colorHex: string }>();
    for (const tag of focusTags) {
      map.set(tag.id, { name: tag.name, colorHex: tag.colorHex });
    }
    return map;
  }, [focusTags]);

  const totalTagMinutes = useMemo(() => {
    if (!data) return 0;
    return data.tagDistribution.reduce((sum, item) => sum + item.minutes, 0);
  }, [data]);

  const peakHour = useMemo(() => {
    if (!data) return null;
    const activeHours = data.peakHoursHeatmap.filter((h) => h.sessions > 0);
    if (activeHours.length === 0) return null;
    return activeHours.reduce((best, curr) => {
      const bestScore = best.averageIntegrity * Math.log2(best.totalMinutes + 2);
      const currScore = curr.averageIntegrity * Math.log2(curr.totalMinutes + 2);
      return currScore > bestScore ? curr : best;
    });
  }, [data]);

  const chartStats = useMemo(() => {
    const totals = data?.dailyTotals ?? [];
    const rawMax = totals.reduce((m, d) => Math.max(m, d.minutes), 0);
    const maxMinutes = Math.max(30, Math.ceil(rawMax / 30) * 30);
    const rangeTotalMinutes = totals.reduce((s, d) => s + d.minutes, 0);
    return { totals, maxMinutes, rangeTotalMinutes };
  }, [data]);

  const kpis = data?.kpis;
  const integrityTone = getIntegrityTone(
    kpis?.averageIntegrityScore ?? 100,
    isVi
  );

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
            aria-label={isVi ? 'Thống kê Tập trung Sâu' : 'Deep Work Analytics'}
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 18, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            className="relative z-10 flex h-[min(640px,calc(100vh-3.5rem))] w-full max-w-[860px] flex-col overflow-hidden rounded-3xl border border-oak bg-cream shadow-2xl"
          >
            {/* Header */}
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-oak/80 bg-cream-soft/90 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sage/25 text-sage-dark">
                  <BarChart3 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-espresso">
                    {isVi ? 'Thống kê Tập trung Sâu' : 'Deep Work Analytics'}
                  </h2>
                  <p className="text-xs text-mocha">
                    {isVi
                      ? 'Thời lượng tập trung, độ toàn vẹn chú ý & khung giờ vàng'
                      : 'Focus duration, attention integrity & peak cognitive hours'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded-2xl border border-oak bg-cream p-0.5">
                  {([7, 30] as const).map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => setRangeDays(days)}
                      className={`rounded-xl px-3 py-1 font-display text-xs font-bold transition-colors ${
                        rangeDays === days
                          ? 'bg-espresso text-cream shadow-2xs'
                          : 'text-mocha hover:text-espresso'
                      }`}
                    >
                      {days === 7 ? t.chart7d : t.chart30d}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => void fetchAnalytics(rangeDays)}
                  disabled={isLoading}
                  title={isVi ? 'Làm mới thống kê' : 'Refresh analytics'}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha hover:bg-oak/45 hover:text-espresso disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                  />
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  title={t.close}
                  className="flex h-8 w-8 items-center justify-center rounded-xl border border-oak bg-cream text-mocha hover:bg-oak/45 hover:text-espresso"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </header>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              {isLoading && !data ? (
                <div className="flex h-64 flex-col items-center justify-center gap-2 text-mocha">
                  <Loader2 className="h-6 w-6 animate-spin text-terracotta" />
                  <p className="font-display text-sm font-semibold">
                    {isVi
                      ? 'Đang tổng hợp dữ liệu tập trung…'
                      : 'Brewing your focus insights…'}
                  </p>
                </div>
              ) : error ? (
                <div className="rounded-2xl border border-terracotta/40 bg-terracotta/10 p-4 text-sm text-terracotta-dark">
                  {error}
                </div>
              ) : data && kpis ? (
                <div className="space-y-5">
                  {/* KPI Cards */}
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                      <div className="flex items-center justify-between text-mocha">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {t.kpiToday}
                        </span>
                        <Clock className="h-4 w-4 text-terracotta" />
                      </div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-espresso">
                        {formatHoursDecimal(kpis.todayFocusMinutes, isVi)}
                      </div>
                      <div className="mt-1 text-[11px] text-mocha">
                        {t.kpiWeek}:{' '}
                        <strong className="text-espresso">
                          {formatHoursDecimal(kpis.weekFocusMinutes, isVi)}
                        </strong>
                      </div>
                      <div className="text-[10px] text-mocha/85">
                        {t.kpiAllTime}:{' '}
                        {formatHoursDecimal(kpis.allTimeFocusMinutes, isVi)}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                      <div className="flex items-center justify-between text-mocha">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {t.kpiStreak}
                        </span>
                        <Flame className="h-4 w-4 text-terracotta" />
                      </div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-espresso">
                        {kpis.currentStreak}{' '}
                        <span className="text-sm font-semibold text-mocha">
                          {t.days}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-mocha">
                        {isVi ? 'Kỷ lục' : 'Best'}:{' '}
                        <strong className="text-espresso">
                          {kpis.longestStreak} {t.days}
                        </strong>
                      </div>
                      <div className="text-[10px] text-sage-dark">
                        +{Math.min(50, kpis.currentStreak * 10)}%{' '}
                        {isVi ? `thưởng ${t.socks}` : 'Sock bonus'}
                      </div>
                    </div>

                    <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                      <div className="flex items-center justify-between text-mocha">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {t.kpiIntegrity}
                        </span>
                        <ShieldCheck className="h-4 w-4 text-sage-dark" />
                      </div>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <span
                          className={`font-display text-2xl font-bold ${integrityTone.textClass}`}
                        >
                          {Math.round(kpis.averageIntegrityScore)}
                        </span>
                        <span className="text-xs font-semibold text-mocha">
                          / 100
                        </span>
                      </div>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${integrityTone.badgeClass}`}
                      >
                        {integrityTone.label}
                      </span>
                    </div>

                    <div className="rounded-2xl border border-oak bg-cream-soft p-3.5">
                      <div className="flex items-center justify-between text-mocha">
                        <span className="text-[11px] font-bold uppercase tracking-wider">
                          {t.kpiCompleted}
                        </span>
                        <Award className="h-4 w-4 text-terracotta" />
                      </div>
                      <div className="mt-1.5 font-display text-2xl font-bold text-espresso">
                        {kpis.completedSessions}
                      </div>
                      <div className="mt-1 text-[11px] text-mocha">
                        <strong className="text-espresso">
                          {kpis.totalSocksEarned}
                        </strong>{' '}
                        {t.socks} •{' '}
                        <strong className="text-terracotta-dark">
                          {kpis.totalScarvesEarned}
                        </strong>{' '}
                        {t.scarves}
                      </div>
                      <div className="text-[10px] text-mocha/85">
                        {isVi
                          ? `Trong ${rangeDays} ngày qua`
                          : `In last ${rangeDays} days`}
                      </div>
                    </div>
                  </div>

                  {/* Daily Focus Duration SVG Bar Chart */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display text-sm font-bold text-espresso">
                          {isVi
                            ? `Thời lượng tập trung (${rangeDays} ngày)`
                            : `${rangeDays}-Day Focus Duration`}
                        </h3>
                        <p className="text-[11px] text-mocha">
                          {isVi ? 'Tổng kỳ này: ' : 'Total in period: '}
                          <strong className="text-espresso">
                            {formatMinutesShort(
                              chartStats.rangeTotalMinutes,
                              isVi
                            )}
                          </strong>
                        </p>
                      </div>

                      <div className="rounded-xl border border-oak/75 bg-cream px-3 py-1 text-xs">
                        {hoveredDay ? (
                          <span className="text-espresso">
                            <strong>
                              {formatShortDate(hoveredDay.date, isVi)}
                            </strong>
                            : {formatMinutesShort(hoveredDay.minutes, isVi)} •{' '}
                            {hoveredDay.sessions}{' '}
                            {isVi
                              ? 'phiên'
                              : `session${hoveredDay.sessions === 1 ? '' : 's'}`}
                            {hoveredDay.sessions > 0
                              ? ` • ${t.integrity} ${Math.round(hoveredDay.averageIntegrity)}`
                              : ''}
                          </span>
                        ) : (
                          <span className="text-mocha">
                            {isVi
                              ? 'Di chuột vào cột để xem chi tiết từng ngày'
                              : 'Hover any bar for daily breakdown'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 w-full">
                      <svg
                        viewBox="0 0 680 186"
                        className="h-44 w-full overflow-visible"
                        role="img"
                        aria-label={`${rangeDays}-day focus duration bar chart`}
                      >
                        {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                          const y = 148 - frac * 124;
                          const labelMin = Math.round(
                            chartStats.maxMinutes * frac
                          );
                          return (
                            <g key={frac}>
                              <line
                                x1={42}
                                x2={668}
                                y1={y}
                                y2={y}
                                stroke="#E6D5B8"
                                strokeDasharray={frac === 0 ? undefined : '3 4'}
                                strokeWidth={1}
                              />
                              <text
                                x={35}
                                y={y + 3}
                                textAnchor="end"
                                fontSize={10}
                                fill="#6D5D53"
                              >
                                {labelMin}
                                {isVi ? 'p' : 'm'}
                              </text>
                            </g>
                          );
                        })}

                        {chartStats.totals.map((day, idx) => {
                          const count = Math.max(1, chartStats.totals.length);
                          const plotW = 620;
                          const stepW = plotW / count;
                          const barW = Math.max(
                            6,
                            Math.min(34, stepW * (count <= 7 ? 0.52 : 0.68))
                          );
                          const x = 45 + idx * stepW + (stepW - barW) / 2;
                          const barH =
                            day.minutes > 0
                              ? Math.max(
                                  4,
                                  (day.minutes / chartStats.maxMinutes) * 124
                                )
                              : 2;
                          const y = 148 - barH;
                          const isHovered = hoveredDay?.date === day.date;
                          const fill =
                            day.minutes === 0
                              ? '#E6D5B8'
                              : isHovered
                                ? '#C86348'
                                : day.averageIntegrity >= 85
                                  ? '#7B8B63'
                                  : '#E07A5F';

                          const showXLabel =
                            count <= 7 ||
                            idx === 0 ||
                            idx === count - 1 ||
                            idx % 5 === 0;

                          return (
                            <g
                              key={day.date}
                              onMouseEnter={() => setHoveredDay(day)}
                              onMouseLeave={() => setHoveredDay(null)}
                              className="cursor-pointer"
                            >
                              <rect
                                x={45 + idx * stepW}
                                y={20}
                                width={stepW}
                                height={140}
                                fill="transparent"
                              />
                              <rect
                                x={x}
                                y={y}
                                width={barW}
                                height={barH}
                                rx={Math.min(6, barW / 2)}
                                fill={fill}
                                opacity={hoveredDay && !isHovered ? 0.65 : 1}
                              />
                              {showXLabel && (
                                <text
                                  x={x + barW / 2}
                                  y={168}
                                  textAnchor="middle"
                                  fontSize={10}
                                  fontWeight={isHovered ? 700 : 500}
                                  fill={isHovered ? '#3D322C' : '#6D5D53'}
                                >
                                  {formatShortDate(day.date, isVi)}
                                </text>
                              )}
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  {/* Two-Column: Tag Distribution + Peak Focus Hours Heatmap */}
                  <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                    {/* Tag Distribution */}
                    <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Tag className="h-4 w-4 text-terracotta" />
                          <h3 className="font-display text-sm font-bold text-espresso">
                            {t.tagDistribution}
                          </h3>
                        </div>
                        <span className="text-[11px] font-semibold text-mocha">
                          {data.tagDistribution.length}{' '}
                          {isVi ? 'nhóm' : 'categories'}
                        </span>
                      </div>

                      {data.tagDistribution.length === 0 ? (
                        <div className="mt-6 rounded-xl border border-dashed border-oak-dark/60 bg-cream/70 p-5 text-center text-xs text-mocha">
                          {isVi
                            ? 'Hoàn thành phiên tập trung đầu tiên để xem phân bổ theo nhãn.'
                            : 'Complete your first focus session to see time by tag.'}
                        </div>
                      ) : (
                        <div className="mt-3 space-y-2.5">
                          {data.tagDistribution.map((item) => {
                            const pct =
                              totalTagMinutes > 0
                                ? Math.round(
                                    (item.minutes / totalTagMinutes) * 100
                                  )
                                : 0;
                            return (
                              <div key={item.tagId ?? 'untagged'}>
                                <div className="flex items-center justify-between text-xs">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className="h-2.5 w-2.5 rounded-full"
                                      style={{
                                        backgroundColor: item.colorHex,
                                      }}
                                    />
                                    <span className="font-bold text-espresso">
                                      {item.tagName}
                                    </span>
                                    <span className="text-[11px] text-mocha">
                                      ({item.sessions})
                                    </span>
                                  </div>
                                  <span className="font-bold tabular-nums text-espresso">
                                    {formatMinutesShort(item.minutes, isVi)}{' '}
                                    <span className="font-normal text-mocha">
                                      ({pct}%)
                                    </span>
                                  </span>
                                </div>
                                <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-oak/45">
                                  <div
                                    className="h-full rounded-full transition-all"
                                    style={{
                                      width: `${Math.max(4, pct)}%`,
                                      backgroundColor: item.colorHex,
                                    }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Peak Focus Hours Heatmap (24 Hours) */}
                    <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-4 w-4 text-sage-dark" />
                          <h3 className="font-display text-sm font-bold text-espresso">
                            {t.peakHours}
                          </h3>
                        </div>
                        {peakHour && (
                          <span className="rounded-full bg-sage/25 px-2.5 py-0.5 text-[10px] font-bold text-sage-dark">
                            {isVi ? 'Tốt nhất' : 'Best'}:{' '}
                            {formatHourLabel(peakHour.hour)}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-[11px] text-mocha">
                        {hoveredHour
                          ? hoveredHour.sessions > 0
                            ? `${formatHourLabel(hoveredHour.hour)}–${formatHourLabel((hoveredHour.hour + 1) % 24)} • ${hoveredHour.sessions} ${isVi ? 'phiên' : 'session(s)'} • ${formatMinutesShort(hoveredHour.totalMinutes, isVi)} • ${t.integrity} ${Math.round(hoveredHour.averageIntegrity)}/100`
                            : `${formatHourLabel(hoveredHour.hour)} — ${isVi ? 'Chưa có phiên nào trong giờ này.' : 'No focus sessions logged at this hour yet.'}`
                          : isVi
                            ? 'Mỗi ô giờ thể hiện điểm tập trung trung bình của bạn.'
                            : 'Each hour block reflects your average Focus Integrity Score.'}
                      </p>

                      <div className="mt-3 grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                        {data.peakHoursHeatmap.map((item) => {
                          const style = getHeatmapCellStyle(item);
                          const isHovered = hoveredHour?.hour === item.hour;
                          return (
                            <button
                              key={item.hour}
                              type="button"
                              onMouseEnter={() => setHoveredHour(item)}
                              onMouseLeave={() => setHoveredHour(null)}
                              onFocus={() => setHoveredHour(item)}
                              style={{
                                backgroundColor: style.bg,
                                color: style.text,
                                borderColor: isHovered
                                  ? '#3D322C'
                                  : style.border,
                              }}
                              className="flex flex-col items-center justify-center rounded-xl border py-1.5 text-center transition-transform hover:scale-105"
                            >
                              <span className="text-[10px] font-bold tabular-nums">
                                {String(item.hour).padStart(2, '0')}h
                              </span>
                              <span className="text-[9px] font-semibold opacity-90">
                                {item.sessions > 0
                                  ? `${Math.round(item.averageIntegrity)}`
                                  : '·'}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[10px] text-mocha">
                        <span>
                          {isVi ? 'Chất lượng tập trung:' : 'Integrity quality:'}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1">
                            <span className="h-2.5 w-2.5 rounded-xs border border-oak bg-cream" />
                            {isVi ? 'Trống' : 'None'}
                          </span>
                          <span className="flex items-center gap-1">
                            <span
                              className="h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: '#E89B84' }}
                            />
                            &lt;55
                          </span>
                          <span className="flex items-center gap-1">
                            <span
                              className="h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: '#F2CC8F' }}
                            />
                            55–71
                          </span>
                          <span className="flex items-center gap-1">
                            <span
                              className="h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: '#A3B18A' }}
                            />
                            72–87
                          </span>
                          <span className="flex items-center gap-1">
                            <span
                              className="h-2.5 w-2.5 rounded-xs"
                              style={{ backgroundColor: '#6E8056' }}
                            />
                            88+
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Session History Log */}
                  <div className="rounded-2xl border border-oak bg-cream-soft p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-bold text-espresso">
                        {t.sessionHistory}
                      </h3>
                      <span className="text-[11px] font-semibold text-mocha">
                        {data.sessionHistory.length}{' '}
                        {isVi ? 'phiên' : 'logged'}
                      </span>
                    </div>

                    {data.sessionHistory.length === 0 ? (
                      <div className="mt-3 rounded-xl border border-dashed border-oak-dark/60 bg-cream/70 p-6 text-center text-xs text-mocha">
                        {isVi
                          ? `Chưa có phiên nào trong ${rangeDays} ngày qua. Hãy bắt đầu tập trung cùng Bean nhé!`
                          : `No sessions recorded in the last ${rangeDays} days. Start a focus session with Bean to build your Deep Work log!`}
                      </div>
                    ) : (
                      <div className="mt-3 max-h-60 space-y-2 overflow-y-auto pr-1">
                        {data.sessionHistory.map((session) => {
                          const tag = session.tagId
                            ? tagMap.get(session.tagId)
                            : undefined;
                          const pill = getStatusPill(session.status, isVi);
                          const scoreTone = getIntegrityTone(
                            session.integrityScore,
                            isVi
                          );

                          return (
                            <div
                              key={session.sessionId}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-oak/75 bg-cream px-3.5 py-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {tag && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-oak/70 bg-cream-soft px-2 py-0.5 text-[10px] font-bold text-espresso">
                                      <span
                                        className="h-2 w-2 rounded-full"
                                        style={{
                                          backgroundColor: tag.colorHex,
                                        }}
                                      />
                                      {tag.name}
                                    </span>
                                  )}
                                  <span className="rounded-full bg-oak/45 px-2 py-0.5 text-[10px] font-semibold text-mocha">
                                    {session.mode === 'FLOWTIME'
                                      ? t.flowtime
                                      : t.countdown}
                                  </span>
                                  <span
                                    className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${pill.className}`}
                                  >
                                    {pill.label}
                                  </span>
                                </div>

                                <p className="mt-1 truncate text-xs font-bold text-espresso">
                                  {session.microIntention?.trim() ||
                                    (isVi
                                      ? 'Phiên tập trung tĩnh lặng'
                                      : 'Quiet Deep Work Session')}
                                </p>
                                <p className="text-[10px] text-mocha">
                                  {formatShortDate(session.localDate, isVi)}{' '}
                                  {isVi ? 'lúc' : 'at'}{' '}
                                  {formatHourLabel(session.startHour)}
                                  {session.deepFocusEnabled
                                    ? isVi
                                      ? ' • Bật Khiên Tập Trung'
                                      : ' • Deep Focus Shield On'
                                    : ''}
                                </p>
                              </div>

                              <div className="flex shrink-0 items-center gap-3 text-right">
                                <div>
                                  <div className="font-display text-sm font-bold text-espresso">
                                    {formatMinutesShort(
                                      session.actualMinutes,
                                      isVi
                                    )}
                                  </div>
                                  <div
                                    className={`text-[10px] font-bold ${scoreTone.textClass}`}
                                  >
                                    {t.integrity} {session.integrityScore}
                                  </div>
                                </div>
                                <div className="min-w-[68px] rounded-xl bg-cream-soft px-2 py-1 text-[10px] font-bold text-mocha">
                                  <div className="text-espresso">
                                    +{session.socksEarned} {t.socks}
                                  </div>
                                  {session.scarvesEarned > 0 && (
                                    <div className="text-terracotta-dark">
                                      +{session.scarvesEarned} {t.scarves}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ) : null}
            </div>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
};
