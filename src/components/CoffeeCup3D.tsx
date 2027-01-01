import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { GitHubPublicRepo, ProjectItem } from '../types';
import { ActiveCardThumbState, sampleHeroMood } from './HeroMatrixBackground';

export interface TimelineStatePayload {
  theme: 'dark' | 'light';
  featuredIdx: number;
  featuredAlpha: number;
  featuredClickable: boolean;
  repoIdx: number;
  repoAlpha: number;
  repoClickable: boolean;
  sectionLabel: string;
}

export const INTRO_RUNWAY_VH = 1480;
export const PER_REPO_VH = 240;
export const OUTRO_RUNWAY_VH = 70;
const REPO_ENTRY_MIN_R = -1.35; // Card 0 begins fully off-screen right and glides in gently

export function getRepoScrollSpan(repoCount: number): number {
  const maxR = Math.max(0, repoCount - 1);
  return maxR - REPO_ENTRY_MIN_R;
}

export function getHomeRunwayHeightVh(repoCount: number): number {
  return INTRO_RUNWAY_VH + getRepoScrollSpan(repoCount) * PER_REPO_VH + OUTRO_RUNWAY_VH;
}

/**
 * Maps real normalized scroll progress (0..1 across the full pixel runway)
 * into story timeline space (0..1) so every single GitHub repo card slot —
 * including Card 0 entering from off-screen right — gets an identical, slow,
 * 1:1 scroll distance (~240vh per card).
 */
export function mapRawScrollToStory(rawP: number, repoCount: number): number {
  const clamped = Math.max(0, Math.min(1, rawP));
  const totalVh = getHomeRunwayHeightVh(repoCount);
  const currentVh = clamped * totalVh;
  const repoVh = getRepoScrollSpan(repoCount) * PER_REPO_VH;

  if (currentVh <= INTRO_RUNWAY_VH) {
    return (currentVh / INTRO_RUNWAY_VH) * 0.66;
  }
  if (currentVh <= INTRO_RUNWAY_VH + repoVh) {
    return 0.66 + ((currentVh - INTRO_RUNWAY_VH) / repoVh) * 0.30;
  }
  return 0.96 + Math.min(1, (currentVh - INTRO_RUNWAY_VH - repoVh) / OUTRO_RUNWAY_VH) * 0.04;
}

interface CoffeeCup3DProps {
  /** Raw normalized scroll progress (0 = top resting hero, 1 = bottom of Home runway) */
  scrollProgressRef?: React.MutableRefObject<number>;
  /** Featured projects rendered on real curved 3D cylinder panels around the cup */
  projects?: ProjectItem[];
  /** ALL public GitHub repositories rendered in the tilted dark-grid showcase */
  repos?: GitHubPublicRepo[];
  /** Imperative callback invoked each frame to sync HTML overlays & navbar theme without React thrashing */
  onTimelineChange?: (payload: TimelineStatePayload) => void;
  /** Shared real-time mood cycle phase ref (0..3) synced with HeroMatrixBackground */
  heroPalettePhaseRef?: React.MutableRefObject<number>;
  /** Shared ref updated with the currently visible card thumbnail canvas for the curved LED wall */
  activeCardThumbRef?: React.MutableRefObject<ActiveCardThumbState>;
}

// Module-scoped scratch helpers to avoid GC allocations in the render loop
const _pointerTarget = { x: 0, y: 0 };
const _steamOriginLocal = new THREE.Vector3(-0.14, 0.80, 0.0);
const _cupOuterCenterLocal = new THREE.Vector3(-0.14, 0.14, 0.0);
const _cupMouthWorld = new THREE.Vector3();
const _cupOuterWorld = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/**
 * Pure monochrome high-contrast studio environment map with curved bright-white
 * softbox panels so glossy black ceramic and liquid coffee catch razor-sharp
 * pure white reflections as the cup rotates toward the cursor or on scroll.
 */
function createMonochromeStudioEnvironment(
  renderer: THREE.WebGLRenderer
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x050505);

  const panelGeometries: THREE.BufferGeometry[] = [];
  const panelMaterials: THREE.Material[] = [];

  const addSoftbox = (
    w: number,
    h: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    intensity: number
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(intensity, intensity, intensity);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
    panelGeometries.push(geo);
    panelMaterials.push(mat);
  };

  addSoftbox(2.6, 10.5, [-5.2, 1.4, 4.0], [0, 0, 0], 5.6);
  addSoftbox(2.1, 9.5, [5.6, 1.2, 3.6], [0, 0, 0], 4.8);
  addSoftbox(8.2, 3.4, [0.0, 5.8, 2.2], [0, 0.3, 0], 6.4);
  addSoftbox(5.8, 1.0, [-1.4, 4.9, -2.5], [0, 0.2, 0], 5.2);
  addSoftbox(4.4, 8.5, [-4.5, 2.2, -5.2], [0, 0, 0], 4.4);
  addSoftbox(4.4, 8.5, [4.5, 2.2, -5.2], [0, 0, 0], 3.8);
  addSoftbox(8.4, 2.2, [0, 4.2, -5.6], [0, 0.5, 0], 4.6);
  addSoftbox(7.0, 2.4, [0, -5.4, 3.0], [0, 0, 0], 1.1);

  const envRT = pmrem.fromScene(envScene, 0.035);

  panelGeometries.forEach((g) => g.dispose());
  panelMaterials.forEach((m) => m.dispose());
  pmrem.dispose();

  return envRT.texture;
}

/**
 * Procedural monochrome ceramic micro-roughness texture with seamless horizontal bands
 * so the glazed cup feels tactile and physically real with zero wrap seam.
 */
function createCeramicRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#343434';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y++) {
    const band = Math.sin(y * 0.42) * 4 + Math.sin(y * 1.37) * 2;
    const v = Math.max(24, Math.min(82, Math.round(50 + band)));
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }

  const imgData = ctx.getImageData(0, 0, size, size);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const noise = (Math.random() - 0.5) * 10;
    const val = Math.max(18, Math.min(90, d[i] + noise));
    d[i] = val;
    d[i + 1] = val;
    d[i + 2] = val;
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function smoothNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const hash = (a: number, b: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const n00 = hash(xi, yi);
  const n10 = hash(xi + 1, yi);
  const n01 = hash(xi, yi + 1);
  const n11 = hash(xi + 1, yi + 1);
  const nx0 = n00 + (n10 - n00) * u;
  const nx1 = n01 + (n11 - n01) * u;
  return nx0 + (nx1 - nx0) * v;
}

function fbm(x: number, y: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    value += amp * smoothNoise(x * freq, y * freq);
    freq *= 2.02;
    amp *= 0.5;
  }
  return value;
}

/**
 * Procedural realistic monochrome hot coffee texture:
 * deep obsidian espresso core, organic swirling marbled crema foam,
 * velvety frothy rim collar, and fine micro-bubbles clinging to the inner cup edge.
 */
function createCoffeeAlbedoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;

  const half = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - half) / half;
      const dy = (py - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const angle = Math.atan2(dy, dx);

      const warp = fbm(dx * 2.6 + 3.1, dy * 2.6 + 7.4);
      const swirlAngle = angle + (1 - Math.min(1, dist)) * 1.9 + warp * 1.25;
      const sx = Math.cos(swirlAngle) * dist;
      const sy = Math.sin(swirlAngle) * dist;

      const marble = fbm(sx * 3.4 + 1.8, sy * 3.4 + 2.3);
      const wisps = fbm(sx * 6.5 - warp * 2.2, sy * 6.5 + warp * 1.9);

      const collarMask = THREE.MathUtils.smoothstep(dist, 0.54, 0.96);
      const innerSwirlMask =
        THREE.MathUtils.smoothstep(marble, 0.44, 0.78) *
        (1 - THREE.MathUtils.smoothstep(dist, 0.78, 1.0));

      let lum = 18 + marble * 26 + wisps * 18;
      lum += innerSwirlMask * 112;
      lum += collarMask * (95 + wisps * 78);

      const edgeShadow = THREE.MathUtils.smoothstep(dist, 0.93, 1.0);
      lum *= 1 - edgeShadow * 0.45;

      const c = Math.max(8, Math.min(238, Math.round(lum)));
      const idx = (py * size + px) * 4;
      d[idx] = c;
      d[idx + 1] = c;
      d[idx + 2] = c;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  ctx.save();
  ctx.translate(half, half);
  for (let i = 0; i < 380; i++) {
    const a = Math.random() * Math.PI * 2;
    const isCollar = Math.random() < 0.72;
    const r = isCollar
      ? half * (0.72 + Math.random() * 0.25)
      : half * (0.18 + Math.random() * 0.54);
    const br = isCollar ? 0.6 + Math.random() * 3.1 : 0.6 + Math.random() * 1.9;
    const bx = Math.cos(a) * r;
    const by = Math.sin(a) * r;

    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(12, 12, 12, ${(0.28 + Math.random() * 0.35).toFixed(2)})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(bx, by, br, -Math.PI * 0.85, Math.PI * 0.1);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.22 + Math.random() * 0.42).toFixed(2)})`;
    ctx.lineWidth = Math.max(0.6, br * 0.32);
    ctx.stroke();
  }
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createCoffeeBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - half) / half;
      const dy = (py - half) / half;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const n = fbm(dx * 4.2 + 5.2, dy * 4.2 + 1.9);
      const rimFoam = THREE.MathUtils.smoothstep(dist, 0.65, 0.96) * fbm(dx * 14, dy * 14);
      const val = Math.max(0, Math.min(255, Math.round(115 + n * 34 + rimFoam * 48)));
      const idx = (py * size + px) * 4;
      d[idx] = val;
      d[idx + 1] = val;
      d[idx + 2] = val;
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createSteamWispTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const imgData = ctx.createImageData(size, size);
  const d = imgData.data;
  const half = size / 2;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const dx = (px - half) / half;
      const dy = (py - half) / half;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r >= 1) continue;

      const radialFade = Math.pow(1 - r, 2.2);
      const cloud = fbm(dx * 2.4 + 4.1, dy * 2.0 + 2.7);
      const wisp = Math.max(0, (cloud - 0.18) * 1.45);
      const alpha = Math.max(0, Math.min(1, radialFade * wisp));

      const idx = (py * size + px) * 4;
      d[idx] = 255;
      d[idx + 1] = 255;
      d[idx + 2] = 255;
      d[idx + 3] = Math.round(alpha * 255);
    }
  }
  ctx.putImageData(imgData, 0, 0);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/**
 * Generates a crisp high-resolution monochrome architectural card texture
 * mapped directly onto a real curved Three.js CylinderGeometry arc panel.
 */
function createProjectCardTexture(
  project: ProjectItem,
  index: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 596;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base dark monochrome gradient with subtle variation per card
  const bg = ctx.createLinearGradient(0, 0, w, h);
  if (index % 2 === 0) {
    bg.addColorStop(0.0, '#181818');
    bg.addColorStop(0.45, '#090909');
    bg.addColorStop(1.0, '#030303');
  } else {
    bg.addColorStop(0.0, '#0e0e0e');
    bg.addColorStop(0.5, '#1a1a1a');
    bg.addColorStop(1.0, '#040404');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid lines so the 3D cylinder curvature reads unmistakably
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)';
  ctx.lineWidth = 1;
  const step = 64;
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Dramatic monochrome light geometry unique per card index
  ctx.save();
  if (index % 4 === 0) {
    const rad = ctx.createRadialGradient(w * 0.78, h * 0.30, 20, w * 0.78, h * 0.30, 390);
    rad.addColorStop(0, 'rgba(255,255,255,0.22)');
    rad.addColorStop(0.5, 'rgba(255,255,255,0.05)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.80, h * 0.42, 230, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.09)';
    ctx.beginPath();
    ctx.arc(w * 0.80, h * 0.42, 310, 0, Math.PI * 2);
    ctx.stroke();
  } else if (index % 4 === 1) {
    const beam = ctx.createLinearGradient(0, h, w, 0);
    beam.addColorStop(0, 'rgba(255,255,255,0)');
    beam.addColorStop(0.52, 'rgba(255,255,255,0.13)');
    beam.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.48 + k * 75, -20);
      ctx.lineTo(w * 0.92 + k * 75, h + 20);
      ctx.stroke();
    }
  } else if (index % 4 === 2) {
    const rad = ctx.createRadialGradient(w * 0.5, h * 1.15, 40, w * 0.5, h * 1.15, 580);
    rad.addColorStop(0, 'rgba(255,255,255,0.26)');
    rad.addColorStop(0.45, 'rgba(255,255,255,0.07)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-40, h * 0.78);
    ctx.quadraticCurveTo(w * 0.5, h * 0.14, w + 40, h * 0.78);
    ctx.stroke();
  } else {
    const rad = ctx.createRadialGradient(w * 0.22, h * 0.24, 15, w * 0.22, h * 0.24, 420);
    rad.addColorStop(0, 'rgba(255,255,255,0.22)');
    rad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(w * 0.52, h * 0.14, 380, 380);
    ctx.strokeRect(w * 0.58, h * 0.22, 260, 260);
  }
  ctx.restore();

  // Giant subtle background watermark code emblem so the cylindrical bend reads sharply
  ctx.save();
  ctx.font = 'bold 290px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(index + 1).padStart(2, '0'), w - 54, h * 0.48);
  ctx.restore();

  // Subtle corner vignette + crisp top white gloss streak
  const sheen = ctx.createLinearGradient(0, 0, 0, h * 0.35);
  sheen.addColorStop(0, 'rgba(255,255,255,0.09)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, w, h * 0.35);

  const fontStack = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Top metadata row
  const catText = (project.categories[0] || 'Software').toUpperCase();
  ctx.font = `600 20px ${fontStack}`;
  const pillW = ctx.measureText(catText).width + 38;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(58, 52, pillW, 42);
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(58, 52, pillW, 42);
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(catText, 77, 73);

  ctx.font = `600 22px ${fontStack}`;
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.textAlign = 'right';
  ctx.fillText(`${String(index + 1).padStart(2, '0')} // ${project.status.toUpperCase()}`, w - 58, 73);

  // Project Title (bold, high-contrast centered-left)
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const titleText = project.name.length > 22 ? `${project.name.slice(0, 21)}…` : project.name;
  ctx.font = `700 84px ${fontStack}`;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(titleText, 58, h * 0.62);

  // Wrapped 2-line description
  ctx.font = `400 27px ${fontStack}`;
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  const desc = project.description || 'Public software project by codencoffee.';
  const words = desc.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w - 124 && line) {
      lines.push(line);
      line = word;
      if (lines.length === 2) break;
    } else {
      line = test;
    }
  }
  if (lines.length < 2 && line) lines.push(line);
  lines.forEach((l, li) => {
    const suffix = li === 1 && words.join(' ').length > lines.join(' ').length ? '…' : '';
    ctx.fillText(l + suffix, 58, h * 0.72 + li * 38);
  });

  // Divider line + footer tech stack
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(58, h - 88);
  ctx.lineTo(w - 58, h - 88);
  ctx.stroke();

  ctx.font = `500 22px ${fontStack}`;
  ctx.fillStyle = 'rgba(255,255,255,0.62)';
  const techLine =
    project.technologies.length > 0
      ? project.technologies.slice(0, 4).join('  ·  ')
      : 'codencoffee';
  ctx.fillText(techLine, 58, h - 42);

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'right';
  ctx.fillText('OPEN PROJECT  →', w - 58, h - 42);

  // Razor-sharp outer monochrome frame border
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, w - 4, h - 4);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Generates a full-bleed atmospheric artwork panel for each public GitHub repo
 * (zero heavy bordered dashboard frame or duplicate title text clashing with the right-side column).
 */
