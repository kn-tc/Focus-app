import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { useT } from '../../core/i18n';
import type {
  CircadianOverride,
  PlantedTree,
  TreeSpeciesId,
  VfxQuality,
  WeatherEffect,
} from '../../core/types';
import {
  FOREST_PLOTS,
  getForestPlotById,
  getTreeSpeciesById,
  TREE_SPECIES,
} from '../../data/catalog';

export interface ForestCareBurst {
  plotId: string;
  kind: 'water' | 'fertilize';
  ts: number;
}

export interface Forest3DCanvasProps {
  trees: PlantedTree[];
  selectedPlotId?: string | null;
  onSelectPlot?: (plotId: string) => void;
  weatherEffect?: WeatherEffect;
  circadianOverride?: CircadianOverride;
  systemIsDark?: boolean;
  systemSyncBackground?: boolean;
  ecoPaused?: boolean;
  vfxQuality?: VfxQuality;
  lastCareBurst?: ForestCareBurst | null;
  className?: string;
}

type SkyPeriod = 'dawn' | 'day' | 'golden' | 'night';
type ResolvedWeather = Exclude<WeatherEffect, 'auto'>;

interface SkyPalette {
  period: SkyPeriod;
  top: number;
  horizon: number;
  bottom: number;
  fog: number;
  sunColor: number;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  lanternIntensity: number;
  showStars: boolean;
  showClouds: boolean;
}

const SKY_PALETTES: Record<SkyPeriod, SkyPalette> = {
  dawn: {
    period: 'dawn',
    top: 0x9aa9c9,
    horizon: 0xf7cbb4,
    bottom: 0xfbe5d4,
    fog: 0xf2d6c4,
    sunColor: 0xffd7b0,
    sunIntensity: 1.25,
    sunPos: [-14, 9, -10],
    hemiSky: 0xffdfc8,
    hemiGround: 0x5c6e4e,
    hemiIntensity: 0.72,
    lanternIntensity: 0.5,
    showStars: false,
    showClouds: true,
  },
  day: {
    period: 'day',
    top: 0x7db3db,
    horizon: 0xdcebf4,
    bottom: 0xf6f1e4,
    fog: 0xd9e8ec,
    sunColor: 0xfff4d6,
    sunIntensity: 1.55,
    sunPos: [10, 17, 8],
    hemiSky: 0xdff0ff,
    hemiGround: 0x6b7f58,
    hemiIntensity: 0.85,
    lanternIntensity: 0,
    showStars: false,
    showClouds: true,
  },
  golden: {
    period: 'golden',
    top: 0x78769c,
    horizon: 0xf0a672,
    bottom: 0xf7cf94,
    fog: 0xe6b58c,
    sunColor: 0xffbe76,
    sunIntensity: 1.4,
    sunPos: [15, 7, -11],
    hemiSky: 0xffc994,
    hemiGround: 0x5d5743,
    hemiIntensity: 0.7,
    lanternIntensity: 1.4,
    showStars: false,
    showClouds: true,
  },
  night: {
    period: 'night',
    top: 0x131b2e,
    horizon: 0x263552,
    bottom: 0x2d3b4d,
    fog: 0x1e2a3f,
    sunColor: 0xa9c3eb,
    sunIntensity: 0.55,
    sunPos: [-11, 14, -12],
    hemiSky: 0x455a85,
    hemiGround: 0x222d26,
    hemiIntensity: 0.5,
    lanternIntensity: 2.6,
    showStars: true,
    showClouds: false,
  },
};

function resolveSkyPeriod(
  override: CircadianOverride | undefined,
  systemSync: boolean,
  systemIsDark: boolean,
  localHour: number
): SkyPeriod {
  if (override && override !== 'auto') {
    if (override === 'dawn') return 'dawn';
    if (override === 'morning' || override === 'afternoon') return 'day';
    if (override === 'golden') return 'golden';
    return 'night';
  }
  if (systemSync && systemIsDark) {
    return 'night';
  }
  const h = ((localHour % 24) + 24) % 24;
  if (h >= 5 && h < 8) return 'dawn';
  if (h >= 8 && h < 17) return 'day';
  if (h >= 17 && h < 20) return 'golden';
  return 'night';
}

function resolveForestWeather(
  weatherEffect: WeatherEffect | undefined,
  period: SkyPeriod,
  trees: PlantedTree[]
): ResolvedWeather {
  if (weatherEffect && weatherEffect !== 'auto') {
    return weatherEffect;
  }
  if (period === 'night' || period === 'golden') return 'fireflies';
  const sakuraCount = trees.filter((t) => t.speciesId === 'sakura').length;
  if (sakuraCount >= 2) return 'sakura';
  return 'clear';
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj.userData?.sharedGlbMesh) return;
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Points ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.InstancedMesh
    ) {
      obj.geometry.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        for (const m of mat) {
          if (!m?.userData?.sharedGlbMat) m.dispose();
        }
      } else if (mat && !mat.userData?.sharedGlbMat) {
        mat.dispose();
      }
    }
  });
}

const FOREST_LUMEN_UNIFORMS = {
  uSunDir: { value: new THREE.Vector3(0.45, 0.78, 0.36).normalize() },
  uSssTint: { value: new THREE.Color(0xfff1ba) },
  uTime: { value: 0 },
};

let cachedMossGroundTex: THREE.CanvasTexture | null = null;

function getMossyClearingTexture(): THREE.CanvasTexture {
  if (cachedMossGroundTex) return cachedMossGroundTex;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6E9F58';
  ctx.fillRect(0, 0, 512, 512);

  let rng = 918273;
  const rand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  const patches = ['#5C8C4A', '#7FB362', '#8EC06E', '#527F43', '#A2CC77'];
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = patches[i % patches.length];
    ctx.globalAlpha = 0.08 + rand() * 0.14;
    const rx = rand() * 512;
    const ry = rand() * 512;
    const rr = 8 + rand() * 34;
    ctx.beginPath();
    ctx.arc(rx, ry, rr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedMossGroundTex = tex;
  return tex;
}

const gltfLoader = new GLTFLoader();
const speciesGlbCache = new Map<TreeSpeciesId, Promise<THREE.Group | null>>();

function enhanceLoadedGlbGroup(root: THREE.Group, speciesId: TreeSpeciesId): THREE.Group {
  const sssHex =
    speciesId === 'sakura'
      ? 0xffcfe0
      : speciesId === 'ginkgo'
        ? 0xffe48a
        : 0xd6ff9e;

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    obj.userData.sharedGlbMesh = true;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!(mat instanceof THREE.MeshStandardMaterial)) continue;
      mat.userData.sharedGlbMat = true;
      const mName = mat.name || obj.name || '';
      if (mName.startsWith('Emissive_')) {
        mat.emissiveIntensity = 2.4;
        continue;
      }
      if (mName.startsWith('Foliage_') || mat.transparent || mat.alphaMap) {
        mat.alphaTest = 0.42;
        mat.transparent = false;
        mat.side = THREE.DoubleSide;
        mat.vertexColors = true;
        mat.roughness = 0.68;
        mat.metalness = 0.02;
        mat.customProgramCacheKey = () => `blender-foliage-lumen-${speciesId}`;
        mat.onBeforeCompile = (shader) => {
          shader.uniforms.uSunDir = FOREST_LUMEN_UNIFORMS.uSunDir;
          shader.uniforms.uSssTint = FOREST_LUMEN_UNIFORMS.uSssTint;
          shader.uniforms.uLeafGlow = { value: new THREE.Color(sssHex) };
          shader.uniforms.uFoliageTime = FOREST_LUMEN_UNIFORMS.uTime;
          shader.vertexShader = shader.vertexShader
            .replace(
              '#include <common>',
              `#include <common>
               uniform float uFoliageTime;`
            )
            .replace(
              '#include <begin_vertex>',
              `#include <begin_vertex>
               float hMask = clamp((position.y - 0.6) * 0.45, 0.0, 1.0);
               float flutter = sin(uFoliageTime * 2.4 + position.x * 3.1 + position.z * 2.7) * 0.028 * hMask;
               transformed.x += flutter;
               transformed.y += cos(uFoliageTime * 1.9 + position.z * 2.2) * 0.015 * hMask;`
            );
          shader.fragmentShader = shader.fragmentShader
            .replace(
              '#include <common>',
              `#include <common>
               uniform vec3 uSunDir;
               uniform vec3 uSssTint;
               uniform vec3 uLeafGlow;`
            )
            .replace(
              '#include <dithering_fragment>',
              `vec3 fView = normalize(vViewPosition);
               vec3 fNorm = normalize(vNormal);
               float fBack = pow(clamp(dot(fView, -uSunDir), 0.0, 1.0), 2.2);
               float fWrap = clamp(dot(fNorm, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
               float fRim = pow(1.0 - clamp(abs(dot(fNorm, fView)), 0.0, 1.0), 2.5);
               gl_FragColor.rgb += uLeafGlow * uSssTint * (fBack * 0.42 + fWrap * 0.16 + fRim * 0.24);
               #include <dithering_fragment>`
            );
        };
      }
    }
  });
  return root;
}

function loadSpeciesGlb(speciesId: TreeSpeciesId): Promise<THREE.Group | null> {
  const cached = speciesGlbCache.get(speciesId);
  if (cached) return cached;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    gltfLoader.load(
      `./models/tree_${speciesId}.glb`,
      (gltf) => {
        resolve(enhanceLoadedGlbGroup(gltf.scene, speciesId));
      },
      undefined,
      () => {
        resolve(null);
      }
    );
  });
  speciesGlbCache.set(speciesId, promise);
  return promise;
}

let cachedBarkBumpTex: THREE.CanvasTexture | null = null;

function getSculptedBarkBumpTex(): THREE.CanvasTexture {
  if (cachedBarkBumpTex) return cachedBarkBumpTex;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  // Organic vertical sculpted bark ridges & soft crevices
  for (let i = 0; i < 64; i++) {
    const x = (i / 64) * 256;
    const w = 2 + (i % 3);
    ctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 4, 85, x - 4, 170, x + ((i % 3) - 1) * 3, 256);
    ctx.lineTo(x + w, 256);
    ctx.bezierCurveTo(x - 4 + w, 170, x + 4 + w, 85, x + w, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.needsUpdate = true;
  cachedBarkBumpTex = tex;
  return tex;
}

function makeBarkMat(
  color: number | string,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: false,
    bumpMap: getSculptedBarkBumpTex(),
    bumpScale: 0.085,
    ...extra,
  });
}

