import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { VfxQuality } from '../../core/types';

export type RoomCircadianPeriod =
  | 'dawn'
  | 'morning'
  | 'afternoon'
  | 'golden'
  | 'night';

export type RoomResolvedWeather =
  | 'clear'
  | 'rain'
  | 'snow'
  | 'sakura'
  | 'fireflies';

export interface Room3DBackdropProps {
  roomId: string;
  circadianPeriod: RoomCircadianPeriod;
  weatherEffect: RoomResolvedWeather;
  vfxQuality?: VfxQuality;
  ecoPaused?: boolean;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  onWebGLUnavailable?: () => void;
  className?: string;
}

interface PeriodMood {
  vistaTint: number;
  vistaBrightness: number;
  vistaWarmth: number;
  spillColor: number;
  spillIntensity: number;
  beamColor: number;
  beamOpacity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  interiorLampGlow: number;
  fogColor: number;
  skyTopFallback: number;
  skyBottomFallback: number;
}

const PERIOD_MOODS: Record<RoomCircadianPeriod, PeriodMood> = {
  dawn: {
    vistaTint: 0xffd2be,
    vistaBrightness: 0.94,
    vistaWarmth: 0.25,
    spillColor: 0xff9f7a,
    spillIntensity: 0.62,
    beamColor: 0xffd5b0,
    beamOpacity: 0.22,
    hemiSky: 0xffd6c2,
    hemiGround: 0x3b3540,
    hemiIntensity: 0.72,
    keyColor: 0xffc69a,
    keyIntensity: 1.05,
    interiorLampGlow: 0.45,
    fogColor: 0x2d2438,
    skyTopFallback: 0x62739c,
    skyBottomFallback: 0xf7b999,
  },
  morning: {
    vistaTint: 0xfff8f0,
    vistaBrightness: 1.04,
    vistaWarmth: 0.08,
    spillColor: 0xfff2cc,
    spillIntensity: 0.56,
    beamColor: 0xfff6d8,
    beamOpacity: 0.24,
    hemiSky: 0xdff0ff,
    hemiGround: 0x454038,
    hemiIntensity: 0.85,
    keyColor: 0xfff3d4,
    keyIntensity: 1.18,
    interiorLampGlow: 0.22,
    fogColor: 0x2a3142,
    skyTopFallback: 0x7cb0db,
    skyBottomFallback: 0xede5d2,
  },
  afternoon: {
    vistaTint: 0xfff3e2,
    vistaBrightness: 1.0,
    vistaWarmth: 0.14,
    spillColor: 0xffdf9e,
    spillIntensity: 0.6,
    beamColor: 0xffe8b5,
    beamOpacity: 0.23,
    hemiSky: 0xfff0d8,
    hemiGround: 0x453b34,
    hemiIntensity: 0.82,
    keyColor: 0xffebb8,
    keyIntensity: 1.15,
    interiorLampGlow: 0.28,
    fogColor: 0x2b2838,
    skyTopFallback: 0x6c9dc9,
    skyBottomFallback: 0xf2d9b4,
  },
  golden: {
    vistaTint: 0xffbe88,
    vistaBrightness: 0.96,
    vistaWarmth: 0.48,
    spillColor: 0xff7b47,
    spillIntensity: 0.88,
    beamColor: 0xffb366,
    beamOpacity: 0.3,
    hemiSky: 0xffba85,
    hemiGround: 0x35252c,
    hemiIntensity: 0.68,
    keyColor: 0xff9b5e,
    keyIntensity: 1.12,
    interiorLampGlow: 0.72,
    fogColor: 0x2a1f31,
    skyTopFallback: 0x5c537d,
    skyBottomFallback: 0xf59058,
  },
  night: {
    vistaTint: 0x8aa8dc,
    vistaBrightness: 0.64,
    vistaWarmth: -0.18,
    spillColor: 0x6b9eff,
    spillIntensity: 0.36,
    beamColor: 0xa6c4ff,
    beamOpacity: 0.1,
    hemiSky: 0x6982b8,
    hemiGround: 0x1a1e2e,
    hemiIntensity: 0.52,
    keyColor: 0x9bb8f5,
    keyIntensity: 0.68,
    interiorLampGlow: 1.0,
    fogColor: 0x131728,
    skyTopFallback: 0x18213a,
    skyBottomFallback: 0x334469,
  },
};

function getRoomFloorStyle(roomId: string): {
  kind: 'wood' | 'stone' | 'concrete' | 'tatami';
  base: string;
  grain: string;
  accent: string;
  roughness: number;
  metalness: number;
} {
  switch (roomId) {
    case 'garden':
      return {
        kind: 'stone',
        base: '#5a6354',
        grain: '#454e41',
        accent: '#78846c',
        roughness: 0.72,
        metalness: 0.06,
      };
    case 'rooftop_loft':
      return {
        kind: 'concrete',
        base: '#3b3c46',
        grain: '#2c2d36',
        accent: '#545562',
        roughness: 0.62,
        metalness: 0.12,
      };
    case 'sakura_courtyard':
      return {
        kind: 'tatami',
        base: '#5a4332',
        grain: '#423022',
        accent: '#785a43',
        roughness: 0.44,
        metalness: 0.08,
      };
    case 'cafe_corner':
      return {
        kind: 'wood',
        base: '#4e3325',
        grain: '#382217',
        accent: '#6b4733',
        roughness: 0.36,
        metalness: 0.12,
      };
    case 'library':
      return {
        kind: 'wood',
        base: '#442c20',
        grain: '#2e1d14',
        accent: '#5c3c2b',
        roughness: 0.4,
        metalness: 0.08,
      };
    case 'living_room':
      return {
        kind: 'wood',
        base: '#593b2a',
        grain: '#3f281b',
        accent: '#754e37',
        roughness: 0.34,
        metalness: 0.12,
      };
    case 'office':
    default:
      return {
        kind: 'wood',
        base: '#543c2c',
        grain: '#3d2a1d',
        accent: '#6e503b',
        roughness: 0.38,
        metalness: 0.1,
      };
  }
}

function getRoomShellColors(roomId: string): {
  beam: number;
  wall: number;
  trim: number;
  mullion: number;
  signatureNeonA?: number;
  signatureNeonB?: number;
} {
  switch (roomId) {
    case 'living_room':
      return {
        beam: 0x1b1a2a,
        wall: 0x242031,
        trim: 0x3b2a22,
        mullion: 0x16141e,
      };
    case 'garden':
      return {
        beam: 0x202b28,
        wall: 0x283530,
        trim: 0x33423b,
        mullion: 0x1b2421,
      };
    case 'cafe_corner':
      return {
        beam: 0x1e1928,
        wall: 0x282132,
        trim: 0x483124,
        mullion: 0x17141f,
        signatureNeonA: 0xff7e5f,
        signatureNeonB: 0x5be3ee,
      };
    case 'library':
      return {
        beam: 0x20171d,
        wall: 0x291e23,
        trim: 0x453129,
        mullion: 0x1b1417,
      };
    case 'rooftop_loft':
      return {
        beam: 0x171c2b,
        wall: 0x202638,
        trim: 0x2e354a,
        mullion: 0x121622,
        signatureNeonA: 0xffa65c,
        signatureNeonB: 0x62d9f7,
      };
    case 'sakura_courtyard':
      return {
        beam: 0x241c24,
        wall: 0x322629,
        trim: 0x4f382b,
        mullion: 0x21191a,
      };
    case 'office':
    default:
      return {
        beam: 0x1a2033,
        wall: 0x22293e,
        trim: 0x3a302b,
        mullion: 0x141826,
      };
  }
}

