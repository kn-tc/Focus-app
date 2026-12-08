import React, { useEffect, useId, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { AccessoryDef, BeanState, SkinDef } from '../../core/types';
import { getAccessoryById, getSkinById, SKINS } from '../../data/catalog';

export interface BeanActorProps {
  state: BeanState;
  /** Knitting progress from 0 to 1 (yarn ball shrinks while sock visibly grows). */
  progress?: number;
  equippedSkinId?: string;
  equippedHeadId?: string | null;
  equippedFaceId?: string | null;
  equippedBodyId?: string | null;
  size?: 'sm' | 'md' | 'lg';
  /** Halts decorative animations & blink timers (Eco Idle Mode). */
  ecoPaused?: boolean;
  className?: string;
}

const SIZE_CLASS_MAP: Record<'sm' | 'md' | 'lg', string> = {
  sm: 'w-20 h-20',
  md: 'w-40 h-40',
  lg: 'w-56 h-56',
};

const OUTLINE = '#3D322C';
const NEEDLE_WOOD = '#C79B6B';
const NEEDLE_TIP = '#FAF6F0';
const YARN_MAIN = '#E07A5F';
const YARN_STRIPE = '#F2CC8F';
const YARN_CUFF = '#FAF6F0';

// Cozy chubby coffee-bean silhouette centered around (110, 126) in a 220x220 viewBox
const BEAN_BODY_PATH =
  'M 110 56 C 148 56, 166 86, 162 126 C 159 162, 142 188, 110 188 C 76 188, 56 164, 58 128 C 60 112, 66 104, 65 92 C 64 70, 82 56, 110 56 Z';

function clamp01(val: number | undefined): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(1, val));
}

function useDocumentHidden(): boolean {
  const [hidden, setHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () =>
      document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  return hidden;
}

const SkinPatternLayer: React.FC<{
  skin: SkinDef;
  gradientId: string;
}> = ({ skin, gradientId }) => {
  if (skin.pattern === 'spotted') {
    return (
      <g opacity={0.42} fill={skin.secondaryColor}>
        <ellipse cx="83" cy="84" rx="14" ry="10" transform="rotate(-18 83 84)" />
        <ellipse cx="144" cy="96" rx="12" ry="9" transform="rotate(20 144 96)" />
        <ellipse cx="75" cy="146" rx="15" ry="11" transform="rotate(14 75 146)" />
        <ellipse cx="143" cy="156" rx="13" ry="9" transform="rotate(-12 143 156)" />
        <circle cx="116" cy="68" r="6" />
      </g>
    );
  }

  if (skin.pattern === 'speckled') {
    const isStarry = skin.id === 'skin_midnight';
    return (
      <g fill={skin.secondaryColor} opacity={isStarry ? 0.85 : 0.45}>
        <circle cx="84" cy="78" r={isStarry ? 2.1 : 2.6} />
        <circle cx="136" cy="74" r={isStarry ? 1.8 : 2.2} />
        <circle cx="148" cy="112" r={isStarry ? 2.4 : 2.8} />
        <circle cx="72" cy="128" r={isStarry ? 1.7 : 2.4} />
        <circle cx="88" cy="166" r={isStarry ? 2.2 : 2.6} />
        <circle cx="134" cy="164" r={isStarry ? 2.0 : 2.4} />
        <circle cx="106" cy="66" r={isStarry ? 1.6 : 2.0} />
        <circle cx="152" cy="144" r={isStarry ? 1.5 : 2.2} />
        {isStarry && (
          <>
            <path
              d="M 142 86 L 143.5 90 L 147.5 91.5 L 143.5 93 L 142 97 L 140.5 93 L 136.5 91.5 L 140.5 90 Z"
              fill={skin.secondaryColor}
            />
            <path
              d="M 78 148 L 79.2 151 L 82.2 152.2 L 79.2 153.4 L 78 156.4 L 76.8 153.4 L 73.8 152.2 L 76.8 151 Z"
              fill={skin.secondaryColor}
            />
          </>
        )}
      </g>
    );
  }

  if (skin.pattern === 'striped') {
    return (
      <g opacity={0.34} fill={skin.secondaryColor}>
        <path d="M 52 78 Q 110 68 170 84 L 170 96 Q 110 80 52 90 Z" />
        <path d="M 52 124 Q 110 114 170 130 L 170 142 Q 110 126 52 136 Z" />
        <path d="M 54 162 Q 110 154 168 168 L 168 180 Q 110 166 54 174 Z" />
      </g>
    );
  }

  if (skin.pattern === 'gradient') {
    return (
      <rect
        x="50"
        y="50"
        width="124"
        height="146"
        fill={`url(#${gradientId})`}
      />
    );
  }

  // 'solid': warm soft belly blush highlight
  return (
    <ellipse
      cx="112"
      cy="146"
      rx="32"
      ry="24"
      fill={skin.secondaryColor}
      opacity={0.18}
    />
  );
};

const BodyAccessoryLayer: React.FC<{ accessory: AccessoryDef }> = ({
  accessory,
}) => {
  const accent = accessory.accentColor ?? '#FAF6F0';

  if (accessory.svgVariant === 'cozy_scarf') {
    return (
      <g>
        {/* Trailing scarf tail */}
        <path
          d="M 124 140 L 140 142 L 146 172 Q 137 176 128 171 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <path
          d="M 127 154 L 142 155 M 128 164 L 144 165"
          stroke={accent}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Neck wrap */}
        <path
          d="M 65 130 Q 110 148 156 130 Q 158 145 151 149 Q 110 164 69 149 Q 63 144 65 130 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Knit ribs */}
        <path
          d="M 82 141 L 80 151 M 98 146 L 97 156 M 115 147 L 115 157 M 133 144 L 135 154"
          stroke={accent}
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={0.88}
        />
      </g>
    );
  }

  if (accessory.svgVariant === 'knit_cardigan') {
    return (
      <g>
        {/* Left panel */}
        <path
          d="M 65 134 C 60 152, 68 178, 92 185 L 98 185 L 96 140 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Right panel */}
        <path
          d="M 156 134 C 161 152, 152 178, 128 185 L 122 185 L 124 140 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        {/* Warm collar lapel & buttons */}
        <path
          d="M 88 138 L 96 142 L 96 184 M 132 138 L 124 142 L 124 184"
          stroke={accent}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="91" cy="154" r="2.6" fill={OUTLINE} />
        <circle cx="91" cy="168" r="2.6" fill={OUTLINE} />
      </g>
    );
  }

  if (accessory.svgVariant === 'bow_tie') {
    return (
      <g transform="translate(110, 144)">
        <path
          d="M -22 -9 L -4 -2 L -4 6 L -22 11 Q -26 1 -22 -9 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path
          d="M 22 -9 L 4 -2 L 4 6 L 22 11 Q 26 1 22 -9 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <rect
          x="-6"
          y="-5"
          width="12"
          height="13"
          rx="4"
          fill={accent}
          stroke={OUTLINE}
          strokeWidth="2.4"
        />
      </g>
    );
  }

  return null;
};

