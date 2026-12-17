import * as THREE from 'three';
import type { ThemeMode } from '@/components/PreferencesProvider';

export interface ScenePalette {
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  ambientColor: string;
  ambientIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  sunColor: string;
  sunIntensity: number;
  rimColor: string;
  rimIntensity: number;
  grassLow: THREE.Color;
  grassMid: THREE.Color;
  hillHigh: THREE.Color;
  earthBank: THREE.Color;
  roadColor: string;
  waterColor: string;
  waterEmissive: string;
  bridgeGlow: string;
  bridgeRail: string;
  windowGlow: string;
  windowIntensity: number;
  celestialColor: string;
  fireflyColor: string;
  ridgeNear: string;
  ridgeFar: string;
}

export function getScenePalette(theme: ThemeMode): ScenePalette {
  if (theme === 'dark') {
    return {
      skyTop: '#06101b',
      skyHorizon: '#16324a',
      skyBottom: '#0d2123',
      fogColor: '#0e2233',
      fogDensity: 0.032,
      ambientColor: '#7dd3fc',
      ambientIntensity: 0.35,
      hemiSky: '#38bdf8',
      hemiGround: '#112922',
      hemiIntensity: 0.72,
      sunColor: '#93c5fd',
      sunIntensity: 1.05,
      rimColor: '#2dd4bf',
      rimIntensity: 0.85,
      grassLow: new THREE.Color('#132d25'),
      grassMid: new THREE.Color('#1b4034'),
      hillHigh: new THREE.Color('#274746'),
      earthBank: new THREE.Color('#2c2a24'),
      roadColor: '#243242',
      waterColor: '#0c4a6e',
      waterEmissive: '#0e7490',
      bridgeGlow: '#2dd4bf',
      bridgeRail: '#5eead4',
      windowGlow: '#fbbf24',
      windowIntensity: 1.7,
      celestialColor: '#bae6fd',
      fireflyColor: '#fde68a',
      ridgeNear: '#0f2735',
      ridgeFar: '#0a1b28',
    };
  }

  return {
    skyTop: '#a6c8eb',
    skyHorizon: '#f8e3be',
    skyBottom: '#dceadf',
    fogColor: '#eadfce',
    fogDensity: 0.025,
    ambientColor: '#fff7ed',
    ambientIntensity: 0.45,
    hemiSky: '#fde68a',
    hemiGround: '#5f8567',
    hemiIntensity: 0.9,
    sunColor: '#fff1d0',
    sunIntensity: 1.75,
    rimColor: '#7dd3fc',
    rimIntensity: 0.5,
    grassLow: new THREE.Color('#5a8f69'),
    grassMid: new THREE.Color('#74a57b'),
    hillHigh: new THREE.Color('#8e9d82'),
    earthBank: new THREE.Color('#9c8364'),
    roadColor: '#64707d',
    waterColor: '#0e7490',
    waterEmissive: '#0891b2',
    bridgeGlow: '#f59e0b',
    bridgeRail: '#fbbf24',
    windowGlow: '#fde68a',
    windowIntensity: 0.55,
    celestialColor: '#fff3c4',
    fireflyColor: '#fef08a',
    ridgeNear: '#8ca99c',
    ridgeFar: '#b2c4c7',
  };
}

/**
 * Deterministic terrain heightfield shared by the terrain geometry, road spline,
 * canal bed, and every architectural model so nothing floats or sinks.
 */
export function getTerrainHeight(x: number, z: number): number {
  const baseWaves =
    Math.sin(x * 0.24 + 0.4) * 0.28 +
    Math.cos(z * 0.28 - 0.3) * 0.22 +
    Math.sin((x + z) * 0.16) * 0.18;

  // Civic Hall terraced hill crest in back-right
  const dxHill = x - 2.2;
  const dzHill = z + 5.2;
  const civicHill = 2.05 * Math.exp(-(dxHill * dxHill) / 14 - (dzHill * dzHill) / 10);

  // Secondary western ridge behind school/water tower
  const dxWest = x + 6.4;
  const dzWest = z + 5.0;
  const westRidge = 1.45 * Math.exp(-(dxWest * dxWest) / 18 - (dzWest * dzWest) / 14);

  // Gentle flat village square plateau around (-1.8, 1.3)
  const dxSquare = x + 1.8;
  const dzSquare = z - 1.3;
  const squareFlatten = Math.exp(-(dxSquare * dxSquare) / 7.5 - (dzSquare * dzSquare) / 6.5);

  // Winding stream bed running across foreground-left to mid-right
  const streamCenterZ = 3.25 + Math.sin(x * 0.32) * 0.55;
  const distStream = Math.abs(z - streamCenterZ);
  const streamCut = 0.65 * Math.exp(-(distStream * distStream) / 0.58);

  const rawHeight =
    -1.55 + baseWaves * (1 - 0.55 * squareFlatten) + civicHill + westRidge - streamCut;

  // Smooth terrace plateau under the Civic Hall so its marble plinth sits flush
  const hallDistSq = dxHill * dxHill + dzHill * dzHill;
  if (hallDistSq < 4.5) {
    const blend = Math.exp(-hallDistSq / 2.6);
    return THREE.MathUtils.lerp(rawHeight, 0.42, blend * 0.85);
  }

  return rawHeight;
}

export function getStreamCenterZ(x: number): number {
  return 3.25 + Math.sin(x * 0.32) * 0.55;
}

/**
 * Generates a soft radial glow sprite texture so fireflies and light halos
 * render as smooth luminous orbs instead of sharp squares.
 */
export function createSoftGlowTexture(size = 64): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.28, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}