const cachedFloorTextures = new Map<string, THREE.CanvasTexture>();

function getFloorTexture(roomId: string): THREE.CanvasTexture {
  const style = getRoomFloorStyle(roomId);
  const key = `${style.kind}_${style.base}`;
  const existing = cachedFloorTextures.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = style.base;
  ctx.fillRect(0, 0, 512, 512);

  if (style.kind === 'wood' || style.kind === 'tatami') {
    const plankW = style.kind === 'tatami' ? 64 : 56;
    for (let x = 0; x < 512; x += plankW) {
      ctx.fillStyle = (x / plankW) % 2 === 0 ? style.base : style.accent;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(x, 0, plankW - 2, 512);
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = style.grain;
      ctx.fillRect(x + plankW - 2, 0, 2, 512);

      // Horizontal seam & subtle wood streaks
      const offset = ((x / plankW) % 3) * 140;
      for (let y = offset; y < 512; y += 220) {
        ctx.fillRect(x, y, plankW, 2);
      }
      ctx.globalAlpha = 0.16;
      for (let s = 0; s < 5; s++) {
        ctx.fillRect(x + 8 + s * 9, 0, 1.5, 512);
      }
    }
  } else if (style.kind === 'stone') {
    for (let y = 0; y < 512; y += 84) {
      for (let x = 0; x < 512; x += 84) {
        ctx.fillStyle = ((x + y) / 84) % 2 === 0 ? style.base : style.accent;
        ctx.globalAlpha = 0.34;
        ctx.fillRect(x + 3, y + 3, 78, 78);
        ctx.strokeStyle = style.grain;
        ctx.lineWidth = 3;
        ctx.globalAlpha = 0.65;
        ctx.strokeRect(x, y, 84, 84);
      }
    }
  } else {
    // Soft concrete loft panels + subtle specular grain
    for (let i = 0; i < 600; i++) {
      const px = (i * 73) % 512;
      const py = (i * 137) % 512;
      ctx.fillStyle = i % 2 === 0 ? style.accent : style.grain;
      ctx.globalAlpha = 0.14;
      ctx.fillRect(px, py, 6, 3);
    }
    ctx.strokeStyle = style.grain;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeRect(256, 0, 256, 256);
    ctx.strokeRect(0, 256, 256, 256);
    ctx.strokeRect(256, 256, 256, 256);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedFloorTextures.set(key, tex);
  return tex;
}

let cachedSoftRadialTex: THREE.CanvasTexture | null = null;
function getSoftRadialTexture(): THREE.CanvasTexture {
  if (cachedSoftRadialTex) return cachedSoftRadialTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  cachedSoftRadialTex = tex;
  return tex;
}

function disposeStageGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.InstancedMesh
    ) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) m.dispose();
      } else if (mat) {
        mat.dispose();
      }
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