const FaceAccessoryLayer: React.FC<{ accessory: AccessoryDef }> = ({
  accessory,
}) => {
  const accent = accessory.accentColor ?? '#FAF6F0';

  if (accessory.svgVariant === 'round_glasses') {
    return (
      <g>
        <circle
          cx="93"
          cy="108"
          r="13.5"
          fill="#FAF6F0"
          fillOpacity={0.25}
          stroke={accessory.primaryColor}
          strokeWidth="2.8"
        />
        <circle
          cx="127"
          cy="108"
          r="13.5"
          fill="#FAF6F0"
          fillOpacity={0.25}
          stroke={accessory.primaryColor}
          strokeWidth="2.8"
        />
        {/* Bridge & arms */}
        <path
          d="M 106.5 107 Q 110 104 113.5 107 M 79.5 106 L 68 103 M 140.5 106 L 152 103"
          stroke={accessory.primaryColor}
          strokeWidth="2.6"
          strokeLinecap="round"
          fill="none"
        />
        {/* Lens glint */}
        <path
          d="M 87 102 Q 90 99 94 100 M 121 102 Q 124 99 128 100"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity={0.75}
        />
      </g>
    );
  }

  if (accessory.svgVariant === 'rosy_blush') {
    return (
      <g>
        <ellipse
          cx="79"
          cy="120"
          rx="10"
          ry="6"
          fill={accessory.primaryColor}
          opacity={0.62}
        />
        <ellipse
          cx="141"
          cy="120"
          rx="10"
          ry="6"
          fill={accessory.primaryColor}
          opacity={0.62}
        />
        <path
          d="M 76 121 L 78 118 M 81 122 L 83 119 M 138 121 L 140 118 M 143 122 L 145 119"
          stroke={accent}
          strokeWidth="1.4"
          strokeLinecap="round"
          opacity={0.85}
        />
      </g>
    );
  }

  if (accessory.svgVariant === 'brass_monocle') {
    return (
      <g>
        <circle
          cx="127"
          cy="108"
          r="12.5"
          fill={accent}
          fillOpacity={0.24}
          stroke={accessory.primaryColor}
          strokeWidth="2.8"
        />
        <path
          d="M 122 102 Q 125 99 129 100"
          stroke="#FFFFFF"
          strokeWidth="1.8"
          strokeLinecap="round"
          opacity={0.75}
        />
        {/* Delicate dangling chain */}
        <path
          d="M 139.5 110 Q 152 124 148 148"
          stroke={accessory.primaryColor}
          strokeWidth="1.8"
          strokeDasharray="2.5 2.5"
          fill="none"
          strokeLinecap="round"
        />
      </g>
    );
  }

  return null;
};

