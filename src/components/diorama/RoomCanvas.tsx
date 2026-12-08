import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'framer-motion';
import type { BeanState, FurnitureDef, Placement, RoomDef, RoomSlotDef } from '../../core/types';
import { getFurnitureById, getRoomById, ROOMS } from '../../data/catalog';
import { BeanActor } from './BeanActor';

export type CircadianOverride =
  | 'auto'
  | 'dawn'
  | 'morning'
  | 'afternoon'
  | 'golden'
  | 'night';

export interface RoomCanvasProps {
  roomId: string;
  placements: Placement[];
  beanState: BeanState;
  knittingProgress?: number;
  equippedSkinId?: string;
  equippedHeadId?: string | null;
  equippedFaceId?: string | null;
  equippedBodyId?: string | null;
  decorateMode?: boolean;
  selectedSlotId?: string | null;
  onSelectSlot?: (slotId: string) => void;
  isBreakBreathing?: boolean;
  ecoPaused?: boolean;
  /** Optional lighting override from Settings ('auto' follows real local hour). */
  circadianOverride?: CircadianOverride;
  /** Optional 0..23 hour override for preview/testing circadian lighting. */
  circadianHourOverride?: number;
  className?: string;
}

type CircadianPeriod = 'dawn' | 'morning' | 'afternoon' | 'golden' | 'night';

interface CircadianTheme {
  period: CircadianPeriod;
  label: string;
  skyTop: string;
  skyBottom: string;
  hillFar: string;
  hillNear: string;
  ambientOverlay: string;
  ambientOpacity: number;
  sunBeamColor: string;
  sunBeamOpacity: number;
  lampGlowOpacity: number;
  showMoon: boolean;
  showStars: boolean;
  sunPosition: { cx: number; cy: number; color: string };
}

const OUTLINE = '#3D322C';

const CIRCADIAN_OVERRIDE_HOUR: Record<
  Exclude<CircadianOverride, 'auto'>,
  number
> = {
  dawn: 6,
  morning: 10,
  afternoon: 14,
  golden: 18,
  night: 22,
};

function resolveCircadianTheme(hour: number): CircadianTheme {
  const h = ((hour % 24) + 24) % 24;

  if (h >= 5 && h < 8) {
    return {
      period: 'dawn',
      label: 'Dawn',
      skyTop: '#E5B2A1',
      skyBottom: '#FBE4CE',
      hillFar: '#B8A8A0',
      hillNear: '#939E82',
      ambientOverlay: '#F2B89B',
      ambientOpacity: 0.08,
      sunBeamColor: '#FFE5C4',
      sunBeamOpacity: 0.16,
      lampGlowOpacity: 0.25,
      showMoon: false,
      showStars: false,
      sunPosition: { cx: 430, cy: 195, color: '#FFD9A8' },
    };
  }

  if (h >= 8 && h < 12) {
    return {
      period: 'morning',
      label: 'Morning',
      skyTop: '#B8D4E8',
      skyBottom: '#F5EFE2',
      hillFar: '#A9BEAB',
      hillNear: '#8FA77F',
      ambientOverlay: '#FFF6E5',
      ambientOpacity: 0.04,
      sunBeamColor: '#FFF7DF',
      sunBeamOpacity: 0.22,
      lampGlowOpacity: 0,
      showMoon: false,
      showStars: false,
      sunPosition: { cx: 455, cy: 132, color: '#FFF2C2' },
    };
  }

  if (h >= 12 && h < 17) {
    return {
      period: 'afternoon',
      label: 'Afternoon',
      skyTop: '#A9CBE2',
      skyBottom: '#F8F0DC',
      hillFar: '#A3B6A0',
      hillNear: '#869F77',
      ambientOverlay: '#F7E7C8',
      ambientOpacity: 0.05,
      sunBeamColor: '#FFEFCA',
      sunBeamOpacity: 0.18,
      lampGlowOpacity: 0,
      showMoon: false,
      showStars: false,
      sunPosition: { cx: 540, cy: 118, color: '#FFF0B8' },
    };
  }

  if (h >= 17 && h < 20) {
    return {
      period: 'golden',
      label: 'Golden Hour',
      skyTop: '#D98E6C',
      skyBottom: '#F6CF92',
      hillFar: '#A28574',
      hillNear: '#7F7F63',
      ambientOverlay: '#E89B5B',
      ambientOpacity: 0.13,
      sunBeamColor: '#F7BE72',
      sunBeamOpacity: 0.24,
      lampGlowOpacity: 0.52,
      showMoon: false,
      showStars: false,
      sunPosition: { cx: 570, cy: 188, color: '#FFD084' },
    };
  }

  return {
    period: 'night',
    label: 'Cozy Night',
    skyTop: '#263047',
    skyBottom: '#465370',
    hillFar: '#323B52',
    hillNear: '#29343E',
    ambientOverlay: '#1F273B',
    ambientOpacity: 0.22,
    sunBeamColor: '#B8C9E8',
    sunBeamOpacity: 0.06,
    lampGlowOpacity: 0.88,
    showMoon: true,
    showStars: true,
    sunPosition: { cx: 558, cy: 116, color: '#F6E5B8' },
  };
}

function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVis = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  return hidden;
}

function useCurrentHour(override?: number): number {
  const [hour, setHour] = useState<number>(() =>
    typeof override === 'number' ? override : new Date().getHours()
  );

  useEffect(() => {
    if (typeof override === 'number') {
      setHour(override);
      return;
    }
    const update = () => setHour(new Date().getHours());
    update();
    const id = window.setInterval(update, 60_000);
    return () => window.clearInterval(id);
  }, [override]);

  return typeof override === 'number' ? override : hour;
}

// ============================================================================
// Soft Fascination 4-4-6 Breathing Guide Overlay (for BREAK Phase)
// ============================================================================

const BREATH_CYCLE_SEC = 14; // 4s Inhale + 4s Hold + 6s Exhale