function makeLumenFoliageMat(
  color: number | string,
  sssColorHex = 0xe8ff9c,
  rimStrength = 0.28,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.56,
    metalness: 0.03,
    flatShading: false,
    ...extra,
  });
  mat.customProgramCacheKey = () =>
    `lumen-sss-foliage-v1-${sssColorHex}-${rimStrength.toFixed(2)}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSunDir = FOREST_LUMEN_UNIFORMS.uSunDir;
    shader.uniforms.uSssTint = FOREST_LUMEN_UNIFORMS.uSssTint;
    shader.uniforms.uLeafGlow = { value: new THREE.Color(sssColorHex) };
    shader.uniforms.uRimStrength = { value: rimStrength };
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform vec3 uSunDir;
         uniform vec3 uSssTint;
         uniform vec3 uLeafGlow;
         uniform float uRimStrength;`
      )
      .replace(
        '#include <dithering_fragment>',
        `vec3 nView = normalize(vViewPosition);
         vec3 nNorm = normalize(vNormal);
         // Soft downward ambient occlusion in foliage recesses
         float foliageAo = mix(0.74, 1.0, smoothstep(-0.65, 0.55, nNorm.y));
         gl_FragColor.rgb *= foliageAo;
         // View-dependent Subsurface Scattering translucent leaf glow
         float backLight = pow(clamp(dot(nView, -uSunDir), 0.0, 1.0), 2.4);
         float wrapSun = clamp(dot(nNorm, uSunDir) * 0.5 + 0.5, 0.0, 1.0);
         gl_FragColor.rgb += uLeafGlow * uSssTint * (backLight * 0.36 + wrapSun * 0.14);
         // Smooth atmospheric Fresnel rim light
         float fresnel = pow(1.0 - clamp(abs(dot(nNorm, nView)), 0.0, 1.0), 2.8);
         gl_FragColor.rgb += uSssTint * fresnel * uRimStrength;
         #include <dithering_fragment>`
      );
  };
  return mat;
}

function makeStandardMat(
  color: number | string,
  roughness = 0.78,
  metalness = 0.04,
  extra?: THREE.MeshStandardMaterialParameters
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    flatShading: false,
    ...extra,
  });
}