function createGitHubRepoTexture(
  repo: GitHubPublicRepo,
  index: number,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const w = 1024;
  const h = 700;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // High-contrast, luminous studio monochrome/silver/cool-steel/teal-slate palettes
  // so every card pops vibrantly off the #060708 dark curved grid (never muddy dark grey!)
  const palettes = [
    { top: '#182436', mid: '#3a5672', horizon: '#8da9c4', bot: '#0c121a', accent: 'rgba(235, 246, 255, 0.78)', ring: 'rgba(210, 232, 255, 0.55)' },
    { top: '#201830', mid: '#4d3a6b', horizon: '#a48cc2', bot: '#100c18', accent: 'rgba(244, 235, 255, 0.76)', ring: 'rgba(220, 200, 255, 0.52)' },
    { top: '#142a2d', mid: '#2f6166', horizon: '#7ab2ae', bot: '#0a1618', accent: 'rgba(226, 255, 248, 0.76)', ring: 'rgba(182, 242, 234, 0.52)' },
    { top: '#2a231c', mid: '#5d4d3e', horizon: '#b8a28c', bot: '#14100d', accent: 'rgba(255, 245, 230, 0.76)', ring: 'rgba(242, 220, 194, 0.52)' },
  ];
  const pal = palettes[index % palettes.length];

  // Vivid layered sky/studio backdrop
  const sky = ctx.createLinearGradient(0, 0, w * 0.25, h);
  sky.addColorStop(0.0, pal.top);
  sky.addColorStop(0.42, pal.mid);
  sky.addColorStop(0.70, pal.horizon);
  sky.addColorStop(1.0, pal.bot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Bright volumetric studio core glow
  const glowX = w * (0.46 + (index % 3) * 0.08 - 0.04);
  const glowY = h * (0.40 + (index % 2) * 0.06);
  const mist = ctx.createRadialGradient(glowX, glowY, 18, glowX, glowY, w * 0.54);
  mist.addColorStop(0.0, pal.accent);
  mist.addColorStop(0.32, 'rgba(255,255,255,0.28)');
  mist.addColorStop(0.68, 'rgba(255,255,255,0.06)');
  mist.addColorStop(1.0, 'rgba(0,0,0,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural drafting grid across the luminous backdrop
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  for (let x = 64; x < w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 64; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Deterministic pseudo-random helper
  const seedBase = (index + 1) * 97.13 + repo.name.length * 13.7;
  const rand = (s: number) => {
    const x = Math.sin(seedBase + s * 41.31) * 43758.5453;
    return x - Math.floor(x);
  };

  // Distinct high-contrast sculptural focal graphic per repo
  if (index % 3 === 0) {
    ctx.save();
    // Luminous geometric light beams rising across the horizon
    for (let b = 0; b < 4; b++) {
      const bx = w * (0.12 + b * 0.24);
      const beam = ctx.createLinearGradient(bx, 0, bx + 110, h);
      beam.addColorStop(0, 'rgba(255,255,255,0.18)');
      beam.addColorStop(0.55, 'rgba(255,255,255,0.06)');
      beam.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(bx - 28, 0);
      ctx.lineTo(bx + 54, 0);
      ctx.lineTo(bx + 190, h);
      ctx.lineTo(bx + 36, h);
      ctx.closePath();
      ctx.fill();
    }

    // Layered architectural ridge silhouettes
    for (let layer = 0; layer < 2; layer++) {
      ctx.beginPath();
      const baseY = h * (0.64 + layer * 0.14);
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 24) {
        const n = fbm(x * 0.005 + layer * 2.7 + index, layer * 1.9 + 0.8);
        const ridge = Math.sin((x / w) * Math.PI) * (layer === 0 ? 150 : 75);
        ctx.lineTo(x, baseY - n * 125 - ridge * 0.55);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? 'rgba(18, 24, 34, 0.58)' : 'rgba(6, 9, 14, 0.90)';
      ctx.fill();
    }

    // Bright concentric target halo
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, 165, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.42, 245, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else if (index % 3 === 1) {
    ctx.save();
    // Sweeping orbital rings with crisp specular star flare
    ctx.strokeStyle = pal.ring;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.45, 310, 118, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(w * 0.5, h * 0.45, 420, 168, -0.22, 0, Math.PI * 2);
    ctx.stroke();

    // Bright foreground prism monoliths
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 26) {
      const n = fbm(x * 0.005 + index * 2.1, 4.2);
      ctx.lineTo(x, h * 0.76 - n * 125);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(10, 12, 18, 0.85)';
    ctx.fill();

    // Specular cross flare on upper-right rim
    const fx = w * 0.72;
    const fy = h * 0.30;
    const flare = ctx.createRadialGradient(fx, fy, 4, fx, fy, 110);
    flare.addColorStop(0, 'rgba(255,255,255,0.95)');
    flare.addColorStop(0.22, 'rgba(255,255,255,0.35)');
    flare.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = flare;
    ctx.fillRect(fx - 120, fy - 120, 240, 240);
    ctx.restore();
  } else {
    ctx.save();
    // Dramatic architectural arches + bright center sun disc
    const sun = ctx.createRadialGradient(w * 0.5, h * 0.46, 16, w * 0.5, h * 0.46, 220);
    sun.addColorStop(0, 'rgba(255,255,255,0.92)');
    sun.addColorStop(0.35, 'rgba(255,255,255,0.34)');
    sun.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, w, h);

    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = `rgba(255,255,255,${(0.45 - i * 0.06).toFixed(2)})`;
      ctx.lineWidth = i === 0 ? 3 : 1.4;
      ctx.beginPath();
      ctx.arc(w * 0.5, h * 0.68, 125 + i * 76, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 24) {
      const n = fbm(x * 0.006 + index, 1.8);
      ctx.lineTo(x, h * 0.72 - n * 120);
    }
    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fillStyle = 'rgba(8, 12, 16, 0.84)';
    ctx.fill();
    ctx.restore();
  }

  // Sharp luminous floating fragments for crisp texture depth
  ctx.save();
  for (let p = 0; p < 16; p++) {
    const px = w * (0.12 + rand(p * 3) * 0.76);
    const py = h * (0.12 + rand(p * 3 + 1) * 0.48);
    const r = 2 + rand(p * 3 + 2) * 5;
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 + rand(p * 5) * 0.5).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Crisp subtle center repo wordmark emblem (clean editorial stamp like Alche's poster centerpiece — never collides with right text!)
  const fontStack = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.save();
  const displayWord =
    repo.name.length > 18 ? `${repo.name.slice(0, 17)}…` : repo.name;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `800 68px ${fontStack}`;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.36)';
  ctx.fillText(displayWord, w * 0.5 + 3, h * 0.48 + 4);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fillText(displayWord, w * 0.5, h * 0.48);

  // Clean micro sub-line below the poster centerpiece
  ctx.font = `600 20px ${fontStack}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.80)';
  ctx.fillText(
    `${(repo.language || 'SOURCE CODE').toUpperCase()}  ·  ★ ${repo.stargazers_count}`,
    w * 0.5,
    h * 0.48 + 58
  );
  ctx.restore();

  // Subtle corner registration number
  ctx.save();
  ctx.font = `600 18px ${fontStack}`;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${String(index + 1).padStart(2, '0')} // GITHUB`, 40, h - 32);
  ctx.restore();

  // Delicate crisp bright rim edge highlight so card silhouette slices sharply across the dark grid
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  return texture;
}

/**
 * Generates a tileable crisp dark perspective grid + '+' crosshair texture
 * wrapped on a concave 3D cylinder wall behind the GitHub repo showcase.
 */
function createCurvedGridTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Fine sub-grid lines
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.2;
  const step = 64;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Prominent '+' registration crosshair at center intersection
  ctx.strokeStyle = 'rgba(255,255,255,0.68)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(size * 0.5 - 12, size * 0.5);
  ctx.lineTo(size * 0.5 + 12, size * 0.5);
  ctx.moveTo(size * 0.5, size * 0.5 - 12);
  ctx.lineTo(size * 0.5, size * 0.5 + 12);
  ctx.stroke();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 6);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function createCurvedChevronGeometry(
  outerRadius: number,
  side: 'left' | 'right',
  centerY: number
): THREE.TubeGeometry {
  const sign = side === 'left' ? -1 : 1;
  const tipAngle = sign * 0.44;
  const armAngle = sign * 0.21;
  const halfHeight = 0.21;

  const samplePoint = (angle: number, y: number) =>
    new THREE.Vector3(
      Math.sin(angle) * outerRadius,
      y,
      Math.cos(angle) * outerRadius
    );

  const curvePts: THREE.Vector3[] = [];
  const stepsPerArm = 8;
  for (let i = 0; i <= stepsPerArm; i++) {
    const t = i / stepsPerArm;
    const angle = THREE.MathUtils.lerp(armAngle, tipAngle, t);
    const y = THREE.MathUtils.lerp(centerY + halfHeight, centerY, t);
    curvePts.push(samplePoint(angle, y));
  }
  for (let i = 1; i <= stepsPerArm; i++) {
    const t = i / stepsPerArm;
    const angle = THREE.MathUtils.lerp(tipAngle, armAngle, t);
    const y = THREE.MathUtils.lerp(centerY, centerY - halfHeight, t);
    curvePts.push(samplePoint(angle, y));
  }

  const curve = new THREE.CatmullRomCurve3(curvePts, false, 'centripetal', 0.15);
  return new THREE.TubeGeometry(curve, 36, 0.048, 16, false);
}

interface SteamParticle {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  maxAge: number;
  originX: number;
  originZ: number;
  riseSpeed: number;
  swayFreq: number;
  swayAmp: number;
  swayPhase: number;
  baseScale: number;
  growScale: number;
  peakOpacity: number;
  rotZ: number;
  rotSpeed: number;
}

export const CoffeeCup3D: React.FC<CoffeeCup3DProps> = ({
  scrollProgressRef,
  projects = [],
  repos = [],
  onTimelineChange,
  heroPalettePhaseRef,
  activeCardThumbRef,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const onTimelineChangeRef = useRef(onTimelineChange);
  onTimelineChangeRef.current = onTimelineChange;

  const projectsKey = projects.map((p) => p.id).join('|');
  const reposKey = repos.map((r) => `${r.id}:${r.stargazers_count}`).join('|');

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    if (!isSoftwareGl) {
      RectAreaLightUniformsLib.init();
    }

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.25)
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    // Scene has no shadow-receiving floor; disabling unused 1024x1024 shadow pass removes a full extra render pass every frame
    renderer.shadowMap.enabled = false;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const envTexture = createMonochromeStudioEnvironment(renderer);
    scene.environment = envTexture;

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Small near plane (0.02) so zooming straight inside the cup never clips unexpectedly
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.02, 40);
    camera.position.set(0, 2.25, 6.85);
    camera.lookAt(0, 0.32, 0);

    // Pure Black & White Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1c1c1c, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.9);
    keyLight.position.set(-3.0, 4.9, 4.2);
    keyLight.castShadow = false;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 2.3);
    rimLight.position.set(4.2, 2.5, -3.5);
    scene.add(rimLight);

    const overheadLight = new THREE.DirectionalLight(0xffffff, 2.8);
    overheadLight.position.set(0.4, 6.4, 2.0);
    scene.add(overheadLight);

    const softboxLights: THREE.RectAreaLight[] = [];
    if (!isSoftwareGl) {
      const topSoftbox = new THREE.RectAreaLight(0xffffff, 4.2, 4.6, 1.8);
      topSoftbox.position.set(-0.3, 3.8, 2.3);
      topSoftbox.lookAt(0, 0.65, 0);
      scene.add(topSoftbox);
      softboxLights.push(topSoftbox);

      const leftStrip = new THREE.RectAreaLight(0xffffff, 3.4, 1.1, 4.8);
      leftStrip.position.set(-3.4, 0.6, 2.4);
      leftStrip.lookAt(0, 0.0, 0);
      scene.add(leftStrip);
      softboxLights.push(leftStrip);
    }

    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const textures: THREE.Texture[] = [envTexture];

    const ceramicRoughnessTex = createCeramicRoughnessTexture(maxAniso);
    const coffeeAlbedoTex = createCoffeeAlbedoTexture(maxAniso);
    const coffeeBumpTex = createCoffeeBumpTexture(maxAniso);
    const steamWispTex = createSteamWispTexture();
    textures.push(ceramicRoughnessTex, coffeeAlbedoTex, coffeeBumpTex, steamWispTex);

    const cupOuterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0b0b0b,
      roughness: 0.22,
      roughnessMap: ceramicRoughnessTex,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.055,
      envMapIntensity: 1.9,
      reflectivity: 1.0,
      iridescence: 0.0,
      iridescenceIOR: 1.48,
      emissive: 0x000000,
      emissiveIntensity: 0.0,
    });

    const whitePorcelainMat = new THREE.MeshPhysicalMaterial({
      color: 0xf6f6f6,
      roughness: 0.16,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.25,
      emissive: 0x1a1a1a,
      emissiveIntensity: 0.35,
    });

    // Scratch colors for smooth Home-top chromatic crystal -> monochrome transition (zero per-frame allocations)
    const _colCupClassic = new THREE.Color(0x0b0b0b);
    const _colCupHero = new THREE.Color(0x1f224d);
    const _colCupEmissiveOff = new THREE.Color(0x000000);
    const _colCupEmissiveHero = new THREE.Color(0x3a2ed6);
    const _colPorcEmissiveClassic = new THREE.Color(0x1a1a1a);
    const _colPorcEmissiveHero = new THREE.Color(0x4b46b8);
    const _colWhite = new THREE.Color(0xffffff);
    const _colKeyHero = new THREE.Color(0x909eff);
    const _colRimHero = new THREE.Color(0xa66eff);
    const _colOverHero = new THREE.Color(0xdbe4ff);
    const _colHemiHero = new THREE.Color(0x7c86ff);
    const _colGroundClassic = new THREE.Color(0x1c1c1c);
    const _colGroundHero = new THREE.Color(0x281b5e);
    const _colSoftboxHero = new THREE.Color(0x7480ff);

    const innerCeramicWallMat = new THREE.MeshPhysicalMaterial({
      color: 0x1f1f1f,
      roughness: 0.18,
      metalness: 0.05,
      clearcoat: 0.95,
      clearcoatRoughness: 0.07,
      envMapIntensity: 1.4,
    });

    const coffeeLiquidMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: coffeeAlbedoTex,
      bumpMap: coffeeBumpTex,
      bumpScale: 0.015,
      roughness: 0.11,
      metalness: 0.05,
      clearcoat: 1.0,
      clearcoatRoughness: 0.03,
      envMapIntensity: 2.35,
      reflectivity: 1.0,
    });

    const cupGlintCanvas = document.createElement('canvas');
    cupGlintCanvas.width = 256;
    cupGlintCanvas.height = 256;
    const gCtx = cupGlintCanvas.getContext('2d')!;
    const gGrad = gCtx.createLinearGradient(0, 0, 256, 0);
    gGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    gGrad.addColorStop(0.32, 'rgba(255,255,255,0)');
    gGrad.addColorStop(0.46, 'rgba(255,255,255,0.52)');
    gGrad.addColorStop(0.5, 'rgba(255,255,255,0.88)');
    gGrad.addColorStop(0.54, 'rgba(255,255,255,0.52)');
    gGrad.addColorStop(0.68, 'rgba(255,255,255,0)');
    gGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    gCtx.fillStyle = gGrad;
    gCtx.fillRect(0, 0, 256, 256);

    gCtx.globalCompositeOperation = 'destination-in';
    const vGrad = gCtx.createLinearGradient(0, 0, 0, 256);
    vGrad.addColorStop(0.0, 'rgba(255,255,255,0)');
    vGrad.addColorStop(0.16, 'rgba(255,255,255,0.82)');
    vGrad.addColorStop(0.58, 'rgba(255,255,255,0.95)');
    vGrad.addColorStop(0.88, 'rgba(255,255,255,0.18)');
    vGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
    gCtx.fillStyle = vGrad;
    gCtx.fillRect(0, 0, 256, 256);

    const cupGlintTex = new THREE.CanvasTexture(cupGlintCanvas);
    cupGlintTex.colorSpace = THREE.SRGBColorSpace;
    cupGlintTex.anisotropy = maxAniso;
    textures.push(cupGlintTex);

    const cupGlintMat = new THREE.MeshBasicMaterial({
      map: cupGlintTex,
      transparent: true,
      opacity: 0.30,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const liquidGlintCanvas = document.createElement('canvas');
    liquidGlintCanvas.width = 256;
    liquidGlintCanvas.height = 256;
    const lCtx = liquidGlintCanvas.getContext('2d')!;
    lCtx.clearRect(0, 0, 256, 256);
    lCtx.save();
    lCtx.translate(128, 128);
    lCtx.beginPath();
    lCtx.arc(0, 0, 74, -Math.PI * 0.80, -Math.PI * 0.25);
    lCtx.strokeStyle = 'rgba(255,255,255,0.72)';
    lCtx.lineWidth = 14;
    lCtx.lineCap = 'round';
    lCtx.filter = 'blur(6px)';
    lCtx.stroke();
    lCtx.beginPath();
    lCtx.arc(0, 0, 86, Math.PI * 0.20, Math.PI * 0.52);
    lCtx.strokeStyle = 'rgba(255,255,255,0.40)';
    lCtx.lineWidth = 5;
    lCtx.filter = 'blur(3px)';
    lCtx.stroke();
    lCtx.restore();

    const liquidGlintTex = new THREE.CanvasTexture(liquidGlintCanvas);
    liquidGlintTex.colorSpace = THREE.SRGBColorSpace;
    liquidGlintTex.anisotropy = maxAniso;
    textures.push(liquidGlintTex);

    const liquidGlintMat = new THREE.MeshBasicMaterial({
      map: liquidGlintTex,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    materials.push(
      cupOuterMat,
      whitePorcelainMat,
      innerCeramicWallMat,
      coffeeLiquidMat,
      cupGlintMat,
      liquidGlintMat
    );

    // Master pivot strictly locked at (0, 0, 0) — cup ONLY rotates in place (never revolves)
    const cupPivot = new THREE.Group();
    cupPivot.scale.setScalar(1.22);
    scene.add(cupPivot);

    const cupAssembly = new THREE.Group();
    cupAssembly.position.set(-0.14, -0.05, 0.0);
    cupPivot.add(cupAssembly);

    const outerRadius = 1.06;
    const innerRadius = 0.935;
    const rimY = 0.92;
    const bottomY = -1.02;
    const curveStartY = -0.10;
    const liquidLevelY = 0.78;

    const profile: THREE.Vector2[] = [];
    profile.push(new THREE.Vector2(0.0, bottomY + 0.06));
    profile.push(new THREE.Vector2(0.36, bottomY + 0.06));
    profile.push(new THREE.Vector2(0.42, bottomY));
    profile.push(new THREE.Vector2(0.54, bottomY));
    profile.push(new THREE.Vector2(0.58, bottomY + 0.05));

    const bowlSteps = 24;
    for (let i = 0; i <= bowlSteps; i++) {
      const t = i / bowlSteps;
      const angle = (t * Math.PI) / 2;
      const r = 0.58 + (outerRadius - 0.58) * Math.sin(angle);
      const y = curveStartY - (curveStartY - (bottomY + 0.05)) * Math.cos(angle);
      profile.push(new THREE.Vector2(r, y));
    }

    profile.push(new THREE.Vector2(outerRadius + 0.008, 0.42));
    profile.push(new THREE.Vector2(outerRadius + 0.012, rimY - 0.09));

    const lipCenterR = (outerRadius + innerRadius) * 0.5 + 0.006;
    const lipRad = (outerRadius + 0.012 - innerRadius) * 0.5;
    const lipSteps = 14;
    for (let i = 0; i <= lipSteps; i++) {
      const t = i / lipSteps;
      const a = t * Math.PI;
      profile.push(
        new THREE.Vector2(
          lipCenterR + Math.cos(a) * lipRad,
          rimY - 0.05 + Math.sin(a) * (lipRad * 1.15)
        )
      );
    }

    profile.push(new THREE.Vector2(innerRadius, 0.36));
    profile.push(new THREE.Vector2(innerRadius * 0.96, -0.18));
    profile.push(new THREE.Vector2(0.0, -0.45));

    const cupBodyGeo = new THREE.LatheGeometry(profile, 96, Math.PI, Math.PI * 2);
    cupBodyGeo.computeVertexNormals();
    geometries.push(cupBodyGeo);

    const cupBodyMesh = new THREE.Mesh(cupBodyGeo, cupOuterMat);
    cupBodyMesh.castShadow = !isSoftwareGl;
    cupBodyMesh.receiveShadow = !isSoftwareGl;
    cupBodyMesh.renderOrder = 12;
    cupAssembly.add(cupBodyMesh);

    const rimTorusGeo = new THREE.TorusGeometry(lipCenterR, 0.032, 20, 96);
    rimTorusGeo.rotateX(Math.PI / 2);
    geometries.push(rimTorusGeo);
    const rimTorusMesh = new THREE.Mesh(rimTorusGeo, whitePorcelainMat);
    rimTorusMesh.position.y = rimY + 0.008;
    rimTorusMesh.renderOrder = 14;
    cupAssembly.add(rimTorusMesh);

    const innerLinerGeo = new THREE.CylinderGeometry(
      innerRadius - 0.003,
      innerRadius - 0.006,
      rimY - liquidLevelY + 0.04,
      72,
      1,
      true,
      Math.PI,
      Math.PI * 2
    );
    innerLinerGeo.scale(-1, 1, 1);
    innerLinerGeo.computeVertexNormals();
    geometries.push(innerLinerGeo);
    const innerLinerMesh = new THREE.Mesh(innerLinerGeo, innerCeramicWallMat);
    innerLinerMesh.position.y = (rimY + liquidLevelY) * 0.5 - 0.015;
    innerLinerMesh.renderOrder = 10;
    cupAssembly.add(innerLinerMesh);

    const coffeeProfile: THREE.Vector2[] = [new THREE.Vector2(0.0, 0.0)];
    const coffeeRadius = innerRadius - 0.002;
    const meniscusSteps = 20;
    for (let i = 1; i <= meniscusSteps; i++) {
      const t = i / meniscusSteps;
      const r = t * coffeeRadius;
      const meniscusY = Math.pow(t, 6) * 0.042;
      coffeeProfile.push(new THREE.Vector2(r, meniscusY));
    }
    const coffeeGeo = new THREE.LatheGeometry(coffeeProfile, 72, Math.PI, Math.PI * 2);
    coffeeGeo.computeVertexNormals();

    const posAttr = coffeeGeo.attributes.position;
    const uvs = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      uvs[i * 2] = 0.5 + vx / (coffeeRadius * 2);
      uvs[i * 2 + 1] = 0.5 + vz / (coffeeRadius * 2);
    }
    coffeeGeo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geometries.push(coffeeGeo);

    const coffeeMesh = new THREE.Mesh(coffeeGeo, coffeeLiquidMat);
    coffeeMesh.position.y = liquidLevelY;
    coffeeMesh.receiveShadow = !isSoftwareGl;
    coffeeMesh.renderOrder = 11;
    cupAssembly.add(coffeeMesh);

    const liquidGlintGeo = coffeeGeo.clone();
    liquidGlintGeo.scale(0.95, 1, 0.95);
    geometries.push(liquidGlintGeo);
    const liquidGlintMesh = new THREE.Mesh(liquidGlintGeo, liquidGlintMat);
    liquidGlintMesh.position.y = liquidLevelY + 0.011;
    liquidGlintMesh.renderOrder = 25;
    cupAssembly.add(liquidGlintMesh);

    const cupGlintGeo = new THREE.CylinderGeometry(
      outerRadius + 0.019,
      outerRadius + 0.019,
      1.02,
      48,
      1,
      true,
      -0.75,
      1.5
    );
    geometries.push(cupGlintGeo);
    const cupGlintMesh = new THREE.Mesh(cupGlintGeo, cupGlintMat);
    cupGlintMesh.position.y = 0.36;
    cupGlintMesh.renderOrder = 25;
    cupAssembly.add(cupGlintMesh);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerRadius - 0.04, 0.56, 0),
      new THREE.Vector3(outerRadius + 0.36, 0.56, 0),
      new THREE.Vector3(outerRadius + 0.56, 0.34, 0),
      new THREE.Vector3(outerRadius + 0.56, 0.04, 0),
      new THREE.Vector3(outerRadius + 0.35, -0.18, 0),
      new THREE.Vector3(outerRadius - 0.08, -0.20, 0),
    ]);
    const handleGeo = new THREE.TubeGeometry(handleCurve, 56, 0.125, 28, false);
    handleGeo.computeVertexNormals();
    geometries.push(handleGeo);
    const handleMesh = new THREE.Mesh(handleGeo, cupOuterMat);
    handleMesh.castShadow = !isSoftwareGl;
    handleMesh.receiveShadow = !isSoftwareGl;
    handleMesh.renderOrder = 12;
    cupAssembly.add(handleMesh);

    const collarGeo = new THREE.CylinderGeometry(0.145, 0.17, 0.12, 24);
    collarGeo.rotateZ(Math.PI / 2);
    geometries.push(collarGeo);
    const topCollar = new THREE.Mesh(collarGeo, cupOuterMat);
    topCollar.position.set(outerRadius + 0.01, 0.56, 0);
    topCollar.renderOrder = 12;
    cupAssembly.add(topCollar);

    const botCollar = new THREE.Mesh(collarGeo, cupOuterMat);
    botCollar.position.set(outerRadius - 0.03, -0.20, 0);
    botCollar.renderOrder = 12;
    cupAssembly.add(botCollar);

    const handleAccentCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(outerRadius + 0.32, 0.655, 0),
      new THREE.Vector3(outerRadius + 0.64, 0.40, 0),
      new THREE.Vector3(outerRadius + 0.675, 0.19, 0),
      new THREE.Vector3(outerRadius + 0.64, -0.02, 0),
      new THREE.Vector3(outerRadius + 0.33, -0.26, 0),
    ]);
    const handleAccentGeo = new THREE.TubeGeometry(handleAccentCurve, 36, 0.018, 12, false);
    geometries.push(handleAccentGeo);
    const handleAccentMesh = new THREE.Mesh(handleAccentGeo, whitePorcelainMat);
    handleAccentMesh.renderOrder = 14;
    cupAssembly.add(handleAccentMesh);

    const leftChevronGeo = createCurvedChevronGeometry(outerRadius + 0.02, 'left', 0.21);
    const rightChevronGeo = createCurvedChevronGeometry(outerRadius + 0.02, 'right', 0.21);
    geometries.push(leftChevronGeo, rightChevronGeo);

    const leftChevronMesh = new THREE.Mesh(leftChevronGeo, whitePorcelainMat);
    const rightChevronMesh = new THREE.Mesh(rightChevronGeo, whitePorcelainMat);
    leftChevronMesh.renderOrder = 14;
    rightChevronMesh.renderOrder = 14;
    cupAssembly.add(leftChevronMesh);
    cupAssembly.add(rightChevronMesh);

    const footRingGeo = new THREE.TorusGeometry(0.56, 0.016, 12, 64);
    footRingGeo.rotateX(Math.PI / 2);
    geometries.push(footRingGeo);
    const footRingMesh = new THREE.Mesh(footRingGeo, whitePorcelainMat);
    footRingMesh.position.y = bottomY + 0.032;
    footRingMesh.renderOrder = 14;
    cupAssembly.add(footRingMesh);

    // Solid glossy cup parts list so we can cross-fade cleanly to the hollow pure-white silhouette cup on the light grid!
    const solidCupMeshes: THREE.Mesh[] = [
      cupBodyMesh,
      rimTorusMesh,
      innerLinerMesh,
      coffeeMesh,
      liquidGlintMesh,
      cupGlintMesh,
      handleMesh,
      topCollar,
      botCollar,
      handleAccentMesh,
      leftChevronMesh,
      rightChevronMesh,
      footRingMesh,
    ];

    // High-resolution crisp wordmark textures rendered with Archivo 900 (matching the reference display font!)
    const drawHeroWordmarkCanvas = (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 248px "Archivo", "Helvetica Neue", Arial, sans-serif';
      // Fit cleanly edge-to-edge with tight modern grotesque spacing
      const measured = ctx.measureText('CODENCOFFEE').width;
      const scaleX = Math.min(1.06, (w * 0.91) / Math.max(1, measured));
      ctx.translate(w * 0.5, h * 0.51);
      ctx.scale(scaleX, 1.04);
      ctx.fillText('CODENCOFFEE', 0, 0);
      ctx.restore();
    };

    const drawWorksWordmarkCanvas = (canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Step 1: Render giant tilted upright Archivo 900 "WORKS" mask onto a scratch canvas
      const textCanvas = document.createElement('canvas');
      textCanvas.width = w;
      textCanvas.height = h;
      const tctx = textCanvas.getContext('2d');
      if (!tctx) return;

      tctx.save();
      tctx.translate(w * 0.5, h * 0.52);
      tctx.rotate((-8.8 * Math.PI) / 180);
      tctx.fillStyle = '#FFFFFF';
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      tctx.font = '900 455px "Archivo", "Helvetica Neue", Arial, sans-serif';
      const measured = tctx.measureText('WORKS').width;
      const scaleX = Math.min(1.08, (w * 0.88) / Math.max(1, measured));
      tctx.scale(scaleX, 1.09);
      tctx.fillText('WORKS', 0, 0);
      tctx.restore();

      // Step 1b: Apply subtle concave curved-wall perspective pinch (matching image_741c2136 / image_2ce4dfeb dome!)
      const curvedCanvas = document.createElement('canvas');
      curvedCanvas.width = w;
      curvedCanvas.height = h;
      const cctx = curvedCanvas.getContext('2d');
      if (cctx) {
        const slices = 64;
        const sliceW = w / slices;
        for (let i = 0; i < slices; i++) {
          const sx = i * sliceW;
          const nx = ((i + 0.5) / slices - 0.5) * 2.0; // -1..+1
          const vScale = 1.0 + nx * nx * 0.14; // slight flare toward outer curved wall edges
          const dh = h * vScale;
          const dy = (h - dh) * 0.5;
          cctx.drawImage(textCanvas, sx, 0, sliceW + 1, h, sx, dy, sliceW + 1, dh);
        }
      }

      // Step 2: Apply crisp stadium LED dot-matrix halftone pattern inside the letters (exact image_741c2136 feel!)
      const dotCanvas = document.createElement('canvas');
      dotCanvas.width = 9;
      dotCanvas.height = 9;
      const dctx = dotCanvas.getContext('2d');
      if (!dctx) return;
      dctx.clearRect(0, 0, 9, 9);
      dctx.fillStyle = 'rgba(244, 246, 252, 0.98)';
      dctx.beginPath();
      dctx.arc(4.5, 4.5, 3.05, 0, Math.PI * 2);
      dctx.fill();

      const dotPattern = ctx.createPattern(dotCanvas, 'repeat');
      ctx.drawImage(cctx ? curvedCanvas : textCanvas, 0, 0);
      if (dotPattern) {
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = dotPattern;
        ctx.fillRect(0, 0, w, h);
      }

      // Step 3: Subtle stepped vertical curved-wall panel shadows so WORKS sits INSIDE the 3D grid wall
      ctx.globalCompositeOperation = 'source-atop';
      const bands: Array<[number, number, number]> = [
        [0.0, 0.14, 0.42],
        [0.14, 0.25, 0.10],
        [0.25, 0.36, 0.30],
        [0.36, 0.47, 0.0],
        [0.47, 0.59, 0.18],
        [0.59, 0.72, 0.04],
        [0.72, 0.83, 0.28],
        [0.83, 1.0, 0.38],
      ];
      for (let i = 0; i < bands.length; i++) {
        const [x0, x1, dark] = bands[i];
        if (dark <= 0.001) continue;
        ctx.fillStyle = `rgba(4, 6, 10, ${dark.toFixed(2)})`;
        ctx.fillRect(x0 * w, 0, (x1 - x0) * w, h);
      }

      // Step 4: Crisp thin structural vertical seams cutting gently through the LED wall text
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      for (let gx = 0.08; gx < 0.96; gx += 0.115) {
        ctx.fillRect(gx * w, 0, 3, h);
      }

      // Soft horizontal edge fade blending naturally into the curved dome
      ctx.globalCompositeOperation = 'destination-in';
      const edgeGrad = ctx.createLinearGradient(0, 0, w, 0);
      edgeGrad.addColorStop(0.0, 'rgba(255,255,255,0.08)');
      edgeGrad.addColorStop(0.11, 'rgba(255,255,255,0.92)');
      edgeGrad.addColorStop(0.5, 'rgba(255,255,255,1.0)');
      edgeGrad.addColorStop(0.89, 'rgba(255,255,255,0.92)');
      edgeGrad.addColorStop(1.0, 'rgba(255,255,255,0.08)');
      ctx.fillStyle = edgeGrad;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';
    };

    const heroWordmarkCanvas = document.createElement('canvas');
    heroWordmarkCanvas.width = 2048;
    heroWordmarkCanvas.height = 512;
    drawHeroWordmarkCanvas(heroWordmarkCanvas);
    const heroWordmarkTex = new THREE.CanvasTexture(heroWordmarkCanvas);
    heroWordmarkTex.colorSpace = THREE.SRGBColorSpace;
    heroWordmarkTex.minFilter = THREE.LinearFilter;
    heroWordmarkTex.magFilter = THREE.LinearFilter;
    textures.push(heroWordmarkTex);

    const worksWordmarkCanvas = document.createElement('canvas');
    worksWordmarkCanvas.width = 2048;
    worksWordmarkCanvas.height = 1024;
    drawWorksWordmarkCanvas(worksWordmarkCanvas);
    const worksWordmarkTex = new THREE.CanvasTexture(worksWordmarkCanvas);
    worksWordmarkTex.colorSpace = THREE.SRGBColorSpace;
    worksWordmarkTex.minFilter = THREE.LinearFilter;
    worksWordmarkTex.magFilter = THREE.LinearFilter;
    textures.push(worksWordmarkTex);

    // Re-draw wordmarks immediately once Archivo 900 finishes loading (guarantees 100% exact font!)
    let isFontsCancelled = false;
    if (typeof document !== 'undefined' && document.fonts) {
      Promise.allSettled([
        document.fonts.load('900 248px "Archivo"'),
        document.fonts.load('900 455px "Archivo"'),
      ]).then(() => {
        if (isFontsCancelled) return;
        drawHeroWordmarkCanvas(heroWordmarkCanvas);
        drawWorksWordmarkCanvas(worksWordmarkCanvas);
        heroWordmarkTex.needsUpdate = true;
        worksWordmarkTex.needsUpdate = true;
      });
    }

    // Real Offscreen WebGLRenderTarget at half-res (frosted glass scatters anyway — 4x faster GPU bandwidth!)
    const _bufSize = new THREE.Vector2(width, height);
    renderer.getDrawingBufferSize(_bufSize);
    const rtInitW = Math.max(2, Math.floor(_bufSize.x));
    const rtInitH = Math.max(2, Math.floor(_bufSize.y));
    const backdropRT = new THREE.WebGLRenderTarget(
      Math.max(2, Math.floor(rtInitW * 0.5)),
      Math.max(2, Math.floor(rtInitH * 0.5)),
      {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: false,
        stencilBuffer: false,
      }
    );

    const backdropCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const fullQuadGeo = new THREE.PlaneGeometry(2, 2);
    geometries.push(fullQuadGeo);

    // Pass 1 Scene: Renders live mood-changing curved grid + exact aspect-locked CODENCOFFEE / WORKS wordmark into backdropRT
    const backdropScene = new THREE.Scene();
    const backdropMat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uResolution: { value: new THREE.Vector2(rtInitW, rtInitH) },
        uMoodPrimary: { value: new THREE.Color(0.3, 0.2, 0.91) },
        uMoodGlow: { value: new THREE.Color(0.26, 0.16, 0.75) },
        uMoodHighlight: { value: new THREE.Color(0.72, 0.66, 1.0) },
        uHeroTex: { value: heroWordmarkTex },
        uWorksTex: { value: worksWordmarkTex },
        uHeroAlpha: { value: 1.0 },
        uWorksAlpha: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec2 uResolution;
        uniform vec3 uMoodPrimary;
        uniform vec3 uMoodGlow;
        uniform vec3 uMoodHighlight;
        uniform sampler2D uHeroTex;
        uniform sampler2D uWorksTex;
        uniform float uHeroAlpha;
        uniform float uWorksAlpha;
        varying vec2 vUv;

        float hash12(vec2 p) {
          vec3 p3 = fract(vec3(p.xyx) * 0.1031);
          p3 += dot(p3, p3.yzx + 33.33);
          return fract((p3.x + p3.y) * p3.z);
        }

        vec4 sampleCentered(sampler2D tex, vec2 uv, float texAspect, float widthFrac, float yShift) {
          float scrAspect = uResolution.x / max(1.0, uResolution.y);
          float wNorm = widthFrac;
          float hNorm = (wNorm * scrAspect) / texAspect;
          // Prevent vertical clipping on ultra-wide viewports
          float maxH = 0.86;
          if (hNorm > maxH) {
            float k = maxH / hNorm;
            wNorm *= k;
            hNorm = maxH;
          }
          vec2 local = (uv - vec2(0.5, 0.5 + yShift)) / vec2(wNorm, hNorm) + 0.5;
          if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) {
            return vec4(0.0);
          }
          return texture2D(tex, local);
        }

        void main() {
          // Pure wordmark mask on black so RGB chromatic refraction triggers ONLY on overlapping letters
          // (zero background grid bleed-through that washed the cup into camouflage!)
          vec4 heroS = sampleCentered(uHeroTex, vUv, 4.0, 0.94, 0.0);
          vec4 worksS = sampleCentered(uWorksTex, vUv, 2.0, 1.02, 0.0);

          vec3 col = vec3(0.0);
          col = mix(col, heroS.rgb, heroS.a * uHeroAlpha);
          col = mix(col, worksS.rgb, worksS.a * uWorksAlpha);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    materials.push(backdropMat);
    const backdropMesh = new THREE.Mesh(fullQuadGeo, backdropMat);
    backdropScene.add(backdropMesh);

    // Pass 2a Scene: Transparent pixel-exact wordmark layer rendered directly behind the 3D glass cup
    // (lets the real animated HeroMatrixBackground shine right behind the dots with ZERO mismatch!)
    const wordmarkOverlayScene = new THREE.Scene();
    const wordmarkOverlayMat = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uResolution: backdropMat.uniforms.uResolution,
        uHeroTex: { value: heroWordmarkTex },
        uWorksTex: { value: worksWordmarkTex },
        uHeroAlpha: { value: 1.0 },
        uWorksAlpha: { value: 0.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec2 uResolution;
        uniform sampler2D uHeroTex;
        uniform sampler2D uWorksTex;
        uniform float uHeroAlpha;
        uniform float uWorksAlpha;
        varying vec2 vUv;

        vec4 sampleCentered(sampler2D tex, vec2 uv, float texAspect, float widthFrac, float yShift) {
          float scrAspect = uResolution.x / max(1.0, uResolution.y);
          float wNorm = widthFrac;
          float hNorm = (wNorm * scrAspect) / texAspect;
          float maxH = 0.86;
          if (hNorm > maxH) {
            float k = maxH / hNorm;
            wNorm *= k;
            hNorm = maxH;
          }
          vec2 local = (uv - vec2(0.5, 0.5 + yShift)) / vec2(wNorm, hNorm) + 0.5;
          if (local.x < 0.0 || local.x > 1.0 || local.y < 0.0 || local.y > 1.0) {
            return vec4(0.0);
          }
          return texture2D(tex, local);
        }

        void main() {
          vec4 heroS = sampleCentered(uHeroTex, vUv, 4.0, 0.94, 0.0);
          vec4 worksS = sampleCentered(uWorksTex, vUv, 2.0, 1.02, 0.0);
          float aH = heroS.a * uHeroAlpha;
          float aW = worksS.a * uWorksAlpha;
          float outA = clamp(aH + aW, 0.0, 1.0);
          if (outA < 0.004) discard;
          vec3 outCol = (heroS.rgb * aH + worksS.rgb * aW) / max(0.004, aH + aW);
          gl_FragColor = vec4(outCol, outA);
        }
      `,
    });
    materials.push(wordmarkOverlayMat);
    const wordmarkOverlayMesh = new THREE.Mesh(fullQuadGeo, wordmarkOverlayMat);
    wordmarkOverlayScene.add(wordmarkOverlayMesh);

    // Translucent Optical Crystal Prism Glass Shell (TRUE WebGL screen-space chromatic refraction!)
    // Shows ONLY the exact letter(s) directly behind the rotating 3D cup, warped & split into cyan/blue/violet/amber/white!
    const heroLiquidGlassGroup = new THREE.Group();
    heroLiquidGlassGroup.visible = true;
    cupAssembly.add(heroLiquidGlassGroup);

    const glassBackMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      uniforms: {
        uOpacity: { value: 1.0 },
        uAccentColor: { value: new THREE.Color(0.58, 0.46, 1.0) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vNormalV = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        uniform vec3 uAccentColor;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vec3 nRaw = -vNormalV;
          float nLen = length(nRaw);
          vec3 N = nLen > 0.0001 ? nRaw / nLen : vec3(0.0, 0.0, 1.0);
          float vLen = length(vViewPos);
          vec3 V = vLen > 0.0001 ? vViewPos / vLen : vec3(0.0, 0.0, 1.0);
          float rimBase = max(1.0 - clamp(dot(N, V), 0.0, 1.0), 0.0001);
          float rim = pow(rimBase, 2.8);
          float sharp = pow(rimBase, 5.2);
          vec3 col = mix(vec3(0.24, 0.88, 1.0), uAccentColor, 0.45) * (rim * 0.72 + sharp * 0.85);
          col += vec3(1.0, 0.68, 0.24) * sharp * 0.28;
          gl_FragColor = vec4(col, clamp((rim * 0.48 + sharp * 0.42) * uOpacity, 0.0, 1.0));
        }
      `,
    });
    materials.push(glassBackMat);

    // Optical Crystal Prism Refraction Overlay — layered cleanly ON TOP of the solid sculpted 3D cup!
    // Uses depthWrite: false + slight outward normal offset + polygonOffset so the solid cup underneath is
    // ALWAYS 100% visible, bold, and unmistakable while overlapping CODENCOFFEE / WORKS letters blaze across it
    // with sharp white cores, frosted crystal texture, and RGB chromatic rainbow dispersion!
    const heroLiquidGlassMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
      blending: THREE.NormalBlending,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uPrismBoost: { value: 0.0 },
        uLightPhase: { value: 0.0 },
        uResolution: { value: new THREE.Vector2(rtInitW, rtInitH) },
        uBackdropTex: { value: backdropRT.texture },
        uDeepColor: { value: new THREE.Color(0.07, 0.05, 0.16) },
        uMainColor: { value: new THREE.Color(0.49, 0.28, 0.88) },
        uAccentColor: { value: new THREE.Color(0.91, 0.49, 0.82) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;
        void main() {
          vLocalPos = position;
          float ripple = sin(position.y * 7.0 + uTime * 1.35) * 0.0018
                       + cos(position.x * 7.8 - uTime * 1.1) * 0.0018;
          float nLen = length(normal);
          vec3 safeNormal = nLen > 0.0001 ? normal / nLen : vec3(0.0, 1.0, 0.0);
          vec3 displaced = position + safeNormal * (0.011 + ripple);
          vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
          vViewPos = -mvPos.xyz;
          vec3 nV = normalMatrix * safeNormal;
          float nVLen = length(nV);
          vNormalV = nVLen > 0.0001 ? nV / nVLen : vec3(0.0, 0.0, 1.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uPrismBoost;
        uniform float uLightPhase;
        uniform vec2 uResolution;
        uniform sampler2D uBackdropTex;
        uniform vec3 uDeepColor;
        uniform vec3 uMainColor;
        uniform vec3 uAccentColor;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        varying vec3 vLocalPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.54 * noise2(p);
          p = p * 2.04 + vec2(1.7, 9.2);
          v += 0.34 * noise2(p);
          return v;
        }

        void main() {
          float nLen = length(vNormalV);
          vec3 N = nLen > 0.0001 ? vNormalV / nLen : vec3(0.0, 0.0, 1.0);
          float vLen = length(vViewPos);
          vec3 V = vLen > 0.0001 ? vViewPos / vLen : vec3(0.0, 0.0, 1.0);

          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float invNdotV = max(1.0 - ndotv, 0.0001);
          float fresnel = pow(invNdotV, 2.0);
          float sharpEdge = pow(invNdotV, 4.2);

          // Tactile frosted crystal smudges + diagonal fine scratches (matches image_a2e26620.png!)
          vec2 pA = vLocalPos.xy * 4.5 + vec2(uTime * 0.05, -uTime * 0.03);
          vec2 pB = vLocalPos.zy * 5.2 + vec2(-uTime * 0.04, uTime * 0.05);
          float n1 = fbm(pA);
          float n2 = fbm(pB + n1 * 1.15);
          float smudge = smoothstep(0.38, 0.84, n1 * 0.55 + n2 * 0.45);

          // Fine diagonal micro-scratches & crystalline facets (reusing n1/n2 for 5x faster GPU shader!)
          float diag1 = sin((vLocalPos.x * 36.0 + vLocalPos.y * 28.0) + n1 * 9.0);
          float diag2 = sin((vLocalPos.x * 48.0 - vLocalPos.y * 34.0) + n2 * 11.0);
          float scratch = smoothstep(0.92, 0.995, abs(diag1)) * n1
                        + smoothstep(0.94, 0.998, abs(diag2)) * n2 * 0.7;
          float fineGrain = hash21(floor(vLocalPos.xy * 135.0) + floor(vLocalPos.z * 70.0)) - 0.5;
          float frostNoise = mix(n1, n2, 0.5);

          // High-frequency frosted edge scatter anchored physically to the glass surface
          // (reproduces the shimmering crystal-frosted white letter edges in image_a2e26620.png!)
          vec2 screenUv = gl_FragCoord.xy / max(vec2(1.0), uResolution);
          vec2 frostJitter = vec2(
            hash21(floor(vLocalPos.xy * 95.0) + floor(vLocalPos.z * 62.0)),
            hash21(floor(vLocalPos.zy * 98.0) - floor(vLocalPos.x * 58.0) + 7.3)
          ) - 0.5;
          vec2 smudgeOff = (vec2(n1, n2) - 0.5) * (0.008 + uPrismBoost * 0.014);
          vec2 edgeScatter = frostJitter * (0.0075 + smudge * 0.010 + uPrismBoost * 0.007);

          float bend = mix(0.012, 0.072, fresnel) * (1.0 + uPrismBoost * 0.52);
          float spread = mix(0.004, 0.026, fresnel) + uPrismBoost * 0.016;

          vec2 uvR = clamp(screenUv - N.xy * (bend - spread) + smudgeOff + edgeScatter, 0.002, 0.998);
          vec2 uvG = clamp(screenUv - N.xy * bend + smudgeOff + edgeScatter * 0.85, 0.002, 0.998);
          vec2 uvB = clamp(screenUv - N.xy * (bend + spread) + smudgeOff + edgeScatter, 0.002, 0.998);

          // Crisp secondary tap keeps letter interiors pure solid white while edges sparkle with frost!
          vec2 uvCrisp = clamp(screenUv - N.xy * bend + smudgeOff * 0.45, 0.002, 0.998);
          vec3 crispSample = texture2D(uBackdropTex, uvCrisp).rgb;

          vec3 refrR = texture2D(uBackdropTex, uvR).rgb;
          vec3 refrG = texture2D(uBackdropTex, uvG).rgb;
          vec3 refrB = texture2D(uBackdropTex, uvB).rgb;
          vec3 refrSplit = vec3(refrR.r, refrG.g, refrB.b);

          // Blend crisp white letter core with rough frosted scatter at letter borders
          vec3 refrCol = mix(refrSplit, max(refrSplit, crispSample), 0.48);
          float letterLum = max(refrCol.r, max(refrCol.g, refrCol.b));
          float letterHit = smoothstep(0.07, 0.50, letterLum);

          // Detect thin edge fringe where RGB channels separate (gives razor-sharp cyan/amber/orange/blue bevel sliver!)
          float chromaSep = length(refrR - refrB);
          float letterEdgeMask = smoothstep(0.04, 0.34, chromaSep);

          // Razor-sharp prism rainbow palette (cyan / royal blue / violet / warm amber-orange)
          vec3 prismCyan = vec3(0.18, 0.94, 1.00);
          vec3 prismBlue = vec3(0.24, 0.46, 1.00);
          vec3 prismViolet = vec3(0.84, 0.34, 1.00);
          vec3 prismAmber = vec3(1.00, 0.62, 0.14);
          float pWave = sin(dot(N, vec3(4.5, 3.2, 2.5)) + n2 * 4.4 + uTime * 0.45);
          vec3 prismCol = mix(prismCyan, prismBlue, smoothstep(-0.85, -0.15, pWave));
          prismCol = mix(prismCol, prismViolet, smoothstep(-0.15, 0.42, pWave));
          prismCol = mix(prismCol, prismAmber, smoothstep(0.42, 0.95, pWave));

          // Studio softbox highlights on crystal glass
          vec3 L1 = normalize(vec3(-0.62, 0.85, 0.72));
          vec3 L2 = normalize(vec3(0.78, 0.25, 0.45));
          float spec1 = pow(max(dot(N, normalize(L1 + V)), 0.0001), 46.0);
          float spec2 = pow(max(dot(N, normalize(L2 + V)), 0.0001), 28.0);

          // Rich luminous mood-tinted frosted glass body (NEVER dull mud, NEVER pitch black!)
          vec3 darkGlassTint = uMainColor * (0.48 + 0.58 * smudge + 0.45 * fresnel)
                             + uAccentColor * (0.28 * sharpEdge + 0.22 * scratch)
                             + uDeepColor * 0.35;
          darkGlassTint += vec3(0.92, 0.95, 1.0) * (spec1 * 1.15 + spec2 * 0.42 + sharpEdge * 0.62 + scratch * 0.34);
          darkGlassTint += prismCol * sharpEdge * (0.68 + uPrismBoost * 0.62);
          darkGlassTint += vec3(frostNoise - 0.5) * 0.16 + vec3(fineGrain) * 0.08;

          // Light-background adaptation: keep the exact same translucent frosted crystal glass feel
          // while deepening smoked jewel-tone rim contrast so it stays crisp and colorful on the #e5e8ec grid
          // without ever washing out or reverting to opaque black ceramic!
          vec3 lightDeepTint = mix(uDeepColor * 0.72, vec3(0.11, 0.13, 0.22), 0.38);
          vec3 lightGlassTint = mix(lightDeepTint, uMainColor * 0.92, 0.34 + 0.38 * smudge + 0.26 * fresnel);
          lightGlassTint = mix(lightGlassTint, prismCol * 0.96, sharpEdge * 0.66 + fresnel * 0.18);
          lightGlassTint += uAccentColor * (scratch * 0.26 + sharpEdge * 0.22);
          lightGlassTint += vec3(0.98, 0.99, 1.0) * (spec1 * 0.62 + spec2 * 0.26 + scratch * 0.22);
          lightGlassTint += vec3(frostNoise - 0.5) * 0.14 + vec3(fineGrain) * 0.07;

          vec3 glassTint = mix(darkGlassTint, lightGlassTint, clamp(uLightPhase, 0.0, 1.0));

          // Blazing pure white overlapping letters with crisp frosted grain & razor-sharp rainbow bevel split!
          vec3 whiteCore = pow(max(refrCol, vec3(0.0001)), vec3(0.78)) * (1.38 + uPrismBoost * 0.24);
          vec3 rainbowEdge = prismCol * (0.58 + uPrismBoost * 0.55) * (letterEdgeMask + sharpEdge * 0.65);
          vec3 letterCol = whiteCore + rainbowEdge + vec3(fineGrain * 0.08);

          vec3 finalCol = mix(glassTint, letterCol, letterHit);

          // Crystal-clear translucency across BOTH dark and light sections:
          // - Clear window patches stay ~0.22-0.28 so background grids & copy show cleanly through the cup!
          // - Frosted smudges, micro-scratches & curved bevels climb to ~0.58-0.84 so the 3D coffee cup gleams!
          float baseAlpha = mix(0.22, 0.28, uLightPhase);
          float glassAlpha = clamp(
            baseAlpha + smudge * 0.20 + scratch * 0.24 + fresnel * 0.34 + sharpEdge * 0.38 + spec1 * 0.42,
            0.0,
            0.84
          );
          float outAlpha = mix(glassAlpha, 0.96, max(letterHit, letterEdgeMask * 0.65)) * clamp(uOpacity, 0.0, 1.0);

          finalCol = clamp(finalCol, vec3(0.0), vec3(1.42));
          gl_FragColor = vec4(finalCol, outAlpha);
        }
      `,
    });
    materials.push(heroLiquidGlassMat);

    // Subtle crisp edge halo behind the translucent glass cup for thick optical wall depth
    const glassBackBody = new THREE.Mesh(cupBodyGeo, glassBackMat);
    glassBackBody.renderOrder = 18;
    heroLiquidGlassGroup.add(glassBackBody);
    const glassBackHandle = new THREE.Mesh(handleGeo, glassBackMat);
    glassBackHandle.renderOrder = 18;
    heroLiquidGlassGroup.add(glassBackHandle);

    // Complete frosted crystal optical-glass coffee cup shell (bowl, handle, collars, thick lip rim & foot ring)
    const glassBodyMesh = new THREE.Mesh(cupBodyGeo, heroLiquidGlassMat);
    glassBodyMesh.renderOrder = 24;
    heroLiquidGlassGroup.add(glassBodyMesh);

    const glassHandleMesh = new THREE.Mesh(handleGeo, heroLiquidGlassMat);
    glassHandleMesh.renderOrder = 24;
    heroLiquidGlassGroup.add(glassHandleMesh);

    const glassRimMesh = new THREE.Mesh(rimTorusGeo, heroLiquidGlassMat);
    glassRimMesh.position.copy(rimTorusMesh.position);
    glassRimMesh.renderOrder = 24;
    heroLiquidGlassGroup.add(glassRimMesh);

    const glassTopCollar = new THREE.Mesh(collarGeo, heroLiquidGlassMat);
    glassTopCollar.position.copy(topCollar.position);
    glassTopCollar.renderOrder = 24;
    heroLiquidGlassGroup.add(glassTopCollar);

    const glassBotCollar = new THREE.Mesh(collarGeo, heroLiquidGlassMat);
    glassBotCollar.position.copy(botCollar.position);
    glassBotCollar.renderOrder = 24;
    heroLiquidGlassGroup.add(glassBotCollar);

    const glassFootMesh = new THREE.Mesh(footRingGeo, heroLiquidGlassMat);
    glassFootMesh.position.copy(footRingMesh.position);
    glassFootMesh.renderOrder = 24;
    heroLiquidGlassGroup.add(glassFootMesh);

    // Hollow Pure-White Outlined 3D Coffee Cup (depth-masked BackSide inverted hull so interior is 100% hollow & edges are razor-sharp #FFFFFF!)
    const hollowCupGroup = new THREE.Group();
    hollowCupGroup.visible = false;
    cupAssembly.add(hollowCupGroup);

    // Pure-white subtle translucent fill veil so the cup gently whitens against the #e5e8ec grid
    // while keeping its crisp #FFFFFF outline dominant and writing depth to mask back-faces cleanly.
    const depthMaskMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      colorWrite: true,
      depthWrite: true,
      side: THREE.FrontSide,
      toneMapped: false,
    });
    materials.push(depthMaskMat);

    const whiteOutlineHullMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.BackSide,
      uniforms: {
        uOpacity: { value: 0 },
        uThickness: { value: 0.042 },
      },
      vertexShader: `
        uniform float uThickness;
        void main() {
          float nLen = length(normal);
          vec3 safeNormal = nLen > 0.0001 ? normal / nLen : vec3(0.0, 1.0, 0.0);
          vec3 displaced = position + safeNormal * uThickness;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uOpacity;
        void main() {
          gl_FragColor = vec4(1.0, 1.0, 1.0, uOpacity);
        }
      `,
    });
    materials.push(whiteOutlineHullMat);

    const whiteStrokeMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
    });
    materials.push(whiteStrokeMat);

    // Subtle crisp pure-white inner contour tubes so the rim opening, base & handle read unmistakably like a hollow vector CAD drawing
    const addDepthMaskedPart = (
      geo: THREE.BufferGeometry,
      yOffset = 0,
      thicknessScale = 1
    ) => {
      const maskMesh = new THREE.Mesh(geo, depthMaskMat);
      maskMesh.position.y = yOffset;
      maskMesh.renderOrder = 2;
      hollowCupGroup.add(maskMesh);

      const hullMat =
        thicknessScale === 1
          ? whiteOutlineHullMat
          : (() => {
              const m = whiteOutlineHullMat.clone();
              m.uniforms.uThickness.value = 0.042 * thicknessScale;
              materials.push(m);
              return m;
            })();
      const hullMesh = new THREE.Mesh(geo, hullMat);
      hullMesh.position.y = yOffset;
      hullMesh.renderOrder = 3;
      hollowCupGroup.add(hullMesh);
      return hullMat;
    };

    const hullBodyMat = addDepthMaskedPart(cupBodyGeo, 0, 1.0);
    const hullHandleMat = addDepthMaskedPart(handleGeo, 0, 0.92);
    const hullLeftChevMat = addDepthMaskedPart(leftChevronGeo, 0, 0.72);
    const hullRightChevMat = addDepthMaskedPart(rightChevronGeo, 0, 0.72);

    // Crisp pure-white rim ellipse & inner rim opening + base ring
    const outerRimLineGeo = new THREE.TorusGeometry(outerRadius + 0.012, 0.022, 16, 96);
    outerRimLineGeo.rotateX(Math.PI / 2);
    const innerRimLineGeo = new THREE.TorusGeometry(innerRadius, 0.019, 16, 96);
    innerRimLineGeo.rotateX(Math.PI / 2);
    const hollowFootLineGeo = new THREE.TorusGeometry(0.56, 0.02, 14, 72);
    hollowFootLineGeo.rotateX(Math.PI / 2);
    geometries.push(outerRimLineGeo, innerRimLineGeo, hollowFootLineGeo);

    const outerRimLineMesh = new THREE.Mesh(outerRimLineGeo, whiteStrokeMat);
    outerRimLineMesh.position.y = rimY + 0.008;
    outerRimLineMesh.renderOrder = 4;

    const innerRimLineMesh = new THREE.Mesh(innerRimLineGeo, whiteStrokeMat);
    innerRimLineMesh.position.y = rimY - 0.01;
    innerRimLineMesh.renderOrder = 4;

    const hollowFootLineMesh = new THREE.Mesh(hollowFootLineGeo, whiteStrokeMat);
    hollowFootLineMesh.position.y = bottomY + 0.032;
    hollowFootLineMesh.renderOrder = 4;

    // Subtle crisp pure-white silhouette strokes for the front `< >` chevrons
    const chevStrokeLeft = new THREE.Mesh(leftChevronGeo, whiteStrokeMat);
    chevStrokeLeft.scale.setScalar(1.0);
    chevStrokeLeft.renderOrder = 4;
    const chevStrokeRight = new THREE.Mesh(rightChevronGeo, whiteStrokeMat);
    chevStrokeRight.renderOrder = 4;

    // Crisp pure-white handle center rim outline accent matching Alche's clean vector look
    const handleInnerOutline = new THREE.Mesh(handleAccentGeo, whiteStrokeMat);
    handleInnerOutline.renderOrder = 4;

    hollowCupGroup.add(
      outerRimLineMesh,
      innerRimLineMesh,
      hollowFootLineMesh,
      chevStrokeLeft,
      chevStrokeRight,
      handleInnerOutline
    );

    const hollowHullMats = [
      hullBodyMat,
      hullHandleMat,
      hullLeftChevMat,
      hullRightChevMat,
    ];

    // Iridescent Holographic Rainbow Surface Overlay conforming to the exact curved coffee cup body!
    const rainbowOuterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -3,
      side: THREE.FrontSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uReveal: { value: 0.25 },
        uWarmth: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vLocalPos;
        varying vec3 vNormalV;
        varying vec3 vViewPos;
        void main() {
          vLocalPos = position;
          float nLen = length(normal);
          vec3 safeNormal = nLen > 0.0001 ? normal / nLen : vec3(0.0, 1.0, 0.0);
          vec3 displaced = position + safeNormal * 0.022;
          vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
          vViewPos = -mvPos.xyz;
          vec3 nV = normalMatrix * safeNormal;
          float nVLen = length(nV);
          vNormalV = nVLen > 0.0001 ? nV / nVLen : vec3(0.0, 0.0, 1.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uReveal;
        uniform float uWarmth;
        varying vec3 vLocalPos;
        varying vec3 vNormalV;
        varying vec3 vViewPos;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        vec3 prismSpectrum(float t) {
          vec3 cCyan = vec3(0.14, 0.92, 1.00);
          vec3 cBlue = vec3(0.24, 0.44, 1.00);
          vec3 cViolet = vec3(0.68, 0.28, 1.00);
          vec3 cPink = vec3(0.98, 0.30, 0.72);
          vec3 cAmber = vec3(1.00, 0.72, 0.24);
          vec3 col = mix(cCyan, cBlue, smoothstep(0.0, 0.26, t));
          col = mix(col, cViolet, smoothstep(0.24, 0.50, t));
          col = mix(col, cPink, smoothstep(0.48, 0.76, t));
          col = mix(col, cAmber, smoothstep(0.74, 1.0, t));
          return col;
        }

        void main() {
          // Smooth sweep from left curve of the glass cup across the full cup as user zooms in
          float sweepCoord = clamp((vLocalPos.x + 1.05) / 2.1, 0.0, 1.0);
          float edgeMask = 1.0 - smoothstep(uReveal - 0.24, uReveal + 0.08, sweepCoord);
          if (edgeMask <= 0.002) discard;

          float nLen = length(vNormalV);
          vec3 N = nLen > 0.0001 ? vNormalV / nLen : vec3(0.0, 0.0, 1.0);
          float vLen = length(vViewPos);
          vec3 V = vLen > 0.0001 ? vViewPos / vLen : vec3(0.0, 0.0, 1.0);
          float ndotv = clamp(dot(N, V), 0.0, 1.0);
          float fresnel = pow(max(1.0 - ndotv, 0.0001), 1.8);

          float flow = fract(
            vLocalPos.y * 0.42 +
            vLocalPos.x * 0.38 +
            sin(vLocalPos.y * 3.4 - uTime * 0.75) * 0.16 +
            uTime * 0.14
          );
          float bandWave = 0.5 + 0.5 * sin(vLocalPos.x * 5.0 - vLocalPos.y * 4.2 + uTime * 0.9);
          vec3 col = mix(prismSpectrum(flow), prismSpectrum(fract(flow + 0.34)), bandWave * 0.48);

          // Blend slightly warmer rose/gold highlights right before full-screen rainbow immersion
          col = mix(col, mix(col, vec3(1.0, 0.80, 0.62), 0.28), uWarmth * 0.55);

          float grain = hash21(floor(gl_FragCoord.xy * 0.9) + fract(uTime * 0.35));
          col += (grain - 0.5) * 0.06;
          col += vec3(1.0) * fresnel * 0.24;

          float alpha = edgeMask * (0.48 + fresnel * 0.44) * uOpacity;
          gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.94));
        }
      `,
    });
    materials.push(rainbowOuterMat);

    const rainbowOuterMesh = new THREE.Mesh(cupBodyGeo, rainbowOuterMat);
    rainbowOuterMesh.renderOrder = 26;
    rainbowOuterMesh.visible = false;
    cupAssembly.add(rainbowOuterMesh);

    // Pure Full-Screen Borderless Iridescent Rainbow Prism Zoom (NO cards, NO text, NO borders!)
    // Seamlessly expands out of the glowing rainbow surface of the coffee cup as the camera zooms in,
    // then opens softly straight into the dark curved grid world for Public GitHub Repos.
    const zoomPortalGroup = new THREE.Group();
    zoomPortalGroup.visible = false;
    scene.add(zoomPortalGroup);

    const portalPlaneGeo = new THREE.PlaneGeometry(2, 2, 1, 1);
    geometries.push(portalPlaneGeo);

    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uZoomProgress: { value: 0 },
        uOpenIris: { value: 0 },
        uAspect: { value: 1.6 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uZoomProgress;
        uniform float uOpenIris;
        uniform float uAspect;
        varying vec2 vUv;

        float hash21(vec2 p) {
          p = fract(p * vec2(127.1, 311.7));
          p += dot(p, p + 34.23);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
            mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        vec3 rainbow(float t) {
          vec3 c0 = vec3(0.06, 0.88, 1.00); // cyan
          vec3 c1 = vec3(0.20, 0.42, 1.00); // electric blue
          vec3 c2 = vec3(0.64, 0.24, 1.00); // violet
          vec3 c3 = vec3(0.98, 0.26, 0.72); // magenta-rose
          vec3 c4 = vec3(1.00, 0.68, 0.20); // warm amber-gold
          vec3 col = mix(c0, c1, smoothstep(0.0, 0.25, t));
          col = mix(col, c2, smoothstep(0.22, 0.50, t));
          col = mix(col, c3, smoothstep(0.48, 0.76, t));
          col = mix(col, c4, smoothstep(0.74, 1.0, t));
          return col;
        }

        void main() {
          vec2 centered = vUv - 0.5;
          centered.x *= max(0.6, uAspect);
          float r = length(centered);
          float angle = atan(centered.y, centered.x);

          // Smooth radial zoom expansion straight from the glowing rainbow coffee cup
          float tunnelDist = 1.0 / (r + 0.14);
          float zoomDrift = uZoomProgress * 1.9 + uTime * 0.42;
          float n1 = noise2(vec2(angle * 2.2 + 4.0, tunnelDist * 0.65 - zoomDrift));
          float n2 = noise2(vec2(centered.x * 3.8 + uTime * 0.22, centered.y * 3.8 - zoomDrift * 0.55));

          // Silky prismatic bands radiating outward with crystal refraction shimmer
          float waveA = sin(r * 7.5 - zoomDrift * 3.2 + angle * 2.0 + n1 * 2.8) * 0.5 + 0.5;
          float waveB = cos(centered.x * 4.2 + centered.y * 3.6 - uTime * 0.7 + n2 * 2.4) * 0.5 + 0.5;
          float specT = fract(waveA * 0.62 + waveB * 0.38 + r * 0.48 - uZoomProgress * 0.45);
          vec3 prismCol = rainbow(specT);

          // Subtle luminous radial optical streaks (zero text, zero grid, zero borders!)
          float streak = pow(max(0.5 + 0.5 * sin(angle * 10.0 + n1 * 5.2 - zoomDrift * 1.6), 0.0001), 4.0);
          prismCol += rainbow(fract(specT + 0.28)) * streak * 0.38;

          // Bright frosted prism heart right as the camera plunges through the cup's rainbow light
          float coreGlow = exp(-r * (2.6 - uZoomProgress * 0.85)) * (1.0 - uOpenIris * 0.85);
          prismCol += vec3(0.92, 0.96, 1.0) * coreGlow * 0.58;

          // Subtle tactile optical frost grain matching the cup surface
          float grain = hash21(floor(gl_FragCoord.xy * 0.85) + fract(uTime * 0.5));
          prismCol += (grain - 0.5) * 0.05;

          // Soft dark depth tint as the rainbow smoothly hands over to the dark curved grid repos world
          vec3 darkWorld = vec3(0.02, 0.025, 0.045);
          vec3 col = mix(prismCol, darkWorld, smoothstep(0.35, 1.0, uOpenIris) * 0.82);

          // Soft radial iris reveal straight out of the center into the dark repos showcase
          float irisRadius = uOpenIris * 1.65;
          float irisMask = mix(1.0, smoothstep(irisRadius - 0.38, irisRadius + 0.14, r), smoothstep(0.0, 0.95, uOpenIris));
          float alpha = clamp(uOpacity * irisMask, 0.0, 1.0);

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    materials.push(portalMat);

    const portalMesh = new THREE.Mesh(portalPlaneGeo, portalMat);
    portalMesh.frustumCulled = false;
    portalMesh.renderOrder = 32;
    zoomPortalGroup.add(portalMesh);

    // 3D Concave Curved Dark Grid World Wall behind the GitHub Repo Showcase (genuine curved perspective!)
    const curvedGridTex = createCurvedGridTexture(maxAniso);
    textures.push(curvedGridTex);
    const curvedGridGeo = new THREE.CylinderGeometry(13.5, 13.5, 11.5, 56, 1, true, Math.PI * 0.56, Math.PI * 0.88);
    curvedGridGeo.scale(-1, 1, 1);
    geometries.push(curvedGridGeo);
    const curvedGridMat = new THREE.MeshBasicMaterial({
      map: curvedGridTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    materials.push(curvedGridMat);
    const curvedGridMesh = new THREE.Mesh(curvedGridGeo, curvedGridMat);
    curvedGridMesh.position.set(0, 0, 2.2);
    curvedGridMesh.renderOrder = 35;
    curvedGridMesh.visible = false;
    scene.add(curvedGridMesh);

    // Hot Rising Steam System
    const steamGroup = new THREE.Group();
    scene.add(steamGroup);

    const steamPlaneGeo = new THREE.PlaneGeometry(1, 1);
    geometries.push(steamPlaneGeo);

    const STEAM_COUNT = 38;
    const steamParticles: SteamParticle[] = [];

    const resetParticle = (p: SteamParticle, randomInitialAge: boolean) => {
      const a = Math.random() * Math.PI * 2;
      const dist = Math.random() * 0.68;
      p.originX = Math.cos(a) * dist;
      p.originZ = Math.sin(a) * dist * 0.72;
      p.maxAge = 4.2 + Math.random() * 2.4;
      p.age = randomInitialAge ? Math.random() * p.maxAge : 0;
      p.riseSpeed = 0.56 + Math.random() * 0.28;
      p.swayFreq = 0.85 + Math.random() * 0.95;
      p.swayAmp = 0.18 + Math.random() * 0.24;
      p.swayPhase = Math.random() * Math.PI * 2;
      p.baseScale = 0.54 + Math.random() * 0.36;
      p.growScale = 1.25 + Math.random() * 0.95;
      p.peakOpacity = 0.18 + Math.random() * 0.13;
      p.rotZ = Math.random() * Math.PI * 2;
      p.rotSpeed = (Math.random() - 0.5) * 0.4;
    };

    for (let i = 0; i < STEAM_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: steamWispTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      materials.push(mat);

      const mesh = new THREE.Mesh(steamPlaneGeo, mat);
      mesh.renderOrder = 10;
      steamGroup.add(mesh);

      const p: SteamParticle = {
        mesh,
        mat,
        age: 0,
        maxAge: 3,
        originX: 0,
        originZ: 0,
        riseSpeed: 0.5,
        swayFreq: 1.4,
        swayAmp: 0.2,
        swayPhase: 0,
        baseScale: 0.6,
        growScale: 1.2,
        peakOpacity: 0.3,
        rotZ: 0,
        rotSpeed: 0.1,
      };
      resetParticle(p, true);
      steamParticles.push(p);
    }

    // Curved 3D Cylindrical Project Card Carousel (exact alche.studio curved panoramic drum geometry around the cup)
    const carouselGroup = new THREE.Group();
    scene.add(carouselGroup);

    const CAROUSEL_RADIUS = 4.55;
    const CARD_THETA_LEN = 0.54; // ~31° wide curved arc
    const CARD_HEIGHT = 1.44;
    const ANGLE_STEP = 0.67; // ~38.4° spacing so upcoming right card & exiting left card peek simultaneously!
    const VERTICAL_SLOPE = -0.62; // Right upcoming card sits slightly lower, left exiting card rises slightly higher

    const cardMeshes: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      borderMat: THREE.LineBasicMaterial;
    }[] = [];

    const sharedCardGeo = new THREE.CylinderGeometry(
      CAROUSEL_RADIUS,
      CAROUSEL_RADIUS,
      CARD_HEIGHT,
      56,
      4,
      true,
      -CARD_THETA_LEN / 2,
      CARD_THETA_LEN
    );
    geometries.push(sharedCardGeo);

    // Subtle crisp top & bottom curved rim lines matching the cylinder curve
    const topArcPts: THREE.Vector3[] = [];
    const botArcPts: THREE.Vector3[] = [];
    const arcSegs = 40;
    for (let s = 0; s <= arcSegs; s++) {
      const a = -CARD_THETA_LEN / 2 + (s / arcSegs) * CARD_THETA_LEN;
      const px = Math.sin(a) * (CAROUSEL_RADIUS + 0.008);
      const pz = Math.cos(a) * (CAROUSEL_RADIUS + 0.008);
      topArcPts.push(new THREE.Vector3(px, CARD_HEIGHT * 0.5, pz));
      botArcPts.push(new THREE.Vector3(px, -CARD_HEIGHT * 0.5, pz));
    }
    const topArcGeo = new THREE.BufferGeometry().setFromPoints(topArcPts);
    const botArcGeo = new THREE.BufferGeometry().setFromPoints(botArcPts);
    geometries.push(topArcGeo, botArcGeo);

    projects.forEach((proj, idx) => {
      const cardTex = createProjectCardTexture(proj, idx, maxAniso);
      textures.push(cardTex);

      const mat = new THREE.MeshBasicMaterial({
        map: cardTex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      materials.push(mat);

      const borderMat = new THREE.LineBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
      });
      materials.push(borderMat);

      const mesh = new THREE.Mesh(sharedCardGeo, mat);
      mesh.renderOrder = 20 + idx;
      mesh.visible = false;

      const topLine = new THREE.Line(topArcGeo, borderMat);
      const botLine = new THREE.Line(botArcGeo, borderMat);
      mesh.add(topLine);
      mesh.add(botLine);

      carouselGroup.add(mesh);
      cardMeshes.push({ mesh, mat, borderMat });
    });

    // Subtle enlarged blurred echo plane behind the curved grid matching Alche's atmospheric depth behind right-side text!
    const bgEchoGeo = new THREE.PlaneGeometry(18, 12);
    geometries.push(bgEchoGeo);
    const bgEchoMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    materials.push(bgEchoMat);
    const bgEchoMesh = new THREE.Mesh(bgEchoGeo, bgEchoMat);
    bgEchoMesh.position.set(1.2, 0.2, -5.2);
    bgEchoMesh.renderOrder = 30;
    bgEchoMesh.visible = false;
    scene.add(bgEchoMesh);

    // Dark Curved-Grid Public GitHub Repos Showcase (ALL public repos — EXACT Alche trapezoid perspective!)
    const repoShowcaseGroup = new THREE.Group();
    scene.add(repoShowcaseGroup);

    const repoCardGeo = new THREE.PlaneGeometry(5.08, 3.48, 24, 6);
    geometries.push(repoCardGeo);

    const repoCards: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      tex: THREE.CanvasTexture;
    }[] = [];

    repos.forEach((repo, idx) => {
      const tex = createGitHubRepoTexture(repo, idx, maxAniso);
      textures.push(tex);
      const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      materials.push(mat);

      const mesh = new THREE.Mesh(repoCardGeo, mat);
      mesh.renderOrder = 60 + idx;
      mesh.visible = false;
      repoShowcaseGroup.add(mesh);
      repoCards.push({ mesh, mat, tex });
    });

    const BASE_ROT_X = 0.32;
    const BASE_ROT_Y = -0.06;
    cupPivot.rotation.set(BASE_ROT_X, BASE_ROT_Y, 0);
    cupPivot.updateMatrixWorld(true);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      _pointerTarget.x = THREE.MathUtils.clamp((e.clientX / vw) * 2 - 1, -1, 1);
      _pointerTarget.y = THREE.MathUtils.clamp((e.clientY / vh) * 2 - 1, -1, 1);
    };

    const handlePointerLeave = () => {
      _pointerTarget.x = 0;
      _pointerTarget.y = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 0) {
        const vw = Math.max(1, window.innerWidth);
        const vh = Math.max(1, window.innerHeight);
        _pointerTarget.x = THREE.MathUtils.clamp(
          (e.touches[0].clientX / vw) * 2 - 1,
          -1,
          1
        );
        _pointerTarget.y = THREE.MathUtils.clamp(
          (e.touches[0].clientY / vh) * 2 - 1,
          -1,
          1
        );
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', handlePointerLeave);
    window.addEventListener('touchmove', handleTouchMove, { passive: true });

    let baseCamZ = 6.85;
    const handleResize = () => {
      if (!container) return;
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      const aspect = w / h;
      camera.aspect = aspect;
      baseCamZ = aspect < 0.85 ? 6.85 * (0.85 / Math.max(0.45, aspect)) : 6.85;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.getDrawingBufferSize(_bufSize);
      const rtW = Math.max(2, Math.floor(_bufSize.x));
      const rtH = Math.max(2, Math.floor(_bufSize.y));
      backdropRT.setSize(
        Math.max(2, Math.floor(rtW * 0.5)),
        Math.max(2, Math.floor(rtH * 0.5))
      );
      backdropMat.uniforms.uResolution.value.set(rtW, rtH);
      wordmarkOverlayMat.uniforms.uResolution.value.set(rtW, rtH);
      heroLiquidGlassMat.uniforms.uResolution.value.set(rtW, rtH);
    };
    handleResize();
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(handleResize)
        : null;
    if (resizeObserver) {
      resizeObserver.observe(container);
    }
    window.addEventListener('resize', handleResize);

    let isDisposed = false;
    let frameId = 0;
    let lastTime = performance.now();
    let elapsedTotal = 0;

    let currentRotX = BASE_ROT_X;
    let currentRotY = BASE_ROT_Y;
    let currentRotZ = 0;
    let currentScrollP = 0;
    let currentGlintAngleY = -0.32;
    let currentLiquidGlintRot = 0.0;
    let autoSpinAngle = 0.0;
    let backdropNeedsClear = true;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (isDisposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (isDisposed) return;

      const now = performance.now();
      const delta = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;

      // Skip GPU work completely while browser tab is hidden
      if (document.hidden) {
        if (isSoftwareGl) afterDraw(tick);
        else frameId = requestAnimationFrame(tick);
        return;
      }

      elapsedTotal += delta;

      // Smooth responsive scroll damping (eliminates notched wheel jumps without lag!)
      const rawScrollP = scrollProgressRef
        ? THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1)
        : 0;
      const targetStoryP = mapRawScrollToStory(rawScrollP, repoCards.length);
      currentScrollP = THREE.MathUtils.damp(currentScrollP, targetStoryP, 14.0, delta);

      const p = currentScrollP;
      const cardCount = cardMeshes.length;
      const repoCount = repoCards.length;

      // Story Beats (with dedicated WORKS intro beat + generous breathing gap before Repo Cards!):
      // 0.00 -> 0.035: Resting liquid-glass hero cup + CODENCOFFEE + rising hot steam
      // 0.035 -> 0.145: WORKS halftone intro beat (cup automatically rotates IN PLACE with rainbow prism sheen!)
      // 0.125 -> 0.255: Curved 3D Featured Projects Carousel around the cup
      // 0.25 -> 0.30 : White grid curtain rises up from bottom; cup switches to crisp hollow pure-white silhouette!
      // 0.30 -> 0.39 : ABOUT ME (light slate grid + hollow white-outlined cup + left-side English block)
      // 0.39 -> 0.49 : GITHUB OVERVIEW (light grid + hollow white cup + rainbow left edge + giant outline + right stats)
      // 0.49 -> 0.59 : CHROMATIC WARP ZOOM PORTAL (screenshot 2 — slanted white borders + noisy warped portal!)
      // 0.59 -> 0.66 : EXPLICIT BREATHING GAP inside the open dark curved grid before any repo card appears!
      // 0.66 -> 0.96 : ALL Public GitHub Repos dramatic perspective showcase (screenshot 3!)
      // 0.96 -> 1.00 : Smooth exit straight into global footer!

      const worksIntroIn = THREE.MathUtils.smoothstep(p, 0.032, 0.068);
      const worksIntroOut = THREE.MathUtils.smoothstep(p, 0.118, 0.152);
      const worksIntroActive = worksIntroIn * (1 - worksIntroOut);

      const carouselEnter = THREE.MathUtils.smoothstep(p, 0.115, 0.155);
      const carouselExit = THREE.MathUtils.smoothstep(p, 0.270, 0.282);
      const carouselVisible = carouselEnter * (1 - carouselExit);

      // Post-last-card beat: zoom out smoothly after last card fades completely, then zoom in a little bit
      const worksZoomOut = THREE.MathUtils.smoothstep(p, 0.276, 0.308);
      const worksZoomIn = THREE.MathUtils.smoothstep(p, 0.308, 0.342);

      const lightPhaseIn = THREE.MathUtils.smoothstep(p, 0.335, 0.372);
      const lightPhaseOut = THREE.MathUtils.smoothstep(p, 0.57, 0.62);
      const lightVisibility = lightPhaseIn * (1 - lightPhaseOut);

      const rainbowIn = THREE.MathUtils.smoothstep(p, 0.465, 0.505);
      const rainbowWarm = THREE.MathUtils.smoothstep(p, 0.495, 0.545);
      const rainbowZoom = THREE.MathUtils.smoothstep(p, 0.48, 0.56);
      const rainbowVisibility = rainbowIn * (1 - THREE.MathUtils.smoothstep(p, 0.545, 0.59));

      // Borderless Full-Screen Iridescent Rainbow Prism Zoom (no cards, no text, no bars!)
      const portalIn = THREE.MathUtils.smoothstep(p, 0.505, 0.555);
      const portalOut = THREE.MathUtils.smoothstep(p, 0.575, 0.635);
      const portalAlpha = portalIn * (1 - portalOut);

      // Curved Dark Grid becomes visible right as the rainbow prism zoom opens up (0.58 -> 0.64),
      // leaving a generous calm breathing pause BEFORE the first repo card starts peeking at 0.66!
      const darkWorldIn = THREE.MathUtils.smoothstep(p, 0.58, 0.64);
      const reposExit = THREE.MathUtils.smoothstep(p, 0.96, 0.998);
      const darkWorldAlpha = darkWorldIn * (1 - reposExit);

      const reposEnter = THREE.MathUtils.smoothstep(p, 0.64, 0.68);
      const reposVisible = reposEnter * (1 - reposExit);

      const cursorBlend = 1 - THREE.MathUtils.smoothstep(p, 0.0, 0.06);

      // Keep the Home-top translucent frosted crystal glass cup across HOME, WORKS & Featured Projects,
      // then cross-fade cleanly to the pure-white outlined cup on the white ABOUT / GITHUB pages
      // (NEVER flashing opaque black ceramic!).
      const showSolid = lightPhaseIn < 0.98 && darkWorldIn < 0.02;
      solidCupMeshes.forEach((m) => {
        m.visible = showSolid;
      });
      const showHollow = lightVisibility > 0.008 && darkWorldIn < 0.02 && portalOut < 0.95;
      hollowCupGroup.visible = showHollow;
      const hollowAlpha = lightVisibility * (1 - portalIn * 0.65);
      depthMaskMat.opacity = hollowAlpha * 0.24;
      hollowHullMats.forEach((m) => {
        m.uniforms.uOpacity.value = hollowAlpha;
      });
      whiteStrokeMat.opacity = hollowAlpha * 0.98;

      // Iridescent rainbow colours ONLY appear as the camera zooms into the white-outlined cup!
      rainbowOuterMesh.visible = darkWorldIn < 0.02 && rainbowVisibility > 0.01;
      rainbowOuterMat.uniforms.uTime.value = elapsedTotal;
      rainbowOuterMat.uniforms.uOpacity.value = rainbowVisibility * 0.95;
      rainbowOuterMat.uniforms.uReveal.value = THREE.MathUtils.lerp(0.18, 1.08, rainbowWarm);
      rainbowOuterMat.uniforms.uWarmth.value = rainbowWarm;

      // Animate Concave 3D Curved Dark Grid World Wall (renders crisply at subtle glass opacity behind/around cards)
      curvedGridMesh.visible = darkWorldAlpha > 0.01;
      curvedGridMat.opacity = darkWorldAlpha * 0.56;
      curvedGridMesh.renderOrder = 35;

      // Cup rotation & centering across Hero -> WORKS Auto-Spin -> Carousel -> Light About/GitHub -> Rainbow Left Zoom
      const idleX = Math.sin(elapsedTotal * 0.9) * 0.02 * cursorBlend;
      const idleY = Math.cos(elapsedTotal * 0.65) * 0.035 * cursorBlend;

      // Pure IN-PLACE automatic rotation around the cup's own center axis (NO revolution/orbiting!)
      if (worksIntroActive > 0.01) {
        autoSpinAngle += delta * 1.15 * worksIntroActive;
      }

      const baseSpin = THREE.MathUtils.smoothstep(p, 0.0, 0.28) * Math.PI * 1.15;
      const lightSpin = THREE.MathUtils.lerp(baseSpin, Math.PI * 2.0 + 0.14, lightPhaseIn);
      const finalSpin = lightSpin + rainbowZoom * 0.34;
      const worksTiltX = Math.sin(autoSpinAngle * 0.65) * 0.14 * worksIntroActive;
      const worksTiltZ = Math.cos(autoSpinAngle * 0.48) * 0.16 * worksIntroActive;

      const targetRotX = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(BASE_ROT_X, 0.16, worksIntroIn) +
          THREE.MathUtils.lerp(0, -0.10, carouselEnter) +
          THREE.MathUtils.lerp(0, 0.10, lightPhaseIn) +
          _pointerTarget.y * 0.32 * cursorBlend +
          idleX +
          worksTiltX,
        -0.12,
        0.72
      );
      const targetRotY =
        BASE_ROT_Y +
        finalSpin +
        autoSpinAngle * (1 - lightPhaseIn) +
        _pointerTarget.x * 0.56 * cursorBlend +
        idleY;
      const targetRotZ = -_pointerTarget.x * 0.055 * cursorBlend + worksTiltZ;

      currentRotX = THREE.MathUtils.damp(currentRotX, targetRotX, 8.0, delta);
      currentRotY = THREE.MathUtils.damp(currentRotY, targetRotY, 8.0, delta);
      currentRotZ = THREE.MathUtils.damp(currentRotZ, targetRotZ, 8.0, delta);

      cupPivot.rotation.set(currentRotX, currentRotY, currentRotZ);
      cupPivot.updateMatrixWorld(false);

      _cupMouthWorld.copy(_steamOriginLocal).applyMatrix4(cupPivot.matrixWorld);
      _cupOuterWorld.copy(_cupOuterCenterLocal).applyMatrix4(cupPivot.matrixWorld);

      // Camera choreography across all story beats
      const aspect = camera.aspect || 1.6;
      const carouselCamZ =
        aspect < 1.15 ? 8.4 * (1.15 / Math.max(0.55, aspect)) : 8.4;
      const repoCamZ =
        aspect < 1.0 ? 9.6 * (1.0 / Math.max(0.55, aspect)) : 7.4;

      let camX = 0;
      let camY = THREE.MathUtils.lerp(2.25, 0.22, worksIntroIn);
      camY = THREE.MathUtils.lerp(camY, 0.08, carouselEnter);
      let camZ = THREE.MathUtils.lerp(baseCamZ, 6.45, worksIntroIn);
      camZ = THREE.MathUtils.lerp(camZ, carouselCamZ, carouselEnter);
      // After last WORKS card fades completely: zoom OUT auto, then zoom IN a little bit before white page
      const zoomedOutCamZ = carouselCamZ * 1.48;
      const zoomedInCamZ = aspect < 1.0 ? 8.8 : 7.0;
      camZ = THREE.MathUtils.lerp(camZ, zoomedOutCamZ, worksZoomOut);
      camZ = THREE.MathUtils.lerp(camZ, zoomedInCamZ, worksZoomIn);
      camY = THREE.MathUtils.lerp(camY, 0.22, worksZoomOut * (1 - worksZoomIn));
      let lookX = 0;
      let lookY = THREE.MathUtils.lerp(0.32, 0.04, worksIntroIn);
      lookY = THREE.MathUtils.lerp(lookY, 0.02, carouselEnter);

      if (lightPhaseIn > 0 && darkWorldIn < 0.01) {
        camZ = THREE.MathUtils.lerp(camZ, zoomedInCamZ, lightPhaseIn);
        camY = THREE.MathUtils.lerp(camY, 0.18, lightPhaseIn);
        lookY = THREE.MathUtils.lerp(lookY, 0.04, lightPhaseIn);

        camX = THREE.MathUtils.lerp(0, -1.0, rainbowZoom);
        camY = THREE.MathUtils.lerp(camY, 0.06, rainbowZoom);
        camZ = THREE.MathUtils.lerp(camZ, 2.75, rainbowZoom);
        lookX = THREE.MathUtils.lerp(0, -0.65, rainbowZoom);
      } else if (darkWorldIn >= 0.01) {
        camX = 0;
        camY = 0.0;
        camZ = THREE.MathUtils.lerp(7.8, repoCamZ, reposEnter);
        lookX = 0;
        lookY = 0.0;
      }

      camera.position.set(camX, camY, camZ);
      _lookTarget.set(lookX, lookY, 0);
      camera.lookAt(_lookTarget);

      // Borderless full-screen iridescent rainbow prism zoom straight off the coffee cup
      // (vertex shader fills clip space directly — zero frame, zero tilt, zero clipping!)
      zoomPortalGroup.visible = portalAlpha > 0.005;
      portalMat.uniforms.uTime.value = elapsedTotal;
      portalMat.uniforms.uOpacity.value = portalAlpha;
      portalMat.uniforms.uZoomProgress.value = THREE.MathUtils.clamp(portalIn * 0.6 + portalOut * 0.4, 0, 1);
      portalMat.uniforms.uOpenIris.value = portalOut;
      portalMat.uniforms.uAspect.value = aspect;

      // Keep the Home-top translucent frosted crystal glass cup across HOME, WORKS & Featured Projects,
      // then smoothly dissolve it out as the white page rises so the pure-white outlined cup takes over cleanly!
      const heroStyle = 1 - THREE.MathUtils.smoothstep(p, 0.335, 0.370);
      const backdropDim = carouselEnter * 0.28;
      const useGlass = heroStyle > 0.008;

      const heroWordmarkAlpha = 1 - THREE.MathUtils.smoothstep(p, 0.022, 0.052);
      const worksWordmarkAlpha = worksIntroActive;
      const wordmarkVisible = heroWordmarkAlpha > 0.004 || worksWordmarkAlpha > 0.004;

      const moodPhase = heroPalettePhaseRef ? heroPalettePhaseRef.current : (elapsedTotal / 2.6) % 4.0;
      const mood = sampleHeroMood(moodPhase);

      // Update offscreen refraction backdrop uniforms in exact lockstep with HeroMatrixBackground!
      backdropMat.uniforms.uTime.value = elapsedTotal;
      backdropMat.uniforms.uMoodPrimary.value.setRGB(
        mood.primary[0] / 255,
        mood.primary[1] / 255,
        mood.primary[2] / 255
      );
      backdropMat.uniforms.uMoodGlow.value.setRGB(
        mood.glow[0] / 255,
        mood.glow[1] / 255,
        mood.glow[2] / 255
      );
      backdropMat.uniforms.uMoodHighlight.value.setRGB(
        mood.highlight[0] / 255,
        mood.highlight[1] / 255,
        mood.highlight[2] / 255
      );
      backdropMat.uniforms.uHeroAlpha.value = heroWordmarkAlpha;
      backdropMat.uniforms.uWorksAlpha.value = worksWordmarkAlpha;
      wordmarkOverlayMat.uniforms.uHeroAlpha.value = heroWordmarkAlpha;
      wordmarkOverlayMat.uniforms.uWorksAlpha.value = worksWordmarkAlpha;

      // Blend cup rim/glass tint gently toward clean frosted silver-crystal while cards show (no green/color clash)
      const cardNeutral = THREE.MathUtils.clamp(carouselVisible, 0, 1);
      const nR = 0.72;
      const nG = 0.75;
      const nB = 0.80;
      _colCupHero.setRGB(
        THREE.MathUtils.lerp(mood.cupDeep[0] / 255, 0.08, cardNeutral),
        THREE.MathUtils.lerp(mood.cupDeep[1] / 255, 0.09, cardNeutral),
        THREE.MathUtils.lerp(mood.cupDeep[2] / 255, 0.11, cardNeutral)
      );
      _colCupEmissiveHero.setRGB(
        THREE.MathUtils.lerp(mood.cupMain[0] / 255, 0.36, cardNeutral),
        THREE.MathUtils.lerp(mood.cupMain[1] / 255, 0.38, cardNeutral),
        THREE.MathUtils.lerp(mood.cupMain[2] / 255, 0.42, cardNeutral)
      );
      _colKeyHero.setRGB(
        0.5 + THREE.MathUtils.lerp(mood.cupAccent[0] / 255, nR, cardNeutral) * 0.5,
        0.5 + THREE.MathUtils.lerp(mood.cupAccent[1] / 255, nG, cardNeutral) * 0.5,
        0.5 + THREE.MathUtils.lerp(mood.cupAccent[2] / 255, nB, cardNeutral) * 0.5
      );
      _colRimHero.setRGB(
        THREE.MathUtils.lerp(mood.cupAccent[0] / 255, nR, cardNeutral),
        THREE.MathUtils.lerp(mood.cupAccent[1] / 255, nG, cardNeutral),
        THREE.MathUtils.lerp(mood.cupAccent[2] / 255, nB, cardNeutral)
      );
      _colHemiHero.setRGB(
        0.35 + THREE.MathUtils.lerp(mood.cupMain[0] / 255, 0.45, cardNeutral) * 0.65,
        0.35 + THREE.MathUtils.lerp(mood.cupMain[1] / 255, 0.47, cardNeutral) * 0.65,
        0.35 + THREE.MathUtils.lerp(mood.cupMain[2] / 255, 0.50, cardNeutral) * 0.65
      );
      _colGroundHero.setRGB(
        THREE.MathUtils.lerp(mood.cupDeep[0] / 255, 0.08, cardNeutral),
        THREE.MathUtils.lerp(mood.cupDeep[1] / 255, 0.09, cardNeutral),
        THREE.MathUtils.lerp(mood.cupDeep[2] / 255, 0.11, cardNeutral)
      );
      _colSoftboxHero.setRGB(
        0.4 + THREE.MathUtils.lerp(mood.cupMain[0] / 255, 0.45, cardNeutral) * 0.6,
        0.4 + THREE.MathUtils.lerp(mood.cupMain[1] / 255, 0.47, cardNeutral) * 0.6,
        0.4 + THREE.MathUtils.lerp(mood.cupMain[2] / 255, 0.50, cardNeutral) * 0.6
      );
      _colPorcEmissiveHero.setRGB(
        THREE.MathUtils.lerp(mood.cupMain[0] / 255, 0.42, cardNeutral) * 0.55,
        THREE.MathUtils.lerp(mood.cupMain[1] / 255, 0.44, cardNeutral) * 0.55,
        THREE.MathUtils.lerp(mood.cupMain[2] / 255, 0.48, cardNeutral) * 0.55
      );

      heroLiquidGlassGroup.visible = useGlass && showSolid;
      glassBackMat.uniforms.uOpacity.value = heroStyle * (0.85 - lightVisibility * 0.42);
      glassBackMat.uniforms.uAccentColor.value.copy(_colRimHero);
      heroLiquidGlassMat.uniforms.uTime.value = elapsedTotal;
      heroLiquidGlassMat.uniforms.uOpacity.value = heroStyle;
      heroLiquidGlassMat.uniforms.uPrismBoost.value = Math.max(worksIntroActive, rainbowZoom * 0.65);
      heroLiquidGlassMat.uniforms.uLightPhase.value = lightVisibility;
      heroLiquidGlassMat.uniforms.uDeepColor.value.copy(_colCupHero);
      heroLiquidGlassMat.uniforms.uMainColor.value.copy(_colCupEmissiveHero);
      heroLiquidGlassMat.uniforms.uAccentColor.value.copy(_colRimHero);

      // Always keep the underlying cup meshes translucent & faded smoothly to zero during the white-page
      // transition so they NEVER flash back to opaque black ceramic inside the white outline!
      if (!cupOuterMat.transparent) {
        cupOuterMat.transparent = true;
        innerCeramicWallMat.transparent = true;
        whitePorcelainMat.transparent = true;
        coffeeLiquidMat.transparent = true;
        cupOuterMat.needsUpdate = true;
        innerCeramicWallMat.needsUpdate = true;
        whitePorcelainMat.needsUpdate = true;
        coffeeLiquidMat.needsUpdate = true;
      }

      cupOuterMat.opacity = 0.08 * heroStyle;
      cupOuterMat.depthWrite = false;
      innerCeramicWallMat.opacity = 0.06 * heroStyle;
      innerCeramicWallMat.depthWrite = false;
      whitePorcelainMat.opacity = 0.44 * heroStyle;
      whitePorcelainMat.depthWrite = false;
      coffeeLiquidMat.opacity = 0.14 * heroStyle;
      coffeeLiquidMat.depthWrite = false;

      cupOuterMat.color.copy(_colCupClassic).lerp(_colCupHero, heroStyle);
      cupOuterMat.color.lerp(_colCupEmissiveHero, heroStyle * 0.36);
      cupOuterMat.emissive.copy(_colCupEmissiveOff).lerp(_colCupEmissiveHero, heroStyle);
      cupOuterMat.emissiveIntensity = heroStyle * 0.56;
      cupOuterMat.metalness = THREE.MathUtils.lerp(0.08, 0.62, heroStyle);
      cupOuterMat.roughness = THREE.MathUtils.lerp(0.22, 0.10, heroStyle);
      cupOuterMat.iridescence = heroStyle * 1.0;
      cupOuterMat.envMapIntensity = THREE.MathUtils.lerp(
        THREE.MathUtils.lerp(1.9, 0.95, backdropDim),
        3.1,
        heroStyle
      );

      whitePorcelainMat.emissive
        .copy(_colPorcEmissiveClassic)
        .lerp(_colPorcEmissiveHero, heroStyle);
      whitePorcelainMat.emissiveIntensity = THREE.MathUtils.lerp(0.35, 0.85, heroStyle);
      whitePorcelainMat.envMapIntensity = THREE.MathUtils.lerp(1.45, 0.95, backdropDim);

      keyLight.color.copy(_colWhite).lerp(_colKeyHero, heroStyle);
      rimLight.color.copy(_colWhite).lerp(_colRimHero, heroStyle);
      overheadLight.color.copy(_colWhite).lerp(_colOverHero, heroStyle);
      hemiLight.color.copy(_colWhite).lerp(_colHemiHero, heroStyle);
      hemiLight.groundColor.copy(_colGroundClassic).lerp(_colGroundHero, heroStyle);

      keyLight.intensity = THREE.MathUtils.lerp(2.9, 2.1, backdropDim) + heroStyle * 0.5;
      rimLight.intensity = THREE.MathUtils.lerp(2.3, 1.45, backdropDim) + heroStyle * 1.25;
      overheadLight.intensity = THREE.MathUtils.lerp(2.8, 1.6, backdropDim);
      hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.55, backdropDim) + heroStyle * 0.35;
      if (!isSoftwareGl && softboxLights.length >= 2) {
        softboxLights[0].color.copy(_colWhite).lerp(_colSoftboxHero, heroStyle);
        softboxLights[1].color.copy(_colWhite).lerp(_colRimHero, heroStyle);
        softboxLights[0].intensity = THREE.MathUtils.lerp(4.2, 2.3, backdropDim);
        softboxLights[1].intensity = THREE.MathUtils.lerp(3.4, 1.8, backdropDim);
      }

      // Hot steam fades out gently once the user starts scrolling into WORKS
      const steamVisibility = 1 - THREE.MathUtils.smoothstep(p, 0.025, 0.068);
      for (let i = 0; i < STEAM_COUNT; i++) {
        const pt = steamParticles[i];
        pt.age += delta;
        if (pt.age >= pt.maxAge) {
          resetParticle(pt, false);
        }
        const life = pt.age / pt.maxAge;
        const heightOffset = pt.age * pt.riseSpeed;
        const curlX =
          Math.sin(elapsedTotal * pt.swayFreq + pt.swayPhase + life * 3.4) *
          pt.swayAmp *
          (0.35 + life * 1.15);
        const draftX = -_pointerTarget.x * life * 0.35 * cursorBlend;

        pt.mesh.position.set(
          _cupMouthWorld.x + pt.originX + curlX + draftX,
          _cupMouthWorld.y + heightOffset - 0.05,
          _cupMouthWorld.z + pt.originZ * (1 - life * 0.35)
        );
        pt.mesh.quaternion.copy(camera.quaternion);
        pt.mesh.rotateZ(pt.rotZ + pt.age * pt.rotSpeed);

        const scale = pt.baseScale + life * pt.growScale;
        pt.mesh.scale.set(scale * 0.85, scale * 1.25, 1);

        const fadeIn = THREE.MathUtils.smoothstep(life, 0.0, 0.12);
        const fadeOut = 1 - THREE.MathUtils.smoothstep(life, 0.58, 1.0);
        pt.mat.opacity = pt.peakOpacity * fadeIn * fadeOut * steamVisibility;
      }

      // 1. Curved 3D Featured Projects Carousel (every card including the last card fades out completely!)
      let featIdx = -1;
      let featAlpha = 0;
      let bestCardAlpha = 0;
      if (cardCount > 0) {
        const scrollT = THREE.MathUtils.clamp((p - 0.125) / 0.150, 0, 1);
        const minPos = -1.12;
        const maxPos = Math.max(0, cardCount - 1) + 1.85;
        const carouselPos = THREE.MathUtils.lerp(minPos, maxPos, scrollT);

        let bestDist = Infinity;
        for (let i = 0; i < cardCount; i++) {
          const item = cardMeshes[i];
          const deltaIdx = i - carouselPos;
          const angle = deltaIdx * ANGLE_STEP;
          const absDelta = Math.abs(deltaIdx);

          if (carouselVisible < 0.01 || absDelta > 1.78) {
            item.mesh.visible = false;
            item.mat.opacity = 0;
            item.borderMat.opacity = 0;
            continue;
          }

          item.mesh.visible = true;
          item.mesh.rotation.y = angle;
          item.mesh.position.y = deltaIdx * VERTICAL_SLOPE + 0.04;
          item.mesh.renderOrder = 30 - Math.round(absDelta * 10);

          const sideFade = 1 - THREE.MathUtils.smoothstep(absDelta, 1.15, 1.78);
          const centerFocus = 1 - THREE.MathUtils.smoothstep(absDelta, 0.25, 1.05) * 0.34;
          const alpha = sideFade * centerFocus * carouselVisible;

          item.mat.opacity = alpha;
          item.borderMat.opacity = alpha * (0.45 + (1 - Math.min(1, absDelta)) * 0.50);

          if (absDelta < bestDist) {
            bestDist = absDelta;
            featIdx = i;
            bestCardAlpha = alpha;
          }
        }
        featAlpha =
          bestDist < 0.52
            ? (1 - THREE.MathUtils.smoothstep(bestDist, 0.16, 0.48)) * carouselVisible
            : 0;
      }

      // 2. ALL Public GitHub Repos — Constant Screen-Space Horizontal Velocity Arc (Right Edge -> Center -> Left Trapezoid)
      let repoIdx = -1;
      let repoAlpha = 0;
      if (repoCount > 0) {
        const repoT = THREE.MathUtils.clamp((p - 0.66) / 0.30, 0, 1);
        const minR = REPO_ENTRY_MIN_R;
        const maxR = Math.max(0, repoCount - 1.0);
        const repoPos = THREE.MathUtils.lerp(minR, maxR, repoT);

        // Frustum half-widths at key depth planes so the motion matches on ALL aspect ratios
        const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(20)); // fov = 40°
        const isNarrow = aspect < 0.95;
        const ACTIVE_Z = 0.64;
        const ACTIVE_ROT_Y = isNarrow ? 0.0 : 0.43; // Strong left-side trapezoid
        const HALF_CARD_X_PROJ = 2.54 * Math.cos(ACTIVE_ROT_Y);
        const LEFT_Z_OFFSET = 2.54 * Math.sin(ACTIVE_ROT_Y);

        // Anchor d = 0 (active left card): LEFT edge ~4.8% from viewport left
        const leftEdgeHalfW = (repoCamZ - (ACTIVE_Z + LEFT_Z_OFFSET)) * tanHalfFov * aspect;
        const activePlaneHalfW = (repoCamZ - ACTIVE_Z) * tanHalfFov * aspect;
        const ACTIVE_X = isNarrow ? 0.0 : -0.90 * leftEdgeHalfW + HALF_CARD_X_PROJ;
        const ACTIVE_X_NDC = ACTIVE_X / Math.max(0.01, activePlaneHalfW);

        // Anchor d = +1.0 (upcoming right-edge card): left edge peeks cleanly at ~88.5% (+0.77 NDC), clear of text!
        const RIGHT_Z = -1.25;
        const RIGHT_ROT_Y = isNarrow ? -0.10 : 0.08;
        const RIGHT_SCALE = 0.78;
        const rightLeftEdgeZ = RIGHT_Z + 2.54 * RIGHT_SCALE * Math.sin(Math.abs(RIGHT_ROT_Y));
        const rightLeftEdgeHalfW = (repoCamZ - rightLeftEdgeZ) * tanHalfFov * aspect;
        const rightPlaneHalfW = (repoCamZ - RIGHT_Z) * tanHalfFov * aspect;
        const rightCardHalfProj = 2.54 * RIGHT_SCALE * Math.cos(RIGHT_ROT_Y);
        const RIGHT_X = isNarrow
          ? 0.95 * rightPlaneHalfW + rightCardHalfProj
          : 0.77 * rightLeftEdgeHalfW + rightCardHalfProj;
        const RIGHT_X_NDC = RIGHT_X / Math.max(0.01, rightPlaneHalfW);

        // Single constant horizontal screen-space speed per repo unit across the ENTIRE path!
        const NDC_STEP = RIGHT_X_NDC - ACTIVE_X_NDC;
        const CARD_BASE_SCALE = isNarrow ? 0.62 : 1.0;

        let bestRDist = Infinity;
        for (let i = 0; i < repoCount; i++) {
          const item = repoCards[i];
          const d = i - repoPos;
          const absD = Math.abs(d);

          // Show active card plus upcoming right-edge card & exiting left card smoothly
          if (reposVisible < 0.01 || d < -1.18 || d > 1.38) {
            item.mesh.visible = false;
            item.mat.opacity = 0;
            continue;
          }

          let py = isNarrow ? 0.48 : 0.0;
          let pz = ACTIVE_Z;
          let ry = ACTIVE_ROT_Y;
          let sc = 1.0;
          let cardOpacity = 1.0;

          if (d >= 0) {
            // Smooth continuous curved depth, angle, and scale (no sharp speed-change kink at d = 0.5!)
            const u = THREE.MathUtils.clamp(d, 0, 1.0);
            const curve = u * u * (3 - 2 * u);
            const midArc = Math.sin(Math.min(1, u) * Math.PI) * 0.24;
            pz = THREE.MathUtils.lerp(ACTIVE_Z, RIGHT_Z, curve) + midArc;
            ry = THREE.MathUtils.lerp(ACTIVE_ROT_Y, RIGHT_ROT_Y, curve);
            sc = THREE.MathUtils.lerp(1.0, RIGHT_SCALE, curve);
            // Gentle fade-in strictly beyond the right edge (1.08 -> 1.38)
            cardOpacity = 1 - THREE.MathUtils.smoothstep(d, 1.08, 1.38);
          } else {
            // d < 0: Smooth gentle left exit at the exact same constant screen-space speed
            const t = THREE.MathUtils.clamp(-d, 0, 1.18);
            const norm = t / 1.18;
            pz = THREE.MathUtils.lerp(ACTIVE_Z, ACTIVE_Z + 0.55, norm);
            ry = THREE.MathUtils.lerp(ACTIVE_ROT_Y, ACTIVE_ROT_Y + 0.14, norm);
            sc = THREE.MathUtils.lerp(1.0, 1.04, norm);
            cardOpacity = 1 - THREE.MathUtils.smoothstep(t, 0.72, 1.16);
          }

          // Constant-velocity NDC X converted directly to world X at the card's current depth plane
          const xNdc = ACTIVE_X_NDC + d * NDC_STEP;
          const planeHalfW = (repoCamZ - pz) * tanHalfFov * aspect;
          const px = xNdc * planeHalfW;

          item.mesh.visible = true;
          item.mesh.scale.setScalar(CARD_BASE_SCALE * sc);
          item.mesh.position.set(px, py, pz);
          item.mesh.rotation.y = ry;
          item.mesh.renderOrder = 60 - Math.round(absD * 10);
          item.mat.opacity = Math.max(0, Math.min(1, cardOpacity * reposVisible));

          if (absD < bestRDist) {
            bestRDist = absD;
            repoIdx = i;
          }
        }

        // Show repo text ONLY while the active card is settled on the LEFT (d ≈ 0),
        // fading out smoothly BEFORE the next card sweeps in from the right edge (ZERO overlap!)
        repoAlpha =
          bestRDist < 0.22
            ? (1 - THREE.MathUtils.smoothstep(bestRDist, 0.08, 0.20)) * reposVisible
            : 0;

        // Soft atmospheric enlarged echo behind the curved grid (only used when curved wall thumbnail ref isn't active)
        if (!activeCardThumbRef && repoIdx >= 0 && repoIdx < repoCount && reposVisible > 0.02) {
          bgEchoMesh.visible = true;
          if (bgEchoMat.map !== repoCards[repoIdx].tex) {
            bgEchoMat.map = repoCards[repoIdx].tex;
            bgEchoMat.needsUpdate = true;
          }
          bgEchoMat.opacity = reposVisible * 0.22 * (0.45 + 0.55 * repoAlpha);
        } else {
          bgEchoMesh.visible = false;
          bgEchoMat.opacity = 0;
        }
      } else {
        bgEchoMesh.visible = false;
      }

      // Sync active card thumbnail canvas to the curved LED wall background (WORKS & REPOS cards)
      if (activeCardThumbRef) {
        if (carouselVisible > 0.01 && featIdx >= 0 && featIdx < cardCount && bestCardAlpha > 0.01) {
          const cardCanvas = cardMeshes[featIdx].mat.map?.image as HTMLCanvasElement | undefined;
          activeCardThumbRef.current.canvas = cardCanvas || null;
          activeCardThumbRef.current.blend = Math.min(1, bestCardAlpha * 1.35);
          activeCardThumbRef.current.key = `feat-${featIdx}`;
          activeCardThumbRef.current.isDarkCard = true;
        } else if (reposVisible > 0.01 && repoIdx >= 0 && repoIdx < repoCount) {
          const repoCanvas = repoCards[repoIdx].tex.image as HTMLCanvasElement | undefined;
          activeCardThumbRef.current.canvas = repoCanvas || null;
          activeCardThumbRef.current.blend = reposVisible;
          activeCardThumbRef.current.key = `repo-${repoIdx}`;
          activeCardThumbRef.current.isDarkCard = false;
        } else {
          activeCardThumbRef.current.blend = 0;
          activeCardThumbRef.current.canvas = null;
          activeCardThumbRef.current.key = '';
          activeCardThumbRef.current.isDarkCard = false;
        }
      }

      // Sync theme, section ruler label, and HTML overlays cleanly
      if (onTimelineChangeRef.current) {
        const theme: 'dark' | 'light' = p >= 0.362 && p < 0.555 ? 'light' : 'dark';
        const sectionLabel =
          p < 0.042
            ? 'HOME'
            : p < 0.352
            ? 'WORKS'
            : p < 0.450
            ? 'ABOUT'
            : p < 0.60
            ? 'GITHUB'
            : 'REPOS';
        onTimelineChangeRef.current({
          theme,
          featuredIdx: featIdx,
          featuredAlpha: featAlpha,
          featuredClickable: featAlpha > 0.55,
          repoIdx,
          repoAlpha,
          repoClickable: repoAlpha > 0.5,
          sectionLabel,
        });
      }

      // Cup glints
      const targetGlintY =
        -currentRotY * 1.15 - 0.16 + _pointerTarget.x * 0.35 * cursorBlend;
      currentGlintAngleY = THREE.MathUtils.damp(
        currentGlintAngleY,
        targetGlintY,
        7.5,
        delta
      );
      cupGlintMesh.rotation.y = currentGlintAngleY;
      cupGlintMat.opacity =
        (0.24 +
          Math.min(
            0.18,
            Math.abs(currentRotY - BASE_ROT_Y) * 0.14 +
              Math.abs(currentRotX - BASE_ROT_X) * 0.14
          )) *
        (1 - lightPhaseIn);

      const targetLiquidRot =
        _pointerTarget.x * 0.85 * cursorBlend -
        _pointerTarget.y * 0.45 * cursorBlend +
        Math.sin(elapsedTotal * 0.7) * 0.08;
      currentLiquidGlintRot = THREE.MathUtils.damp(
        currentLiquidGlintRot,
        targetLiquidRot,
        5.0,
        delta
      );
      liquidGlintMesh.rotation.y = currentLiquidGlintRot;
      liquidGlintMesh.position.x = THREE.MathUtils.damp(
        liquidGlintMesh.position.x,
        -_pointerTarget.x * 0.032 * cursorBlend,
        5.5,
        delta
      );
      liquidGlintMesh.position.z = THREE.MathUtils.damp(
        liquidGlintMesh.position.z,
        _pointerTarget.y * 0.028 * cursorBlend,
        5.5,
        delta
      );
      liquidGlintMat.opacity =
        (0.54 +
          Math.min(
            0.30,
            Math.abs(_pointerTarget.x) * 0.22 + Math.abs(_pointerTarget.y) * 0.18
          )) *
        (1 - lightPhaseIn);

      renderer.domElement.style.opacity = (1 - reposExit).toFixed(3);

      keyLight.position.x = THREE.MathUtils.damp(
        keyLight.position.x,
        -2.6 + _pointerTarget.x * 2.8 * cursorBlend + Math.sin(p * Math.PI * 2) * 3.5,
        6.0,
        delta
      );
      keyLight.position.y = THREE.MathUtils.damp(
        keyLight.position.y,
        4.7 - _pointerTarget.y * 1.6 * cursorBlend - carouselEnter * 1.4,
        6.0,
        delta
      );

      if (!isSoftwareGl && softboxLights.length > 0) {
        softboxLights[0].position.x = THREE.MathUtils.damp(
          softboxLights[0].position.x,
          -0.3 + _pointerTarget.x * 1.6 * cursorBlend,
          6.0,
          delta
        );
      }

      // Skip full WebGL render once the user has scrolled cleanly past the final repo card into the footer
      if (reposExit >= 0.999) {
        renderer.domElement.style.opacity = '0';
      } else if (useGlass && showSolid) {
        if (wordmarkVisible) {
          // Pass 1: Render half-res offscreen refraction wordmark RT only while overlapping text is visible
          renderer.autoClear = true;
          renderer.setRenderTarget(backdropRT);
          renderer.clear();
          renderer.render(backdropScene, backdropCam);
          renderer.setRenderTarget(null);
          backdropNeedsClear = true;
        } else if (backdropNeedsClear) {
          renderer.autoClear = true;
          renderer.setRenderTarget(backdropRT);
          renderer.clear();
          renderer.setRenderTarget(null);
          backdropNeedsClear = false;
        }

        // Pass 2: Transparent screen clear + exact aligned wordmark behind the 3D glass cup
        renderer.autoClear = false;
        renderer.clear();
        if (wordmarkVisible) {
          renderer.render(wordmarkOverlayScene, backdropCam);
          renderer.clearDepth();
        }
        // Pass 3: Render refractive optical-glass 3D coffee cup (samples backdropRT for real letter refraction!)
        renderer.render(scene, camera);
        renderer.autoClear = true;
      } else {
        renderer.autoClear = true;
        renderer.render(scene, camera);
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);

      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      document.removeEventListener('mouseleave', handlePointerLeave);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('resize', handleResize);
      if (resizeObserver) {
        resizeObserver.disconnect();
      }

      isFontsCancelled = true;
      backdropRT.dispose();
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef, projectsKey, reposKey, activeCardThumbRef]);

  return (
    <div
      ref={mountRef}
      aria-label="codencoffee 3D Coffee Cup"
      className="hero-coffee-cup-3d pointer-events-none fixed inset-0 w-screen h-screen select-none"
    />
  );
};