function createVolumetricBeamMat(
  colorHex: number,
  opacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float sideFade = sin(vUv.x * 3.14159265);
        sideFade = pow(clamp(sideFade, 0.0, 1.0), 1.7);
        float lenFade = smoothstep(0.0, 0.3, vUv.y) * smoothstep(1.0, 0.15, vUv.y);
        float shimmer = 0.88 + 0.12 * sin(uTime * 0.9 + vUv.x * 9.0 + vUv.y * 4.0);
        float alpha = sideFade * lenFade * uOpacity * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

function createRainGlassMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uNeonA: { value: new THREE.Color(0xff7e5f) },
      uNeonB: { value: new THREE.Color(0x5be3ee) },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uNeonA;
      uniform vec3 uNeonB;
      uniform float uIntensity;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float rainLayer(vec2 uv, float scale, float speed) {
        vec2 st = uv * vec2(scale * 2.2, scale * 0.55);
        float id = floor(st.x);
        float rnd = hash21(vec2(id, scale));
        st.y += uTime * speed * (0.65 + rnd * 0.65) + rnd * 12.0;
        vec2 gv = fract(st) - 0.5;
        float dropX = (rnd - 0.5) * 0.45 + sin(st.y * 1.4 + rnd * 6.0) * 0.08;
        float dropY = sin(rnd * 6.28 + uTime * 0.6) * 0.18;
        float d = length((gv - vec2(dropX, dropY)) * vec2(1.0, 2.6));
        float bead = smoothstep(0.16, 0.04, d);
        float trailMask = smoothstep(-0.45, 0.25, gv.y - dropY) * smoothstep(0.42, 0.0, abs(gv.x - dropX) * 5.0);
        return clamp(bead + trailMask * 0.32, 0.0, 1.0);
      }

      void main() {
        float r1 = rainLayer(vUv, 18.0, 0.42);
        float r2 = rainLayer(vUv + vec2(0.37, 0.19), 26.0, 0.6);
        float rainMask = clamp(r1 * 0.8 + r2 * 0.65, 0.0, 1.0);

        // Condensation mist near glass edges
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float fogRim = smoothstep(0.35, 0.0, edgeDist) * 0.22;

        // Neon reflection bokeh across frosted wet glass
        vec3 neonGlow = mix(uNeonA, uNeonB, smoothstep(0.25, 0.85, vUv.x));
        vec3 col = mix(vec3(0.68, 0.78, 0.92), neonGlow, 0.58);
        float alpha = (fogRim + rainMask * 0.34) * uIntensity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

export const Room3DBackdrop: React.FC<Room3DBackdropProps> = ({
  roomId,
  circadianPeriod,
  weatherEffect,
  vfxQuality = 'standard',
  ecoPaused = false,
  pointerRef,
  onWebGLUnavailable,
  className = '',
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const pausedRef = useRef<boolean>(ecoPaused);
  pausedRef.current = ecoPaused;

  const onUnavailableRef = useRef(onWebGLUnavailable);
  onUnavailableRef.current = onWebGLUnavailable;

  const handlesRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    fog: THREE.FogExp2;
    hemiLight: THREE.HemisphereLight;
    keyLight: THREE.DirectionalLight;
    roomStageGroup: THREE.Group;
    weatherGroup: THREE.Group;
    vistaTexture: THREE.Texture | null;
    vistaUniforms: {
      uVistaTex: { value: THREE.Texture | null };
      uTexLoaded: { value: number };
      uTintColor: { value: THREE.Color };
      uSkyTop: { value: THREE.Color };
      uSkyBottom: { value: THREE.Color };
      uBrightness: { value: number };
      uTime: { value: number };
    } | null;
    floorSpillUniforms: {
      uSpillColor: { value: THREE.Color };
      uSpillIntensity: { value: number };
      uSpillWarmth: { value: number };
      uTime: { value: number };
    };
    beamMaterials: THREE.ShaderMaterial[];
    rainGlassMat: THREE.ShaderMaterial | null;
    grassUniforms: { uTime: { value: number } };
    hearthLight: THREE.PointLight | null;
    hearthFlames: THREE.Object3D[];
    hearthEmbers: THREE.Points | null;
    dustPoints: THREE.Points | null;
    floatingCandles: Array<{
      group: THREE.Group;
      flame: THREE.Mesh;
      baseY: number;
      phase: number;
    }>;
    stringLightBulbs: Array<{
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      phase: number;
    }>;
    mistSheets: Array<{
      mesh: THREE.Mesh;
      speed: number;
      baseX: number;
    }>;
    sakuraPetals: {
      inst: THREE.InstancedMesh;
      data: Float32Array;
      count: number;
    } | null;
    pondRipples: THREE.Mesh[];
    skylineWindowMats: THREE.MeshBasicMaterial[];
    weatherState: {
      kind: RoomResolvedWeather;
      points: THREE.Points | null;
      velocities: Float32Array | null;
      count: number;
    };
    activePeriodRef: { current: RoomCircadianPeriod };
    activeRoomRef: { current: string };
    activeQualityRef: { current: VfxQuality };
    renderOnce: () => void;
    resumeLoop: () => void;
    rebuildRoomStage: (rid: string, q: VfxQuality) => void;
    rebuildWeather: (w: RoomResolvedWeather, q: VfxQuality) => void;
    applyMoodUniforms: (period: RoomCircadianPeriod, rid: string) => void;
  } | null>(null);

  // 1. Initialize Single Persistent WebGLRenderer & Scene
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      onUnavailableRef.current?.();
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(Math.min(dpr, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(0x1f2234, 0.018);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      46,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      80
    );
    camera.position.set(0, 1.95, 6.4);
    camera.lookAt(0, 1.58, -6.5);

    const hemiLight = new THREE.HemisphereLight(0xfff0d8, 0x3b312d, 0.8);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffebb8, 1.15);
    keyLight.position.set(3.5, 6.2, -5.0);
    scene.add(keyLight);

    const roomStageGroup = new THREE.Group();
    scene.add(roomStageGroup);

    const weatherGroup = new THREE.Group();
    scene.add(weatherGroup);

    const floorSpillUniforms = {
      uSpillColor: { value: new THREE.Color(0xff9f7a) },
      uSpillIntensity: { value: 0.65 },
      uSpillWarmth: { value: 0.2 },
      uTime: { value: 0 },
    };

    const texLoader = new THREE.TextureLoader();

    const resize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(container);

    const renderOnce = () => {
      renderer.render(scene, camera);
    };

    const applyMoodUniforms = (period: RoomCircadianPeriod, rid: string) => {
      const h = handlesRef.current;
      if (!h) return;
      const baseMood = PERIOD_MOODS[period];

      // Synchronize OS theme/clock while preserving each room's iconic soul
      let tintHex = baseMood.vistaTint;
      let brightness = baseMood.vistaBrightness;
      let spillColorHex = baseMood.spillColor;
      let spillIntensity = baseMood.spillIntensity;
      let beamColorHex = baseMood.beamColor;
      let beamOpacity = baseMood.beamOpacity;

      if (rid === 'living_room') {
        if (period === 'afternoon' || period === 'dawn') {
          spillColorHex = 0xff8a52;
          spillIntensity = 0.78;
          tintHex = 0xffc694;
        } else if (period === 'golden') {
          spillColorHex = 0xff6e3d;
          spillIntensity = 0.98;
          beamOpacity = 0.34;
        }
      } else if (rid === 'cafe_corner') {
        spillColorHex = period === 'night' || period === 'golden' ? 0xff7e6b : 0xaad4eb;
        spillIntensity = period === 'night' ? 0.62 : 0.45;
        if (period === 'night') brightness = 0.82;
      } else if (rid === 'rooftop_loft') {
        if (period === 'night') {
          brightness = 0.88;
          spillColorHex = 0x7aaeff;
          spillIntensity = 0.46;
        } else if (period === 'golden') {
          spillColorHex = 0xff9b6a;
          spillIntensity = 0.74;
        }
      } else if (rid === 'sakura_courtyard') {
        if (period !== 'night') {
          spillColorHex = 0xffd2ab;
          beamColorHex = 0xffe0b8;
        }
      } else if (rid === 'library') {
        beamColorHex = period === 'night' ? 0xffe29c : 0xffe7a8;
        beamOpacity = period === 'night' ? 0.14 : 0.28;
      }

      if (h.vistaUniforms) {
        h.vistaUniforms.uTintColor.value.setHex(tintHex);
        h.vistaUniforms.uBrightness.value = brightness;
        h.vistaUniforms.uSkyTop.value.setHex(baseMood.skyTopFallback);
        h.vistaUniforms.uSkyBottom.value.setHex(baseMood.skyBottomFallback);
      }

      floorSpillUniforms.uSpillColor.value.setHex(spillColorHex);
      floorSpillUniforms.uSpillIntensity.value = spillIntensity;

      fog.color.setHex(baseMood.fogColor);
      hemiLight.color.setHex(baseMood.hemiSky);
      hemiLight.groundColor.setHex(baseMood.hemiGround);
      hemiLight.intensity = baseMood.hemiIntensity;
      keyLight.color.setHex(baseMood.keyColor);
      keyLight.intensity = baseMood.keyIntensity;

      for (const bm of h.beamMaterials) {
        bm.uniforms.uColor.value.setHex(beamColorHex);
        bm.uniforms.uOpacity.value = beamOpacity;
      }

      if (h.rainGlassMat) {
        h.rainGlassMat.uniforms.uIntensity.value =
          period === 'night' || period === 'golden' ? 1.1 : 0.78;
      }

      for (const wlMat of h.skylineWindowMats) {
        wlMat.opacity = period === 'night' || period === 'golden' ? 0.85 : 0.25;
      }
    };

    const rebuildRoomStage = (rid: string, q: VfxQuality) => {
      const h = handlesRef.current;
      if (!h) return;

      if (h.vistaTexture) {
        h.vistaTexture.dispose();
        h.vistaTexture = null;
      }
      disposeStageGroup(roomStageGroup);
      h.beamMaterials = [];
      h.rainGlassMat = null;
      h.hearthLight = null;
      h.hearthFlames = [];
      h.hearthEmbers = null;
      h.dustPoints = null;
      h.floatingCandles = [];
      h.stringLightBulbs = [];
      h.mistSheets = [];
      h.sakuraPetals = null;
      h.pondRipples = [];
      h.skylineWindowMats = [];
      h.vistaUniforms = null;

      const shellColors = getRoomShellColors(rid);
      const qScale = q === 'minimal' ? 0.35 : q === 'high' ? 1.4 : 1.0;

      // ----------------------------------------------------------------------
      // 1. Far Panoramic Vista Plane (z = -14.2) with Smooth Graded Shader
      // ----------------------------------------------------------------------
      const vistaUniforms = {
        uVistaTex: { value: null as THREE.Texture | null },
        uTexLoaded: { value: 0.0 },
        uTintColor: { value: new THREE.Color(0xffffff) },
        uSkyTop: { value: new THREE.Color(0x6c9dc9) },
        uSkyBottom: { value: new THREE.Color(0xf2d9b4) },
        uBrightness: { value: 1.0 },
        uTime: { value: 0 },
      };
      h.vistaUniforms = vistaUniforms;

      const safeRoomFile = [
        'office',
        'living_room',
        'garden',
        'cafe_corner',
        'library',
        'rooftop_loft',
        'sakura_courtyard',
      ].includes(rid)
        ? rid
        : 'office';

      h.vistaTexture = texLoader.load(
        `./vistas/${safeRoomFile}.jpg`,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.minFilter = THREE.LinearFilter;
          tex.magFilter = THREE.LinearFilter;
          vistaUniforms.uVistaTex.value = tex;
          vistaUniforms.uTexLoaded.value = 1.0;
          renderOnce();
        },
        undefined,
        () => {
          vistaUniforms.uTexLoaded.value = 0.0;
        }
      );

      const vistaMat = new THREE.ShaderMaterial({
        uniforms: vistaUniforms,
        depthWrite: false,
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform sampler2D uVistaTex;
          uniform float uTexLoaded;
          uniform vec3 uTintColor;
          uniform vec3 uSkyTop;
          uniform vec3 uSkyBottom;
          uniform float uBrightness;
          uniform float uTime;
          varying vec2 vUv;

          void main() {
            vec3 fallback = mix(uSkyBottom, uSkyTop, clamp(vUv.y, 0.0, 1.0));
            vec2 panUv = vec2(vUv.x * 0.96 + 0.02 + sin(uTime * 0.05) * 0.004, vUv.y);
            vec3 texCol = texture2D(uVistaTex, panUv).rgb;
            vec3 base = mix(fallback, texCol, uTexLoaded);
            base = base * uTintColor * uBrightness;
            // Subtle warm atmospheric depth haze near horizon
            float horizon = exp(-abs(vUv.y - 0.42) * 5.0) * 0.08;
            base += uTintColor * horizon;
            gl_FragColor = vec4(base, 1.0);
          }
        `,
      });
      const vistaMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(34, 19.2),
        vistaMat
      );
      vistaMesh.position.set(0, 2.3, -14.2);
      roomStageGroup.add(vistaMesh);

      // ----------------------------------------------------------------------
      // 2. Midground 3D Parallax Exterior Depth Layer (z = -7.6)
      // ----------------------------------------------------------------------
      const midMat = new THREE.MeshStandardMaterial({
        color: shellColors.wall,
        roughness: 0.92,
      });

      if (rid === 'rooftop_loft') {
        // 3D stepped distant skyline towers + emissive window dots
        const towerSpecs: Array<[number, number, number, number]> = [
          [-5.4, 2.6, 1.6, -7.8],
          [-3.2, 3.6, 1.5, -8.5],
          [-1.1, 2.1, 1.4, -7.4],
          [1.4, 3.9, 1.8, -8.9],
          [3.6, 2.8, 1.5, -7.9],
          [5.6, 3.2, 1.7, -8.4],
        ];
        const winAmberMat = new THREE.MeshBasicMaterial({
          color: 0xffcf7a,
          transparent: true,
          opacity: 0.85,
        });
        const winCyanMat = new THREE.MeshBasicMaterial({
          color: 0x72e6ff,
          transparent: true,
          opacity: 0.78,
        });
        h.skylineWindowMats.push(winAmberMat, winCyanMat);

        for (let t = 0; t < towerSpecs.length; t++) {
          const [tx, th, tw, tz] = towerSpecs[t];
          const tower = new THREE.Mesh(
            new THREE.BoxGeometry(tw, th, 0.8),
            new THREE.MeshStandardMaterial({ color: 0x161c2e, roughness: 0.85 })
          );
          tower.position.set(tx, th / 2 - 0.6, tz);
          roomStageGroup.add(tower);

          for (let wy = 0.4; wy < th - 0.4; wy += 0.45) {
            const wDot = new THREE.Mesh(
              new THREE.PlaneGeometry(0.18, 0.14),
              (t + Math.round(wy * 10)) % 3 === 0 ? winCyanMat : winAmberMat
            );
            wDot.position.set(
              tx + ((wy * 3.7) % 0.6) - 0.3,
              wy - 0.5,
              tz + 0.42
            );
            roomStageGroup.add(wDot);
          }
        }
      } else if (rid === 'sakura_courtyard') {
        // Tranquil reflective pond basin right outside the veranda
        const pondWater = new THREE.Mesh(
          new THREE.PlaneGeometry(14, 5.4),
          new THREE.MeshStandardMaterial({
            color: 0x426878,
            roughness: 0.14,
            metalness: 0.55,
            transparent: true,
            opacity: 0.82,
          })
        );
        pondWater.rotation.x = -Math.PI / 2;
        pondWater.position.set(0, 0.04, -6.8);
        roomStageGroup.add(pondWater);

        const ripplePositions: [number, number][] = [
          [-1.2, -6.4],
          [1.6, -7.2],
        ];
        for (const [rx, rz] of ripplePositions) {
          const rRing = new THREE.Mesh(
            new THREE.RingGeometry(0.28, 0.35, 24),
            new THREE.MeshBasicMaterial({
              color: 0xffeef4,
              transparent: true,
              opacity: 0.48,
              side: THREE.DoubleSide,
            })
          );
          rRing.rotation.x = -Math.PI / 2;
          rRing.position.set(rx, 0.06, rz);
          roomStageGroup.add(rRing);
          h.pondRipples.push(rRing);
        }
      } else if (rid === 'office' || rid === 'living_room') {
        // Subtle exterior balcony rail & foreground pine crowns
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(11.5, 0.07, 0.08),
          midMat
        );
        rail.position.set(0, 0.72, -5.4);
        roomStageGroup.add(rail);
        for (let px = -5.0; px <= 5.0; px += 1.25) {
          const post = new THREE.Mesh(
            new THREE.CylinderGeometry(0.03, 0.03, 0.75, 6),
            midMat
          );
          post.position.set(px, 0.36, -5.4);
          roomStageGroup.add(post);
        }
      }

      // ----------------------------------------------------------------------
      // 3. Deep 1-Point Perspective Floor With Real-Time Window Light-Spill Shader
      // ----------------------------------------------------------------------
      const floorStyle = getRoomFloorStyle(rid);
      const floorTex = getFloorTexture(rid);
      const floorMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        roughness: floorStyle.roughness,
        metalness: floorStyle.metalness,
      });
      floorMat.customProgramCacheKey = () => `room-floor-spill-${rid}`;
      floorMat.onBeforeCompile = (shader) => {
        shader.uniforms.uSpillColor = floorSpillUniforms.uSpillColor;
        shader.uniforms.uSpillIntensity = floorSpillUniforms.uSpillIntensity;
        shader.uniforms.uTime = floorSpillUniforms.uTime;
        shader.vertexShader =
          `varying vec3 vFloorWorldPos;\n` +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            `#include <begin_vertex>
             vFloorWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
          );
        shader.fragmentShader =
          `varying vec3 vFloorWorldPos;
           uniform vec3 uSpillColor;
           uniform float uSpillIntensity;
           uniform float uTime;\n` +
          shader.fragmentShader.replace(
            '#include <dithering_fragment>',
            `
            // Window light spill pool across central floorboards (mirrors sunset floor glare)
            float spillZ = smoothstep(-4.4, -2.8, vFloorWorldPos.z) * smoothstep(3.9, -1.6, vFloorWorldPos.z);
            float spillX = 1.0 - smoothstep(1.2, 4.4, abs(vFloorWorldPos.x));
            // Window mullion shadow bands
            float mullionShadow = smoothstep(0.05, 0.22, abs(vFloorWorldPos.x + 1.15))
                                * smoothstep(0.05, 0.22, abs(vFloorWorldPos.x - 1.15));
            float shimmer = 0.94 + 0.06 * sin(uTime * 0.7 + vFloorWorldPos.z * 2.0);
            float spillMask = spillZ * spillX * mullionShadow * uSpillIntensity * shimmer;
            gl_FragColor.rgb += uSpillColor * spillMask * 0.42;
            #include <dithering_fragment>
            `
          );
      };

      const floorMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(13.5, 11.2),
        floorMat
      );
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.set(0, 0, 0.6);
      roomStageGroup.add(floorMesh);

      // ----------------------------------------------------------------------
      // 4. Deep Recessed Ceiling + Perspective Beams + Left/Right Architectural Return Walls
      // ----------------------------------------------------------------------
      const ceilingMat = new THREE.MeshStandardMaterial({
        color: shellColors.beam,
        roughness: 0.95,
      });
      const ceilingMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(13.8, 11.4),
        ceilingMat
      );
      ceilingMesh.rotation.x = Math.PI / 2;
      ceilingMesh.position.set(0, 4.45, 0.6);
      roomStageGroup.add(ceilingMesh);

      const rafterMat = new THREE.MeshStandardMaterial({
        color: shellColors.trim,
        roughness: 0.85,
      });
      for (const rz of [-3.4, -1.4, 0.8, 3.0]) {
        const rafter = new THREE.Mesh(
          new THREE.BoxGeometry(12.2, 0.24, 0.26),
          rafterMat
        );
        rafter.position.set(0, 4.26, rz);
        roomStageGroup.add(rafter);
      }

      // Perspective Left & Right Framing Walls (slight funnel angle pulls viewer into depth)
      const wallMat = new THREE.MeshStandardMaterial({
        color: shellColors.wall,
        roughness: 0.9,
      });
      const wallGeo = new THREE.PlaneGeometry(10.5, 4.6);

      const leftWall = new THREE.Mesh(wallGeo, wallMat);
      leftWall.position.set(-5.35, 2.25, 0.6);
      leftWall.rotation.y = Math.PI / 2 - 0.08;
      roomStageGroup.add(leftWall);

      const rightWall = new THREE.Mesh(wallGeo, wallMat);
      rightWall.position.set(5.35, 2.25, 0.6);
      rightWall.rotation.y = -Math.PI / 2 + 0.08;
      roomStageGroup.add(rightWall);

      // Panoramic Window Frame & Mullions at z = -4.05
      const mullionMat = new THREE.MeshStandardMaterial({
        color: shellColors.mullion,
        roughness: 0.72,
        metalness: 0.16,
      });

      const sillHeight = rid === 'cafe_corner' || rid === 'office' ? 0.55 : 0.28;
      const bottomSill = new THREE.Mesh(
        new THREE.BoxGeometry(11.2, sillHeight, 0.35),
        mullionMat
      );
      bottomSill.position.set(0, sillHeight / 2, -4.05);
      roomStageGroup.add(bottomSill);

      const topLintel = new THREE.Mesh(
        new THREE.BoxGeometry(11.2, 0.42, 0.35),
        mullionMat
      );
      topLintel.position.set(0, 4.22, -4.05);
      roomStageGroup.add(topLintel);

      for (const mx of [-4.6, -1.55, 1.55, 4.6]) {
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(Math.abs(mx) > 4 ? 0.42 : 0.14, 4.2, 0.26),
          mullionMat
        );
        pillar.position.set(mx, 2.1, -4.05);
        roomStageGroup.add(pillar);
      }

      // Upper transom bar
      const transom = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 0.1, 0.18),
        mullionMat
      );
      transom.position.set(0, 3.45, -4.05);
      roomStageGroup.add(transom);

      // ----------------------------------------------------------------------
      // 5. Room-Specific Architectural Details & AAA Game Signature VFX
      // ----------------------------------------------------------------------
      const addSunbeams = (
        count: number,
        colorHex: number,
        opacity: number,
        tiltZ = -0.34
      ) => {
        const usableCount = q === 'minimal' ? 0 : q === 'high' ? count : Math.max(2, count - 1);
        for (let b = 0; b < usableCount; b++) {
          const bMat = createVolumetricBeamMat(colorHex, opacity);
          h.beamMaterials.push(bMat);
          const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 7.6), bMat);
          const t = usableCount <= 1 ? 0 : b / (usableCount - 1) - 0.5;
          beam.position.set(t * 4.8 + 0.4, 2.35, -2.6 + (b % 2) * 0.7);
          beam.rotation.z = tiltZ;
          beam.rotation.x = 0.24;
          roomStageGroup.add(beam);
        }
      };

      const addDustParticles = (
        baseCount: number,
        colorHex: number,
        size: number,
        zRange: [number, number]
      ) => {
        const count = Math.max(18, Math.round(baseCount * qScale));
        const pos = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
          pos[i * 3] = (Math.random() - 0.5) * 8.4;
          pos[i * 3 + 1] = 0.35 + Math.random() * 3.6;
          pos[i * 3 + 2] = zRange[0] + Math.random() * (zRange[1] - zRange[0]);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        const mat = new THREE.PointsMaterial({
          color: colorHex,
          size,
          map: getSoftRadialTexture(),
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        });
        const pts = new THREE.Points(geo, mat);
        roomStageGroup.add(pts);
        h.dustPoints = pts;
      };

      if (rid === 'office') {
        // Venetian blinds slats at upper window + Spirit City / Control sunbeams + crisp glass specular
        for (let s = 0; s < 5; s++) {
          const slat = new THREE.Mesh(
            new THREE.BoxGeometry(9.0, 0.045, 0.08),
            mullionMat
          );
          slat.position.set(0, 3.92 - s * 0.11, -3.96);
          slat.rotation.x = 0.38;
          roomStageGroup.add(slat);
        }
        // Subtle crisp window glass reflection strip
        const glassHighlight = new THREE.Mesh(
          new THREE.PlaneGeometry(0.65, 3.8),
          new THREE.MeshBasicMaterial({
            color: 0xdff5ff,
            transparent: true,
            opacity: 0.07,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glassHighlight.position.set(2.4, 2.2, -3.9);
        glassHighlight.rotation.z = -0.22;
        roomStageGroup.add(glassHighlight);

        addSunbeams(4, 0xfff3d0, 0.2, -0.38);
        addDustParticles(55, 0xfff8dc, 0.14, [-3.6, 2.2]);
      } else if (rid === 'living_room') {
        // Last of Us golden GI shafts + cozy crackling left hearth firelight & embers
        addSunbeams(4, 0xffaa68, 0.26, -0.32);

        const hearthPt = new THREE.PointLight(0xff823a, 2.2, 9.5, 1.5);
        hearthPt.position.set(-4.35, 0.85, -1.6);
        roomStageGroup.add(hearthPt);
        h.hearthLight = hearthPt;

        for (let f = 0; f < 3; f++) {
          const flame = new THREE.Mesh(
            new THREE.ConeGeometry(0.14 - f * 0.025, 0.45 - f * 0.06, 6),
            new THREE.MeshBasicMaterial({
              color: f === 1 ? 0xffe17d : 0xff773d,
              transparent: true,
              opacity: 0.85,
              blending: THREE.AdditiveBlending,
            })
          );
          flame.position.set(-4.75, 0.42 + f * 0.05, -1.75 + (f - 1) * 0.22);
          roomStageGroup.add(flame);
          h.hearthFlames.push(flame);
        }

        const emberCount = Math.max(14, Math.round(30 * qScale));
        const ePos = new Float32Array(emberCount * 3);
        for (let i = 0; i < emberCount; i++) {
          ePos[i * 3] = -4.85 + Math.random() * 0.8;
          ePos[i * 3 + 1] = 0.25 + Math.random() * 2.1;
          ePos[i * 3 + 2] = -2.3 + Math.random() * 1.4;
        }
        const eGeo = new THREE.BufferGeometry();
        eGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
        const embers = new THREE.Points(
          eGeo,
          new THREE.PointsMaterial({
            color: 0xffb35c,
            size: 0.11,
            map: getSoftRadialTexture(),
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
          })
        );
        roomStageGroup.add(embers);
        h.hearthEmbers = embers;
      } else if (rid === 'garden') {
        // Ghost of Tsushima real-time wind-swaying 3D terrace grass + fireflies + sunbeams
        const bladeCount = Math.max(60, Math.round(180 * qScale));
        const bladeGeo = new THREE.ConeGeometry(0.055, 0.52, 3);
        bladeGeo.translate(0, 0.26, 0);
        const bladeMat = new THREE.MeshStandardMaterial({
          color: 0x67a855,
          roughness: 0.65,
        });
        bladeMat.customProgramCacheKey = () => 'room-garden-grass-v1';
        bladeMat.onBeforeCompile = (shader) => {
          shader.uniforms.uTime = h.grassUniforms.uTime;
          shader.vertexShader =
            `uniform float uTime;\n` +
            shader.vertexShader.replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               vec4 inst = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
               float tip = smoothstep(0.05, 0.52, position.y);
               float gust = sin(uTime * 2.3 + inst.x * 0.75 + inst.z * 0.55) * 0.14
                          + cos(uTime * 1.4 - inst.x * 0.45) * 0.06;
               transformed.x += gust * tip;
               transformed.z += gust * 0.35 * tip;`
            );
        };
        const grassInst = new THREE.InstancedMesh(bladeGeo, bladeMat, bladeCount);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < bladeCount; i++) {
          const rx = (Math.random() - 0.5) * 10.0;
          const rz = -3.7 - Math.random() * 1.8;
          dummy.position.set(rx, 0.22, rz);
          dummy.rotation.y = Math.random() * Math.PI * 2;
          const sy = 0.7 + Math.random() * 0.9;
          dummy.scale.set(0.9, sy, 0.9);
          dummy.updateMatrix();
          grassInst.setMatrixAt(i, dummy.matrix);
        }
        grassInst.instanceMatrix.needsUpdate = true;
        roomStageGroup.add(grassInst);

        addSunbeams(4, 0xe8ffbf, 0.22, -0.3);
        addDustParticles(42, 0xfff3a8, 0.18, [-4.5, 1.6]);
      } else if (rid === 'cafe_corner') {
        // Persona 5 Royal / Coffee Talk: Frosted Rain-on-Glass Shader + Neon bokeh bounce + Coffee steam
        if (q !== 'minimal') {
          const rainMat = createRainGlassMaterial();
          h.rainGlassMat = rainMat;
          const glassPane = new THREE.Mesh(
            new THREE.PlaneGeometry(9.2, 3.7),
            rainMat
          );
          glassPane.position.set(0, 2.25, -3.94);
          roomStageGroup.add(glassPane);
        }
        // Subtle dual neon accent wall glow inside cafe
        const neonWarm = new THREE.PointLight(0xff7d54, 1.3, 8.0, 1.6);
        neonWarm.position.set(-2.5, 2.8, -2.5);
        roomStageGroup.add(neonWarm);
        const neonCool = new THREE.PointLight(0x52dce6, 1.1, 8.0, 1.6);
        neonCool.position.set(2.8, 2.7, -2.4);
        roomStageGroup.add(neonCool);

        // Soft drifting espresso steam particles
        addDustParticles(34, 0xfff3e8, 0.2, [-3.4, 0.8]);
      } else if (rid === 'library') {
        // Hogwarts Legacy: 14-18 Levitating 3D Candles + Grand Arched Sunbeams + Gold Dust
        const archMat = mullionMat;
        const archLeft = new THREE.Mesh(
          new THREE.TorusGeometry(2.1, 0.14, 8, 24, Math.PI),
          archMat
        );
        archLeft.position.set(-2.35, 2.55, -3.96);
        roomStageGroup.add(archLeft);
        const archRight = archLeft.clone();
        archRight.position.set(2.35, 2.55, -3.96);
        roomStageGroup.add(archRight);

        const candleCount = Math.max(6, Math.round(14 * qScale));
        const waxGeo = new THREE.CylinderGeometry(0.036, 0.04, 0.28, 8);
        const waxMat = new THREE.MeshStandardMaterial({
          color: 0xfbf3de,
          roughness: 0.7,
        });
        const flameGeo = new THREE.SphereGeometry(0.045, 8, 8);

        for (let c = 0; c < candleCount; c++) {
          const cg = new THREE.Group();
          const wax = new THREE.Mesh(waxGeo, waxMat);
          cg.add(wax);
          const flameMat = new THREE.MeshBasicMaterial({
            color: 0xffd275,
            transparent: true,
            opacity: 0.92,
          });
          const flame = new THREE.Mesh(flameGeo, flameMat);
          flame.scale.set(0.85, 1.6, 0.85);
          flame.position.y = 0.2;
          cg.add(flame);

          const halo = new THREE.Mesh(
            new THREE.PlaneGeometry(0.32, 0.32),
            new THREE.MeshBasicMaterial({
              color: 0xffca6b,
              map: getSoftRadialTexture(),
              transparent: true,
              opacity: 0.55,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.position.y = 0.2;
          cg.add(halo);

          const cx = ((c / (candleCount - 1)) - 0.5) * 7.8 + (c % 2 === 0 ? -0.25 : 0.25);
          const cy = 2.65 + (c % 3) * 0.44;
          const cz = -2.6 + (c % 4) * 1.1;
          cg.position.set(cx, cy, cz);
          roomStageGroup.add(cg);
          h.floatingCandles.push({
            group: cg,
            flame,
            baseY: cy,
            phase: c * 0.95,
          });
        }

        addSunbeams(5, 0xffe49c, 0.25, -0.28);
        addDustParticles(65, 0xffe599, 0.16, [-3.8, 2.2]);
      } else if (rid === 'rooftop_loft') {
        // Stray: Warm catenary Edison string lights + floating valley mist ribbons
        const catCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(-4.4, 3.65, -2.8),
          new THREE.Vector3(-2.1, 3.15, -2.5),
          new THREE.Vector3(0.0, 2.95, -2.35),
          new THREE.Vector3(2.2, 3.18, -2.5),
          new THREE.Vector3(4.4, 3.65, -2.8),
        ]);
        const cord = new THREE.Mesh(
          new THREE.TubeGeometry(catCurve, 28, 0.014, 6, false),
          new THREE.MeshBasicMaterial({ color: 0x161922 })
        );
        roomStageGroup.add(cord);

        const bulbCount = 11;
        const bulbGeo = new THREE.SphereGeometry(0.06, 10, 10);
        for (let i = 0; i < bulbCount; i++) {
          const u = (i + 0.5) / bulbCount;
          const pt = catCurve.getPoint(u);
          const bMat = new THREE.MeshBasicMaterial({ color: 0xffcf73 });
          const bulb = new THREE.Mesh(bulbGeo, bMat);
          bulb.position.set(pt.x, pt.y - 0.06, pt.z);
          roomStageGroup.add(bulb);

          const halo = new THREE.Mesh(
            new THREE.PlaneGeometry(0.46, 0.46),
            new THREE.MeshBasicMaterial({
              color: 0xffb34d,
              map: getSoftRadialTexture(),
              transparent: true,
              opacity: 0.52,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          halo.position.copy(bulb.position);
          roomStageGroup.add(halo);
          h.stringLightBulbs.push({ mesh: bulb, mat: bMat, phase: i * 0.7 });
        }

        // Translucent mist bands floating outside terrace
        if (q !== 'minimal') {
          for (let m = 0; m < 3; m++) {
            const mistMesh = new THREE.Mesh(
              new THREE.PlaneGeometry(11.0, 2.4),
              new THREE.MeshBasicMaterial({
                color: 0x8ea9d8,
                map: getSoftRadialTexture(),
                transparent: true,
                opacity: 0.16,
                depthWrite: false,
              })
            );
            const bx = (m - 1) * 3.5;
            mistMesh.position.set(bx, 0.9 + m * 0.45, -6.2 - m * 1.4);
            roomStageGroup.add(mistMesh);
            h.mistSheets.push({
              mesh: mistMesh,
              speed: 0.22 + m * 0.08,
              baseX: bx,
            });
          }
        }
      } else if (rid === 'sakura_courtyard') {
        // Sekiro: 3D Tumbling Sakura Petals + Afternoon Sunbeams
        addSunbeams(4, 0xffdcb0, 0.24, -0.32);

        const petalCount = Math.max(22, Math.round(52 * qScale));
        const petalGeo = new THREE.PlaneGeometry(0.11, 0.075);
        const petalMat = new THREE.MeshBasicMaterial({
          color: 0xf8c4d2,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const inst = new THREE.InstancedMesh(petalGeo, petalMat, petalCount);
        const pData = new Float32Array(petalCount * 6);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < petalCount; i++) {
          const px = (Math.random() - 0.5) * 10;
          const py = Math.random() * 4.2;
          const pz = -5.5 + Math.random() * 7.2;
          pData[i * 6] = px;
          pData[i * 6 + 1] = py;
          pData[i * 6 + 2] = pz;
          pData[i * 6 + 3] = 0.45 + Math.random() * 0.55; // fall speed
          pData[i * 6 + 4] = 0.65 + Math.random() * 0.7; // drift speed
          pData[i * 6 + 5] = Math.random() * Math.PI * 2; // spin phase
          dummy.position.set(px, py, pz);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        roomStageGroup.add(inst);
        h.sakuraPetals = { inst, data: pData, count: petalCount };
      }

      applyMoodUniforms(h.activePeriodRef.current, rid);
      renderOnce();
    };

    const rebuildWeather = (w: RoomResolvedWeather, q: VfxQuality) => {
      const h = handlesRef.current;
      if (!h) return;
      disposeStageGroup(weatherGroup);
      h.weatherState = { kind: w, points: null, velocities: null, count: 0 };

      if (w === 'clear') {
        renderOnce();
        return;
      }

      const qScale = q === 'minimal' ? 0.35 : q === 'high' ? 1.5 : 1.0;
      const count = Math.max(20, Math.round(72 * qScale));
      const pos = new Float32Array(count * 3);
      const vel = new Float32Array(count * 3);

      for (let i = 0; i < count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 11.0;
        pos[i * 3 + 1] = Math.random() * 4.6;
        pos[i * 3 + 2] = -4.2 + Math.random() * 6.5;

        if (w === 'rain') {
          vel[i * 3] = -0.8;
          vel[i * 3 + 1] = -(6.5 + Math.random() * 3.0);
        } else if (w === 'snow') {
          vel[i * 3] = (Math.random() - 0.5) * 0.4;
          vel[i * 3 + 1] = -(0.6 + Math.random() * 0.6);
        } else if (w === 'sakura') {
          vel[i * 3] = 0.65 + Math.random() * 0.5;
          vel[i * 3 + 1] = -(0.55 + Math.random() * 0.45);
        } else {
          vel[i * 3] = (Math.random() - 0.5) * 0.35;
          vel[i * 3 + 1] = (Math.random() - 0.5) * 0.25;
        }
        vel[i * 3 + 2] = (Math.random() - 0.5) * 0.2;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const colorMap: Record<Exclude<RoomResolvedWeather, 'clear'>, number> = {
        rain: 0xcfe8ff,
        snow: 0xffffff,
        sakura: 0xf7b9ca,
        fireflies: 0xffe48c,
      };
      const sizeMap: Record<Exclude<RoomResolvedWeather, 'clear'>, number> = {
        rain: 0.08,
        snow: 0.14,
        sakura: 0.16,
        fireflies: 0.2,
      };

      const pts = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          color: colorMap[w],
          size: sizeMap[w],
          map: getSoftRadialTexture(),
          transparent: true,
          opacity: w === 'fireflies' ? 0.9 : 0.72,
          depthWrite: false,
          blending:
            w === 'fireflies' ? THREE.AdditiveBlending : THREE.NormalBlending,
        })
      );
      weatherGroup.add(pts);
      h.weatherState = { kind: w, points: pts, velocities: vel, count };
      renderOnce();
    };

    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;
    const petalDummy = new THREE.Object3D();

    const tick = (now: number) => {
      if (pausedRef.current) {
        rafId = null;
        return;
      }
      const h = handlesRef.current;
      if (!h) return;

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // Smooth 3D Parallax Camera tracking mouse pointer
      const px = pointerRef.current.x;
      const py = pointerRef.current.y;
      const targetCamX = px * 0.34 + Math.sin(elapsed * 0.32) * 0.025;
      const targetCamY = 1.95 - py * 0.14 + Math.cos(elapsed * 0.27) * 0.015;
      camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 6);
      camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 6);
      camera.lookAt(0, 1.56, -6.5);

      // Update shaders
      floorSpillUniforms.uTime.value = elapsed;
      h.grassUniforms.uTime.value = elapsed;
      if (h.vistaUniforms) {
        h.vistaUniforms.uTime.value = elapsed;
      }
      for (const bm of h.beamMaterials) {
        bm.uniforms.uTime.value = elapsed;
      }
      if (h.rainGlassMat) {
        h.rainGlassMat.uniforms.uTime.value = elapsed;
      }

      // Living Room fireplace flicker & embers
      if (h.hearthLight) {
        h.hearthLight.intensity =
          2.05 +
          Math.sin(elapsed * 7.5) * 0.35 +
          Math.cos(elapsed * 12.2) * 0.18;
      }
      for (let f = 0; f < h.hearthFlames.length; f++) {
        const fl = h.hearthFlames[f];
        fl.scale.y = 0.88 + Math.sin(elapsed * 9.0 + f * 1.9) * 0.22;
        fl.rotation.z = Math.sin(elapsed * 6.5 + f) * 0.1;
      }
      if (h.hearthEmbers) {
        const attr = h.hearthEmbers.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i + 1] += dt * 0.72;
          arr[i] += Math.sin(elapsed * 3.0 + i) * dt * 0.15;
          if (arr[i + 1] > 2.35) {
            arr[i + 1] = 0.28;
            arr[i] = -4.85 + Math.random() * 0.7;
          }
        }
        attr.needsUpdate = true;
      }

      // Office / Library / Garden sunlit dust or fireflies drift
      if (h.dustPoints) {
        const attr = h.dustPoints.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        for (let i = 0; i < arr.length; i += 3) {
          arr[i] += Math.sin(elapsed * 0.65 + i) * dt * 0.12;
          arr[i + 1] += Math.cos(elapsed * 0.55 + i * 0.7) * dt * 0.1;
          if (arr[i + 1] > 4.0) arr[i + 1] = 0.4;
          if (arr[i + 1] < 0.35) arr[i + 1] = 3.9;
        }
        attr.needsUpdate = true;
      }

      // Library Hogwarts Levitating Candles
      for (const c of h.floatingCandles) {
        c.group.position.y = c.baseY + Math.sin(elapsed * 1.45 + c.phase) * 0.08;
        const flicker = 0.85 + Math.sin(elapsed * 11.0 + c.phase * 2.0) * 0.2;
        c.flame.scale.set(0.85 * flicker, 1.55 * flicker, 0.85 * flicker);
      }

      // Rooftop Loft String Lights & Drifting Skyline Mist
      for (const b of h.stringLightBulbs) {
        const shimmer = 0.88 + Math.sin(elapsed * 2.8 + b.phase) * 0.12;
        b.mat.color.setRGB(1.0 * shimmer, 0.81 * shimmer, 0.45 * shimmer);
      }
      for (const m of h.mistSheets) {
        m.mesh.position.x += dt * m.speed;
        if (m.mesh.position.x > 8.5) m.mesh.position.x = -8.5;
      }

      // Sakura Courtyard Tumbling 3D Petals + Pond Ripples
      if (h.sakuraPetals) {
        const { inst, data, count } = h.sakuraPetals;
        for (let i = 0; i < count; i++) {
          const j = i * 6;
          data[j] += dt * data[j + 4] + Math.sin(elapsed + data[j + 5]) * dt * 0.25;
          data[j + 1] -= dt * data[j + 3];
          if (data[j + 1] < 0.05 || data[j] > 5.5) {
            data[j] = -5.5 + Math.random() * 8.0;
            data[j + 1] = 3.8 + Math.random() * 0.8;
          }
          petalDummy.position.set(data[j], data[j + 1], data[j + 2]);
          petalDummy.rotation.set(
            elapsed * 2.1 + data[j + 5],
            elapsed * 1.6 + data[j + 5],
            elapsed * 2.4
          );
          petalDummy.updateMatrix();
          inst.setMatrixAt(i, petalDummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
      }

      for (let r = 0; r < h.pondRipples.length; r++) {
        const ring = h.pondRipples[r];
        const cyc = (elapsed * 0.35 + r * 0.5) % 1;
        const sc = 0.4 + cyc * 2.2;
        ring.scale.set(sc, sc, 1);
        (ring.material as THREE.MeshBasicMaterial).opacity = (1 - cyc) * 0.42;
      }

      // Global Weather Overlay Particles
      if (h.weatherState.points && h.weatherState.velocities) {
        const attr = h.weatherState.points.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const arr = attr.array as Float32Array;
        const vel = h.weatherState.velocities;
        for (let i = 0; i < h.weatherState.count; i++) {
          const k = i * 3;
          arr[k] += vel[k] * dt;
          arr[k + 1] += vel[k + 1] * dt;
          arr[k + 2] += vel[k + 2] * dt;
          if (h.weatherState.kind === 'fireflies') {
            if (arr[k + 1] < 0.3 || arr[k + 1] > 4.2) vel[k + 1] *= -1;
            if (Math.abs(arr[k]) > 5.2) vel[k] *= -1;
          } else if (arr[k + 1] < 0.05) {
            arr[k] = (Math.random() - 0.5) * 11.0;
            arr[k + 1] = 4.4 + Math.random() * 0.5;
          }
        }
        attr.needsUpdate = true;
      }

      renderer.render(scene, camera);
      rafId = window.requestAnimationFrame(tick);
    };

    const resumeLoop = () => {
      if (rafId !== null || pausedRef.current) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    handlesRef.current = {
      renderer,
      scene,
      camera,
      fog,
      hemiLight,
      keyLight,
      roomStageGroup,
      weatherGroup,
      vistaTexture: null,
      vistaUniforms: null,
      floorSpillUniforms,
      beamMaterials: [],
      rainGlassMat: null,
      grassUniforms: { uTime: { value: 0 } },
      hearthLight: null,
      hearthFlames: [],
      hearthEmbers: null,
      dustPoints: null,
      floatingCandles: [],
      stringLightBulbs: [],
      mistSheets: [],
      sakuraPetals: null,
      pondRipples: [],
      skylineWindowMats: [],
      weatherState: {
        kind: weatherEffect,
        points: null,
        velocities: null,
        count: 0,
      },
      activePeriodRef: { current: circadianPeriod },
      activeRoomRef: { current: roomId },
      activeQualityRef: { current: vfxQuality },
      renderOnce,
      resumeLoop,
      rebuildRoomStage,
      rebuildWeather,
      applyMoodUniforms,
    };

    rebuildRoomStage(roomId, vfxQuality);
    rebuildWeather(weatherEffect, vfxQuality);
    resumeLoop();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      const h = handlesRef.current;
      if (h?.vistaTexture) h.vistaTexture.dispose();
      disposeStageGroup(roomStageGroup);
      disposeStageGroup(weatherGroup);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      handlesRef.current = null;
    };
  }, []);

  // 2. Rebuild stage when roomId or vfxQuality changes (reusing single WebGL context)
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.activeRoomRef.current = roomId;
    h.activeQualityRef.current = vfxQuality;
    const dpr = window.devicePixelRatio || 1;
    h.renderer.setPixelRatio(
      vfxQuality === 'minimal' ? 1 : vfxQuality === 'high' ? Math.min(dpr, 2) : Math.min(dpr, 1.5)
    );
    h.rebuildRoomStage(roomId, vfxQuality);
    h.rebuildWeather(h.weatherState.kind, vfxQuality);
  }, [roomId, vfxQuality]);

  // 3. Update atmospheric lighting mood when circadianPeriod changes
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.activePeriodRef.current = circadianPeriod;
    h.applyMoodUniforms(circadianPeriod, h.activeRoomRef.current);
    h.renderOnce();
  }, [circadianPeriod]);

  // 4. Update global weather overlay particles when weatherEffect changes
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    h.rebuildWeather(weatherEffect, h.activeQualityRef.current);
  }, [weatherEffect]);

  // 5. Eco Idle Pause / Resume cleanly
  useEffect(() => {
    const h = handlesRef.current;
    if (!h) return;
    if (!ecoPaused) {
      h.resumeLoop();
    } else {
      h.renderOnce();
    }
  }, [ecoPaused]);

  return (
    <div
      ref={mountRef}
      className={`pointer-events-none h-full w-full ${className}`}
    />
  );
};