function createVolumetricSunbeamMat(
  colorHex: number,
  opacity: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uBeamColor: { value: new THREE.Color(colorHex) },
      uBeamOpacity: { value: opacity },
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
      uniform vec3 uBeamColor;
      uniform float uBeamOpacity;
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float xSoft = pow(clamp(sin(vUv.x * 3.14159265), 0.0, 1.0), 1.8);
        float ySoft = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.12, vUv.y);
        float dustWave = 0.85 + 0.15 * sin(uTime * 0.85 + vUv.x * 7.0 + vUv.y * 5.0);
        gl_FragColor = vec4(uBeamColor, xSoft * ySoft * uBeamOpacity * dustWave);
      }
    `,
  });
}

function computeFoliageColor(hex: string, hydration: number): THREE.Color {
  const base = new THREE.Color(hex);
  if (hydration < 35) {
    const t = Math.min(0.45, ((35 - hydration) / 35) * 0.45);
    base.lerp(new THREE.Color('#B59A62'), t);
  }
  return base;
}

// ============================================================================
// Procedural 3D Tree Builder — 6 Species × 5 Growth Stages (0..4)
// ============================================================================

function attachStage4SpiritAura(group: THREE.Group, scaleFactor = 1.0): void {
  const spiritGroup = new THREE.Group();
  spiritGroup.userData.isSpiritOrbit = true;
  const moteMat = new THREE.MeshBasicMaterial({
    color: 0xfff0b8,
    transparent: true,
    opacity: 0.92,
  });
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.072, 0), moteMat);
    mote.position.set(
      Math.cos(angle) * 1.25 * scaleFactor,
      (1.55 + (i % 2) * 0.48) * scaleFactor,
      Math.sin(angle) * 1.25 * scaleFactor
    );
    spiritGroup.add(mote);
  }
  group.add(spiritGroup);
}

function buildTreeGroupFromPrototype(
  tree: PlantedTree,
  prototype: THREE.Group | null
): THREE.Group {
  if (tree.stage === 0 || !prototype) {
    return buildTreeGroup(tree);
  }

  const group = new THREE.Group();
  const plotNum = Number(tree.plotId.replace(/\D+/g, '')) || 0;
  group.userData = {
    plotId: tree.plotId,
    speciesId: tree.speciesId,
    swayPhase: (plotNum * 1.37) % (Math.PI * 2),
    swayAmp: 0.01 + tree.stage * 0.0035,
  };

  const scaleByStage = [0.24, 0.42, 0.64, 0.88, 1.06][tree.stage] ?? 0.9;
  const modelClone = prototype.clone(true);
  modelClone.scale.setScalar(scaleByStage);
  modelClone.rotation.y = ((plotNum * 137.5) % 360) * (Math.PI / 180);
  group.add(modelClone);

  if (tree.stage === 4) {
    attachStage4SpiritAura(group, Math.max(0.85, scaleByStage));
  }
  return group;
}

function buildTreeGroup(tree: PlantedTree): THREE.Group {
  const species =
    getTreeSpeciesById(tree.speciesId) ?? TREE_SPECIES[0];
  const stage = tree.stage;
  const group = new THREE.Group();
  group.userData = {
    plotId: tree.plotId,
    speciesId: tree.speciesId,
    swayPhase: Math.random() * Math.PI * 2,
    swayAmp: 0.012 + stage * 0.004,
  };

  const trunkMat = makeBarkMat(species.trunkColor);
  const foliageColor = computeFoliageColor(species.canopyColor, tree.hydration);
  const accentColor = computeFoliageColor(species.accentColor, tree.hydration);
  const sssHex =
    species.id === 'sakura'
      ? 0xffd1e2
      : species.id === 'ginkgo'
        ? 0xffe48a
        : 0xd6ff9e;
  const foliageMat = makeLumenFoliageMat(foliageColor.getHex(), sssHex, 0.28);
  const accentMat = makeLumenFoliageMat(accentColor.getHex(), sssHex, 0.34);

  // Stage 0: Cute Tender Seedling (universal base tinted by species)
  if (stage === 0) {
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.05, 0.34, 6),
      trunkMat
    );
    stem.position.y = 0.17;
    stem.castShadow = true;
    group.add(stem);

    for (let i = 0; i < 2; i++) {
      const leaf = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.14, 0),
        i === 0 ? foliageMat : accentMat
      );
      leaf.scale.set(1.3, 0.55, 0.85);
      leaf.position.set(i === 0 ? -0.11 : 0.11, 0.36, 0);
      leaf.rotation.z = i === 0 ? 0.45 : -0.45;
      leaf.castShadow = true;
      group.add(leaf);
    }
    return group;
  }

  // Stage 1..4: Distinct Procedural Geometry per Species
  const scaleByStage = [0.4, 0.58, 0.82, 1.04, 1.24][stage] ?? 1.0;

  if (species.id === 'pine') {
    const trunkH = 0.72 * scaleByStage;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08 * scaleByStage, 0.15 * scaleByStage, trunkH, 7),
      trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    const tiers = stage === 1 ? 2 : stage === 2 ? 3 : 4;
    for (let t = 0; t < tiers; t++) {
      const frac = t / tiers;
      const radius = (0.76 - frac * 0.42) * scaleByStage;
      const coneH = (0.85 - frac * 0.14) * scaleByStage;
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(radius, coneH, 7),
        t % 2 === 0 ? foliageMat : accentMat
      );
      cone.position.y = trunkH * 0.72 + t * (0.44 * scaleByStage) + coneH * 0.35;
      cone.rotation.y = t * 0.55;
      cone.castShadow = true;
      cone.receiveShadow = true;
      group.add(cone);
    }
  } else if (species.id === 'sakura') {
    const trunkH = 1.08 * scaleByStage;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09 * scaleByStage, 0.18 * scaleByStage, trunkH, 7),
      trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.rotation.z = 0.08;
    trunk.castShadow = true;
    group.add(trunk);

    // Sweeping branches for stages >= 2
    if (stage >= 2) {
      const branchPositions: [number, number, number, number][] = [
        [-0.32, trunkH * 0.76, 0.1, 0.65],
        [0.34, trunkH * 0.8, -0.1, -0.6],
      ];
      for (const [bx, by, bz, rz] of branchPositions) {
        const branch = new THREE.Mesh(
          new THREE.CylinderGeometry(0.045 * scaleByStage, 0.075 * scaleByStage, 0.65 * scaleByStage, 6),
          trunkMat
        );
        branch.position.set(bx * scaleByStage, by, bz * scaleByStage);
        branch.rotation.z = rz;
        branch.castShadow = true;
        group.add(branch);
      }
    }

    // Fluffy cherry blossom canopy clouds
    const puffs: [number, number, number, number][] =
      stage === 1
        ? [[0, trunkH + 0.16, 0, 0.44]]
        : [
            [0, trunkH + 0.35, 0, 0.58],
            [-0.46, trunkH + 0.12, 0.18, 0.46],
            [0.48, trunkH + 0.16, -0.14, 0.45],
            [0.06, trunkH + 0.08, 0.42, 0.4],
            [-0.14, trunkH + 0.22, -0.38, 0.38],
          ];
    puffs.forEach(([px, py, pz, r], i) => {
      const puff = new THREE.Mesh(
        new THREE.IcosahedronGeometry(r * scaleByStage, 1),
        i % 2 === 0 ? foliageMat : accentMat
      );
      puff.scale.y = 0.78;
      puff.position.set(px * scaleByStage, py, pz * scaleByStage);
      puff.castShadow = true;
      puff.receiveShadow = true;
      group.add(puff);
    });
  } else if (species.id === 'ginkgo') {
    const trunkH = 1.15 * scaleByStage;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07 * scaleByStage, 0.15 * scaleByStage, trunkH, 7),
      trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    group.add(trunk);

    const fanCount = stage === 1 ? 2 : stage === 2 ? 4 : 6;
    for (let i = 0; i < fanCount; i++) {
      const angle = (i / fanCount) * Math.PI * 2;
      const dist = i === 0 ? 0 : 0.36 * scaleByStage;
      const crown = new THREE.Mesh(
        new THREE.DodecahedronGeometry((i === 0 ? 0.52 : 0.4) * scaleByStage, 0),
        i % 2 === 0 ? foliageMat : accentMat
      );
      crown.scale.set(1.15, 0.65, 1.15);
      crown.position.set(
        Math.cos(angle) * dist,
        trunkH + (i === 0 ? 0.36 : 0.12 + (i % 2) * 0.18) * scaleByStage,
        Math.sin(angle) * dist
      );
      crown.castShadow = true;
      group.add(crown);
    }
  } else if (species.id === 'willow') {
    const trunkH = 1.12 * scaleByStage;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1 * scaleByStage, 0.19 * scaleByStage, trunkH, 7),
      trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.rotation.z = -0.07;
    trunk.castShadow = true;
    group.add(trunk);

    // Umbrella sage dome
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.68 * scaleByStage, 1),
      foliageMat
    );
    dome.scale.set(1.22, 0.72, 1.22);
    dome.position.y = trunkH + 0.18 * scaleByStage;
    dome.castShadow = true;
    group.add(dome);

    // Draping weeping willow vine curtains
    const vineCount = stage === 1 ? 5 : stage === 2 ? 9 : 13;
    for (let i = 0; i < vineCount; i++) {
      const angle = (i / vineCount) * Math.PI * 2;
      const r = (0.58 + (i % 2) * 0.14) * scaleByStage;
      const vineLen = (0.62 + (i % 3) * 0.2) * scaleByStage;
      const vine = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025 * scaleByStage, 0.014 * scaleByStage, vineLen, 5),
        i % 2 === 0 ? accentMat : foliageMat
      );
      vine.position.set(
        Math.cos(angle) * r,
        trunkH + 0.05 * scaleByStage - vineLen / 2,
        Math.sin(angle) * r
      );
      vine.castShadow = true;
      group.add(vine);
    }
  } else if (species.id === 'bamboo') {
    const stalkCount = stage === 1 ? 3 : stage === 2 ? 4 : stage === 3 ? 6 : 7;
    const nodeMat = makeStandardMat('#3E633E', 0.85);
    for (let i = 0; i < stalkCount; i++) {
      const angle = (i / stalkCount) * Math.PI * 2;
      const radius = i === 0 ? 0 : (0.24 + (i % 2) * 0.1) * scaleByStage;
      const stalkH = (1.35 + ((i * 37) % 5) * 0.18) * scaleByStage;
      const sx = Math.cos(angle) * radius;
      const sz = Math.sin(angle) * radius;

      const culm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05 * scaleByStage, 0.062 * scaleByStage, stalkH, 6),
        trunkMat
      );
      culm.position.set(sx, stalkH / 2, sz);
      culm.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.04;
      culm.castShadow = true;
      group.add(culm);

      // Segmented bamboo nodes + upper leaf tufts
      const segs = 3;
      for (let s = 1; s <= segs; s++) {
        const ny = (stalkH * s) / (segs + 0.4);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.056 * scaleByStage, 0.012 * scaleByStage, 5, 8),
          nodeMat
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(sx, ny, sz);
        group.add(ring);

        if (s >= 2) {
          const tuft = new THREE.Mesh(
            new THREE.ConeGeometry(0.18 * scaleByStage, 0.36 * scaleByStage, 5),
            s % 2 === 0 ? foliageMat : accentMat
          );
          tuft.position.set(
            sx + Math.cos(angle + s) * 0.16 * scaleByStage,
            ny + 0.06,
            sz + Math.sin(angle + s) * 0.16 * scaleByStage
          );
          tuft.rotation.z = -0.55;
          tuft.castShadow = true;
          group.add(tuft);
        }
      }
    }
  } else {
    // 'oak' — Ancient Oak: sturdy wide trunk + broad multi-lobed crown + tiny glowing lanterns at Stage 3–4
    const trunkH = 1.05 * scaleByStage;
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14 * scaleByStage, 0.28 * scaleByStage, trunkH, 8),
      trunkMat
    );
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    trunk.receiveShadow = true;
    group.add(trunk);

    const lobes: [number, number, number, number][] =
      stage === 1
        ? [[0, trunkH + 0.25, 0, 0.52]]
        : [
            [0, trunkH + 0.42, 0, 0.68],
            [-0.5, trunkH + 0.22, 0.22, 0.5],
            [0.52, trunkH + 0.2, -0.18, 0.5],
            [0.12, trunkH + 0.18, 0.48, 0.46],
            [-0.18, trunkH + 0.22, -0.45, 0.45],
          ];
    lobes.forEach(([lx, ly, lz, r], idx) => {
      const lobe = new THREE.Mesh(
        new THREE.DodecahedronGeometry(r * scaleByStage, 1),
        idx === 0 ? foliageMat : makeStandardMat(foliageColor.clone().offsetHSL(0, 0, idx % 2 === 0 ? 0.04 : -0.04).getHex(), 0.84)
      );
      lobe.scale.y = 0.8;
      lobe.position.set(lx * scaleByStage, ly, lz * scaleByStage);
      lobe.castShadow = true;
      lobe.receiveShadow = true;
      group.add(lobe);
    });

    // Tiny hanging warm lanterns on mature oaks (Stage 3–4)
    if (stage >= 3) {
      const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffe49e });
      for (const side of [-1, 1]) {
        const orb = new THREE.Mesh(
          new THREE.SphereGeometry(0.08 * scaleByStage, 8, 8),
          lanternMat
        );
        orb.position.set(
          side * 0.52 * scaleByStage,
          trunkH - 0.04 * scaleByStage,
          0.18 * side * scaleByStage
        );
        group.add(orb);
      }
    }
  }

  // Stage 4 ('Ancient Spirit'): Serene floating golden spirit motes around the crown
  if (stage === 4) {
    const spiritGroup = new THREE.Group();
    spiritGroup.userData.isSpiritOrbit = true;
    const moteMat = new THREE.MeshBasicMaterial({
      color: 0xfff0b8,
      transparent: true,
      opacity: 0.9,
    });
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const mote = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), moteMat);
      mote.position.set(
        Math.cos(angle) * 1.15,
        1.7 + (i % 2) * 0.42,
        Math.sin(angle) * 1.15
      );
      spiritGroup.add(mote);
    }
    group.add(spiritGroup);
  }

  return group;
}

// ============================================================================
// Genshin-Inspired Cel-Shaded Sky Dome (AI Panorama + Procedural Atmosphere)
// ============================================================================

function createSkyDome(): {
  mesh: THREE.Mesh;
  texture: THREE.Texture | null;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uBottomColor: { value: THREE.Color };
    uSkyTex: { value: THREE.Texture | null };
    uTexMix: { value: number };
    uTintColor: { value: THREE.Color };
    uTime: { value: number };
  };
} {
  const loader = new THREE.TextureLoader();
  let loadedTex: THREE.Texture | null = null;
  const uniforms = {
    uTopColor: { value: new THREE.Color(SKY_PALETTES.day.top) },
    uHorizonColor: { value: new THREE.Color(SKY_PALETTES.day.horizon) },
    uBottomColor: { value: new THREE.Color(SKY_PALETTES.day.bottom) },
    uSkyTex: { value: null as THREE.Texture | null },
    uTexMix: { value: 0.0 },
    uTintColor: { value: new THREE.Color(0xffffff) },
    uTime: { value: 0 },
  };

  loadedTex = loader.load(
    './forest-sky.jpg',
    (tex) => {
      tex.wrapS = THREE.MirroredRepeatWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      uniforms.uSkyTex.value = tex;
      uniforms.uTexMix.value = 0.88;
    },
    undefined,
    () => {
      uniforms.uTexMix.value = 0.0;
    }
  );

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPosition.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uBottomColor;
      uniform sampler2D uSkyTex;
      uniform float uTexMix;
      uniform vec3 uTintColor;
      uniform float uTime;
      varying vec3 vWorldPosition;

      void main() {
        vec3 dir = normalize(vWorldPosition);
        float h = dir.y;
        vec3 gradCol = h >= 0.0
          ? mix(uHorizonColor, uTopColor, pow(clamp(h, 0.0, 1.0), 0.65))
          : mix(uHorizonColor, uBottomColor, clamp(-h * 3.0, 0.0, 1.0));

        // Seamless mirrored spherical panorama lookup with gentle cloud drift
        float u = (atan(dir.z, dir.x) / 3.14159265) + uTime * 0.0025;
        float v = clamp(h * 1.15 + 0.14, 0.02, 0.98);
        vec3 texCol = texture2D(uSkyTex, vec2(u, v)).rgb * uTintColor;

        float horizonFade = smoothstep(-0.18, 0.08, h);
        vec3 finalCol = mix(gradCol, texCol, uTexMix * horizonFade);
        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(62, 32, 20), mat);
  return { mesh, texture: loadedTex, uniforms };
}

// ============================================================================
// Main Forest3DCanvas Component
// ============================================================================

export const Forest3DCanvas: React.FC<Forest3DCanvasProps> = ({
  trees,
  selectedPlotId = null,
  onSelectPlot,
  weatherEffect = 'auto',
  circadianOverride = 'auto',
  systemIsDark = false,
  systemSyncBackground = true,
  ecoPaused = false,
  vfxQuality = 'standard',
  lastCareBurst = null,
  className = '',
}) => {
  const { lang } = useT();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hoveredPlotId, setHoveredPlotId] = useState<string | null>(null);
  const [localHour, setLocalHour] = useState<number>(() => new Date().getHours());
  const [isDocHidden, setIsDocHidden] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  // Latest callback refs so Three.js event listeners never stale-close
  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  const selectedPlotRef = useRef<string | null>(selectedPlotId);
  selectedPlotRef.current = selectedPlotId;

  const pausedRef = useRef<boolean>(false);
  const paused = ecoPaused || isDocHidden;
  pausedRef.current = paused;

  useEffect(() => {
    const onVis = () => setIsDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setLocalHour(new Date().getHours());
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  const skyPeriod = useMemo(
    () =>
      resolveSkyPeriod(
        circadianOverride,
        systemSyncBackground,
        systemIsDark,
        localHour
      ),
    [circadianOverride, systemSyncBackground, systemIsDark, localHour]
  );

  const activeWeather = useMemo(
    () => resolveForestWeather(weatherEffect, skyPeriod, trees),
    [weatherEffect, skyPeriod, trees]
  );

  // Scene handles persisted across prop updates without recreating WebGL context
  const sceneHandlesRef = useRef<{
    renderer: THREE.WebGLRenderer;
    composer: EffectComposer;
    bloomPass: UnrealBloomPass;
    useComposerRef: { current: boolean };
    scene: THREE.Scene;
    treesContainer: THREE.Group;
    plotRings: Map<string, THREE.Mesh>;
    plotHitTargets: THREE.Object3D[];
    skyUniforms: {
      uTopColor: { value: THREE.Color };
      uHorizonColor: { value: THREE.Color };
      uBottomColor: { value: THREE.Color };
      uSkyTex: { value: THREE.Texture | null };
      uTexMix: { value: number };
      uTintColor: { value: THREE.Color };
      uTime: { value: number };
    };
    fog: THREE.FogExp2;
    sunLight: THREE.DirectionalLight;
    hemiLight: THREE.HemisphereLight;
    lanternLights: THREE.PointLight[];
    lanternCores: THREE.MeshStandardMaterial[];
    shrineLight: THREE.PointLight;
    sunbeamsGroup: THREE.Group;
    sunbeamMats: THREE.ShaderMaterial[];
    grassInst: THREE.InstancedMesh;
    maxGrassBlades: number;
    flowerInst: THREE.InstancedMesh;
    maxFlowers: number;
    starsPoints: THREE.Points;
    moonMesh: THREE.Mesh;
    cloudsGroup: THREE.Group;
    weatherPoints: THREE.Points;
    weatherVelocities: Float32Array;
    weatherModeRef: { current: ResolvedWeather };
    careBurstGroup: THREE.Group;
    activeBursts: Array<{
      mesh: THREE.Points;
      velocities: Float32Array;
      age: number;
      maxAge: number;
      kind: 'water' | 'fertilize';
    }>;
    renderOnce: () => void;
    resumeLoop: () => void;
  } | null>(null);

  // 1. Initialize Three.js WebGL Scene ONCE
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
    } catch (err) {
      setWebglError(
        err instanceof Error ? err.message : 'WebGL is unavailable on this device.'
      );
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(SKY_PALETTES.day.fog, 0.018);
    scene.fog = fog;

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.1,
      140
    );

    // Post-Processing HDR Bloom Pipeline (runs natively on discrete GPU / RTX 2050)
    const composer = new EffectComposer(renderer);
    const renderPass = new RenderPass(scene, camera);
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(
        Math.max(1, container.clientWidth),
        Math.max(1, container.clientHeight)
      ),
      0.34,
      0.56,
      0.86
    );
    const outputPass = new OutputPass();
    composer.addPass(renderPass);
    composer.addPass(bloomPass);
    composer.addPass(outputPass);
    const useComposerRef = { current: vfxQuality !== 'minimal' };

    // Sky Dome with AI-rendered Genshin-style Panorama + Atmospheric Shader
    const {
      mesh: skyDome,
      texture: skyTexture,
      uniforms: skyUniforms,
    } = createSkyDome();
    scene.add(skyDome);

    // Lighting
    const hemiLight = new THREE.HemisphereLight(
      SKY_PALETTES.day.hemiSky,
      SKY_PALETTES.day.hemiGround,
      SKY_PALETTES.day.hemiIntensity
    );
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(
      SKY_PALETTES.day.sunColor,
      SKY_PALETTES.day.sunIntensity
    );
    sunLight.position.set(...SKY_PALETTES.day.sunPos);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 45;
    const d = 12;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    // Starfield (Night / OS Dark Mode)
    const starCount = 260;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * (Math.PI * 0.42);
      const r = 46;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi) + 4;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starsGeo = new THREE.BufferGeometry();
    starsGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starsMat = new THREE.PointsMaterial({
      color: 0xfff4cc,
      size: 0.45,
      transparent: true,
      opacity: 0.85,
      fog: false,
    });
    const starsPoints = new THREE.Points(starsGeo, starsMat);
    starsPoints.visible = false;
    scene.add(starsPoints);

    // Moon Orb (Night / OS Dark Mode)
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(1.8, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xf7e7be, fog: false })
    );
    moonMesh.position.set(-18, 20, -24);
    moonMesh.visible = false;
    scene.add(moonMesh);

    // Drifting Stylized Low-Poly 3D Clouds
    const cloudsGroup = new THREE.Group();
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xfaf6f0,
      roughness: 0.95,
      flatShading: true,
      transparent: true,
      opacity: 0.9,
    });
    for (let c = 0; c < 6; c++) {
      const cloud = new THREE.Group();
      const angle = (c / 6) * Math.PI * 2;
      cloud.position.set(
        Math.cos(angle) * (15 + (c % 2) * 5),
        10.5 + (c % 3) * 1.8,
        Math.sin(angle) * (15 + (c % 2) * 4)
      );
      cloud.userData.baseX = cloud.position.x;
      cloud.userData.speed = 0.22 + (c % 3) * 0.08;
      for (let p = 0; p < 3; p++) {
        const puff = new THREE.Mesh(
          new THREE.IcosahedronGeometry(p === 1 ? 1.45 : 1.05, 1),
          cloudMat
        );
        puff.position.set((p - 1) * 1.15, p === 1 ? 0.25 : 0, (p % 2) * 0.2);
        puff.scale.y = 0.62;
        cloud.add(puff);
      }
      cloudsGroup.add(cloud);
    }
    scene.add(cloudsGroup);

    // ========================================================================
    // UE5 Lumen / Blender Cycles Stylized PBR Clearing, Wind Grass & Volumetric Sunbeams
    // ========================================================================
    const terrainGroup = new THREE.Group();

    // Main sunlit emerald clearing disc (Textured Mossy Glade PBR)
    const groundMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(12.2, 13.4, 1.4, 36),
      new THREE.MeshStandardMaterial({
        map: getMossyClearingTexture(),
        roughness: 0.9,
        metalness: 0.02,
      })
    );
    groundMesh.position.y = -0.7;
    groundMesh.receiveShadow = true;
    terrainGroup.add(groundMesh);

    // Soft outer terrain ring blending smoothly toward sky horizon
    const outerGround = new THREE.Mesh(
      new THREE.CylinderGeometry(36, 38, 1.2, 36),
      makeStandardMat('#5E9055', 0.92, 0.01)
    );
    outerGround.position.y = -1.1;
    outerGround.receiveShadow = true;
    terrainGroup.add(outerGround);

    // Rolling perimeter hills + Blender sculpted background rim trees
    const hillMat = makeStandardMat('#6CA35E', 0.88, 0.02);
    const perimeterFallbackGroup = new THREE.Group();
    terrainGroup.add(perimeterFallbackGroup);
    const farPineMat = makeLumenFoliageMat('#3F734C', 0xa8f2ba, 0.22);
    const farTrunkMat = makeBarkMat('#70503B');
    const rimSlots: Array<{ x: number; z: number; scale: number; rotY: number; spIdx: number }> = [];
    for (let h = 0; h < 8; h++) {
      const a = (h / 8) * Math.PI * 2 + 0.25;
      const dist = 12.4 + (h % 2) * 1.6;
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(3.8 + (h % 3) * 1.1, 16, 12),
        hillMat
      );
      hill.scale.set(1.5, 0.44, 1.2);
      hill.position.set(Math.cos(a) * dist, -0.35, Math.sin(a) * dist);
      hill.receiveShadow = true;
      terrainGroup.add(hill);

      // Decorative rim forest tree anchors
      for (let bp = 0; bp < 2; bp++) {
        const pa = a + (bp === 0 ? -0.18 : 0.2);
        const pd = dist - 1.2 + bp * 1.3;
        const px = Math.cos(pa) * pd;
        const pz = Math.sin(pa) * pd;
        rimSlots.push({
          x: px,
          z: pz,
          scale: 0.78 + ((h + bp) % 3) * 0.14,
          rotY: (h * 0.9 + bp * 1.8) % (Math.PI * 2),
          spIdx: (h * 2 + bp) % 3,
        });
        const tr = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.17, 1.0, 8),
          farTrunkMat
        );
        tr.position.set(px, 0.5, pz);
        perimeterFallbackGroup.add(tr);
        const cn = new THREE.Mesh(
          new THREE.ConeGeometry(0.95 + bp * 0.2, 2.4 + (h % 2) * 0.6, 10),
          farPineMat
        );
        cn.position.set(px, 2.0, pz);
        perimeterFallbackGroup.add(cn);
      }
    }
    const rimBlenderGroup = new THREE.Group();
    terrainGroup.add(rimBlenderGroup);
    void Promise.all([
      loadSpeciesGlb('pine'),
      loadSpeciesGlb('oak'),
      loadSpeciesGlb('sakura'),
    ]).then((loadedProtos) => {
      if (!sceneHandlesRef.current) return;
      if (loadedProtos.every((p) => p !== null)) {
        perimeterFallbackGroup.visible = false;
        for (const slot of rimSlots) {
          const proto = loadedProtos[slot.spIdx];
          if (!proto) continue;
          const clone = proto.clone(true);
          clone.position.set(slot.x, 0, slot.z);
          clone.scale.setScalar(slot.scale);
          clone.rotation.y = slot.rotY;
          rimBlenderGroup.add(clone);
        }
        sceneHandlesRef.current.renderOnce();
      }
    });

    // Central Reflective Forest Pond & Smooth Stone Rim
    const pondRim = new THREE.Mesh(
      new THREE.CylinderGeometry(2.35, 2.55, 0.12, 28),
      makeStandardMat('#C6B396', 0.84, 0.04)
    );
    pondRim.position.set(0, 0.01, 0.15);
    pondRim.receiveShadow = true;
    terrainGroup.add(pondRim);

    const pondWater = new THREE.Mesh(
      new THREE.CylinderGeometry(2.08, 2.08, 0.14, 28),
      new THREE.MeshStandardMaterial({
        color: 0x5cc7d3,
        emissive: 0x165a68,
        emissiveIntensity: 0.26,
        roughness: 0.12,
        metalness: 0.24,
        transparent: true,
        opacity: 0.9,
      })
    );
    pondWater.position.set(0, 0.03, 0.15);
    pondWater.receiveShadow = true;
    terrainGroup.add(pondWater);

    // Dual Animated Caustic Pond Ripple Rings
    const rippleRing = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.5, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe6fcff,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    rippleRing.rotation.x = -Math.PI / 2;
    rippleRing.position.set(0.2, 0.115, 0.05);
    terrainGroup.add(rippleRing);

    const rippleRing2 = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.45, 24),
      new THREE.MeshBasicMaterial({
        color: 0xbef6ff,
        transparent: true,
        opacity: 0.45,
        side: THREE.DoubleSide,
      })
    );
    rippleRing2.rotation.x = -Math.PI / 2;
    rippleRing2.position.set(-0.25, 0.116, 0.28);
    terrainGroup.add(rippleRing2);

    // Lily pads & SSS luminous lotus in pond
    const padMat = makeLumenFoliageMat('#4D8E54', 0xbff5a6, 0.2);
    const padCoords: [number, number, number][] = [
      [-0.85, 0.12, -0.45],
      [0.95, 0.12, 0.65],
      [-0.4, 0.12, 0.92],
    ];
    for (const [lx, ly, lz] of padCoords) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.03, 14),
        padMat
      );
      pad.position.set(lx, ly, lz);
      terrainGroup.add(pad);
    }
    const lotus = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.16, 1),
      makeLumenFoliageMat('#FFBBCF', 0xffe4ec, 0.32)
    );
    lotus.position.set(0.95, 0.22, 0.65);
    terrainGroup.add(lotus);

    // Stepping Stones curving around the pond
    const stoneMat = makeStandardMat('#D8D0C0', 0.82, 0.04);
    const stones: [number, number, number][] = [
      [-1.9, 0.05, 1.9],
      [-0.9, 0.05, 2.5],
      [0.2, 0.05, 2.7],
      [1.3, 0.05, 2.4],
      [2.2, 0.05, 1.6],
      [-2.3, 0.05, -1.3],
      [-1.5, 0.05, -2.2],
    ];
    for (const [sx, sy, sz] of stones) {
      const st = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.38, 0.08, 12),
        stoneMat
      );
      st.scale.set(1.15, 1, 0.85);
      st.position.set(sx, sy, sz);
      st.receiveShadow = true;
      terrainGroup.add(st);
    }

    // Cozy Cedar Bench overlooking the pond
    const benchGroup = new THREE.Group();
    const woodMat = makeBarkMat('#BD8854');
    const benchSeat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.52), woodMat);
    benchSeat.position.y = 0.42;
    benchSeat.castShadow = true;
    benchGroup.add(benchSeat);
    const benchBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.38, 0.1), woodMat);
    benchBack.position.set(0, 0.68, -0.22);
    benchBack.rotation.x = -0.15;
    benchBack.castShadow = true;
    benchGroup.add(benchBack);
    for (const lx of [-0.6, 0.6]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.42), woodMat);
      leg.position.set(lx, 0.21, 0);
      leg.castShadow = true;
      benchGroup.add(leg);
    }
    benchGroup.position.set(2.3, 0, -2.4);
    benchGroup.rotation.y = -0.75;
    terrainGroup.add(benchGroup);

    // Sanctuary Pedestal & Levitating Crystal at North Clearing
    const shrineGroup = new THREE.Group();
    const shrineStoneMat = makeStandardMat('#D6D1C6', 0.72, 0.06);
    const shrineGoldMat = makeStandardMat('#E6C36C', 0.32, 0.65);

    const shrineStep1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.12, 0.16, 12),
      shrineStoneMat
    );
    shrineStep1.position.y = 0.08;
    shrineStep1.receiveShadow = true;
    shrineStep1.castShadow = true;
    shrineGroup.add(shrineStep1);

    const shrineStep2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.62, 0.74, 0.22, 12),
      shrineStoneMat
    );
    shrineStep2.position.y = 0.26;
    shrineStep2.castShadow = true;
    shrineGroup.add(shrineStep2);

    const shrineCrown = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.045, 8, 24),
      shrineGoldMat
    );
    shrineCrown.rotation.x = Math.PI / 2;
    shrineCrown.position.y = 0.38;
    shrineGroup.add(shrineCrown);

    const shrineCrystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: 0x8effe8,
        emissive: 0x32e0b8,
        emissiveIntensity: 0.95,
        roughness: 0.12,
        metalness: 0.25,
        transparent: true,
        opacity: 0.92,
      })
    );
    shrineCrystal.scale.set(0.75, 1.35, 0.75);
    shrineCrystal.position.y = 1.02;
    shrineGroup.add(shrineCrystal);

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x8effe2,
      transparent: true,
      opacity: 0.65,
    });
    const shrineHaloA = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.018, 8, 28),
      haloMat
    );
    shrineHaloA.position.y = 1.02;
    shrineHaloA.rotation.x = 0.55;
    shrineGroup.add(shrineHaloA);

    const shrineHaloB = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.015, 8, 24),
      shrineGoldMat
    );
    shrineHaloB.position.y = 1.02;
    shrineHaloB.rotation.set(-0.4, 0.6, 0.3);
    shrineGroup.add(shrineHaloB);

    const shrineLight = new THREE.PointLight(0x78fce0, 0.75, 6.5, 1.5);
    shrineLight.position.set(0, 1.15, 0);
    shrineGroup.add(shrineLight);

    shrineGroup.position.set(0, 0, -4.45);
    terrainGroup.add(shrineGroup);

    // 3 Carved Stone Garden Lanterns with warm Night/Golden PointLights
    const lanternLights: THREE.PointLight[] = [];
    const lanternCores: THREE.MeshStandardMaterial[] = [];
    const lanternCoords: [number, number][] = [
      [-2.4, -2.0],
      [2.8, 0.3],
      [-0.4, 2.95],
    ];
    const lanternStoneMat = makeStandardMat('#CDC6B8', 0.8, 0.05);
    for (const [lx, lz] of lanternCoords) {
      const lGroup = new THREE.Group();
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.16, 0.62, 8),
        lanternStoneMat
      );
      post.position.y = 0.31;
      post.castShadow = true;
      lGroup.add(post);

      const coreMat = new THREE.MeshStandardMaterial({
        color: 0xffe49e,
        emissive: 0xffb84d,
        emissiveIntensity: 0.2,
        roughness: 0.4,
      });
      lanternCores.push(coreMat);
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.22), coreMat);
      core.position.y = 0.72;
      lGroup.add(core);

      const cap = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.22, 8),
        lanternStoneMat
      );
      cap.position.y = 0.94;
      cap.castShadow = true;
      lGroup.add(cap);

      const pt = new THREE.PointLight(0xffcb78, 0, 7.5, 1.6);
      pt.position.set(0, 0.85, 0);
      lGroup.add(pt);
      lanternLights.push(pt);

      lGroup.position.set(lx, 0, lz);
      terrainGroup.add(lGroup);
    }

    // Volumetric Sunbeams Filtering Through Canopy (UE5 Lumen Light Shafts)
    const sunbeamsGroup = new THREE.Group();
    const sunbeamMats: THREE.ShaderMaterial[] = [];
    const beamOffsets: Array<[number, number, number, number]> = [
      [-3.4, 4.6, -2.4, -0.32],
      [-1.1, 4.8, 0.6, -0.28],
      [1.8, 4.7, -1.6, -0.35],
      [3.6, 4.5, 1.9, -0.3],
      [-2.1, 4.6, 2.7, -0.26],
      [0.3, 4.9, -3.5, -0.33],
    ];
    for (const [bx, by, bz, rz] of beamOffsets) {
      const bMat = createVolumetricSunbeamMat(0xfff1ba, 0.16);
      sunbeamMats.push(bMat);
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 9.6), bMat);
      beam.position.set(bx, by, bz);
      beam.rotation.z = rz;
      beam.rotation.y = 0.32;
      sunbeamsGroup.add(beam);
    }
    terrainGroup.add(sunbeamsGroup);

    // Vertex-Shader Wind-Swaying Stylized PBR Grass Meadow & SSS Glow (InstancedMesh)
    const grassWindUniforms = { uTime: { value: 0 } };
    const bladeGeo = new THREE.ConeGeometry(0.056, 0.36, 4);
    bladeGeo.translate(0, 0.18, 0);
    const grassMat = new THREE.MeshStandardMaterial({
      color: '#73BB5B',
      roughness: 0.62,
      metalness: 0.02,
      flatShading: false,
    });
    grassMat.customProgramCacheKey = () => 'lumen-wind-grass-v1';
    grassMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = grassWindUniforms.uTime;
      shader.uniforms.uSunDir = FOREST_LUMEN_UNIFORMS.uSunDir;
      shader.uniforms.uSssTint = FOREST_LUMEN_UNIFORMS.uSssTint;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uGrassTime;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           vec4 instPos = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
           float tipWeight = smoothstep(0.04, 0.36, position.y);
           float gust = sin(uGrassTime * 2.1 + instPos.x * 0.85 + instPos.z * 0.65) * 0.085
                      + cos(uGrassTime * 1.35 - instPos.z * 0.5) * 0.04;
           transformed.x += gust * tipWeight;
           transformed.z += gust * 0.45 * tipWeight;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform vec3 uSunDir;
           uniform vec3 uSssTint;`
        )
        .replace(
          '#include <dithering_fragment>',
          `vec3 gView = normalize(vViewPosition);
           vec3 gNorm = normalize(vNormal);
           float gSss = pow(clamp(dot(gView, -uSunDir), 0.0, 1.0), 2.2) * 0.25;
           float gFresnel = pow(1.0 - clamp(abs(dot(gNorm, gView)), 0.0, 1.0), 2.6);
           gl_FragColor.rgb += uSssTint * (gSss + gFresnel * 0.22);
           #include <dithering_fragment>`
        );
    };

    const MAX_BLADES = 920;
    const grassInst = new THREE.InstancedMesh(bladeGeo, grassMat, MAX_BLADES);
    grassInst.receiveShadow = true;
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const grassShades = ['#6FB858', '#83CC64', '#92D674', '#5EA452'];
    let placedBlades = 0;
    let seedRng = 4219;
    const nextRand = () => {
      seedRng = (seedRng * 1664525 + 1013904223) >>> 0;
      return seedRng / 4294967296;
    };
    const isClearGrassSpot = (gx: number, gz: number): boolean => {
      // Keep out of central pond + bench + shrine + lantern bases
      if (Math.hypot(gx, gz - 0.15) < 2.75) return false;
      if (Math.hypot(gx, gz + 4.45) < 1.35) return false;
      if (Math.hypot(gx - 2.3, gz + 2.4) < 1.25) return false;
      for (const plot of FOREST_PLOTS) {
        if (Math.hypot(gx - plot.x, gz - plot.z) < 1.25) return false;
      }
      return true;
    };

    for (let attempt = 0; attempt < 2600 && placedBlades < MAX_BLADES; attempt++) {
      const angle = nextRand() * Math.PI * 2;
      const radius = 2.8 + Math.sqrt(nextRand()) * 8.4;
      const gx = Math.cos(angle) * radius;
      const gz = Math.sin(angle) * radius;
      if (!isClearGrassSpot(gx, gz)) continue;

      dummy.position.set(gx, 0.0, gz);
      dummy.rotation.set(
        (nextRand() - 0.5) * 0.25,
        nextRand() * Math.PI * 2,
        (nextRand() - 0.5) * 0.25
      );
      const sXZ = 0.78 + nextRand() * 0.72;
      const sY = 0.75 + nextRand() * 1.15;
      dummy.scale.set(sXZ, sY, sXZ);
      dummy.updateMatrix();
      grassInst.setMatrixAt(placedBlades, dummy.matrix);
      tmpColor.set(grassShades[placedBlades % grassShades.length]);
      grassInst.setColorAt(placedBlades, tmpColor);
      placedBlades++;
    }
    const maxGrassBlades = placedBlades;
    grassInst.count = placedBlades;
    grassInst.instanceMatrix.needsUpdate = true;
    if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
    terrainGroup.add(grassInst);

    // Dense Giang Nam / Naraka Inspired Lavender-Violet, Gold & Blossom Wildflower Carpet
    const MAX_FLOWERS = 260;
    const flowerGeo = new THREE.OctahedronGeometry(0.088, 1);
    const flowerMat = makeLumenFoliageMat('#FFFFFF', 0xfff0f6, 0.32);
    const flowerInst = new THREE.InstancedMesh(flowerGeo, flowerMat, MAX_FLOWERS);
    const flowerShades = [
      '#B58EFF',
      '#C9A6FF',
      '#FFE066',
      '#FFF5E4',
      '#FFB8D2',
      '#9B74F7',
    ];
    let placedFlowers = 0;
    for (let attempt = 0; attempt < 1100 && placedFlowers < MAX_FLOWERS; attempt++) {
      const angle = nextRand() * Math.PI * 2;
      const radius = 2.95 + Math.sqrt(nextRand()) * 8.1;
      const fx = Math.cos(angle) * radius;
      const fz = Math.sin(angle) * radius;
      if (!isClearGrassSpot(fx, fz)) continue;
      dummy.position.set(fx, 0.14 + nextRand() * 0.09, fz);
      dummy.rotation.set(nextRand() * 0.3, nextRand() * Math.PI * 2, nextRand() * 0.3);
      const fs = 0.85 + nextRand() * 0.78;
      dummy.scale.set(fs, fs * 0.72, fs);
      dummy.updateMatrix();
      flowerInst.setMatrixAt(placedFlowers, dummy.matrix);
      tmpColor.set(flowerShades[placedFlowers % flowerShades.length]);
      flowerInst.setColorAt(placedFlowers, tmpColor);
      placedFlowers++;
    }
    const maxFlowers = placedFlowers;
    flowerInst.count = placedFlowers;
    flowerInst.instanceMatrix.needsUpdate = true;
    if (flowerInst.instanceColor) flowerInst.instanceColor.needsUpdate = true;
    terrainGroup.add(flowerInst);

    // 6 Floating Glowing Crystalflies (Anemo / Geo luminescent butterflies)
    const crystalfliesGroup = new THREE.Group();
    const crystalflyData: Array<{
      group: THREE.Group;
      leftWing: THREE.Mesh;
      rightWing: THREE.Mesh;
      centerX: number;
      centerZ: number;
      baseY: number;
      radiusX: number;
      radiusZ: number;
      speed: number;
      phase: number;
    }> = [];
    const flyCoreGeo = new THREE.OctahedronGeometry(0.055, 0);
    const flyWingGeo = new THREE.ConeGeometry(0.085, 0.19, 3);
    flyWingGeo.rotateZ(Math.PI / 2);

    const flySpecs: Array<[number, number, number, number]> = [
      [0.0, -4.1, 1.55, 0x7efce8],
      [-1.1, 0.3, 1.15, 0x9cf4ff],
      [1.4, -0.5, 1.35, 0xffe488],
      [2.6, 2.2, 1.45, 0x7efce8],
      [-2.9, -1.9, 1.6, 0xffe488],
      [0.4, 3.6, 1.3, 0xa2f7d8],
    ];
    for (let f = 0; f < flySpecs.length; f++) {
      const [cx, cz, by, hex] = flySpecs[f];
      const fg = new THREE.Group();
      const fCore = new THREE.Mesh(
        flyCoreGeo,
        new THREE.MeshBasicMaterial({ color: hex })
      );
      fg.add(fCore);

      const wingMat = new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
      });
      const leftWing = new THREE.Mesh(flyWingGeo, wingMat);
      leftWing.position.set(-0.07, 0.01, 0);
      leftWing.scale.set(1, 0.45, 1.15);
      fg.add(leftWing);

      const rightWing = new THREE.Mesh(flyWingGeo, wingMat);
      rightWing.position.set(0.07, 0.01, 0);
      rightWing.rotation.y = Math.PI;
      rightWing.scale.set(1, 0.45, 1.15);
      fg.add(rightWing);

      fg.position.set(cx, by, cz);
      crystalfliesGroup.add(fg);
      crystalflyData.push({
        group: fg,
        leftWing,
        rightWing,
        centerX: cx,
        centerZ: cz,
        baseY: by,
        radiusX: 0.9 + (f % 3) * 0.45,
        radiusZ: 0.75 + ((f + 1) % 3) * 0.4,
        speed: 0.42 + (f % 3) * 0.14,
        phase: f * 1.35,
      });
    }
    terrainGroup.add(crystalfliesGroup);

    scene.add(terrainGroup);

    // ========================================================================
    // 8 Interactive Raycasted Soil Plots
    // ========================================================================
    const plotsGroup = new THREE.Group();
    const plotRings = new Map<string, THREE.Mesh>();
    const plotHitTargets: THREE.Object3D[] = [];

    const soilMat = makeStandardMat('#6D523E', 0.94, 0.02);
    const rimMat = makeStandardMat('#B58F66', 0.84, 0.04);

    for (const plot of FOREST_PLOTS) {
      const pGroup = new THREE.Group();
      pGroup.position.set(plot.x, 0, plot.z);

      const rim = new THREE.Mesh(
        new THREE.CylinderGeometry(0.86, 0.94, 0.14, 14),
        rimMat
      );
      rim.position.y = 0.05;
      rim.receiveShadow = true;
      pGroup.add(rim);

      const soil = new THREE.Mesh(
        new THREE.CylinderGeometry(0.76, 0.8, 0.16, 14),
        soilMat
      );
      soil.position.y = 0.07;
      soil.receiveShadow = true;
      pGroup.add(soil);

      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfaf6f0,
        transparent: true,
        opacity: 0.4,
        side: THREE.DoubleSide,
      });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.06, 24), ringMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      pGroup.add(ring);
      plotRings.set(plot.plotId, ring);

      // Generous invisible hit cylinder covering soil + planted tree area
      const hitMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(1.05, 1.05, 2.8, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.y = 1.4;
      hitMesh.userData.plotId = plot.plotId;
      pGroup.add(hitMesh);
      plotHitTargets.push(hitMesh);

      plotsGroup.add(pGroup);
    }
    scene.add(plotsGroup);

    // Dynamic Planted Trees Container
    const treesContainer = new THREE.Group();
    scene.add(treesContainer);

    // Dynamic Care Bursts Container
    const careBurstGroup = new THREE.Group();
    scene.add(careBurstGroup);

    // ========================================================================
    // 3D Weather Particle System (Reused Buffer — Zero Per-Frame Alloc)
    // ========================================================================
    const weatherCount = 140;
    const weatherPositions = new Float32Array(weatherCount * 3);
    const weatherVelocities = new Float32Array(weatherCount * 3);
    for (let i = 0; i < weatherCount; i++) {
      weatherPositions[i * 3] = (Math.random() - 0.5) * 22;
      weatherPositions[i * 3 + 1] = Math.random() * 11;
      weatherPositions[i * 3 + 2] = (Math.random() - 0.5) * 22;
      weatherVelocities[i * 3] = (Math.random() - 0.5) * 0.4;
      weatherVelocities[i * 3 + 1] = -(0.5 + Math.random() * 0.8);
      weatherVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.4;
    }
    const weatherGeo = new THREE.BufferGeometry();
    weatherGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(weatherPositions, 3)
    );
    const weatherMat = new THREE.PointsMaterial({
      color: 0xfff4cc,
      size: 0.16,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
    scene.add(weatherPoints);

    const weatherModeRef: { current: ResolvedWeather } = { current: 'clear' };
    const activeBursts: Array<{
      mesh: THREE.Points;
      velocities: Float32Array;
      age: number;
      maxAge: number;
      kind: 'water' | 'fertilize';
    }> = [];

    // ========================================================================
    // Smooth Damped Orbit Camera & Pointer Raycasting
    // ========================================================================
    let targetAzimuth = 0.42;
    let currentAzimuth = 0.42;
    let targetElevation = 0.54;
    let currentElevation = 0.54;
    let targetDistance = 13.4;
    let currentDistance = 13.4;

    let isDragging = false;
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let dragMovedDist = 0;
    let localHoveredPlot: string | null = null;

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();

    const updateCameraPos = () => {
      const cosEl = Math.cos(currentElevation);
      camera.position.set(
        Math.sin(currentAzimuth) * cosEl * currentDistance,
        Math.sin(currentElevation) * currentDistance + 0.6,
        Math.cos(currentAzimuth) * cosEl * currentDistance
      );
      camera.lookAt(0, 0.75, 0);
    };
    updateCameraPos();

    const pickPlot = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(plotHitTargets, false);
      if (hits.length > 0) {
        const pid = hits[0].object.userData.plotId;
        if (typeof pid === 'string') return pid;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      isDragging = true;
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      dragMovedDist = 0;
      renderer.domElement.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        dragMovedDist += Math.hypot(dx, dy);

        targetAzimuth -= dx * 0.0065;
        targetElevation = Math.max(
          0.26,
          Math.min(1.06, targetElevation + dy * 0.0055)
        );
        return;
      }

      if (!pausedRef.current) {
        const hit = pickPlot(e.clientX, e.clientY);
        if (hit !== localHoveredPlot) {
          localHoveredPlot = hit;
          setHoveredPlotId(hit);
          renderer.domElement.style.cursor = hit ? 'pointer' : 'grab';
        }
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      try {
        renderer.domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if already released
      }

      const totalMove = Math.hypot(
        e.clientX - pointerDownX,
        e.clientY - pointerDownY
      );
      if (dragMovedDist < 8 && totalMove < 8) {
        const clickedPlot = pickPlot(e.clientX, e.clientY);
        if (clickedPlot) {
          onSelectPlotRef.current?.(clickedPlot);
        }
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      targetDistance = Math.max(
        8.5,
        Math.min(19.5, targetDistance + e.deltaY * 0.008)
      );
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });

    const renderFrame = () => {
      if (useComposerRef.current) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }
    };

    // ResizeObserver for crisp full-bleed aspect handling
    const handleResize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
      renderFrame();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    handleResize();

    // ========================================================================
    // Animation Loop (Completely Pauses in Eco Idle Mode)
    // ========================================================================
    let rafId: number | null = null;
    let lastTime = performance.now();
    let elapsed = 0;

    const renderOnce = () => {
      renderFrame();
    };

    const tick = (now: number) => {
      if (pausedRef.current) {
        rafId = null;
        return;
      }

      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      elapsed += dt;

      // Very subtle gentle idle orbit drift when untouched
      if (!isDragging) {
        targetAzimuth += dt * 0.025;
      }
      currentAzimuth += (targetAzimuth - currentAzimuth) * Math.min(1, dt * 8);
      currentElevation +=
        (targetElevation - currentElevation) * Math.min(1, dt * 8);
      currentDistance +=
        (targetDistance - currentDistance) * Math.min(1, dt * 8);
      updateCameraPos();

      // Update shader clocks for seamless cloud panorama drift, swaying grass, GLB foliage & sunbeams
      skyUniforms.uTime.value = elapsed;
      grassWindUniforms.uTime.value = elapsed;
      FOREST_LUMEN_UNIFORMS.uTime.value = elapsed;
      for (const bm of sunbeamMats) {
        bm.uniforms.uTime.value = elapsed;
      }

      // Dual Pond caustic ripples
      const rippleCycle = (elapsed * 0.45) % 1;
      const rScale = 0.4 + rippleCycle * 2.1;
      rippleRing.scale.set(rScale, rScale, 1);
      (rippleRing.material as THREE.MeshBasicMaterial).opacity =
        (1 - rippleCycle) * 0.48;

      const rippleCycle2 = (elapsed * 0.45 + 0.5) % 1;
      const rScale2 = 0.35 + rippleCycle2 * 1.95;
      rippleRing2.scale.set(rScale2, rScale2, 1);
      (rippleRing2.material as THREE.MeshBasicMaterial).opacity =
        (1 - rippleCycle2) * 0.38;

      // Anemo Shrine Crystal & Halo Rings
      shrineCrystal.position.y = 1.04 + Math.sin(elapsed * 2.1) * 0.08;
      shrineCrystal.rotation.y += dt * 0.85;
      shrineHaloA.position.y = shrineCrystal.position.y;
      shrineHaloA.rotation.z += dt * 1.05;
      shrineHaloB.position.y = shrineCrystal.position.y;
      shrineHaloB.rotation.y -= dt * 1.35;

      // Gliding & flapping luminescent Crystalflies
      for (const cf of crystalflyData) {
        const t = elapsed * cf.speed + cf.phase;
        const nx = cf.centerX + Math.sin(t) * cf.radiusX;
        const nz = cf.centerZ + Math.sin(t * 2) * (cf.radiusZ * 0.55);
        const ny = cf.baseY + Math.sin(t * 2.6) * 0.18;
        const dx = nx - cf.group.position.x;
        const dz = nz - cf.group.position.z;
        cf.group.position.set(nx, ny, nz);
        if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
          cf.group.rotation.y = Math.atan2(dx, dz);
        }
        const flap = Math.sin(elapsed * 14 + cf.phase) * 0.55;
        cf.leftWing.rotation.z = flap;
        cf.rightWing.rotation.z = -flap;
      }

      // Drifting 3D clouds
      if (cloudsGroup.visible) {
        for (const child of cloudsGroup.children) {
          child.position.x += dt * (child.userData.speed ?? 0.25);
          if (child.position.x > 24) child.position.x = -24;
        }
      }

      // Twinkling stars at night
      if (starsPoints.visible) {
        starsMat.opacity = 0.65 + Math.sin(elapsed * 1.8) * 0.22;
      }

      // Gentle breeze sway on planted trees & Stage-4 spirit orbits
      for (const treeGrp of treesContainer.children) {
        const phase = (treeGrp.userData.swayPhase as number) ?? 0;
        const amp = (treeGrp.userData.swayAmp as number) ?? 0.02;
        treeGrp.rotation.z = Math.sin(elapsed * 1.15 + phase) * amp;
        treeGrp.rotation.x = Math.cos(elapsed * 0.85 + phase) * (amp * 0.6);

        for (const sub of treeGrp.children) {
          if (sub.userData.isSpiritOrbit) {
            sub.rotation.y += dt * 0.65;
          }
        }
      }

      // Plot selection / hover rings
      const activeSelected = selectedPlotRef.current;
      for (const [pid, ring] of plotRings.entries()) {
        const mat = ring.material as THREE.MeshBasicMaterial;
        if (pid === activeSelected) {
          mat.color.setHex(0xe07a5f);
          mat.opacity = 0.72 + Math.sin(elapsed * 4) * 0.2;
          const pulse = 1.04 + Math.sin(elapsed * 4) * 0.05;
          ring.scale.set(pulse, pulse, 1);
        } else if (pid === localHoveredPlot) {
          mat.color.setHex(0xf2cc8f);
          mat.opacity = 0.75;
          ring.scale.set(1.03, 1.03, 1);
        } else {
          mat.color.setHex(0xfaf6f0);
          mat.opacity = 0.28;
          ring.scale.set(1, 1, 1);
        }
      }

      // 3D Weather Particles
      const wMode = weatherModeRef.current;
      const posAttr = weatherGeo.getAttribute('position') as THREE.BufferAttribute;
      const posArr = posAttr.array as Float32Array;
      for (let i = 0; i < weatherCount; i++) {
        const idx = i * 3;
        if (wMode === 'rain') {
          posArr[idx] -= dt * 1.4;
          posArr[idx + 1] -= dt * 9.5;
          if (posArr[idx + 1] < 0) {
            posArr[idx] = (Math.random() - 0.5) * 20;
            posArr[idx + 1] = 10 + Math.random() * 3;
            posArr[idx + 2] = (Math.random() - 0.5) * 20;
          }
        } else if (wMode === 'snow') {
          posArr[idx] += Math.sin(elapsed + i) * dt * 0.35;
          posArr[idx + 1] -= dt * 1.15;
          if (posArr[idx + 1] < 0) {
            posArr[idx] = (Math.random() - 0.5) * 20;
            posArr[idx + 1] = 10 + Math.random() * 2;
            posArr[idx + 2] = (Math.random() - 0.5) * 20;
          }
        } else if (wMode === 'sakura') {
          posArr[idx] += dt * (0.75 + Math.sin(elapsed + i) * 0.3);
          posArr[idx + 1] -= dt * 0.85;
          posArr[idx + 2] += Math.cos(elapsed * 0.9 + i) * dt * 0.25;
          if (posArr[idx + 1] < 0 || posArr[idx] > 12) {
            posArr[idx] = -10 + Math.random() * 14;
            posArr[idx + 1] = 8 + Math.random() * 4;
            posArr[idx + 2] = (Math.random() - 0.5) * 18;
          }
        } else if (wMode === 'fireflies') {
          posArr[idx] += Math.sin(elapsed * 0.7 + i * 1.3) * dt * 0.35;
          posArr[idx + 1] += Math.cos(elapsed * 1.1 + i) * dt * 0.22;
          posArr[idx + 2] += Math.cos(elapsed * 0.65 + i * 1.1) * dt * 0.35;
          if (posArr[idx + 1] < 0.4) posArr[idx + 1] = 0.4;
          if (posArr[idx + 1] > 4.2) posArr[idx + 1] = 4.2;
        } else {
          // 'clear': calm floating sunlit motes
          posArr[idx + 1] += Math.sin(elapsed * 0.6 + i) * dt * 0.14;
          if (posArr[idx + 1] < 0.6) posArr[idx + 1] = 0.6;
          if (posArr[idx + 1] > 5.5) posArr[idx + 1] = 5.5;
        }
      }
      posAttr.needsUpdate = true;

      // Active Care Bursts (Water droplets / Fertilizer golden sparkles)
      for (let b = activeBursts.length - 1; b >= 0; b--) {
        const burst = activeBursts[b];
        burst.age += dt;
        const pAttr = burst.mesh.geometry.getAttribute(
          'position'
        ) as THREE.BufferAttribute;
        const pArr = pAttr.array as Float32Array;
        const count = pArr.length / 3;

        for (let i = 0; i < count; i++) {
          const j = i * 3;
          pArr[j] += burst.velocities[j] * dt;
          pArr[j + 1] += burst.velocities[j + 1] * dt;
          pArr[j + 2] += burst.velocities[j + 2] * dt;
          if (burst.kind === 'water') {
            burst.velocities[j + 1] -= 4.8 * dt; // gravity splash arc
            if (pArr[j + 1] < 0.1) pArr[j + 1] = 0.1;
          } else {
            // gentle upward golden swirl
            burst.velocities[j] *= 0.98;
            burst.velocities[j + 2] *= 0.98;
          }
        }
        pAttr.needsUpdate = true;

        const progress = burst.age / burst.maxAge;
        (burst.mesh.material as THREE.PointsMaterial).opacity = Math.max(
          0,
          1 - progress
        );

        if (burst.age >= burst.maxAge) {
          careBurstGroup.remove(burst.mesh);
          burst.mesh.geometry.dispose();
          (burst.mesh.material as THREE.Material).dispose();
          activeBursts.splice(b, 1);
        }
      }

      renderFrame();
      rafId = window.requestAnimationFrame(tick);
    };

    const resumeLoop = () => {
      if (rafId !== null || pausedRef.current) return;
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    };

    sceneHandlesRef.current = {
      renderer,
      composer,
      bloomPass,
      useComposerRef,
      scene,
      treesContainer,
      plotRings,
      plotHitTargets,
      skyUniforms,
      fog,
      sunLight,
      hemiLight,
      lanternLights,
      lanternCores,
      shrineLight,
      sunbeamsGroup,
      sunbeamMats,
      grassInst,
      maxGrassBlades,
      flowerInst,
      maxFlowers,
      starsPoints,
      moonMesh,
      cloudsGroup,
      weatherPoints,
      weatherVelocities,
      weatherModeRef,
      careBurstGroup,
      activeBursts,
      renderOnce,
      resumeLoop,
    };

    resumeLoop();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);

      composer.dispose();
      disposeObject3D(scene);
      skyTexture?.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      sceneHandlesRef.current = null;
    };
  }, []);

  // 2. Resume/Pause animation loop cleanly on Eco Idle changes
  useEffect(() => {
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    if (!paused) {
      handles.resumeLoop();
    } else {
      handles.renderOnce();
    }
  }, [paused]);

  // 3. Sync Sky Dome, Fog, Sun/Moon, Clouds, Stars & Lantern Lights with System Theme & Clock
  useEffect(() => {
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    const pal = SKY_PALETTES[skyPeriod];

    handles.skyUniforms.uTopColor.value.setHex(pal.top);
    handles.skyUniforms.uHorizonColor.value.setHex(pal.horizon);
    handles.skyUniforms.uBottomColor.value.setHex(pal.bottom);
    if (handles.skyUniforms.uSkyTex.value) {
      if (skyPeriod === 'day') {
        handles.skyUniforms.uTexMix.value = 0.88;
        handles.skyUniforms.uTintColor.value.setHex(0xffffff);
      } else if (skyPeriod === 'dawn') {
        handles.skyUniforms.uTexMix.value = 0.78;
        handles.skyUniforms.uTintColor.value.setHex(0xffd7c2);
      } else if (skyPeriod === 'golden') {
        handles.skyUniforms.uTexMix.value = 0.76;
        handles.skyUniforms.uTintColor.value.setHex(0xffb884);
      } else {
        handles.skyUniforms.uTexMix.value = 0.24;
        handles.skyUniforms.uTintColor.value.setHex(0x283a66);
      }
    }
    handles.fog.color.setHex(pal.fog);

    handles.sunLight.color.setHex(pal.sunColor);
    handles.sunLight.intensity = pal.sunIntensity;
    handles.sunLight.position.set(...pal.sunPos);
    FOREST_LUMEN_UNIFORMS.uSunDir.value.set(...pal.sunPos).normalize();

    let sssTintHex = 0xfff1ba;
    let beamColorHex = 0xfff1ba;
    let beamOpacity = 0.16;
    if (skyPeriod === 'dawn') {
      sssTintHex = 0xffd7b0;
      beamColorHex = 0xffd7b0;
      beamOpacity = 0.18;
    } else if (skyPeriod === 'golden') {
      sssTintHex = 0xffb873;
      beamColorHex = 0xffb873;
      beamOpacity = 0.24;
    } else if (skyPeriod === 'night') {
      sssTintHex = 0x9ebfff;
      beamColorHex = 0x9ebfff;
      beamOpacity = 0.06;
    }
    FOREST_LUMEN_UNIFORMS.uSssTint.value.setHex(sssTintHex);
    for (const bm of handles.sunbeamMats) {
      bm.uniforms.uBeamColor.value.setHex(beamColorHex);
      bm.uniforms.uBeamOpacity.value = beamOpacity;
    }

    handles.hemiLight.color.setHex(pal.hemiSky);
    handles.hemiLight.groundColor.setHex(pal.hemiGround);
    handles.hemiLight.intensity = pal.hemiIntensity;

    for (const pt of handles.lanternLights) {
      pt.intensity = pal.lanternIntensity;
    }
    for (const coreMat of handles.lanternCores) {
      coreMat.emissiveIntensity = pal.lanternIntensity > 0 ? 1.4 : 0.15;
    }
    handles.shrineLight.intensity = pal.lanternIntensity > 0 ? 1.45 : 0.75;

    handles.starsPoints.visible = pal.showStars;
    handles.moonMesh.visible = pal.showStars;
    handles.cloudsGroup.visible = pal.showClouds;

    handles.renderOnce();
  }, [skyPeriod]);

  // 3b. Scale WebGL pixel ratio, HDR Bloom, grass & flower density with VFX Quality
  useEffect(() => {
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    const dpr = window.devicePixelRatio || 1;
    handles.renderer.setPixelRatio(
      vfxQuality === 'minimal' ? 1 : vfxQuality === 'high' ? Math.min(dpr, 2) : Math.min(dpr, 1.5)
    );
    handles.useComposerRef.current = vfxQuality !== 'minimal';
    handles.bloomPass.strength = vfxQuality === 'high' ? 0.42 : 0.3;
    handles.sunbeamsGroup.visible = vfxQuality !== 'minimal';
    const ratio =
      vfxQuality === 'minimal' ? 0.35 : vfxQuality === 'standard' ? 0.72 : 1.0;
    handles.grassInst.count = Math.floor(handles.maxGrassBlades * ratio);
    handles.flowerInst.count = Math.floor(handles.maxFlowers * ratio);
    handles.renderOnce();
  }, [vfxQuality]);

  // 4. Sync 3D Weather Particle Styling
  useEffect(() => {
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    handles.weatherModeRef.current = activeWeather;

    const mat = handles.weatherPoints.material as THREE.PointsMaterial;
    if (activeWeather === 'rain') {
      mat.color.setHex(0xd4e8f8);
      mat.size = 0.16;
      mat.opacity = 0.72;
    } else if (activeWeather === 'snow') {
      mat.color.setHex(0xffffff);
      mat.size = 0.22;
      mat.opacity = 0.85;
    } else if (activeWeather === 'sakura') {
      mat.color.setHex(0xf6bcc8);
      mat.size = 0.24;
      mat.opacity = 0.88;
    } else if (activeWeather === 'fireflies') {
      mat.color.setHex(0xffe994);
      mat.size = 0.26;
      mat.opacity = 0.9;
    } else {
      mat.color.setHex(0xfff7dc);
      mat.size = 0.13;
      mat.opacity = skyPeriod === 'night' ? 0.22 : 0.42;
    }

    handles.renderOnce();
  }, [activeWeather, skyPeriod]);

  // 5. Rebuild Planted Tree 3D Meshes using Sculpted Blender GLBs whenever `trees` changes
  useEffect(() => {
    const handles = sceneHandlesRef.current;
    if (!handles) return;
    let cancelled = false;

    const rebuildTreesWithPrototypes = (
      protoMap: Map<TreeSpeciesId, THREE.Group | null>
    ) => {
      if (cancelled || !sceneHandlesRef.current) return;
      while (handles.treesContainer.children.length > 0) {
        const child = handles.treesContainer.children[0];
        handles.treesContainer.remove(child);
        disposeObject3D(child);
      }

      for (const tree of trees) {
        const plot = getForestPlotById(tree.plotId);
        if (!plot) continue;
        const proto = protoMap.get(tree.speciesId) ?? null;
        const treeMesh = buildTreeGroupFromPrototype(tree, proto);
        treeMesh.position.set(plot.x, 0.12, plot.z);
        handles.treesContainer.add(treeMesh);
      }

      handles.renderOnce();
    };

    // Show immediate fallback while async GLB prototypes stream in (instant if cached)
    const uniqueSpecies = Array.from(new Set(trees.map((t) => t.speciesId)));
    const protoMap = new Map<TreeSpeciesId, THREE.Group | null>();
    rebuildTreesWithPrototypes(protoMap);

    if (uniqueSpecies.length > 0) {
      void Promise.all(
        uniqueSpecies.map(async (spId) => [spId, await loadSpeciesGlb(spId)] as const)
      ).then((entries) => {
        if (cancelled) return;
        for (const [spId, proto] of entries) {
          protoMap.set(spId, proto);
        }
        rebuildTreesWithPrototypes(protoMap);
      });
    }

    return () => {
      cancelled = true;
    };
  }, [trees]);

  // 6. Trigger Care Burst Particles (Water droplets / Fertilizer golden sparkles)
  useEffect(() => {
    if (!lastCareBurst) return;
    const handles = sceneHandlesRef.current;
    if (!handles) return;

    const plot = getForestPlotById(lastCareBurst.plotId);
    if (!plot) return;

    const count = 28;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 0.6 + Math.random() * 1.1;
      positions[i * 3] = plot.x + (Math.random() - 0.5) * 0.4;
      positions[i * 3 + 1] =
        lastCareBurst.kind === 'water'
          ? 0.9 + Math.random() * 0.8
          : 0.4 + Math.random() * 1.0;
      positions[i * 3 + 2] = plot.z + (Math.random() - 0.5) * 0.4;

      velocities[i * 3] = Math.cos(angle) * speed;
      velocities[i * 3 + 1] =
        lastCareBurst.kind === 'water'
          ? 1.8 + Math.random() * 1.4
          : 1.2 + Math.random() * 1.2;
      velocities[i * 3 + 2] = Math.sin(angle) * speed;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: lastCareBurst.kind === 'water' ? 0x73c4f0 : 0xffd973,
      size: lastCareBurst.kind === 'water' ? 0.24 : 0.28,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const pts = new THREE.Points(geo, mat);
    handles.careBurstGroup.add(pts);
    handles.activeBursts.push({
      mesh: pts,
      velocities,
      age: 0,
      maxAge: 1.35,
      kind: lastCareBurst.kind,
    });
  }, [lastCareBurst]);

  if (webglError) {
    return (
      <div
        className={`flex h-full w-full items-center justify-center bg-cream-soft p-6 text-center ${className}`}
      >
        <div className="max-w-sm rounded-3xl border border-oak bg-cream p-5 shadow-sm">
          <p className="font-display text-sm font-bold text-espresso">
            {lang === 'vi'
              ? 'Không thể mở Khu Rừng 3D'
              : '3D Forest View Unavailable'}
          </p>
          <p className="mt-1.5 text-xs text-mocha">
            {webglError}{' '}
            {lang === 'vi'
              ? 'Hãy chuyển sang các phòng 2D ấm cúng ở thanh chọn phía trên.'
              : 'Switch to any cozy 2D room from the top room selector.'}
          </p>
        </div>
      </div>
    );
  }

  const hoveredLabel = hoveredPlotId
    ? getForestPlotById(hoveredPlotId)?.label ?? hoveredPlotId
    : null;

  return (
    <div
      className={`relative h-full w-full overflow-hidden select-none ${className}`}
    >
      <div ref={mountRef} className="h-full w-full" />

      {/* Subtle Bottom-Left Interactive Hint Pill (never collides with Top HUD or Center Dock) */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-10 flex items-center gap-2 rounded-full border border-oak/60 bg-cream/75 px-3 py-1 text-[11px] font-semibold text-mocha shadow-2xs backdrop-blur-sm">
        <span>{lang === 'vi' ? 'Kéo để xoay' : 'Drag to orbit'}</span>
        <span className="opacity-45">•</span>
        <span>{lang === 'vi' ? 'Cuộn để thu phóng' : 'Scroll to zoom'}</span>
        <span className="opacity-45">•</span>
        <span>
          {hoveredLabel
            ? lang === 'vi'
              ? `Nhấn ${hoveredLabel}`
              : `Click ${hoveredLabel}`
            : lang === 'vi'
              ? 'Nhấn ô đất để trồng hoặc chăm sóc'
              : 'Click any soil plot to plant or care'}
        </span>
      </div>
    </div>
  );
};