const BreakBreathingOverlay: React.FC<{ ecoPaused: boolean }> = ({
  ecoPaused,
}) => {
  const [tickSec, setTickSec] = useState(0);

  useEffect(() => {
    if (ecoPaused) return;
    const id = window.setInterval(() => {
      setTickSec((prev) => (prev + 1) % BREATH_CYCLE_SEC);
    }, 1000);
    return () => window.clearInterval(id);
  }, [ecoPaused]);

  const phaseInfo = useMemo(() => {
    if (tickSec < 4) {
      return {
        label: 'Breathe in slowly',
        remaining: 4 - tickSec,
        targetScale: 1.24,
        ringOpacity: 0.72,
      };
    }
    if (tickSec < 8) {
      return {
        label: 'Hold gently',
        remaining: 8 - tickSec,
        targetScale: 1.24,
        ringOpacity: 0.85,
      };
    }
    return {
      label: 'Exhale softly',
      remaining: 14 - tickSec,
      targetScale: 0.88,
      ringOpacity: 0.45,
    };
  }, [tickSec]);

  return (
    <div className="pointer-events-none absolute inset-x-0 top-5 z-30 flex justify-center">
      <div className="flex items-center gap-4 rounded-3xl border border-oak/80 bg-cream/85 px-5 py-3 shadow-sm backdrop-blur-md">
        <div className="relative flex h-12 w-12 items-center justify-center">
          <motion.span
            className="absolute inset-0 rounded-full bg-sage/35"
            animate={
              ecoPaused
                ? { scale: 1, opacity: 0.5 }
                : {
                    scale: phaseInfo.targetScale,
                    opacity: phaseInfo.ringOpacity,
                  }
            }
            transition={{ duration: 1.1, ease: 'easeInOut' }}
          />
          <motion.span
            className="relative flex h-8 w-8 items-center justify-center rounded-full bg-sage text-xs font-bold text-cream"
            animate={
              ecoPaused
                ? { scale: 1 }
                : { scale: phaseInfo.targetScale * 0.9 }
            }
            transition={{ duration: 1.1, ease: 'easeInOut' }}
          >
            {phaseInfo.remaining}
          </motion.span>
        </div>

        <div className="text-left">
          <p className="font-display text-sm font-bold text-espresso">
            {phaseInfo.label}
          </p>
          <p className="text-[11px] font-semibold text-mocha">
            4-4-6 Soft Fascination Break
          </p>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// Steam & Glow Micro-Helpers
// ============================================================================

const GentleSteam: React.FC<{
  x: number;
  y: number;
  ecoPaused: boolean;
}> = ({ x, y, ecoPaused }) => (
  <motion.g
    animate={
      ecoPaused
        ? { opacity: 0.4, y: 0 }
        : { opacity: [0.2, 0.65, 0.2], y: [2, -7, 2] }
    }
    transition={
      ecoPaused
        ? { duration: 0.2 }
        : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
    }
  >
    <path
      d={`M ${x - 5} ${y} Q ${x - 9} ${y - 8} ${x - 4} ${y - 16}`}
      stroke="#FAF6F0"
      strokeWidth="2.4"
      strokeLinecap="round"
      fill="none"
    />
    <path
      d={`M ${x + 5} ${y - 2} Q ${x + 9} ${y - 10} ${x + 4} ${y - 19}`}
      stroke="#FAF6F0"
      strokeWidth="2.2"
      strokeLinecap="round"
      fill="none"
    />
  </motion.g>
);

// ============================================================================
// 32 Hand-Crafted Cozy Furniture SVG Illustrations
// ============================================================================

const FurnitureIllustration: React.FC<{
  furniture: FurnitureDef;
  slot: RoomSlotDef;
  lampGlowOpacity: number;
  ecoPaused: boolean;
}> = ({ furniture, slot, lampGlowOpacity, ecoPaused }) => {
  const v = furniture.svgVariant;
  const w = slot.width;
  const h = slot.height;
  const accent = furniture.accentColor;
  const glowOn = lampGlowOpacity > 0.1;

  switch (v) {
    // ========================================================================
    // OFFICE (8 variants)
    // ========================================================================
    case 'woven_rug':
      return (
        <g>
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.48} ry={h * 0.4} fill="#E6D5B8" stroke={OUTLINE} strokeWidth="2.6" />
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.4} ry={h * 0.31} fill="#FAF6F0" stroke={accent} strokeWidth="3.5" strokeDasharray="10 6" />
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.27} ry={h * 0.2} fill={accent} opacity={0.28} />
          {/* Little fringe tassels on left & right */}
          {[-14, -4, 6, 16].map((dy) => (
            <g key={dy} stroke="#CBB28B" strokeWidth="2.6" strokeLinecap="round">
              <line x1={6} y1={h * 0.56 + dy} x2={16} y2={h * 0.56 + dy} />
              <line x1={w - 16} y1={h * 0.56 + dy} x2={w - 6} y2={h * 0.56 + dy} />
            </g>
          ))}
        </g>
      );

    case 'oak_bookshelf':
      return (
        <g>
          {/* Main wooden cabinet frame */}
          <rect x="10" y="10" width={w - 20} height={h - 14} rx="8" fill="#C9A276" stroke={OUTLINE} strokeWidth="3" />
          <rect x="20" y="22" width={w - 40} height={h - 38} rx="4" fill="#8C6748" />
          {/* Shelves */}
          {[76, 134, 192].map((sy) => (
            <rect key={sy} x="18" y={sy} width={w - 36} height="9" fill="#DFBE95" stroke={OUTLINE} strokeWidth="2" />
          ))}
          {/* Row 1 books */}
          <rect x="26" y="34" width="14" height="42" rx="2" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="42" y="40" width="12" height="36" rx="2" fill="#A3B18A" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="56" y="32" width="16" height="44" rx="2" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="74" y="42" width="13" height="34" rx="2" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Leaning book */}
          <rect x="102" y="39" width="13" height="37" rx="2" fill="#6D5D53" stroke={OUTLINE} strokeWidth="1.8" transform="rotate(-14 108 58)" />
          {/* Row 2 books + tiny plant */}
          <rect x="28" y="92" width="15" height="42" rx="2" fill="#8EA274" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="45" y="98" width="12" height="36" rx="2" fill="#E6D5B8" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="60" y="94" width="16" height="40" rx="2" fill="#D68B6B" stroke={OUTLINE} strokeWidth="1.8" />
          <path d="M 102 120 L 122 120 L 118 134 L 106 134 Z" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
          <circle cx="112" cy="113" r="8" fill="#A3B18A" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Row 3 stacked horizontal books & woven box */}
          <rect x="26" y="176" width="46" height="14" rx="3" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="30" y="162" width="38" height="14" rx="3" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="86" y="156" width="46" height="35" rx="5" fill="#E6D5B8" stroke={OUTLINE} strokeWidth="2" />
          <line x1="100" y1="168" x2="118" y2="168" stroke={OUTLINE} strokeWidth="2.4" strokeLinecap="round" />
          {/* Bottom cubby */}
          <rect x="28" y="210" width="52" height="34" rx="5" fill="#DFC39D" stroke={OUTLINE} strokeWidth="2" />
          <rect x="88" y="210" width="44" height="34" rx="5" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2" />
        </g>
      );

    case 'corkboard':
      return (
        <g>
          <rect x="8" y="8" width={w - 16} height={h - 16} rx="8" fill="#C99E72" stroke={OUTLINE} strokeWidth="2.8" />
          <rect x="16" y="16" width={w - 32} height={h - 32} rx="4" fill="#DFB889" />
          {/* Pinned botanical card */}
          <rect x="24" y="24" width="32" height="40" rx="2" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.6" transform="rotate(-4 40 44)" />
          <path d="M 40 54 Q 36 42 42 33 Q 47 41 40 54 Z" fill="#A3B18A" />
          <circle cx="39" cy="26" r="3" fill="#E07A5F" />
          {/* Sticky note */}
          <rect x="64" y="28" width="24" height="24" rx="2" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.5" transform="rotate(5 76 40)" />
          <line x1="69" y1="36" x2="83" y2="37" stroke={OUTLINE} strokeWidth="1.5" strokeLinecap="round" />
          <line x1="69" y1="42" x2="80" y2="43" stroke={OUTLINE} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="76" cy="29" r="2.8" fill="#7B8B63" />
          {/* Tiny postcard */}
          <rect x="54" y="56" width="32" height="20" rx="2" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.4" />
          <circle cx="70" cy="58" r="2.5" fill="#E07A5F" />
        </g>
      );

    case 'writing_desk':
      return (
        <g>
          {/* Legs */}
          <rect x="20" y="64" width="14" height="90" rx="4" fill="#B68B5E" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x={w - 34} y="64" width="14" height="90" rx="4" fill="#B68B5E" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Drawer pedestal on right */}
          <rect x={w - 92} y="64" width="66" height="72" rx="5" fill="#C9A276" stroke={OUTLINE} strokeWidth="2.6" />
          <line x1={w - 90} y1="99" x2={w - 28} y2="99" stroke={OUTLINE} strokeWidth="2.2" />
          <circle cx={w - 59} cy="82" r="3.5" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.6" />
          <circle cx={w - 59} cy="118" r="3.5" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.6" />
          {/* Desk tabletop */}
          <rect x="10" y="48" width={w - 20} height="18" rx="6" fill="#E2C299" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Open notebook & cozy laptop / journal */}
          <rect x="34" y="34" width="68" height="14" rx="3" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2" />
          <line x1="68" y1="34" x2="68" y2="48" stroke={OUTLINE} strokeWidth="1.8" />
          <line x1="42" y1="40" x2="60" y2="40" stroke="#A3B18A" strokeWidth="2" strokeLinecap="round" />
          <line x1="75" y1="40" x2="94" y2="40" stroke="#E07A5F" strokeWidth="2" strokeLinecap="round" />
          {/* Pencil cup */}
          <rect x="122" y="25" width="22" height="23" rx="4" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2" />
          <line x1="128" y1="25" x2="125" y2="12" stroke="#E07A5F" strokeWidth="3" strokeLinecap="round" />
          <line x1="136" y1="25" x2="139" y2="14" stroke="#F2CC8F" strokeWidth="3" strokeLinecap="round" />
        </g>
      );

    case 'desk_lamp':
      return (
        <g>
          {/* Warm night light cone */}
          {glowOn && (
            <ellipse
              cx={w * 0.38}
              cy={h * 0.68}
              rx={w * 0.65}
              ry={h * 0.52}
              fill="#F2CC8F"
              opacity={lampGlowOpacity * 0.45}
            />
          )}
          {/* Brass base */}
          <ellipse cx={w * 0.64} cy={h - 10} rx="22" ry="7" fill="#D4A455" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Goose-neck arm */}
          <path
            d={`M ${w * 0.64} ${h - 13} Q ${w * 0.78} ${h * 0.42} ${w * 0.42} ${h * 0.25}`}
            stroke="#C49243"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <path
            d={`M ${w * 0.64} ${h - 13} Q ${w * 0.78} ${h * 0.42} ${w * 0.42} ${h * 0.25}`}
            stroke={OUTLINE}
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            opacity={0.4}
          />
          {/* Dome lampshade */}
          <path
            d={`M ${w * 0.16} ${h * 0.44} Q ${w * 0.28} ${h * 0.14} ${w * 0.56} ${h * 0.34} Z`}
            fill="#E07A5F"
            stroke={OUTLINE}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          {/* Glowing bulb */}
          <circle
            cx={w * 0.35}
            cy={h * 0.4}
            r="6"
            fill={glowOn ? '#FFF4C8' : '#F2CC8F'}
            stroke={OUTLINE}
            strokeWidth="1.6"
          />
        </g>
      );

    case 'monstera_pot':
      return (
        <g>
          {/* Terracotta pot */}
          <path d="M 24 88 L 72 88 L 64 132 L 32 132 Z" fill="#E07A5F" stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          <rect x="20" y="79" width="56" height="11" rx="4" fill="#EB8B72" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Stems */}
          <path d="M 48 80 Q 32 54 24 44 M 48 80 Q 48 44 50 26 M 48 80 Q 64 56 74 48" stroke="#6B7E52" strokeWidth="3.2" strokeLinecap="round" fill="none" />
          {/* Big lush leaves */}
          <ellipse cx="25" cy="44" rx="18" ry="13" transform="rotate(-24 25 44)" fill="#8EA274" stroke={OUTLINE} strokeWidth="2.4" />
          <ellipse cx="52" cy="27" rx="19" ry="15" transform="rotate(6 52 27)" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.4" />
          <ellipse cx="73" cy="50" rx="17" ry="12" transform="rotate(26 73 50)" fill="#7E9264" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Leaf veins */}
          <path d="M 44 27 L 60 27 M 18 42 L 32 45 M 66 49 L 80 51" stroke="#5A6C45" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      );

    case 'tea_stool':
      return (
        <g>
          {/* Stool legs */}
          <line x1="26" y1="48" x2="18" y2="82" stroke={OUTLINE} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="66" y1="48" x2="74" y2="82" stroke={OUTLINE} strokeWidth="5.5" strokeLinecap="round" />
          <line x1="26" y1="48" x2="18" y2="82" stroke="#C9A276" strokeWidth="3" strokeLinecap="round" />
          <line x1="66" y1="48" x2="74" y2="82" stroke="#C9A276" strokeWidth="3" strokeLinecap="round" />
          {/* Stool top */}
          <ellipse cx="46" cy="46" rx="32" ry="9" fill="#E6D5B8" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Matcha mug */}
          <rect x="33" y="24" width="24" height="20" rx="5" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2.2" />
          <path d="M 57 29 Q 65 29 65 35 Q 65 40 57 40" stroke={OUTLINE} strokeWidth="2.4" fill="none" />
          <ellipse cx="45" cy="25" rx="9" ry="3.2" fill="#A3B18A" />
          <GentleSteam x={45} y={19} ecoPaused={ecoPaused} />
        </g>
      );

    case 'cat_cushion':
      return (
        <g>
          {/* Plush round pet cushion */}
          <ellipse cx="75" cy="68" rx="64" ry="24" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.6" />
          <ellipse cx="75" cy="64" rx="50" ry="16" fill="#FAF6F0" opacity={0.45} />
          {/* Sleeping curled ginger cat */}
          <motion.g
            style={{ originX: '75px', originY: '62px' }}
            animate={ecoPaused ? { scaleY: 1 } : { scaleY: [1, 1.045, 1] }}
            transition={
              ecoPaused
                ? { duration: 0.2 }
                : { duration: 4.2, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            <ellipse cx="76" cy="56" rx="34" ry="20" fill="#E0945F" stroke={OUTLINE} strokeWidth="2.5" />
            {/* Ginger stripes */}
            <path d="M 62 40 Q 66 47 64 52 M 76 37 Q 79 44 77 49 M 88 40 Q 90 46 88 51" stroke="#B86B3B" strokeWidth="3" strokeLinecap="round" fill="none" />
            {/* Cat head */}
            <circle cx="52" cy="58" r="15" fill="#E8A16D" stroke={OUTLINE} strokeWidth="2.5" />
            {/* Ears */}
            <path d="M 41 47 L 44 37 L 51 44 Z" fill="#E8A16D" stroke={OUTLINE} strokeWidth="2.2" strokeLinejoin="round" />
            <path d="M 54 44 L 61 37 L 64 47 Z" fill="#E8A16D" stroke={OUTLINE} strokeWidth="2.2" strokeLinejoin="round" />
            {/* Closed sleeping eyes */}
            <path d="M 44 58 Q 47 61 50 58 M 54 58 Q 57 61 60 58" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" fill="none" />
            {/* Curled tail */}
            <path d="M 106 60 Q 118 72 95 74" stroke="#E0945F" strokeWidth="7" strokeLinecap="round" fill="none" />
            <path d="M 106 60 Q 118 72 95 74" stroke={OUTLINE} strokeWidth="2" strokeLinecap="round" fill="none" opacity={0.5} />
          </motion.g>
        </g>
      );

    // ========================================================================
    // LIVING ROOM (8 variants)
    // ========================================================================
    case 'braided_rug':
      return (
        <g>
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.48} ry={h * 0.4} fill="#E07A5F" stroke={OUTLINE} strokeWidth="2.6" />
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.39} ry={h * 0.32} fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" strokeDasharray="8 5" />
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.28} ry={h * 0.22} fill="#FAF6F0" stroke="#C86348" strokeWidth="2.4" />
          <ellipse cx={w / 2} cy={h * 0.56} rx={w * 0.16} ry={h * 0.12} fill="#A3B18A" opacity={0.65} />
        </g>
      );

    case 'brick_fireplace':
      return (
        <g>
          {/* Warm fire halo */}
          <ellipse
            cx={w / 2}
            cy={h * 0.72}
            rx={w * 0.62}
            ry={h * 0.38}
            fill="#F2A96B"
            opacity={0.18 + lampGlowOpacity * 0.34}
          />
          {/* Brick chimney body */}
          <rect x="22" y="42" width={w - 44} height={h - 46} rx="6" fill="#C9735B" stroke={OUTLINE} strokeWidth="3" />
          {/* Subtle brick courses */}
          <g stroke="#9E523D" strokeWidth="1.6" opacity={0.55}>
            <line x1="26" y1="68" x2={w - 26} y2="68" />
            <line x1="26" y1="92" x2={w - 26} y2="92" />
            <line x1="26" y1="116" x2={w - 26} y2="116" />
          </g>
          {/* Oak mantlepiece */}
          <rect x="10" y="34" width={w - 20} height="16" rx="5" fill="#B88B5E" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Little mantle candles */}
          <rect x="34" y="14" width="12" height="20" rx="2" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.8" />
          <circle cx="40" cy="10" r="3.5" fill="#F2CC8F" />
          <rect x={w - 50} y="18" width="12" height="16" rx="2" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.8" />
          <circle cx={w - 44} cy="14" r="3.2" fill="#F2CC8F" />
          {/* Firebox arch */}
          <path d={`M 50 ${h - 6} L 50 142 Q ${w / 2} 108 ${w - 50} 142 L ${w - 50} ${h - 6} Z`} fill="#3B2E29" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Firewood logs */}
          <rect x="66" y={h - 24} width="76" height="12" rx="5" fill="#7D5236" stroke={OUTLINE} strokeWidth="2" />
          {/* Animated gentle flames */}
          <motion.g
            style={{ originX: `${w / 2}px`, originY: `${h - 22}px` }}
            animate={ecoPaused ? { scaleY: 1 } : { scaleY: [0.94, 1.08, 0.96] }}
            transition={
              ecoPaused
                ? { duration: 0.2 }
                : { duration: 1.4, repeat: Infinity, ease: 'easeInOut' }
            }
          >
            <path d={`M ${w / 2 - 22} ${h - 22} Q ${w / 2 - 14} ${h - 70} ${w / 2} ${h - 78} Q ${w / 2 + 16} ${h - 68} ${w / 2 + 22} ${h - 22} Z`} fill="#E07A5F" />
            <path d={`M ${w / 2 - 12} ${h - 22} Q ${w / 2 - 6} ${h - 54} ${w / 2 + 2} ${h - 60} Q ${w / 2 + 12} ${h - 50} ${w / 2 + 12} ${h - 22} Z`} fill="#F2CC8F" />
          </motion.g>
        </g>
      );

    case 'wall_clock':
      return (
        <g>
          {/* Pendulum tail */}
          <line x1={w / 2} y1="62" x2={w / 2} y2="90" stroke="#C99E72" strokeWidth="3.5" />
          <circle cx={w / 2} cy="92" r="7" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="2" />
          {/* Round oak clock face */}
          <circle cx={w / 2} cy="40" r="34" fill="#C99E72" stroke={OUTLINE} strokeWidth="2.8" />
          <circle cx={w / 2} cy="40" r="26" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Hands */}
          <line x1={w / 2} y1="40" x2={w / 2} y2="23" stroke={OUTLINE} strokeWidth="2.6" strokeLinecap="round" />
          <line x1={w / 2} y1="40" x2={w / 2 + 13} y2="45" stroke="#E07A5F" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx={w / 2} cy="40" r="3" fill={OUTLINE} />
        </g>
      );

    case 'sage_sofa':
      return (
        <g>
          {/* Wooden feet */}
          <rect x="24" y="142" width="12" height="18" rx="3" fill="#9E7752" stroke={OUTLINE} strokeWidth="2.2" />
          <rect x={w - 36} y="142" width="12" height="18" rx="3" fill="#9E7752" stroke={OUTLINE} strokeWidth="2.2" />
          {/* Backrest */}
          <rect x="24" y="34" width={w - 48} height="78" rx="22" fill="#8E9F79" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Armrests */}
          <rect x="10" y="68" width="28" height="74" rx="12" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.8" />
          <rect x={w - 38} y="68" width="28" height="74" rx="12" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Seat cushions */}
          <rect x="34" y="96" width={(w - 72) / 2} height="48" rx="12" fill="#B2C09A" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x={38 + (w - 72) / 2} y="96" width={(w - 72) / 2} height="48" rx="12" fill="#B2C09A" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Warm accent pillow & folded terracotta throw */}
          <rect x="46" y="64" width="38" height="34" rx="9" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="2.2" transform="rotate(-10 65 81)" />
          <path d={`M ${w - 86} 94 Q ${w - 64} 88 ${w - 50} 96 L ${w - 46} 142 Q ${w - 68} 148 ${w - 84} 142 Z`} fill="#E07A5F" stroke={OUTLINE} strokeWidth="2.2" />
        </g>
      );

    case 'floor_lamp':
      return (
        <g>
          {glowOn && (
            <circle cx={w / 2} cy="54" r="70" fill="#F2CC8F" opacity={lampGlowOpacity * 0.42} />
          )}
          {/* Stand pole & tripod base */}
          <line x1={w / 2} y1="74" x2={w / 2} y2={h - 14} stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
          <line x1={w / 2} y1="74" x2={w / 2} y2={h - 14} stroke="#9E7652" strokeWidth="3.5" strokeLinecap="round" />
          <ellipse cx={w / 2} cy={h - 10} rx="24" ry="8" fill="#8C6748" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Pleated warm paper lantern shade */}
          <path d={`M 16 74 L 26 20 L ${w - 26} 20 L ${w - 16} 74 Z`} fill={glowOn ? '#FFF1C7' : '#F4E5C7'} stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d={`M 32 22 L 28 72 M ${w / 2} 22 L ${w / 2} 72 M ${w - 32} 22 L ${w - 28} 72`} stroke="#D8B986" strokeWidth="2" />
        </g>
      );

    case 'vinyl_player':
      return (
        <g>
          {/* Legs */}
          <line x1="22" y1="88" x2="16" y2="112" stroke={OUTLINE} strokeWidth="5" strokeLinecap="round" />
          <line x1={w - 22} y1="88" x2={w - 16} y2="112" stroke={OUTLINE} strokeWidth="5" strokeLinecap="round" />
          {/* Walnut console */}
          <rect x="12" y="34" width={w - 24} height="58" rx="7" fill="#9E7451" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Record sleeves inside shelf */}
          <rect x="22" y="46" width="60" height="36" rx="3" fill="#5A4334" />
          <rect x="26" y="48" width="7" height="32" fill="#E07A5F" />
          <rect x="35" y="48" width="7" height="32" fill="#F2CC8F" />
          <rect x="44" y="48" width="7" height="32" fill="#A3B18A" />
          <rect x="53" y="48" width="7" height="32" fill="#FAF6F0" />
          {/* Speaker grille */}
          <rect x="92" y="46" width="44" height="36" rx="4" fill="#E6D5B8" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Turntable platter on top */}
          <rect x="24" y="22" width="72" height="12" rx="3" fill="#4A3F3A" stroke={OUTLINE} strokeWidth="2" />
          <ellipse cx="56" cy="22" rx="24" ry="5" fill="#2A2422" />
          <ellipse cx="56" cy="22" rx="6" ry="2" fill="#E07A5F" />
        </g>
      );

    case 'coffee_table':
      return (
        <g>
          {/* Legs */}
          <rect x="28" y="54" width="12" height="36" rx="4" fill="#B5895D" stroke={OUTLINE} strokeWidth="2.4" />
          <rect x={w - 40} y="54" width="12" height="36" rx="4" fill="#B5895D" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Tabletop */}
          <rect x="12" y="42" width={w - 24} height="16" rx="8" fill="#DFBE95" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Ceramic teapot */}
          <ellipse cx="76" cy="30" rx="18" ry="13" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2.2" />
          <path d="M 94 28 Q 105 23 102 35 Q 98 38 92 36" stroke={OUTLINE} strokeWidth="2.4" fill="none" />
          <path d="M 58 29 Q 48 25 50 18" stroke={OUTLINE} strokeWidth="3.2" strokeLinecap="round" fill="none" />
          <circle cx="76" cy="15" r="4" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Tiny teacup */}
          <rect x="118" y="29" width="16" height="13" rx="4" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2" />
          <GentleSteam x={76} y={10} ecoPaused={ecoPaused} />
        </g>
      );

    case 'yarn_basket':
      return (
        <g>
          {/* Yarn skeins peeking out */}
          <circle cx="34" cy="36" r="16" fill="#E07A5F" stroke={OUTLINE} strokeWidth="2.2" />
          <circle cx="58" cy="28" r="17" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="2.2" />
          <circle cx="74" cy="40" r="15" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.2" />
          {/* Knitting needles poking out */}
          <line x1="20" y1="12" x2="54" y2="50" stroke="#C79B6B" strokeWidth="3.5" strokeLinecap="round" />
          <line x1="88" y1="14" x2="56" y2="48" stroke="#C79B6B" strokeWidth="3.5" strokeLinecap="round" />
          {/* Woven wicker basket */}
          <path d="M 14 42 L 92 42 L 82 84 Q 53 90 24 84 Z" fill="#D5AE7E" stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M 18 56 L 88 56 M 21 70 L 85 70" stroke="#A88052" strokeWidth="2.2" />
          <rect x="10" y="37" width="86" height="10" rx="5" fill="#E3C196" stroke={OUTLINE} strokeWidth="2.4" />
        </g>
      );

    // ========================================================================
    // GARDEN (8 variants)
    // ========================================================================
    case 'stepping_stones':
      return (
        <g>
          {/* Soft moss clusters */}
          <ellipse cx={w * 0.24} cy={h * 0.6} rx="52" ry="22" fill="#A3B18A" opacity={0.45} />
          <ellipse cx={w * 0.75} cy={h * 0.58} rx="56" ry="24" fill="#A3B18A" opacity={0.45} />
          {/* Smooth stepping stones */}
          <ellipse cx={w * 0.2} cy={h * 0.58} rx="48" ry="22" fill="#D6CBB8" stroke={OUTLINE} strokeWidth="2.4" />
          <ellipse cx={w * 0.5} cy={h * 0.54} rx="78" ry="30" fill="#E2D9C8" stroke={OUTLINE} strokeWidth="2.4" />
          <ellipse cx={w * 0.8} cy={h * 0.6} rx="46" ry="21" fill="#D6CBB8" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Tiny white clover flowers */}
          <circle cx={w * 0.34} cy={h * 0.4} r="3.5" fill="#FAF6F0" />
          <circle cx={w * 0.67} cy={h * 0.72} r="3.5" fill="#FAF6F0" />
          <circle cx={w * 0.69} cy={h * 0.38} r="3" fill="#F2CC8F" />
        </g>
      );

    case 'jasmine_trellis':
      return (
        <g>
          {/* Wooden lattice trellis */}
          <rect x="18" y="14" width={w - 36} height={h - 20} rx="6" fill="none" stroke="#B68B5E" strokeWidth="6" />
          <g stroke="#C69D72" strokeWidth="3">
            <line x1="56" y1="16" x2="56" y2={h - 8} />
            <line x1="94" y1="16" x2="94" y2={h - 8} />
            <line x1="132" y1="16" x2="132" y2={h - 8} />
            <line x1="20" y1="74" x2={w - 20} y2="74" />
            <line x1="20" y1="134" x2={w - 20} y2="134" />
            <line x1="20" y1="194" x2={w - 20} y2="194" />
            <line x1="20" y1="246" x2={w - 20} y2="246" />
          </g>
          {/* Climbing lush vines */}
          <path d="M 38 272 Q 66 206 46 146 Q 94 98 142 54" stroke="#6E8457" strokeWidth="5" fill="none" strokeLinecap="round" />
          <path d="M 136 272 Q 112 200 132 132 Q 86 84 44 42" stroke="#7E9465" strokeWidth="4.5" fill="none" strokeLinecap="round" />
          {/* Leaves & cream jasmine blossoms */}
          {[
            [44, 224], [68, 178], [46, 128], [88, 92], [134, 64],
            [128, 212], [116, 152], [96, 118], [62, 54], [142, 110],
          ].map(([cx, cy], idx) => (
            <g key={idx}>
              <ellipse cx={cx} cy={cy} rx="13" ry="8" transform={`rotate(${idx % 2 === 0 ? -22 : 24} ${cx} ${cy})`} fill="#8EA274" stroke={OUTLINE} strokeWidth="1.6" />
              {idx % 2 === 0 && (
                <circle cx={cx + 5} cy={cy - 4} r="5" fill="#FAF6F0" stroke="#DFC99B" strokeWidth="1.5" />
              )}
            </g>
          ))}
        </g>
      );

    case 'fairy_lights':
      return (
        <g>
          {/* Gently draped cord */}
          <path d={`M 8 16 Q ${w * 0.25} 62 ${w * 0.5} 34 Q ${w * 0.75} 64 ${w - 8} 18`} stroke={OUTLINE} strokeWidth="2.4" fill="none" />
          {[0.1, 0.22, 0.34, 0.5, 0.66, 0.78, 0.9].map((t, i) => {
            const bx = 12 + t * (w - 24);
            const by = 24 + Math.sin(t * Math.PI * 2) * 14 + (i % 2 === 0 ? 14 : 8);
            return (
              <g key={i}>
                <motion.circle
                  cx={bx}
                  cy={by + 6}
                  r={glowOn ? 18 : 10}
                  fill="#F2CC8F"
                  animate={
                    ecoPaused
                      ? { opacity: glowOn ? 0.38 : 0.16 }
                      : {
                          opacity: glowOn
                            ? [0.28, 0.58, 0.28]
                            : [0.12, 0.25, 0.12],
                        }
                  }
                  transition={
                    ecoPaused
                      ? { duration: 0.2 }
                      : {
                          duration: 2.6 + (i % 3) * 0.5,
                          repeat: Infinity,
                          ease: 'easeInOut',
                        }
                  }
                />
                <circle cx={bx} cy={by + 6} r="5.5" fill="#FFF3C4" stroke={OUTLINE} strokeWidth="1.6" />
              </g>
            );
          })}
        </g>
      );

    case 'cedar_bench':
      return (
        <g>
          {/* Legs */}
          <rect x="26" y="96" width="14" height="48" rx="4" fill="#9E7147" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x={w - 40} y="96" width="14" height="48" rx="4" fill="#9E7147" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Back slats */}
          <rect x="18" y="34" width={w - 36} height="16" rx="4" fill="#C99A69" stroke={OUTLINE} strokeWidth="2.4" />
          <rect x="18" y="56" width={w - 36} height="16" rx="4" fill="#C99A69" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Seat */}
          <rect x="12" y="84" width={w - 24} height="18" rx="6" fill="#DBA977" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Cozy striped garden seat cushion */}
          <rect x="28" y="72" width={w - 56} height="14" rx="6" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2" />
          <line x1="66" y1="73" x2="66" y2="85" stroke="#A3B18A" strokeWidth="6" />
          <line x1="128" y1="73" x2="128" y2="85" stroke="#A3B18A" strokeWidth="6" />
          <line x1="190" y1="73" x2="190" y2="85" stroke="#A3B18A" strokeWidth="6" />
        </g>
      );

    case 'herb_ladder':
      return (
        <g>
          {/* A-frame wooden ladder */}
          <line x1="22" y1="14" x2="12" y2={h - 6} stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
          <line x1={w - 22} y1="14" x2={w - 12} y2={h - 6} stroke={OUTLINE} strokeWidth="6" strokeLinecap="round" />
          <line x1="22" y1="14" x2="12" y2={h - 6} stroke="#C69B6D" strokeWidth="3.5" strokeLinecap="round" />
          <line x1={w - 22} y1="14" x2={w - 12} y2={h - 6} stroke="#C69B6D" strokeWidth="3.5" strokeLinecap="round" />
          {[46, 88, 128].map((sy, idx) => (
            <g key={sy}>
              <rect x={14 - idx * 2} y={sy} width={w - 28 + idx * 4} height="9" rx="3" fill="#DFBE95" stroke={OUTLINE} strokeWidth="2" />
              {/* Little herb pots */}
              <rect x="26" y={sy - 18} width="20" height="18" rx="3" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
              <circle cx="36" cy={sy - 24} r="10" fill={idx === 1 ? '#B59DC6' : '#8EA274'} stroke={OUTLINE} strokeWidth="1.8" />
              <rect x="60" y={sy - 18} width="22" height="18" rx="3" fill="#D59A6A" stroke={OUTLINE} strokeWidth="1.8" />
              <circle cx="71" cy={sy - 25} r="11" fill="#A3B18A" stroke={OUTLINE} strokeWidth="1.8" />
            </g>
          ))}
        </g>
      );

    case 'birdhouse':
      return (
        <g>
          {/* Hanging cord */}
          <line x1={w / 2} y1="2" x2={w / 2} y2="42" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Wooden cabin */}
          <rect x="24" y="64" width="56" height="54" rx="5" fill="#DFBE95" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Pitched roof */}
          <path d="M 14 68 L 52 34 L 90 68 Z" fill="#A3B18A" stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          {/* Entry hole & perch */}
          <circle cx="52" cy="84" r="10" fill="#4A3B32" />
          <line x1="42" y1="104" x2="62" y2="104" stroke={OUTLINE} strokeWidth="3.5" strokeLinecap="round" />
          {/* Tiny perched songbird */}
          <ellipse cx="64" cy="96" rx="8" ry="6" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" />
          <circle cx="69" cy="92" r="4.5" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" />
          <path d="M 73 92 L 78 93 L 73 95 Z" fill="#E07A5F" />
        </g>
      );

    case 'lotus_pond':
      return (
        <g>
          {/* Stone rim */}
          <ellipse cx={w / 2} cy={h * 0.58} rx={w * 0.47} ry={h * 0.36} fill="#C6BFB2" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Calm water */}
          <ellipse cx={w / 2} cy={h * 0.58} rx={w * 0.39} ry={h * 0.27} fill="#89B2BA" stroke="#6E949C" strokeWidth="2" />
          {/* Soft ripple */}
          <motion.ellipse
            cx={w * 0.44}
            cy={h * 0.6}
            rx="24"
            ry="9"
            fill="none"
            stroke="#FAF6F0"
            strokeWidth="1.6"
            animate={ecoPaused ? { opacity: 0.35 } : { opacity: [0.15, 0.55, 0.15] }}
            transition={
              ecoPaused
                ? { duration: 0.2 }
                : { duration: 3.8, repeat: Infinity, ease: 'easeInOut' }
            }
          />
          {/* Lily pads */}
          <path d="M 68 62 A 16 9 0 1 1 82 54 L 74 62 Z" fill="#7D9664" stroke={OUTLINE} strokeWidth="1.8" />
          <path d="M 134 72 A 18 10 0 1 1 150 64 L 142 72 Z" fill="#8EA274" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Pink lotus flower */}
          <g transform="translate(136, 62)">
            <ellipse cx="-6" cy="0" rx="6" ry="9" transform="rotate(-24 -6 0)" fill="#EBB7B7" stroke={OUTLINE} strokeWidth="1.6" />
            <ellipse cx="6" cy="0" rx="6" ry="9" transform="rotate(24 6 0)" fill="#EBB7B7" stroke={OUTLINE} strokeWidth="1.6" />
            <ellipse cx="0" cy="-2" rx="5.5" ry="10" fill="#F5CFD0" stroke={OUTLINE} strokeWidth="1.6" />
            <circle cx="0" cy="2" r="3" fill="#F2CC8F" />
          </g>
        </g>
      );

    case 'stone_lantern':
      return (
        <g>
          {glowOn && (
            <circle cx={w / 2} cy="62" r="48" fill="#F2CC8F" opacity={lampGlowOpacity * 0.46} />
          )}
          {/* Pedestal */}
          <rect x="22" y="108" width="48" height="16" rx="4" fill="#BFB8AA" stroke={OUTLINE} strokeWidth="2.4" />
          <rect x="34" y="80" width="24" height="30" rx="3" fill="#CFC9BC" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Lantern firebox */}
          <rect x="26" y="48" width="40" height="32" rx="4" fill="#DDD7CA" stroke={OUTLINE} strokeWidth="2.4" />
          <rect x="35" y="55" width="22" height="18" rx="3" fill={glowOn ? '#FFF0B8' : '#F2CC8F'} stroke={OUTLINE} strokeWidth="1.8" />
          {/* Curved stone pagoda roof */}
          <path d="M 10 52 Q 46 20 82 52 Z" fill="#B7B0A2" stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="46" cy="28" r="6" fill="#C9C2B4" stroke={OUTLINE} strokeWidth="2.2" />
        </g>
      );

    // ========================================================================
    // CAFÉ CORNER (8 variants)
    // ========================================================================
    case 'bistro_mat':
      return (
        <g>
          <rect x="14" y="16" width={w - 28} height={h - 28} rx="24" fill="#C89E72" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x="28" y="26" width={w - 56} height={h - 48} rx="18" fill="#EFE4D2" stroke="#6D5D53" strokeWidth="2.4" strokeDasharray="8 6" />
          <rect x="48" y="38" width={w - 96} height={h - 72} rx="12" fill="#E07A5F" opacity={0.18} />
        </g>
      );

    case 'espresso_bar':
      return (
        <g>
          {/* Wooden café counter */}
          <rect x="10" y="96" width={w - 20} height="88" rx="6" fill="#8C6447" stroke={OUTLINE} strokeWidth="2.8" />
          <rect x="20" y="110" width={w - 40} height="62" rx="4" fill="#735038" />
          {/* Warm wood counter top */}
          <rect x="4" y="84" width={w - 8} height="16" rx="5" fill="#D8B68E" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Brass Espresso Machine */}
          <rect x="28" y="28" width="102" height="56" rx="8" fill="#D9A85B" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x="38" y="48" width="82" height="28" rx="4" fill="#4A3B32" />
          {/* Portafilter & tiny espresso cups */}
          <rect x="52" y="64" width="16" height="12" rx="3" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.6" />
          <rect x="86" y="64" width="16" height="12" rx="3" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="1.6" />
          {/* Cup stack on right */}
          <rect x="156" y="64" width="22" height="20" rx="4" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2" />
          <rect x="158" y="46" width="20" height="18" rx="4" fill="#E6D5B8" stroke={OUTLINE} strokeWidth="2" />
          {/* Coffee bean hopper */}
          <rect x="196" y="56" width="28" height="28" rx="4" fill="#5D483C" stroke={OUTLINE} strokeWidth="2" />
          <path d="M 198 56 L 194 34 L 226 34 L 222 56 Z" fill="#C9A886" opacity={0.75} stroke={OUTLINE} strokeWidth="2" />
          <GentleSteam x={78} y={24} ecoPaused={ecoPaused} />
        </g>
      );

    case 'chalkboard_menu':
      return (
        <g>
          <rect x="8" y="8" width={w - 16} height={h - 16} rx="8" fill="#A67C55" stroke={OUTLINE} strokeWidth="2.8" />
          <rect x="18" y="18" width={w - 36} height={h - 36} rx="4" fill="#3D3835" />
          {/* Hand-lettered chalk lines */}
          <text x={w / 2} y="38" textAnchor="middle" fill="#F2CC8F" fontSize="13" fontWeight="700" fontFamily="Quicksand, sans-serif">
            COZY BREWS
          </text>
          <g stroke="#FAF6F0" strokeWidth="2" strokeLinecap="round" opacity={0.75}>
            <line x1="30" y1="54" x2="102" y2="54" />
            <line x1="126" y1="54" x2="144" y2="54" />
            <line x1="30" y1="68" x2="94" y2="68" />
            <line x1="126" y1="68" x2="144" y2="68" />
            <line x1="30" y1="82" x2="108" y2="82" />
            <line x1="126" y1="82" x2="144" y2="82" />
          </g>
        </g>
      );

    case 'pendant_lights':
      return (
        <g>
          {[0.2, 0.5, 0.8].map((pos, idx) => {
            const px = w * pos;
            const len = idx === 1 ? 46 : 36;
            return (
              <g key={idx}>
                {glowOn && (
                  <circle cx={px} cy={len + 24} r="46" fill="#F2CC8F" opacity={lampGlowOpacity * 0.4} />
                )}
                <line x1={px} y1="0" x2={px} y2={len} stroke={OUTLINE} strokeWidth="2.4" />
                <path
                  d={`M ${px - 22} ${len + 22} Q ${px} ${len - 4} ${px + 22} ${len + 22} Z`}
                  fill={glowOn ? '#F7D28B' : '#DDA861'}
                  stroke={OUTLINE}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <circle cx={px} cy={len + 23} r="5.5" fill="#FFF4CC" />
              </g>
            );
          })}
        </g>
      );

    case 'pastry_case':
      return (
        <g>
          {/* Wooden base counter */}
          <rect x="12" y="96" width={w - 24} height="74" rx="6" fill="#B5895D" stroke={OUTLINE} strokeWidth="2.8" />
          {/* Glass display vitrine */}
          <path d={`M 18 96 L 28 32 L ${w - 28} 32 L ${w - 18} 96 Z`} fill="#FAF6F0" fillOpacity={0.5} stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          {/* Interior shelf */}
          <line x1="25" y1="66" x2={w - 25} y2="66" stroke="#C9A276" strokeWidth="3" />
          {/* Croissants & cinnamon rolls */}
          <ellipse cx="64" cy="56" rx="16" ry="8" fill="#DDA059" stroke={OUTLINE} strokeWidth="1.8" />
          <ellipse cx="114" cy="56" rx="16" ry="8" fill="#E3AB66" stroke={OUTLINE} strokeWidth="1.8" />
          <ellipse cx="164" cy="56" rx="15" ry="8" fill="#DDA059" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="46" y="76" width="26" height="16" rx="6" fill="#C97E54" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="96" y="76" width="28" height="16" rx="6" fill="#F2CC8F" stroke={OUTLINE} strokeWidth="1.8" />
          <rect x="148" y="76" width="26" height="16" rx="6" fill="#E07A5F" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Glass reflection lines */}
          <line x1="40" y1="42" x2="34" y2="82" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" opacity={0.6} />
        </g>
      );

    case 'pothos_shelf':
      return (
        <g>
          {/* Floating oak shelf */}
          <rect x="12" y="34" width={w - 24} height="12" rx="4" fill="#C9A276" stroke={OUTLINE} strokeWidth="2.4" />
          {/* Ceramic pot */}
          <path d="M 42 10 L 82 10 L 76 34 L 48 34 Z" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2.2" />
          {/* Cascading pothos vines */}
          <path d="M 50 28 Q 26 58 34 104 M 64 28 Q 76 66 64 116 M 78 28 Q 102 60 92 98" stroke="#6E8457" strokeWidth="2.8" fill="none" strokeLinecap="round" />
          {[
            [36, 52], [28, 78], [36, 102], [68, 56], [70, 86], [64, 112], [94, 58], [94, 88],
          ].map(([cx, cy], idx) => (
            <ellipse
              key={idx}
              cx={cx}
              cy={cy}
              rx="10"
              ry="7"
              transform={`rotate(${idx % 2 === 0 ? -25 : 25} ${cx} ${cy})`}
              fill={idx % 3 === 0 ? '#A3B18A' : '#809667'}
              stroke={OUTLINE}
              strokeWidth="1.6"
            />
          ))}
        </g>
      );

    case 'bistro_table':
      return (
        <g>
          {/* Cast iron central stem & foot */}
          <line x1={w / 2} y1="54" x2={w / 2} y2="114" stroke={OUTLINE} strokeWidth="6" />
          <path d={`M ${w / 2 - 28} 118 Q ${w / 2} 106 ${w / 2 + 28} 118`} stroke={OUTLINE} strokeWidth="5" strokeLinecap="round" fill="none" />
          {/* Round cream marble tabletop */}
          <ellipse cx={w / 2} cy="52" rx="64" ry="16" fill="#FAF6F0" stroke={OUTLINE} strokeWidth="2.6" />
          {/* Glass pour-over carafe */}
          <path d={`M ${w / 2 - 28} 48 L ${w / 2 - 22} 26 L ${w / 2 - 8} 26 L ${w / 2 - 2} 48 Z`} fill="#6D4C38" fillOpacity={0.8} stroke={OUTLINE} strokeWidth="2" />
          {/* Warm latte cup */}
          <rect x={w / 2 + 12} y="32" width="22" height="16" rx="4" fill="#E07A5F" stroke={OUTLINE} strokeWidth="2" />
          <ellipse cx={w / 2 + 23} cy="33" rx="8" ry="2.6" fill="#FAF6F0" />
          <GentleSteam x={w / 2 + 23} y={27} ecoPaused={ecoPaused} />
        </g>
      );

    case 'gramophone':
      return (
        <g>
          {/* Mahogany box base */}
          <rect x="20" y="72" width="76" height="40" rx="5" fill="#7D5238" stroke={OUTLINE} strokeWidth="2.6" />
          <rect x="28" y="80" width="60" height="24" rx="3" fill="#9E6E4F" />
          {/* Vinyl record platter */}
          <ellipse cx="58" cy="70" rx="28" ry="6" fill="#2F2927" stroke={OUTLINE} strokeWidth="1.8" />
          {/* Curved brass horn */}
          <path d="M 80 68 Q 92 48 76 34 L 44 18 Q 22 26 24 44 L 68 48" fill="#E3B35E" stroke={OUTLINE} strokeWidth="2.6" strokeLinejoin="round" />
          <ellipse cx="34" cy="31" rx="11" ry="15" transform="rotate(-24 34 31)" fill="#C9923E" stroke={OUTLINE} strokeWidth="2.2" />
        </g>
      );

    default:
      return (
        <rect
          x="6"
          y="6"
          width={Math.max(12, w - 12)}
          height={Math.max(12, h - 12)}
          rx="10"
          fill={accent}
          stroke={OUTLINE}
          strokeWidth="2.4"
          opacity={0.85}
        />
      );
  }
};