const HeadAccessoryLayer: React.FC<{
  accessory: AccessoryDef;
  ecoPaused: boolean;
}> = ({ accessory, ecoPaused }) => {
  const accent = accessory.accentColor ?? '#FAF6F0';

  if (accessory.svgVariant === 'knit_beanie') {
    return (
      <g>
        {/* Pom-pom */}
        <circle
          cx="110"
          cy="30"
          r="10"
          fill={accent}
          stroke={OUTLINE}
          strokeWidth="2.8"
        />
        {/* Crown dome */}
        <path
          d="M 75 68 C 76 42, 92 34, 110 34 C 128 34, 144 42, 145 68 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        {/* Folded knit cuff */}
        <rect
          x="70"
          y="61"
          width="80"
          height="15"
          rx="7"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="3"
        />
        {/* Ribbing stitches */}
        <path
          d="M 84 63 L 84 74 M 97 63 L 97 74 M 110 63 L 110 74 M 123 63 L 123 74 M 136 63 L 136 74"
          stroke={accent}
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity={0.72}
        />
      </g>
    );
  }

  if (accessory.svgVariant === 'sprout_leaf') {
    return (
      <motion.g
        style={{ originX: '110px', originY: '58px' }}
        animate={ecoPaused ? { rotate: 0 } : { rotate: [-4, 4, -4] }}
        transition={
          ecoPaused
            ? { duration: 0.2 }
            : { duration: 3.4, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <path
          d="M 110 58 Q 109 42 111 32"
          stroke="#5D7348"
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        {/* Left leaf */}
        <path
          d="M 110 40 C 96 36, 86 26, 89 19 C 98 18, 108 26, 110 40 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        {/* Right leaf */}
        <path
          d="M 111 36 C 125 32, 136 22, 132 14 C 123 14, 113 22, 111 36 Z"
          fill={accent}
          stroke={OUTLINE}
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
      </motion.g>
    );
  }

  if (accessory.svgVariant === 'artist_beret') {
    return (
      <g transform="rotate(-8 110 58)">
        <path
          d="M 112 36 Q 115 28 119 29"
          stroke={accent}
          strokeWidth="3.2"
          strokeLinecap="round"
          fill="none"
        />
        <path
          d="M 68 62 C 62 42, 86 33, 114 35 C 142 37, 158 49, 148 64 C 132 69, 86 69, 68 62 Z"
          fill={accessory.primaryColor}
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M 75 61 Q 110 66 144 61"
          stroke={accent}
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
      </g>
    );
  }

  return null;
};

/**
 * Renders the dynamic yarn ball (shrinks proportionally as progress goes 0 -> 1)
 * and the knitted sock hanging off the needles (visibly lengthens & forms heel/toe).
 */
const KnittingWorkLayer: React.FC<{
  progress: number;
  ecoPaused: boolean;
}> = ({ progress, ecoPaused }) => {
  const p = clamp01(progress);

  // Yarn ball shrinks smoothly from radius 23 down to 8.5 as progress rises
  const yarnRadius = 23 - p * 14.5;
  const yarnCx = 172;
  const yarnCy = 186 - yarnRadius * 0.45;

  // Knitted sock grows from a tiny cuff (p=0) to full sock with heel & toe (p=1)
  const legLength = 7 + Math.min(1, p / 0.72) * 24;
  const hasHeel = p > 0.52;
  const footProgress = Math.max(0, (p - 0.62) / 0.38); // 0..1
  const toeExtend = footProgress * 15;

  return (
    <g>
      {/* Flowing yarn strand from ball to knitting needles */}
      <path
        d={`M ${yarnCx - yarnRadius * 0.75} ${yarnCy + 2} Q 146 184 128 150`}
        stroke={YARN_MAIN}
        strokeWidth="3"
        strokeLinecap="round"
        fill="none"
      />

      {/* Shrinking Yarn Ball */}
      <motion.g
        animate={
          ecoPaused
            ? { rotate: 0 }
            : { rotate: [0, -8, 0, -5, 0] }
        }
        style={{ originX: `${yarnCx}px`, originY: `${yarnCy}px` }}
        transition={
          ecoPaused
            ? { duration: 0.2 }
            : { duration: 2.2, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <circle
          cx={yarnCx}
          cy={yarnCy}
          r={yarnRadius}
          fill={YARN_MAIN}
          stroke={OUTLINE}
          strokeWidth="2.6"
        />
        {/* Wound yarn grooves */}
        <path
          d={`M ${yarnCx - yarnRadius * 0.65} ${yarnCy - yarnRadius * 0.35} Q ${yarnCx} ${yarnCy - yarnRadius * 0.75} ${yarnCx + yarnRadius * 0.65} ${yarnCy - yarnRadius * 0.15}`}
          stroke={YARN_STRIPE}
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
        <path
          d={`M ${yarnCx - yarnRadius * 0.55} ${yarnCy + yarnRadius * 0.25} Q ${yarnCx + yarnRadius * 0.1} ${yarnCy - yarnRadius * 0.1} ${yarnCx + yarnRadius * 0.55} ${yarnCy + yarnRadius * 0.45}`}
          stroke="#C65D43"
          strokeWidth="2"
          strokeLinecap="round"
          fill="none"
          opacity={0.75}
        />
      </motion.g>

      {/* Left Knitting Needle */}
      <motion.g
        style={{ originX: '108px', originY: '148px' }}
        animate={ecoPaused ? { rotate: 0 } : { rotate: [-4, 5, -4] }}
        transition={
          ecoPaused
            ? { duration: 0.2 }
            : { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <line
          x1="72"
          y1="136"
          x2="132"
          y2="154"
          stroke={OUTLINE}
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <line
          x1="72"
          y1="136"
          x2="132"
          y2="154"
          stroke={NEEDLE_WOOD}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle
          cx="70"
          cy="135"
          r="4.2"
          fill={NEEDLE_TIP}
          stroke={OUTLINE}
          strokeWidth="2.2"
        />
      </motion.g>

      {/* Right Knitting Needle */}
      <motion.g
        style={{ originX: '112px', originY: '148px' }}
        animate={ecoPaused ? { rotate: 0 } : { rotate: [4, -5, 4] }}
        transition={
          ecoPaused
            ? { duration: 0.2 }
            : { duration: 0.9, repeat: Infinity, ease: 'easeInOut' }
        }
      >
        <line
          x1="148"
          y1="136"
          x2="88"
          y2="154"
          stroke={OUTLINE}
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <line
          x1="148"
          y1="136"
          x2="88"
          y2="154"
          stroke={NEEDLE_WOOD}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        <circle
          cx="150"
          cy="135"
          r="4.2"
          fill={NEEDLE_TIP}
          stroke={OUTLINE}
          strokeWidth="2.2"
        />
      </motion.g>

      {/* Growing Knitted Sock hanging beneath needle crossover */}
      <g transform="translate(110, 148)">
        {/* Sock leg */}
        <path
          d={`M -11 2 L 11 2 L 10 ${legLength} Q 10 ${legLength + 6} 4 ${legLength + 6} L -10 ${legLength + 4} Z`}
          fill={YARN_MAIN}
          stroke={OUTLINE}
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        {/* Cozy stripes along sock leg */}
        {legLength > 12 && (
          <line
            x1="-9.5"
            y1="11"
            x2="9.5"
            y2="11"
            stroke={YARN_STRIPE}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}
        {legLength > 21 && (
          <line
            x1="-9.5"
            y1="20"
            x2="9.2"
            y2="20"
            stroke={YARN_STRIPE}
            strokeWidth="3"
            strokeLinecap="round"
          />
        )}
        {/* Heel turn */}
        {hasHeel && (
          <circle
            cx="-7"
            cy={legLength + 1}
            r="5.5"
            fill={YARN_STRIPE}
            stroke={OUTLINE}
            strokeWidth="2"
          />
        )}
        {/* Foot & rounded toe cap */}
        {footProgress > 0.05 && (
          <path
            d={`M -8 ${legLength - 2} L ${6 + toeExtend} ${legLength - 1} Q ${14 + toeExtend} ${legLength + 4} ${6 + toeExtend} ${legLength + 10} L -8 ${legLength + 9} Z`}
            fill={YARN_MAIN}
            stroke={OUTLINE}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        )}
        {footProgress > 0.65 && (
          <path
            d={`M ${2 + toeExtend} ${legLength - 1} Q ${13 + toeExtend} ${legLength + 4} ${2 + toeExtend} ${legLength + 10} Z`}
            fill={YARN_CUFF}
            stroke={OUTLINE}
            strokeWidth="2"
          />
        )}
        {/* Top ribbed cuff resting on needles */}
        <rect
          x="-12.5"
          y="-2"
          width="25"
          height="7.5"
          rx="3"
          fill={YARN_CUFF}
          stroke={OUTLINE}
          strokeWidth="2.2"
        />
      </g>
    </g>
  );
};

export const BeanActor: React.FC<BeanActorProps> = ({
  state,
  progress = 0,
  equippedSkinId = 'skin_pinto',
  equippedHeadId = null,
  equippedFaceId = null,
  equippedBodyId = null,
  size = 'lg',
  ecoPaused = false,
  className = '',
}) => {
  const uid = useId();
  const clipId = `bean-clip-${uid}`;
  const gradId = `bean-grad-${uid}`;
  const isDocHidden = useDocumentHidden();
  const paused = ecoPaused || isDocHidden;

  const [isBlinking, setIsBlinking] = useState(false);

  // Natural occasional blink during IDLE and KNITTING
  useEffect(() => {
    if (paused || (state !== 'IDLE' && state !== 'KNITTING')) {
      setIsBlinking(false);
      return;
    }

    let blinkTimeout: number | undefined;
    let closeTimeout: number | undefined;

    const scheduleBlink = () => {
      const waitMs = 2800 + Math.random() * 2600;
      blinkTimeout = window.setTimeout(() => {
        setIsBlinking(true);
        closeTimeout = window.setTimeout(() => {
          setIsBlinking(false);
          scheduleBlink();
        }, 150);
      }, waitMs);
    };

    scheduleBlink();
    return () => {
      if (blinkTimeout) window.clearTimeout(blinkTimeout);
      if (closeTimeout) window.clearTimeout(closeTimeout);
    };
  }, [paused, state]);

  const skin: SkinDef = useMemo(
    () => getSkinById(equippedSkinId) ?? SKINS[0],
    [equippedSkinId]
  );

  const headAcc = useMemo(
    () => (equippedHeadId ? getAccessoryById(equippedHeadId) ?? null : null),
    [equippedHeadId]
  );
  const faceAcc = useMemo(
    () => (equippedFaceId ? getAccessoryById(equippedFaceId) ?? null : null),
    [equippedFaceId]
  );
  const bodyAcc = useMemo(
    () => (equippedBodyId ? getAccessoryById(equippedBodyId) ?? null : null),
    [equippedBodyId]
  );

  // Determine high-level body animation by state
  const bodyMotion = useMemo(() => {
    if (paused) {
      return {
        animate: { y: state === 'SAD' ? 4 : 0, scaleY: 1, scaleX: 1, rotate: 0 },
        transition: { duration: 0.25 },
      };
    }

    switch (state) {
      case 'KNITTING':
        return {
          animate: {
            y: [0, -2.5, 0],
            scaleY: [1, 1.018, 1],
            rotate: [-0.8, 0.8, -0.8],
          },
          transition: {
            duration: 1.8,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
      case 'HAPPY':
        return {
          animate: {
            y: [0, -11, 0, -6, 0],
            scaleY: [1, 1.06, 0.96, 1.03, 1],
            scaleX: [1, 0.96, 1.04, 0.98, 1],
          },
          transition: {
            duration: 1.5,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
      case 'SAD':
        return {
          animate: {
            y: [4, 6.5, 4],
            scaleY: [0.97, 0.955, 0.97],
            rotate: [-1.5, -2.5, -1.5],
          },
          transition: {
            duration: 3.6,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
      case 'SLEEP':
        return {
          animate: {
            y: [2, 0.5, 2],
            scaleY: [0.98, 1.015, 0.98],
            rotate: [2.5, 3.5, 2.5],
          },
          transition: {
            duration: 4.5,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
      case 'IDLE':
      default:
        return {
          animate: {
            y: [0, -2.5, 0],
            scaleY: [1, 1.022, 1],
          },
          transition: {
            duration: 3.6,
            repeat: Infinity,
            ease: 'easeInOut' as const,
          },
        };
    }
  }, [paused, state]);

  const isDarkSkin =
    skin.id === 'skin_espresso' || skin.id === 'skin_midnight';
  const eyeColor = isDarkSkin ? '#FAF6F0' : OUTLINE;
  const mouthColor = isDarkSkin ? '#FAF6F0' : OUTLINE;
  const defaultCheekColor = isDarkSkin ? '#E8A594' : '#E58D78';

  return (
    <div
      className={`relative inline-flex select-none items-center justify-center ${SIZE_CLASS_MAP[size]} ${className}`}
      role="img"
      aria-label={`Cozy Bean companion (${state.toLowerCase()})`}
    >
      <svg
        viewBox="0 0 220 220"
        className="h-full w-full overflow-visible"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipId}>
            <path d={BEAN_BODY_PATH} />
          </clipPath>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={skin.primaryColor} />
            <stop offset="100%" stopColor={skin.secondaryColor} />
          </linearGradient>
        </defs>

        {/* Soft cozy ground shadow */}
        <motion.ellipse
          cx="110"
          cy="194"
          rx="54"
          ry="11"
          fill="#3D322C"
          opacity={0.14}
          animate={
            paused
              ? { scaleX: 1 }
              : state === 'HAPPY'
                ? { scaleX: [1, 0.84, 1, 0.9, 1] }
                : { scaleX: [1, 0.96, 1] }
          }
          style={{ originX: '110px', originY: '194px' }}
          transition={
            paused
              ? { duration: 0.2 }
              : {
                  duration: state === 'HAPPY' ? 1.5 : 3.6,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
          }
        />

        {/* SAD state: dropped tangled yarn & fallen needle on floor */}
        {state === 'SAD' && (
          <g>
            <path
              d="M 148 184 Q 162 174 176 183 Q 188 192 172 196 Q 158 198 164 186 Q 170 176 184 186"
              stroke={YARN_MAIN}
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
            <line
              x1="46"
              y1="191"
              x2="78"
              y2="184"
              stroke={OUTLINE}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <line
              x1="46"
              y1="191"
              x2="78"
              y2="184"
              stroke={NEEDLE_WOOD}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        )}

        {/* Main animated Bean body + accessories group */}
        <motion.g
          style={{ originX: '110px', originY: '186px' }}
          animate={bodyMotion.animate}
          transition={bodyMotion.transition}
        >
          {/* Little Bean feet */}
          <ellipse
            cx="90"
            cy="187"
            rx="12"
            ry="7"
            fill={skin.secondaryColor}
            stroke={OUTLINE}
            strokeWidth="3"
          />
          <ellipse
            cx="130"
            cy="187"
            rx="12"
            ry="7"
            fill={skin.secondaryColor}
            stroke={OUTLINE}
            strokeWidth="3"
          />

          {/* Bean Base Body */}
          <path d={BEAN_BODY_PATH} fill={skin.primaryColor} />

          {/* Skin Pattern Clipped Inside Body */}
          <g clipPath={`url(#${clipId})`}>
            <SkinPatternLayer skin={skin} gradientId={gradId} />
            {/* Soft warm rim light on upper-left */}
            <path
              d="M 76 68 C 86 60, 106 59, 120 63"
              stroke="#FFFFFF"
              strokeWidth="5"
              strokeLinecap="round"
              fill="none"
              opacity={0.24}
            />
            {/* Gentle lower shadow */}
            <path
              d="M 60 166 Q 110 192 162 166 L 166 196 L 54 196 Z"
              fill="#3D322C"
              opacity={0.09}
            />
          </g>

          {/* Clean Bean Outline */}
          <path
            d={BEAN_BODY_PATH}
            fill="none"
            stroke={OUTLINE}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          {/* Body Accessory Layer (scarf / cardigan / bow tie) */}
          {bodyAcc && <BodyAccessoryLayer accessory={bodyAcc} />}

          {/* Natural soft cheeks (under face accessory) */}
          <ellipse
            cx="81"
            cy="120"
            rx="7.5"
            ry="4.2"
            fill={defaultCheekColor}
            opacity={state === 'SAD' ? 0.18 : 0.42}
          />
          <ellipse
            cx="139"
            cy="120"
            rx="7.5"
            ry="4.2"
            fill={defaultCheekColor}
            opacity={state === 'SAD' ? 0.18 : 0.42}
          />

          {/* Facial Expression by State */}
          {state === 'SLEEP' && (
            <g stroke={eyeColor} strokeWidth="3" strokeLinecap="round" fill="none">
              <path d="M 85 110 Q 93 117 101 110" />
              <path d="M 119 110 Q 127 117 135 110" />
              <path d="M 106 123 Q 110 126 114 123" strokeWidth="2.4" />
            </g>
          )}

          {state === 'HAPPY' && (
            <g>
              <g stroke={eyeColor} strokeWidth="3.2" strokeLinecap="round" fill="none">
                <path d="M 85 111 Q 93 102 101 111" />
                <path d="M 119 111 Q 127 102 135 111" />
              </g>
              {/* Joyful open smile */}
              <path
                d="M 101 120 Q 110 132 119 120 Z"
                fill="#E07A5F"
                stroke={mouthColor}
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
            </g>
          )}

          {state === 'SAD' && (
            <g>
              {/* Worried droopy brows */}
              <path
                d="M 84 99 L 97 103 M 136 99 L 123 103"
                stroke={eyeColor}
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              {/* Droopy eyes */}
              <circle cx="93" cy="111" r="4.6" fill={eyeColor} />
              <circle cx="127" cy="111" r="4.6" fill={eyeColor} />
              <circle cx="94.5" cy="109.5" r="1.6" fill="#FFFFFF" />
              <circle cx="128.5" cy="109.5" r="1.6" fill="#FFFFFF" />
              {/* Tiny glistening teardrop */}
              <path
                d="M 85 117 Q 82 123 85 125 Q 88 123 85 117 Z"
                fill="#A8D0E6"
              />
              {/* Wavy frown */}
              <path
                d="M 103 127 Q 110 121 117 127"
                stroke={mouthColor}
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          )}

          {(state === 'IDLE' || state === 'KNITTING') && (
            <g>
              {isBlinking ? (
                <g
                  stroke={eyeColor}
                  strokeWidth="3"
                  strokeLinecap="round"
                  fill="none"
                >
                  <path d="M 87 109 L 99 109" />
                  <path d="M 121 109 L 133 109" />
                </g>
              ) : (
                <g>
                  <circle cx="93" cy="109" r="5" fill={eyeColor} />
                  <circle cx="127" cy="109" r="5" fill={eyeColor} />
                  {/* Warm eye catchlights */}
                  <circle cx="94.8" cy="107.2" r="1.8" fill="#FFFFFF" />
                  <circle cx="128.8" cy="107.2" r="1.8" fill="#FFFFFF" />
                </g>
              )}

              {/* Subtle focused brow when knitting */}
              {state === 'KNITTING' && (
                <path
                  d="M 86 99 Q 93 97 99 100 M 121 100 Q 127 97 134 99"
                  stroke={eyeColor}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  fill="none"
                  opacity={0.75}
                />
              )}

              {/* Gentle cozy smile */}
              <path
                d={
                  state === 'KNITTING'
                    ? 'M 105 121 Q 110 125 115 121'
                    : 'M 103 120 Q 110 127 117 120'
                }
                stroke={mouthColor}
                strokeWidth="2.6"
                strokeLinecap="round"
                fill="none"
              />
            </g>
          )}

          {/* Face Accessory Layer (glasses / rosy blush / monocle) */}
          {faceAcc && <FaceAccessoryLayer accessory={faceAcc} />}

          {/* Head Accessory Layer (beanie / sprout / beret) */}
          {headAcc && (
            <HeadAccessoryLayer accessory={headAcc} ecoPaused={paused} />
          )}

          {/* Bean Paws / Arms by State */}
          {state === 'HAPPY' ? (
            <g>
              {/* Raised celebratory paws */}
              <path
                d="M 65 130 Q 48 112 56 100 Q 64 94 74 114"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M 156 130 Q 173 112 165 100 Q 157 94 147 114"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Finished cozy knitted sock held triumphantly */}
              <g transform="translate(166, 86) rotate(14)">
                <path
                  d="M -7 -10 L 7 -10 L 7 6 L 16 11 Q 19 16 12 19 L -4 15 Q -9 13 -8 6 Z"
                  fill={YARN_MAIN}
                  stroke={OUTLINE}
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <rect
                  x="-8"
                  y="-13"
                  width="16"
                  height="6"
                  rx="2.5"
                  fill={YARN_CUFF}
                  stroke={OUTLINE}
                  strokeWidth="2"
                />
                <line
                  x1="-5.5"
                  y1="-1"
                  x2="5.5"
                  y2="-1"
                  stroke={YARN_STRIPE}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              </g>
            </g>
          ) : state === 'KNITTING' ? (
            <g>
              {/* Paws holding needles forward */}
              <ellipse
                cx="86"
                cy="145"
                rx="10"
                ry="8"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
              <ellipse
                cx="134"
                cy="145"
                rx="10"
                ry="8"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
              <KnittingWorkLayer progress={progress} ecoPaused={paused} />
            </g>
          ) : state === 'SAD' ? (
            <g>
              {/* Droopy resting paws */}
              <ellipse
                cx="72"
                cy="152"
                rx="9"
                ry="7"
                transform="rotate(24 72 152)"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
              <ellipse
                cx="148"
                cy="152"
                rx="9"
                ry="7"
                transform="rotate(-24 148 152)"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
            </g>
          ) : (
            <g>
              {/* Cozy relaxed paws on belly (IDLE & SLEEP) */}
              <ellipse
                cx="78"
                cy="145"
                rx="10"
                ry="7.5"
                transform="rotate(18 78 145)"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
              <ellipse
                cx="142"
                cy="145"
                rx="10"
                ry="7.5"
                transform="rotate(-18 142 145)"
                fill={skin.primaryColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
            </g>
          )}
        </motion.g>

        {/* HAPPY Sparkles */}
        {state === 'HAPPY' && (
          <g>
            {[
              { x: 46, y: 66, scale: 1, delay: 0 },
              { x: 176, y: 52, scale: 0.9, delay: 0.35 },
              { x: 64, y: 38, scale: 0.72, delay: 0.7 },
              { x: 152, y: 36, scale: 0.65, delay: 1.0 },
            ].map((sp, i) => (
              <motion.path
                key={i}
                d={`M ${sp.x} ${sp.y - 9 * sp.scale} L ${sp.x + 2.5 * sp.scale} ${sp.y - 2.5 * sp.scale} L ${sp.x + 9 * sp.scale} ${sp.y} L ${sp.x + 2.5 * sp.scale} ${sp.y + 2.5 * sp.scale} L ${sp.x} ${sp.y + 9 * sp.scale} L ${sp.x - 2.5 * sp.scale} ${sp.y + 2.5 * sp.scale} L ${sp.x - 9 * sp.scale} ${sp.y} L ${sp.x - 2.5 * sp.scale} ${sp.y - 2.5 * sp.scale} Z`}
                fill="#F2CC8F"
                stroke="#D49A48"
                strokeWidth="1.2"
                animate={
                  paused
                    ? { opacity: 0.85, scale: 1 }
                    : { opacity: [0.35, 1, 0.35], scale: [0.82, 1.15, 0.82] }
                }
                style={{ originX: `${sp.x}px`, originY: `${sp.y}px` }}
                transition={
                  paused
                    ? { duration: 0.2 }
                    : {
                        duration: 1.8,
                        delay: sp.delay,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }
                }
              />
            ))}
          </g>
        )}

        {/* SLEEP Floating Zzz */}
        {state === 'SLEEP' && (
          <g fontFamily="Quicksand, sans-serif" fontWeight="700" fill="#6D5D53">
            {[
              { char: 'z', x: 150, y: 84, size: 15, delay: 0 },
              { char: 'Z', x: 164, y: 66, size: 19, delay: 0.85 },
              { char: 'z', x: 179, y: 48, size: 13, delay: 1.7 },
            ].map((z, idx) => (
              <motion.text
                key={idx}
                x={z.x}
                y={z.y}
                fontSize={z.size}
                animate={
                  paused
                    ? { opacity: 0.65, y: 0 }
                    : {
                        opacity: [0, 0.85, 0],
                        y: [6, -12, -22],
                        x: [0, 4, 8],
                      }
                }
                transition={
                  paused
                    ? { duration: 0.2 }
                    : {
                        duration: 3.0,
                        delay: z.delay,
                        repeat: Infinity,
                        ease: 'easeOut',
                      }
                }
              >
                {z.char}
              </motion.text>
            ))}
          </g>
        )}
      </svg>
    </div>
  );
};
