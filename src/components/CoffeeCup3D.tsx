import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

import { GitHubPublicRepo, ProjectItem } from '../types';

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

export const INTRO_RUNWAY_VH = 1050;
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
 * Generates high-contrast warped bold typography texture used inside the slanted
 * noisy chromatic zoom portal (matching reference screenshot 2!).
 */
function createWarpPortalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#050608';
  ctx.fillRect(0, 0, w, h);

  // Dense curved architectural grid beneath the bold lettering
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= w; i += 64) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  // Huge bold stacked monochrome typography creating the intense swirl look under shader warp
  ctx.save();
  ctx.translate(w * 0.5, h * 0.5);
  ctx.rotate(-0.18);
  ctx.font = '900 220px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const rows = [
    { y: -330, text: 'REPOS', stroke: true },
    { y: -115, text: 'CODES', stroke: false },
    { y: 105, text: 'BUILD', stroke: false },
    { y: 320, text: 'CRAFT', stroke: true },
  ];
  rows.forEach((row) => {
    if (row.stroke) {
      ctx.strokeStyle = 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 14;
      ctx.strokeText(row.text, 0, row.y);
    } else {
      ctx.fillStyle = '#F2F4F7';
      ctx.fillText(row.text, 0, row.y);
    }
  });
  ctx.restore();

  // Stark circular cup emblem halo woven right across the middle
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.5, 290, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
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
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
    camera.lookAt(0, 0.85, 0);

    // Pure Black & White Studio Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x1c1c1c, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.9);
    keyLight.position.set(-3.0, 4.9, 4.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 16;
      const d = 3.0;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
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
    cupAssembly.add(cupBodyMesh);

    const rimTorusGeo = new THREE.TorusGeometry(lipCenterR, 0.032, 20, 96);
    rimTorusGeo.rotateX(Math.PI / 2);
    geometries.push(rimTorusGeo);
    const rimTorusMesh = new THREE.Mesh(rimTorusGeo, whitePorcelainMat);
    rimTorusMesh.position.y = rimY + 0.008;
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
    cupAssembly.add(coffeeMesh);

    const liquidGlintGeo = coffeeGeo.clone();
    liquidGlintGeo.scale(0.95, 1, 0.95);
    geometries.push(liquidGlintGeo);
    const liquidGlintMesh = new THREE.Mesh(liquidGlintGeo, liquidGlintMat);
    liquidGlintMesh.position.y = liquidLevelY + 0.011;
    liquidGlintMesh.renderOrder = 2;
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
    cupAssembly.add(handleMesh);

    const collarGeo = new THREE.CylinderGeometry(0.145, 0.17, 0.12, 24);
    collarGeo.rotateZ(Math.PI / 2);
    geometries.push(collarGeo);
    const topCollar = new THREE.Mesh(collarGeo, cupOuterMat);
    topCollar.position.set(outerRadius + 0.01, 0.56, 0);
    cupAssembly.add(topCollar);

    const botCollar = new THREE.Mesh(collarGeo, cupOuterMat);
    botCollar.position.set(outerRadius - 0.03, -0.20, 0);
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
    cupAssembly.add(handleAccentMesh);

    const leftChevronGeo = createCurvedChevronGeometry(outerRadius + 0.02, 'left', 0.21);
    const rightChevronGeo = createCurvedChevronGeometry(outerRadius + 0.02, 'right', 0.21);
    geometries.push(leftChevronGeo, rightChevronGeo);

    const leftChevronMesh = new THREE.Mesh(leftChevronGeo, whitePorcelainMat);
    const rightChevronMesh = new THREE.Mesh(rightChevronGeo, whitePorcelainMat);
    cupAssembly.add(leftChevronMesh);
    cupAssembly.add(rightChevronMesh);

    const footRingGeo = new THREE.TorusGeometry(0.56, 0.016, 12, 64);
    footRingGeo.rotateX(Math.PI / 2);
    geometries.push(footRingGeo);
    const footRingMesh = new THREE.Mesh(footRingGeo, whitePorcelainMat);
    footRingMesh.position.y = bottomY + 0.032;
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

    // Hollow Pure-White Outlined 3D Coffee Cup (depth-masked BackSide inverted hull so interior is 100% hollow & edges are razor-sharp #FFFFFF!)
    const hollowCupGroup = new THREE.Group();
    hollowCupGroup.visible = false;
    cupAssembly.add(hollowCupGroup);

    const depthMaskMat = new THREE.MeshBasicMaterial({
      colorWrite: false,
      depthWrite: true,
      side: THREE.FrontSide,
    });
    materials.push(depthMaskMat);

    const whiteOutlineHullMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.BackSide,
      uniforms: {
        uOpacity: { value: 0 },
        uThickness: { value: 0.038 },
      },
      vertexShader: `
        uniform float uThickness;
        void main() {
          vec3 displaced = position + normalize(normal) * uThickness;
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
              m.uniforms.uThickness.value = 0.038 * thicknessScale;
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

    // Iridescent Holographic Rainbow Left-Outer-Surface Overlay (GITHUB OVERVIEW section)
    const rainbowOuterGeo = new THREE.CylinderGeometry(
      outerRadius + 0.024,
      outerRadius + 0.018,
      1.86,
      64,
      8,
      true,
      -Math.PI * 0.88,
      Math.PI * 0.82
    );
    geometries.push(rainbowOuterGeo);

    const rainbowOuterMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uReveal: { value: 0.25 },
        uWarmth: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        void main() {
          vUv = uv;
          vNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uReveal;
        uniform float uWarmth;
        varying vec2 vUv;
        varying vec3 vNormal;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          float sweepCoord = vUv.x;
          float edgeMask = 1.0 - smoothstep(uReveal - 0.16, uReveal + 0.04, sweepCoord);
          if (edgeMask <= 0.001) discard;

          float grain = hash(floor(gl_FragCoord.xy * 0.85) + fract(uTime * 0.4));
          float wave = sin(vUv.y * 6.0 + uTime * 0.7 + vUv.x * 5.0) * 0.5 + 0.5;
          float swirl = sin(vUv.x * 9.0 - vUv.y * 4.5 + uTime * 0.45) * 0.5 + 0.5;

          vec3 cCyan = vec3(0.28, 0.92, 0.98);
          vec3 cViolet = vec3(0.58, 0.36, 0.98);
          vec3 cPink = vec3(0.98, 0.34, 0.72);
          vec3 coolGrad = mix(cCyan, cViolet, smoothstep(0.1, 0.6, wave));
          coolGrad = mix(coolGrad, cPink, smoothstep(0.45, 0.95, swirl));

          vec3 wBrown = vec3(0.45, 0.25, 0.22);
          vec3 wRose = vec3(0.96, 0.36, 0.64);
          vec3 wGold = vec3(1.0, 0.88, 0.72);
          vec3 warmGrad = mix(wBrown, wRose, smoothstep(0.08, 0.62, wave));
          warmGrad = mix(warmGrad, wGold, smoothstep(0.55, 0.98, swirl));

          vec3 col = mix(coolGrad, warmGrad, uWarmth);
          float dither = smoothstep(grain * 0.42, 0.42 + grain * 0.42, edgeMask);
          float alpha = dither * uOpacity;
          gl_FragColor = vec4(col + (grain - 0.5) * 0.08, alpha);
        }
      `,
    });
    materials.push(rainbowOuterMat);

    const rainbowOuterMesh = new THREE.Mesh(rainbowOuterGeo, rainbowOuterMat);
    rainbowOuterMesh.position.y = -0.04;
    rainbowOuterMesh.renderOrder = 15;
    rainbowOuterMesh.visible = false;
    cupAssembly.add(rainbowOuterMesh);

    // Zoom-In Slanted Noisy Chromatic Warp Portal (matches reference screenshot 2 EXACTLY!)
    const warpPortalTex = createWarpPortalTexture(maxAniso);
    textures.push(warpPortalTex);

    const zoomPortalGroup = new THREE.Group();
    zoomPortalGroup.visible = false;
    scene.add(zoomPortalGroup);

    const portalPlaneGeo = new THREE.PlaneGeometry(5.6, 4.1, 24, 16);
    geometries.push(portalPlaneGeo);

    const portalMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      uniforms: {
        uTex: { value: warpPortalTex },
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uWarp: { value: 1.0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        uniform float uTime;
        uniform float uOpacity;
        uniform float uWarp;
        varying vec2 vUv;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        void main() {
          vec2 uv = vUv - 0.5;
          float r = length(uv);
          float angle = atan(uv.y, uv.x);

          // Intense curved lens warp radiating outward like looking into a glass typography tunnel
          float swirl = (0.38 + 0.34 * uWarp) * exp(-r * 1.45);
          float ripple = sin(r * 9.0 - uTime * 1.4) * 0.032 * uWarp;
          vec2 warped = vec2(
            cos(angle + swirl) * (r + ripple),
            sin(angle + swirl) * (r + ripple)
          ) + 0.5;

          // Grainy chromatic aberration split (cyan/blue, white, amber/red edges like screenshot 2)
          float grain = hash(floor(gl_FragCoord.xy * 0.9) + fract(uTime * 0.7));
          float disp = (0.018 + r * 0.048) * uWarp + (grain - 0.5) * 0.028;
          vec2 dir = normalize(uv + vec2(0.0001));

          float cr = texture2D(uTex, warped + dir * disp * 1.15).r;
          float cg = texture2D(uTex, warped).g;
          float cb = texture2D(uTex, warped - dir * disp * 1.25).b;
          vec3 rgb = vec3(cr, cg, cb);

          // Subtle iridescent rainbow edge halo along high-contrast letter transitions
          float edge = abs(cr - cb);
          vec3 tint = vec3(
            0.55 + 0.45 * sin(uv.x * 12.0 + uTime),
            0.65 + 0.35 * sin(uv.y * 10.0 - uTime * 0.8),
            0.85 + 0.15 * cos((uv.x + uv.y) * 9.0)
          );
          rgb += tint * edge * 0.72;

          // Stippled film-grain dither matching Alche's gritty lens surface
          float lum = dot(rgb, vec3(0.333));
          float stipple = step(grain * 0.88, lum + 0.12);
          rgb = mix(rgb, rgb * (0.68 + stipple * 0.55), 0.55);

          // Subtle warm-amber/cyan dark vignette around portal edges
          float vig = 1.0 - smoothstep(0.45, 0.98, r);
          rgb *= mix(0.28, 1.0, vig);

          // Razor-sharp pure-white slanted border strips along left & right edges
          float sideEdge = 1.0 - smoothstep(0.012, 0.02, min(vUv.x, 1.0 - vUv.x));
          vec3 finalCol = mix(rgb, vec3(1.0), sideEdge * 0.95);

          gl_FragColor = vec4(finalCol, uOpacity);
        }
      `,
    });
    materials.push(portalMat);

    const portalMesh = new THREE.Mesh(portalPlaneGeo, portalMat);
    portalMesh.renderOrder = 32;
    zoomPortalGroup.add(portalMesh);

    // Extra floating sharp white architectural edge bars flanking the slanted portal (matches screenshot 2!)
    const barGeo = new THREE.BoxGeometry(0.06, 4.45, 0.03);
    geometries.push(barGeo);
    const leftBar1 = new THREE.Mesh(barGeo, whiteStrokeMat);
    leftBar1.position.set(-2.82, 0, 0.04);
    const rightBar1 = new THREE.Mesh(barGeo, whiteStrokeMat);
    rightBar1.position.set(2.86, 0, 0.04);
    const rightBar2 = new THREE.Mesh(barGeo, whiteStrokeMat);
    rightBar2.position.set(3.04, 0, -0.02);
    const rightBar3 = new THREE.Mesh(barGeo, whiteStrokeMat);
    rightBar3.position.set(3.22, 0, -0.08);
    zoomPortalGroup.add(leftBar1, rightBar1, rightBar2, rightBar3);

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
      elapsedTotal += delta;

      // Exact 1:1 lock to the user's scroll position (zero artificial lag or catch-up rushing)
      const rawScrollP = scrollProgressRef
        ? THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1)
        : 0;
      const targetStoryP = mapRawScrollToStory(rawScrollP, repoCards.length);
      currentScrollP = targetStoryP;

      const p = currentScrollP;
      const cardCount = cardMeshes.length;
      const repoCount = repoCards.length;

      // Story Beats (with generous breathing gap after the chromatic zoom portal before Repo Cards enter!):
      // 0.00 -> 0.05 : Resting glossy B&W hero cup + rising hot steam
      // 0.05 -> 0.25 : Curved 3D Featured Projects Carousel around the cup
      // 0.25 -> 0.30 : White grid curtain rises up from bottom; cup switches to crisp hollow pure-white silhouette!
      // 0.30 -> 0.39 : ABOUT ME (light slate grid + hollow white-outlined cup + left-side English block)
      // 0.39 -> 0.49 : GITHUB OVERVIEW (light grid + hollow white cup + rainbow left edge + giant outline + right stats)
      // 0.49 -> 0.59 : CHROMATIC WARP ZOOM PORTAL (screenshot 2 — slanted white borders + noisy warped portal!)
      // 0.59 -> 0.66 : EXPLICIT BREATHING GAP inside the open dark curved grid before any repo card appears!
      // 0.66 -> 0.96 : ALL Public GitHub Repos dramatic perspective showcase (screenshot 3!)
      // 0.96 -> 1.00 : Smooth exit straight into global footer!

      const carouselEnter = THREE.MathUtils.smoothstep(p, 0.04, 0.09);
      const carouselExit = THREE.MathUtils.smoothstep(p, 0.23, 0.27);
      const carouselVisible = carouselEnter * (1 - carouselExit);

      const lightPhaseIn = THREE.MathUtils.smoothstep(p, 0.25, 0.30);
      const lightPhaseOut = THREE.MathUtils.smoothstep(p, 0.57, 0.62);
      const lightVisibility = lightPhaseIn * (1 - lightPhaseOut);

      const rainbowIn = THREE.MathUtils.smoothstep(p, 0.39, 0.44);
      const rainbowWarm = THREE.MathUtils.smoothstep(p, 0.47, 0.53);
      const rainbowZoom = THREE.MathUtils.smoothstep(p, 0.48, 0.56);
      const rainbowVisibility = rainbowIn * (1 - THREE.MathUtils.smoothstep(p, 0.54, 0.59));

      // Screenshot 2 Chromatic Warp Portal + Slanted White Frame Bars
      const portalIn = THREE.MathUtils.smoothstep(p, 0.50, 0.545);
      const portalOut = THREE.MathUtils.smoothstep(p, 0.585, 0.635);
      const portalAlpha = portalIn * (1 - portalOut);

      // Curved Dark Grid becomes visible right as the portal opens up (0.58 -> 0.64),
      // leaving a generous calm breathing pause BEFORE the first repo card starts peeking at 0.66!
      const darkWorldIn = THREE.MathUtils.smoothstep(p, 0.58, 0.64);
      const reposExit = THREE.MathUtils.smoothstep(p, 0.96, 0.998);
      const darkWorldAlpha = darkWorldIn * (1 - reposExit);

      const reposEnter = THREE.MathUtils.smoothstep(p, 0.64, 0.68);
      const reposVisible = reposEnter * (1 - reposExit);

      const cursorBlend = 1 - THREE.MathUtils.smoothstep(p, 0.0, 0.06);

      // Toggle solid vs hollow white-outlined silhouette cup seamlessly
      const showHollow = lightVisibility > 0.01 && portalAlpha < 0.98;
      const showSolid = lightPhaseIn < 0.96 && darkWorldIn < 0.02;
      solidCupMeshes.forEach((m) => {
        m.visible = showSolid;
      });
      hollowCupGroup.visible = showHollow;
      const hollowAlpha = lightVisibility * (1 - portalIn * 0.75);
      hollowHullMats.forEach((m) => {
        m.uniforms.uOpacity.value = hollowAlpha;
      });
      whiteStrokeMat.opacity = Math.max(hollowAlpha * 0.98, portalAlpha * 0.95);

      // Animate iridescent rainbow outer-left surface shader
      rainbowOuterMesh.visible = rainbowVisibility > 0.01;
      rainbowOuterMat.uniforms.uTime.value = elapsedTotal;
      rainbowOuterMat.uniforms.uOpacity.value = rainbowVisibility * 0.96;
      rainbowOuterMat.uniforms.uReveal.value = THREE.MathUtils.lerp(0.28, 0.98, rainbowWarm);
      rainbowOuterMat.uniforms.uWarmth.value = rainbowWarm;

      // Animate Concave 3D Curved Dark Grid World Wall (renders crisply at subtle glass opacity behind/around cards)
      curvedGridMesh.visible = darkWorldAlpha > 0.01;
      curvedGridMat.opacity = darkWorldAlpha * 0.56;
      curvedGridMesh.renderOrder = 35;

      // Cup rotation & centering across Hero -> Carousel -> Light About/GitHub -> Rainbow Left Zoom
      const idleX = Math.sin(elapsedTotal * 0.9) * 0.02 * cursorBlend;
      const idleY = Math.cos(elapsedTotal * 0.65) * 0.035 * cursorBlend;
      const baseSpin = THREE.MathUtils.smoothstep(p, 0.0, 0.25) * Math.PI * 1.15;
      const lightSpin = THREE.MathUtils.lerp(baseSpin, Math.PI * 2.0 + 0.14, lightPhaseIn);
      const finalSpin = lightSpin + rainbowZoom * 0.34;

      const targetRotX = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(BASE_ROT_X, 0.06, carouselEnter) +
          THREE.MathUtils.lerp(0, 0.10, lightPhaseIn) +
          _pointerTarget.y * 0.32 * cursorBlend +
          idleX,
        -0.08,
        0.72
      );
      const targetRotY =
        BASE_ROT_Y + finalSpin + _pointerTarget.x * 0.56 * cursorBlend + idleY;
      const targetRotZ = -_pointerTarget.x * 0.055 * cursorBlend;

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
      let camY = THREE.MathUtils.lerp(2.25, 0.08, carouselEnter);
      let camZ = THREE.MathUtils.lerp(baseCamZ, carouselCamZ, carouselEnter);
      let lookX = 0;
      let lookY = THREE.MathUtils.lerp(0.85, 0.02, carouselEnter);

      if (lightPhaseIn > 0 && darkWorldIn < 0.01) {
        camZ = THREE.MathUtils.lerp(camZ, aspect < 1.0 ? 8.8 : 7.0, lightPhaseIn);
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

      // Anchor Screenshot 2 Chromatic Warp Portal cleanly in front of the camera so it NEVER clips behind camZ!
      zoomPortalGroup.visible = portalAlpha > 0.01;
      portalMat.uniforms.uTime.value = elapsedTotal;
      portalMat.uniforms.uOpacity.value = portalAlpha;
      portalMat.uniforms.uWarp.value = THREE.MathUtils.lerp(1.25, 0.65, portalOut);
      const portalDist = THREE.MathUtils.lerp(5.2, 3.6, portalOut);
      const portalScale = THREE.MathUtils.lerp(0.88, 1.18, portalIn) + portalOut * 0.55;
      zoomPortalGroup.scale.setScalar(portalScale);
      zoomPortalGroup.quaternion.copy(camera.quaternion);
      zoomPortalGroup.rotateZ(THREE.MathUtils.lerp(0.055, 0.012, portalOut));
      zoomPortalGroup.position.set(
        camera.position.x * 0.2,
        camera.position.y * 0.2,
        camera.position.z - portalDist
      );

      // Keep solid resting cup bright, calm slightly behind curved featured cards
      const backdropDim = carouselEnter;
      cupOuterMat.envMapIntensity = THREE.MathUtils.lerp(1.9, 0.95, backdropDim);
      whitePorcelainMat.envMapIntensity = THREE.MathUtils.lerp(1.25, 0.85, backdropDim);
      keyLight.intensity = THREE.MathUtils.lerp(2.9, 2.1, backdropDim);
      rimLight.intensity = THREE.MathUtils.lerp(2.3, 1.45, backdropDim);
      overheadLight.intensity = THREE.MathUtils.lerp(2.8, 1.6, backdropDim);
      hemiLight.intensity = THREE.MathUtils.lerp(0.85, 0.55, backdropDim);
      if (!isSoftwareGl && softboxLights.length >= 2) {
        softboxLights[0].intensity = THREE.MathUtils.lerp(4.2, 2.3, backdropDim);
        softboxLights[1].intensity = THREE.MathUtils.lerp(3.4, 1.8, backdropDim);
      }

      // Hot steam fades out gently once the featured carousel starts
      const steamVisibility = 1 - THREE.MathUtils.smoothstep(p, 0.04, 0.12);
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

      // 1. Curved 3D Featured Projects Carousel (p: 0.05 -> 0.25)
      let featIdx = -1;
      let featAlpha = 0;
      if (cardCount > 0) {
        const scrollT = THREE.MathUtils.clamp((p - 0.06) / 0.18, 0, 1);
        const minPos = -1.12;
        const maxPos = Math.max(0, cardCount - 0.92);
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

        // Soft atmospheric enlarged echo of the active repo behind the curved grid
        if (repoIdx >= 0 && repoIdx < repoCount && reposVisible > 0.02) {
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

      // Sync theme, section ruler label, and HTML overlays cleanly
      if (onTimelineChangeRef.current) {
        const theme: 'dark' | 'light' = p >= 0.28 && p < 0.55 ? 'light' : 'dark';
        const sectionLabel =
          p < 0.06
            ? 'HOME'
            : p < 0.26
            ? 'WORKS'
            : p < 0.40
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
        (1 - THREE.MathUtils.smoothstep(p, 0.06, 0.16));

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

      renderer.render(scene, camera);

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

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [scrollProgressRef, projectsKey, reposKey]);

  return (
    <div
      ref={mountRef}
      aria-label="codencoffee 3D Coffee Cup"
      className="hero-coffee-cup-3d pointer-events-none fixed inset-0 w-screen h-screen select-none"
    />
  );
};