// ============================================================================
// Room Architectural Backdrops (All 4 Rooms)
// ============================================================================

const RoomBackdrop: React.FC<{
  room: RoomDef;
  circadian: CircadianTheme;
  skyGradId: string;
  ecoPaused: boolean;
}> = ({ room, circadian, skyGradId, ecoPaused }) => {
  const isGarden = room.id === 'garden';
  const isCafe = room.id === 'cafe_corner';
  const isLiving = room.id === 'living_room';

  // Window geometry tailored per room
  const win = isGarden
    ? { x: 250, y: 42, w: 500, h: 268 }
    : isCafe
      ? { x: 325, y: 58, w: 350, h: 215 }
      : { x: 365, y: 62, w: 270, h: 204 };

  return (
    <g>
      {/* Back Wall Base */}
      <rect x="0" y="0" width="1000" height="382" fill={room.themeColors.wall} />

      {/* Subtle room wall texture / architectural details */}
      {isLiving && (
        <g opacity={0.35} stroke="#E2D3BC" strokeWidth="2">
          {Array.from({ length: 24 }).map((_, i) => (
            <line key={i} x1={i * 44} y1="0" x2={i * 44} y2="380" />
          ))}
        </g>
      )}

      {/* Wainscoting / Lower Wall Trim */}
      {isCafe ? (
        <g>
          <rect x="0" y="294" width="1000" height="86" fill="#7D5C47" />
          <line x1="0" y1="294" x2="1000" y2="294" stroke="#5A4031" strokeWidth="5" />
        </g>
      ) : isGarden ? (
        <g>
          <rect x="0" y="314" width="1000" height="68" fill="#E3DACB" />
          <line x1="0" y1="314" x2="1000" y2="314" stroke="#C5B9A5" strokeWidth="4" />
        </g>
      ) : (
        <g>
          <rect x="0" y="324" width="1000" height="56" fill="#EFE4D2" />
          <line x1="0" y1="324" x2="1000" y2="324" stroke="#D9C5A7" strokeWidth="4" />
        </g>
      )}

      {/* Window Sky & Outside Scenery */}
      <g>
        <defs>
          <clipPath id={`${skyGradId}-win`}>
            {isLiving ? (
              <path
                d={`M ${win.x} ${win.y + win.h} L ${win.x} ${win.y + 72} Q ${win.x + win.w / 2} ${win.y - 24} ${win.x + win.w} ${win.y + 72} L ${win.x + win.w} ${win.y + win.h} Z`}
              />
            ) : (
              <rect x={win.x} y={win.y} width={win.w} height={win.h} rx={isGarden ? 28 : 10} />
            )}
          </clipPath>
        </defs>

        <g clipPath={`url(#${skyGradId}-win)`}>
          <rect
            x={win.x - 10}
            y={win.y - 10}
            width={win.w + 20}
            height={win.h + 20}
            fill={`url(#${skyGradId})`}
          />

          {/* Stars at Night */}
          {circadian.showStars && (
            <g fill="#FFF4CC">
              {[
                [win.x + 42, win.y + 38, 2.2],
                [win.x + 108, win.y + 54, 1.7],
                [win.x + 178, win.y + 34, 2.4],
                [win.x + 232, win.y + 62, 1.6],
                [win.x + 310, win.y + 42, 2.0],
                [win.x + 385, win.y + 64, 1.8],
              ].map(([sx, sy, sr], idx) => (
                <motion.circle
                  key={idx}
                  cx={sx}
                  cy={sy}
                  r={sr}
                  animate={ecoPaused ? { opacity: 0.7 } : { opacity: [0.3, 0.95, 0.3] }}
                  transition={
                    ecoPaused
                      ? { duration: 0.2 }
                      : { duration: 2.8 + idx * 0.4, repeat: Infinity, ease: 'easeInOut' }
                  }
                />
              ))}
            </g>
          )}

          {/* Sun or Crescent Moon */}
          {circadian.showMoon ? (
            <g>
              <circle cx={circadian.sunPosition.cx} cy={circadian.sunPosition.cy} r="20" fill={circadian.sunPosition.color} />
              <circle cx={circadian.sunPosition.cx + 8} cy={circadian.sunPosition.cy - 4} r="17" fill={circadian.skyTop} />
            </g>
          ) : (
            <g>
              <circle cx={circadian.sunPosition.cx} cy={circadian.sunPosition.cy} r="36" fill={circadian.sunPosition.color} opacity={0.25} />
              <circle cx={circadian.sunPosition.cx} cy={circadian.sunPosition.cy} r="21" fill={circadian.sunPosition.color} />
            </g>
          )}

          {/* Soft drifting clouds in daytime */}
          {!circadian.showMoon && (
            <motion.g
              fill="#FAF6F0"
              opacity={0.72}
              animate={ecoPaused ? { x: 0 } : { x: [0, 14, 0] }}
              transition={
                ecoPaused
                  ? { duration: 0.2 }
                  : { duration: 18, repeat: Infinity, ease: 'easeInOut' }
              }
            >
              <ellipse cx={win.x + 88} cy={win.y + 72} rx="32" ry="12" />
              <ellipse cx={win.x + 106} cy={win.y + 66} rx="22" ry="11" />
              <ellipse cx={win.x + win.w - 86} cy={win.y + 92} rx="28" ry="10" />
            </motion.g>
          )}

          {/* Soft distant rolling hills */}
          <path
            d={`M ${win.x - 10} ${win.y + win.h} Q ${win.x + win.w * 0.32} ${win.y + win.h - 72} ${win.x + win.w * 0.65} ${win.y + win.h - 32} T ${win.x + win.w + 20} ${win.y + win.h - 46} L ${win.x + win.w + 20} ${win.y + win.h + 10} L ${win.x - 10} ${win.y + win.h + 10} Z`}
            fill={circadian.hillFar}
          />
          <path
            d={`M ${win.x - 10} ${win.y + win.h} Q ${win.x + win.w * 0.25} ${win.y + win.h - 30} ${win.x + win.w * 0.58} ${win.y + win.h - 52} T ${win.x + win.w + 20} ${win.y + win.h - 22} L ${win.x + win.w + 20} ${win.y + win.h + 10} L ${win.x - 10} ${win.y + win.h + 10} Z`}
            fill={circadian.hillNear}
          />

          {/* Café exterior striped awning peek */}
          {isCafe && (
            <g>
              {Array.from({ length: 10 }).map((_, idx) => (
                <path
                  key={idx}
                  d={`M ${win.x + idx * 36} ${win.y} L ${win.x + (idx + 1) * 36} ${win.y} L ${win.x + (idx + 1) * 36} ${win.y + 24} Q ${win.x + idx * 36 + 18} ${win.y + 38} ${win.x + idx * 36} ${win.y + 24} Z`}
                  fill={idx % 2 === 0 ? '#E07A5F' : '#FAF6F0'}
                  opacity={0.9}
                />
              ))}
            </g>
          )}
        </g>

        {/* Window Frame & Mullions */}
        {isLiving ? (
          <g fill="none" stroke="#C9A276" strokeWidth="9">
            <path d={`M ${win.x} ${win.y + win.h} L ${win.x} ${win.y + 72} Q ${win.x + win.w / 2} ${win.y - 24} ${win.x + win.w} ${win.y + 72} L ${win.x + win.w} ${win.y + win.h} Z`} />
            <line x1={win.x + win.w / 2} y1={win.y + 22} x2={win.x + win.w / 2} y2={win.y + win.h} strokeWidth="5" />
            <line x1={win.x} y1={win.y + 115} x2={win.x + win.w} y2={win.y + 115} strokeWidth="5" />
          </g>
        ) : (
          <g fill="none" stroke={isGarden ? '#8C9E76' : '#C9A276'} strokeWidth="9">
            <rect x={win.x} y={win.y} width={win.w} height={win.h} rx={isGarden ? 28 : 10} />
            <line x1={win.x + win.w / 2} y1={win.y} x2={win.x + win.w / 2} y2={win.y + win.h} strokeWidth="5" />
            {isGarden && (
              <>
                <line x1={win.x + win.w * 0.25} y1={win.y + 8} x2={win.x + win.w * 0.25} y2={win.y + win.h} strokeWidth="4" />
                <line x1={win.x + win.w * 0.75} y1={win.y + 8} x2={win.x + win.w * 0.75} y2={win.y + win.h} strokeWidth="4" />
              </>
            )}
            <line x1={win.x} y1={win.y + win.h * 0.56} x2={win.x + win.w} y2={win.y + win.h * 0.56} strokeWidth="5" />
          </g>
        )}

        {/* Window Sill */}
        <rect
          x={win.x - 14}
          y={win.y + win.h - 2}
          width={win.w + 28}
          height="14"
          rx="5"
          fill={isGarden ? '#B7C2A6' : '#DFBE95'}
          stroke={OUTLINE}
          strokeWidth="2.4"
        />

        {/* Soft Linen Curtains for Office & Living Room */}
        {(room.id === 'office' || isLiving) && (
          <g>
            <path
              d={`M ${win.x - 14} ${win.y - 6} L ${win.x + 28} ${win.y - 6} Q ${win.x + 12} ${win.y + 92} ${win.x + 22} ${win.y + win.h + 14} L ${win.x - 14} ${win.y + win.h + 14} Z`}
              fill={isLiving ? '#E09781' : '#DCE2D0'}
              stroke={OUTLINE}
              strokeWidth="2.2"
              opacity={0.92}
            />
            <path
              d={`M ${win.x + win.w + 14} ${win.y - 6} L ${win.x + win.w - 28} ${win.y - 6} Q ${win.x + win.w - 12} ${win.y + 92} ${win.x + win.w - 22} ${win.y + win.h + 14} L ${win.x + win.w + 14} ${win.y + win.h + 14} Z`}
              fill={isLiving ? '#E09781' : '#DCE2D0'}
              stroke={OUTLINE}
              strokeWidth="2.2"
              opacity={0.92}
            />
          </g>
        )}
      </g>

      {/* Floor / Patio Surface */}
      <rect x="0" y="378" width="1000" height="182" fill={room.themeColors.floor} />
      <line x1="0" y1="378" x2="1000" y2="378" stroke="#BCA583" strokeWidth="4" />

      {/* Floor Planks / Patio Stone Grout / Café Tiles */}
      {isGarden ? (
        <g stroke="#C7BBA6" strokeWidth="2" opacity={0.6}>
          <line x1="0" y1="426" x2="1000" y2="426" />
          <line x1="0" y1="478" x2="1000" y2="478" />
          <line x1="0" y1="530" x2="1000" y2="530" />
          {[140, 320, 500, 680, 860].map((lx) => (
            <line key={lx} x1={lx} y1="378" x2={lx - 40} y2="560" />
          ))}
        </g>
      ) : isCafe ? (
        <g opacity={0.18} fill="#6D5D53">
          {Array.from({ length: 12 }).map((_, col) =>
            [0, 1, 2].map((row) =>
              (col + row) % 2 === 0 ? (
                <rect
                  key={`${col}-${row}`}
                  x={col * 88}
                  y={382 + row * 60}
                  width="88"
                  height="60"
                />
              ) : null
            )
          )}
        </g>
      ) : (
        <g stroke="#CEB795" strokeWidth="2" opacity={0.55}>
          <line x1="0" y1="416" x2="1000" y2="416" />
          <line x1="0" y1="458" x2="1000" y2="458" />
          <line x1="0" y1="504" x2="1000" y2="504" />
          <line x1="0" y1="546" x2="1000" y2="546" />
        </g>
      )}

      {/* Soft Diagonal Circadian Sunlight Beam */}
      {circadian.sunBeamOpacity > 0 && (
        <polygon
          points={`${win.x + 12},${win.y + 18} ${win.x + win.w - 12},${win.y + 18} ${win.x + win.w + 135},560 ${win.x - 65},560`}
          fill={circadian.sunBeamColor}
          opacity={circadian.sunBeamOpacity}
        />
      )}

      {/* Bean's Cozy Seat Cushion (always present so Bean feels grounded even in empty room) */}
      <g>
        <ellipse cx="500" cy="482" rx="84" ry="22" fill="#3D322C" opacity={0.11} />
        <ellipse
          cx="500"
          cy="474"
          rx="76"
          ry="21"
          fill={room.themeColors.accent}
          stroke={OUTLINE}
          strokeWidth="2.6"
        />
        <ellipse
          cx="500"
          cy="470"
          rx="58"
          ry="13"
          fill="#FAF6F0"
          opacity={0.36}
        />
      </g>
    </g>
  );
};

// ============================================================================
// Main RoomCanvas Component
// ============================================================================

export const RoomCanvas: React.FC<RoomCanvasProps> = ({
  roomId,
  placements,
  beanState,
  knittingProgress = 0,
  equippedSkinId = 'skin_pinto',
  equippedHeadId = null,
  equippedFaceId = null,
  equippedBodyId = null,
  decorateMode = false,
  selectedSlotId = null,
  onSelectSlot,
  isBreakBreathing = false,
  ecoPaused = false,
  circadianOverride = 'auto',
  circadianHourOverride,
  className = '',
}) => {
  const uid = useId();
  const skyGradId = `room-sky-${uid}`;
  const nightGlowId = `night-glow-${uid}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const isDocHidden = useDocumentHidden();
  const paused = ecoPaused || isDocHidden;

  const effectiveHourOverride =
    circadianOverride && circadianOverride !== 'auto'
      ? CIRCADIAN_OVERRIDE_HOUR[circadianOverride]
      : circadianHourOverride;
  const currentHour = useCurrentHour(effectiveHourOverride);
  const circadian = useMemo(
    () => resolveCircadianTheme(currentHour),
    [currentHour]
  );

  const room: RoomDef = useMemo(
    () => getRoomById(roomId) ?? ROOMS[0],
    [roomId]
  );

  // Subtle Mouse Parallax via Framer Motion springs (zero React re-renders)
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const smoothX = useSpring(rawX, { stiffness: 65, damping: 18, mass: 0.8 });
  const smoothY = useSpring(rawY, { stiffness: 65, damping: 18, mass: 0.8 });

  const roomLayerX = useTransform(smoothX, [-1, 1], [-5, 5]);
  const roomLayerY = useTransform(smoothY, [-1, 1], [-2.5, 2.5]);
  const beanLayerX = useTransform(smoothX, [-1, 1], [6, -6]);
  const beanLayerY = useTransform(smoothY, [-1, 1], [3, -3]);

  useEffect(() => {
    if (paused) {
      rawX.set(0);
      rawY.set(0);
    }
  }, [paused, rawX, rawY]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paused || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
    rawX.set(Math.max(-1, Math.min(1, nx)));
    rawY.set(Math.max(-1, Math.min(1, ny)));
  };

  const handlePointerLeave = () => {
    rawX.set(0);
    rawY.set(0);
  };

  // Map slotId -> FurnitureDef for the active room
  const placedBySlot = useMemo(() => {
    const map = new Map<string, FurnitureDef>();
    for (const p of placements) {
      if (p.roomId !== room.id) continue;
      const furn = getFurnitureById(p.itemId);
      if (furn) {
        map.set(p.slotId, furn);
      }
    }
    return map;
  }, [placements, room.id]);

  // Split sorted slots into behind-Bean (zIndex < 24) and foreground (zIndex >= 24)
  const { behindSlots, frontSlots } = useMemo(() => {
    const sorted = [...room.slots].sort((a, b) => a.zIndex - b.zIndex);
    return {
      behindSlots: sorted.filter((s) => s.zIndex < 24),
      frontSlots: sorted.filter((s) => s.zIndex >= 24),
    };
  }, [room.slots]);

  const renderSlotGroup = (slot: RoomSlotDef) => {
    const placedFurniture = placedBySlot.get(slot.slotId);
    if (!placedFurniture) return null;

    return (
      <g
        key={slot.slotId}
        transform={`translate(${slot.x}, ${slot.y})`}
      >
        <FurnitureIllustration
          furniture={placedFurniture}
          slot={slot}
          lampGlowOpacity={circadian.lampGlowOpacity}
          ecoPaused={paused}
        />
      </g>
    );
  };

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
      style={{ backgroundColor: room.themeColors.wall }}
    >
      {/* Soft Fascination 4-4-6 Breathing Overlay during BREAK */}
      {isBreakBreathing && <BreakBreathingOverlay ecoPaused={paused} />}

      {/* Full-bleed Cover-Scaled Room Diorama Stage (100% edge-to-edge, pixel-aligned) */}
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden">
        <motion.div
          className="relative aspect-[1000/560] min-h-full min-w-full shrink-0 scale-[1.015]"
          style={paused ? undefined : { x: roomLayerX, y: roomLayerY }}
        >
          {/* Layer 1: Room Backdrop + Behind-Bean Furniture SVG */}
          <svg
            viewBox="0 0 1000 560"
            preserveAspectRatio="xMidYMid meet"
            className="absolute inset-0 h-full w-full"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient id={skyGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor={circadian.skyTop} />
                <stop offset="100%" stopColor={circadian.skyBottom} />
              </linearGradient>
              <radialGradient id={nightGlowId} cx="50%" cy="55%" r="48%">
                <stop offset="0%" stopColor="#F2CC8F" stopOpacity={0.34} />
                <stop offset="100%" stopColor="#F2CC8F" stopOpacity={0} />
              </radialGradient>
            </defs>

            <RoomBackdrop
              room={room}
              circadian={circadian}
              skyGradId={skyGradId}
              ecoPaused={paused}
            />

            {/* Behind-Bean Furniture (rugs, shelves, fireplace, desk, sofa, lights) */}
            <g>{behindSlots.map(renderSlotGroup)}</g>

            {/* Warm Nighttime Companion Glow Pool behind Bean */}
            {circadian.lampGlowOpacity > 0.2 && (
              <ellipse
                cx="500"
                cy="420"
                rx="185"
                ry="120"
                fill={`url(#${nightGlowId})`}
                opacity={circadian.lampGlowOpacity}
              />
            )}
          </svg>

          {/* Layer 2: Foreground Bean Companion with gentle depth parallax */}
          <motion.div
            className="pointer-events-none absolute left-1/2 top-[44%] z-10 w-[23%] -translate-x-1/2"
            style={paused ? undefined : { x: beanLayerX, y: beanLayerY }}
          >
            <BeanActor
              state={beanState}
              progress={knittingProgress}
              equippedSkinId={equippedSkinId}
              equippedHeadId={equippedHeadId}
              equippedFaceId={equippedFaceId}
              equippedBodyId={equippedBodyId}
              ecoPaused={paused}
              className="!h-auto !w-full"
            />
          </motion.div>

          {/* Layer 3: Foreground Furniture (side stools, cat bed, coffee table, vinyl, basin) + Circadian Glaze + Decorate Hitboxes */}
          <svg
            viewBox="0 0 1000 560"
            preserveAspectRatio="xMidYMid meet"
            className={`absolute inset-0 z-20 h-full w-full ${decorateMode ? 'pointer-events-auto' : 'pointer-events-none'}`}
            xmlns="http://www.w3.org/2000/svg"
          >
            <g>{frontSlots.map(renderSlotGroup)}</g>

            {/* Floating sunlit dust motes during day (paused in Eco Idle Mode) */}
            {!paused && !circadian.showMoon && (
              <g fill="#FFF9E6" opacity={0.45}>
                {[
                  { cx: 420, cy: 230, r: 2.4, d: 0 },
                  { cx: 485, cy: 280, r: 2.0, d: 1.2 },
                  { cx: 560, cy: 245, r: 2.6, d: 2.1 },
                  { cx: 520, cy: 330, r: 1.9, d: 0.7 },
                ].map((m, i) => (
                  <motion.circle
                    key={i}
                    cx={m.cx}
                    cy={m.cy}
                    r={m.r}
                    animate={{
                      y: [0, -14, 0],
                      x: [0, 6, 0],
                      opacity: [0.15, 0.55, 0.15],
                    }}
                    transition={{
                      duration: 6 + i * 1.1,
                      delay: m.d,
                      repeat: Infinity,
                      ease: 'easeInOut',
                    }}
                  />
                ))}
              </g>
            )}

            {/* Smooth Circadian Atmospheric Tint Overlay */}
            <rect
              x="0"
              y="0"
              width="1000"
              height="560"
              fill={circadian.ambientOverlay}
              opacity={circadian.ambientOpacity}
              className="pointer-events-none"
            />

            {/* Interactive Decorate Mode Slot Highlights */}
            {decorateMode &&
              room.slots.map((slot) => {
                const isSelected = selectedSlotId === slot.slotId;
                const placed = placedBySlot.get(slot.slotId);
                return (
                  <g
                    key={`slot-ui-${slot.slotId}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${slot.label}${placed ? `: ${placed.name}` : ' (Empty slot)'}`}
                    className="cursor-pointer outline-none"
                    onClick={() => onSelectSlot?.(slot.slotId)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onSelectSlot?.(slot.slotId);
                      }
                    }}
                  >
                    <rect
                      x={slot.x}
                      y={slot.y}
                      width={slot.width}
                      height={slot.height}
                      rx="14"
                      fill={
                        isSelected
                          ? 'rgba(224, 122, 95, 0.18)'
                          : placed
                            ? 'rgba(250, 246, 240, 0.08)'
                            : 'rgba(250, 246, 240, 0.24)'
                      }
                      stroke={isSelected ? '#E07A5F' : '#6D5D53'}
                      strokeWidth={isSelected ? 3.5 : 2.2}
                      strokeDasharray={isSelected ? undefined : '8 6'}
                    />
                    {/* Slot Label Pill */}
                    <g
                      transform={`translate(${slot.x + slot.width / 2}, ${Math.max(22, slot.y + 18)})`}
                    >
                      <rect
                        x="-58"
                        y="-13"
                        width="116"
                        height="24"
                        rx="12"
                        fill={isSelected ? '#E07A5F' : '#FAF6F0'}
                        stroke={isSelected ? '#C86348' : '#CBB28B'}
                        strokeWidth="1.6"
                      />
                      <text
                        x="0"
                        y="3"
                        textAnchor="middle"
                        fontSize="11.5"
                        fontWeight="700"
                        fontFamily="Quicksand, sans-serif"
                        fill={isSelected ? '#FAF6F0' : '#3D322C'}
                      >
                        {placed ? slot.label : `+ ${slot.label}`}
                      </text>
                    </g>
                  </g>
                );
              })}
          </svg>
        </motion.div>
      </div>
    </div>
  );
};
