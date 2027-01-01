import React, { useEffect, useRef } from 'react';

export interface HeroMoodColors {
  primary: [number, number, number];
  secondary: [number, number, number];
  highlight: [number, number, number];
  glow: [number, number, number];
  cupDeep: [number, number, number];
  cupMain: [number, number, number];
  cupAccent: [number, number, number];
  /** Alternates wall graphics strictly so the logo & brand name never clash at the same time */
  graphicMode: 'logo' | 'wordmark';
}

const MOODS: HeroMoodColors[] = [
  // Scene 0: Indigo-Violet / Rose (matches alche.studio image_39fcbcfc.png) — Logo emblem columns ONLY
  {
    primary: [86, 54, 218],
    secondary: [44, 26, 118],
    highlight: [168, 138, 255],
    glow: [68, 40, 170],
    cupDeep: [18, 12, 42],
    cupMain: [124, 72, 224],
    cupAccent: [232, 124, 210],
    graphicMode: 'logo',
  },
  // Scene 1: Monochrome Silver / B&W — Monumental CODENCOFFEE rows ONLY
  {
    primary: [132, 136, 146],
    secondary: [48, 52, 58],
    highlight: [228, 232, 240],
    glow: [96, 100, 110],
    cupDeep: [14, 16, 20],
    cupMain: [198, 204, 214],
    cupAccent: [255, 255, 255],
    graphicMode: 'wordmark',
  },
  // Scene 2: Vivid Emerald Green — Logo emblem columns ONLY
  {
    primary: [16, 148, 76],
    secondary: [10, 72, 38],
    highlight: [112, 238, 164],
    glow: [14, 118, 58],
    cupDeep: [6, 28, 16],
    cupMain: [26, 204, 108],
    cupAccent: [126, 255, 188],
    graphicMode: 'logo',
  },
  // Scene 3: Deep Teal-Cyan — Monumental CODENCOFFEE rows ONLY
  {
    primary: [18, 118, 116],
    secondary: [10, 50, 56],
    highlight: [102, 224, 220],
    glow: [14, 90, 90],
    cupDeep: [6, 22, 24],
    cupMain: [32, 176, 168],
    cupAccent: [112, 248, 242],
    graphicMode: 'wordmark',
  },
];

/**
 * Shared real-time color mood cycle (0..4 switches INSTANTLY every ~2.8s):
 * Indigo-Violet (Logo) -> Monochrome Silver (Wordmark) -> Emerald Green (Logo) -> Deep Teal-Cyan (Wordmark)
 * Syncs the curved dome wall, active wall graphic, AND translucent glass 3D coffee cup in exact lockstep.
 */
export function sampleHeroMood(phase: number): HeroMoodColors {
  const count = MOODS.length;
  const wrapped = ((phase % count) + count) % count;
  return MOODS[Math.floor(wrapped)];
}

export interface ActiveCardThumbState {
  canvas: HTMLCanvasElement | null;
  /** 0 = normal mood-cycling wall, 1 = active card thumbnail wall (color cycling frozen) */
  blend: number;
  /** Unique card key so blurred offscreen cache updates strictly once per card change */
  key: string;
  /** True for dark monochrome Featured Projects cards so their white lines/type read clearly */
  isDarkCard?: boolean;
}

interface HeroMatrixBackgroundProps {
  /** Ref controlled by HomePage's fade opacity (0 = hidden, 1 = visible) */
  wrapperRef?: React.RefObject<HTMLDivElement | null>;
  /** Optional 0..1 ref enabling full-intensity hero mode strictly on the top Home hero */
  heroGlitchRef?: React.MutableRefObject<number>;
  /** Shared real-time mood cycle phase ref (0..4) synced with CoffeeCup3D */
  heroPalettePhaseRef?: React.MutableRefObject<number>;
  /** Optional 0..1 ref hiding competing wall wordmarks/logos during the WORKS intro beat */
  worksIntroRef?: React.MutableRefObject<number>;
  /** Shared ref holding the currently visible card's thumbnail canvas to project big on the curved wall */
  activeCardThumbRef?: React.MutableRefObject<ActiveCardThumbState>;
}

/**
 * Draws ONLY the codencoffee cup-code emblem (crisp geometric stroke) inside the logo texture.
 */
function drawCodeNCoffeeEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  strokeStyle: string
) {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 32;
  ctx.scale(s, s);
  ctx.translate(-16, -16);
  ctx.strokeStyle = strokeStyle;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.arc(16, 16, 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(11, 7.5);
  ctx.lineTo(12.5, 5.5);
  ctx.moveTo(15.5, 7.5);
  ctx.lineTo(17, 5.5);
  ctx.stroke();

  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(7.5, 11);
  ctx.lineTo(19.5, 11);
  ctx.lineTo(19.5, 17.5);
  ctx.arc(13.5, 17.5, 6, 0, Math.PI, false);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(19.5, 13);
  ctx.lineTo(22, 13);
  ctx.arc(22, 16, 3, -Math.PI / 2, Math.PI / 2, false);
  ctx.lineTo(19.5, 19);
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(11.5, 15.2);
  ctx.lineTo(9.8, 16.8);
  ctx.lineTo(11.5, 18.4);
  ctx.moveTo(15.5, 15.2);
  ctx.lineTo(17.2, 16.8);
  ctx.lineTo(15.5, 18.4);
  ctx.stroke();

  ctx.restore();
}

const VERT_SRC = `
attribute vec2 a_pos;
void main() {
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

// True per-pixel 3D concave spherical dome shader (exact alche.studio curvature,
// seamless shared edges, razor-sharp anti-aliased grid + 6x6 sub-grid + '+' crosshairs).
const FRAG_SRC = `
#ifdef GL_OES_standard_derivatives
#extension GL_OES_standard_derivatives : enable
#endif
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_res;
uniform float u_dpr;
uniform float u_time;
uniform vec2 u_look;
uniform vec3 u_primary;
uniform vec3 u_secondary;
uniform vec3 u_highlight;
uniform vec3 u_glow;
uniform float u_wallGraphicAmt;
uniform float u_graphicMode; // 0.0 = logo, 1.0 = wordmark
uniform float u_moodStrength;
uniform float u_thumbBlend;
uniform float u_thumbFade;
uniform float u_hasThumb;
uniform float u_hasPrevThumb;
uniform sampler2D u_wordTex;
uniform sampler2D u_logoTex;
uniform sampler2D u_thumbTex;
uniform sampler2D u_prevThumbTex;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  vec2 uv01 = gl_FragCoord.xy / max(u_res, vec2(1.0));
  vec2 ndc = uv01 * 2.0 - 1.0; // y = +1 top, y = -1 bottom
  float aspect = u_res.x / max(1.0, u_res.y);

  // Normalize so every single tile stays a true 1:1 square on desktop, ultrawide, and mobile
  float refScale = (aspect >= 1.0) ? 1.0 : (1.0 / max(0.62, aspect));
  vec2 p = vec2(ndc.x * aspect, ndc.y) * refScale;

  // True 3D inside-of-a-concave-sphere projection:
  // - Left & right sides curve closer to the camera (larger / zoomed IN, edge-to-edge zero gaps)
  // - Center sits farthest away (smaller / zoomed OUT)
  // - Horizontal lines bow gently inward toward the vertical center; vertical lines bow gently outward at corners
  const float Z0 = 1.0;
  const float Zc = 0.92;
  const float R = Z0 + Zc;
  const float kFov = 0.64;

  vec3 dir = normalize(vec3(p * kFov, -1.0));
  // Subtle 3D camera look rotation matching cursor left/right/up/down while keeping every square locked rigidly in place
  float yaw = -u_look.x * 0.085;
  float pitch = u_look.y * 0.068;
  float cy = cos(yaw);
  float sy = sin(yaw);
  float cp = cos(pitch);
  float sp = sin(pitch);
  dir = vec3(dir.x, dir.y * cp - dir.z * sp, dir.y * sp + dir.z * cp);
  dir = vec3(dir.x * cy + dir.z * sy, dir.y, -dir.x * sy + dir.z * cy);

  float b = dir.z * Zc;
  float disc = max(0.0, b * b + (R * R - Zc * Zc));
  float tHit = b + sqrt(disc);
  vec3 hit = tHit * dir;

  float cz = Zc - hit.z;
  float theta = atan(hit.x, cz);
  float phi = atan(hit.y, length(vec2(hit.x, cz)));
  vec2 wall = vec2(theta * R, phi * R);

  // Exact square grid matching alche.studio (~7.5 columns wide x ~4.3 rows tall on 16:9,
  // vertical seam centered at x = 0, center row centered around y = 0)
  const float TILE_SIZE = 0.248;
  vec2 gridUV = wall / TILE_SIZE + vec2(0.0, 0.5);

  #ifdef GL_OES_standard_derivatives
    vec2 fw = max(fwidth(gridUV), vec2(0.0005));
  #else
    vec2 fw = vec2(2.0 / max(u_res.y, 1.0)) * 2.5;
  #endif

  vec2 cellId = floor(gridUV);
  vec2 tileFrac = fract(gridUV);

  // Fixed per-tile matte palette (strictly stationary, calm & deep like alche.studio)
  float h1 = hash21(cellId + vec2(17.3, 9.7));
  float h2 = hash21(cellId * 1.37 + vec2(4.1, 27.9));
  float distC = length(cellId * vec2(0.24, 0.34));
  float centerBias = clamp(1.0 - distC * 0.42, 0.0, 1.0);

  // Jet-black obsidian studio void + subtle centered mood cyclorama glow
  vec3 col = vec3(0.011, 0.012, 0.018);
  float bgGlow = exp(-dot(p * vec2(0.58, 0.85), p * vec2(0.58, 0.85)) * 1.35);
  col += u_glow * (0.24 * bgGlow * u_moodStrength * (1.0 - u_thumbBlend * 0.72));

  // Subtle individual square tile fill (matching alche.studio's selective matte indigo/dark patches)
  vec3 tileTint = vec3(0.014, 0.015, 0.022);
  float tileAlpha = 0.0;
  if (h1 < mix(0.11, 0.20, centerBias)) {
    tileTint = u_primary;
    tileAlpha = (0.17 + 0.14 * h2) * (0.45 + 0.55 * centerBias);
  } else if (h1 < mix(0.32, 0.48, centerBias)) {
    tileTint = u_secondary;
    tileAlpha = (0.20 + 0.14 * h2) * (0.42 + 0.58 * centerBias);
  } else if (h1 < mix(0.40, 0.54, centerBias)) {
    tileTint = mix(u_secondary, u_highlight, 0.30);
    tileAlpha = (0.07 + 0.06 * h2) * (0.45 + 0.55 * centerBias);
  } else {
    tileTint = vec3(0.028, 0.030, 0.042);
    tileAlpha = 0.16 * h2;
  }

  // Gentle inner tile sheen (slightly deeper near edges, calm matte face inside)
  float innerShade = 0.82 + 0.18 * (1.0 - length(tileFrac - 0.5) * 1.35);
  float neutralized = 1.0 - u_thumbBlend * 0.82;
  col = mix(col, tileTint * innerShade, clamp(tileAlpha * u_moodStrength * neutralized, 0.0, 0.55));

  // Normalized wall UV (0..1 across visible concave surface) for seamless zero-tear graphics
  vec2 wallUV = vec2(wall.x / 1.92 + 0.5, 0.5 - wall.y / 1.24);
  vec2 clampedWallUV = clamp(wallUV, 0.0, 1.0);

  // Subtle background graphics strictly inside the concave surface (zero seam jumping!)
  if (u_wallGraphicAmt > 0.005) {
    if (u_graphicMode > 0.5) {
      // Wordmark mode (Scenes 1 & 3): faint continuous alternating-row CODENCOFFEE
      vec4 wSample = texture2D(u_wordTex, clampedWallUV);
      float wMask = (0.36 + 0.64 * smoothstep(0.0, 0.35, tileAlpha));
      float wAlpha = wSample.a * (0.12 + 0.14 * centerBias) * wMask * u_wallGraphicAmt;
      vec3 wColor = mix(u_highlight, vec3(0.88, 0.90, 0.96), 0.35);
      col += wColor * wAlpha;
    } else {
      // Logo mode (Scenes 0 & 2): subtle codencoffee emblems gently scrolling in alternating columns
      float colIdx = cellId.x;
      float colDir = mod(colIdx, 2.0) < 0.5 ? -1.0 : 1.0;
      float showCell = step(0.5, fract((cellId.x + cellId.y) * 0.5));
      if (showCell > 0.5) {
        float scrollV = fract(u_time * 0.14 * colDir + cellId.x * 0.27);
        vec2 logoUV = vec2(tileFrac.x, fract(tileFrac.y + scrollV));
        // Slight padding inside tile and flip Y so HTML5 canvas top maps to tile top
        vec2 padUV = vec2((logoUV.x - 0.5) * 1.45 + 0.5, 0.5 - (logoUV.y - 0.5) * 1.45);
        if (padUV.x >= 0.0 && padUV.x <= 1.0 && padUV.y >= 0.0 && padUV.y <= 1.0) {
          vec4 lSample = texture2D(u_logoTex, padUV);
          float lAlpha = lSample.a * (0.10 + 0.12 * centerBias) * u_wallGraphicAmt;
          col += mix(u_highlight, vec3(0.90, 0.92, 0.98), 0.25) * lAlpha;
        }
      }
    }
  }

  // Active card thumbnail projection BIG behind the curved grid (freezes color mood cycling)
  if (u_hasThumb > 0.5 && u_thumbBlend > 0.01) {
    float radial = clamp(1.0 - dot(wallUV - 0.5, wallUV - 0.5) * 1.25, 0.28, 1.0);
    float tileLift = 0.72 + 0.28 * step(0.10, tileAlpha);
    vec3 thumbCol = texture2D(u_thumbTex, clampedWallUV).rgb;
    if (u_hasPrevThumb > 0.5 && u_thumbFade < 1.0) {
      vec3 prevCol = texture2D(u_prevThumbTex, clampedWallUV).rgb;
      thumbCol = mix(prevCol, thumbCol, u_thumbFade);
    }
    col = mix(col, thumbCol, clamp(u_thumbBlend * radial * tileLift * 0.88, 0.0, 0.88));
  }

  // Subtle micro-pixel sheen faded gracefully with derivative to prevent moire
  float grainFade = 1.0 - smoothstep(0.008, 0.035, max(fw.x, fw.y));
  float microDot = sin(gridUV.x * 6.0 * 6.2831853 * 4.0) * sin(gridUV.y * 6.0 * 6.2831853 * 4.0);
  col *= (1.0 - 0.012 * grainFade + 0.012 * grainFade * microDot);

  // Fine 6x6 internal architectural sub-grid (exact 1px anti-aliased hairlines)
  vec2 subUV = gridUV * 6.0;
  vec2 subFw = fw * 6.0;
  vec2 subFrac = fract(subUV);
  vec2 distSub = min(subFrac, 1.0 - subFrac);
  float subLine = max(
    1.0 - smoothstep(0.0, subFw.x * 1.15, distSub.x),
    1.0 - smoothstep(0.0, subFw.y * 1.15, distSub.y)
  );
  vec3 gridTint = mix(vec3(0.76, 0.78, 0.84), u_highlight, 0.22 * neutralized);
  col = mix(col, gridTint, subLine * 0.068);

  // Primary major square border lines (razor-sharp 1px hairlines, continuous edge-to-edge)
  vec2 distMain = min(tileFrac, 1.0 - tileFrac);
  float mainLine = max(
    1.0 - smoothstep(0.0, fw.x * 1.25, distMain.x),
    1.0 - smoothstep(0.0, fw.y * 1.25, distMain.y)
  );
  col = mix(col, gridTint, mainLine * 0.165);

  // Crisp thin '+' crosshairs strictly on every major tile vertex (fixed CSS pixel size)
  vec2 nearest = floor(gridUV + 0.5);
  vec2 dVertPx = abs(gridUV - nearest) / (fw * max(1.0, u_dpr));
  float arm = 5.2;
  float crossH = (1.0 - smoothstep(0.28, 0.95, dVertPx.y)) * (1.0 - smoothstep(arm - 0.7, arm, dVertPx.x));
  float crossV = (1.0 - smoothstep(0.28, 0.95, dVertPx.x)) * (1.0 - smoothstep(arm - 0.7, arm, dVertPx.y));
  float crossHair = max(crossH, crossV);
  col = mix(col, vec3(0.92, 0.93, 0.98), crossHair * 0.44);

  // Deep soft outer vignette (keeps crisp grid lines visible right up to the edges with zero corner gaps)
  float vig = smoothstep(1.52, 0.36, length(ndc * vec2(0.86, 0.92)));
  col *= mix(0.28, 1.0, vig);

  gl_FragColor = vec4(col, 1.0);
}
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createLinearTexture(gl: WebGLRenderingContext): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 0])
  );
  return tex;
}

function uploadCanvasTexture(
  gl: WebGLRenderingContext,
  tex: WebGLTexture | null,
  src: HTMLCanvasElement
) {
  if (!tex) return;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
}

export const HeroMatrixBackground: React.FC<HeroMatrixBackgroundProps> = ({
  wrapperRef,
  heroGlitchRef,
  heroPalettePhaseRef,
  worksIntroRef,
  activeCardThumbRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
      preserveDrawingBuffer: false,
    });

    if (!gl) {
      return;
    }

    gl.getExtension('OES_standard_derivatives');

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      return;
    }
    gl.useProgram(program);

    // Full-screen single quad (1 draw call per frame -> silky smooth 60-120fps)
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    // Uniform locations
    const loc = {
      res: gl.getUniformLocation(program, 'u_res'),
      dpr: gl.getUniformLocation(program, 'u_dpr'),
      time: gl.getUniformLocation(program, 'u_time'),
      look: gl.getUniformLocation(program, 'u_look'),
      primary: gl.getUniformLocation(program, 'u_primary'),
      secondary: gl.getUniformLocation(program, 'u_secondary'),
      highlight: gl.getUniformLocation(program, 'u_highlight'),
      glow: gl.getUniformLocation(program, 'u_glow'),
      wallGraphicAmt: gl.getUniformLocation(program, 'u_wallGraphicAmt'),
      graphicMode: gl.getUniformLocation(program, 'u_graphicMode'),
      moodStrength: gl.getUniformLocation(program, 'u_moodStrength'),
      thumbBlend: gl.getUniformLocation(program, 'u_thumbBlend'),
      thumbFade: gl.getUniformLocation(program, 'u_thumbFade'),
      hasThumb: gl.getUniformLocation(program, 'u_hasThumb'),
      hasPrevThumb: gl.getUniformLocation(program, 'u_hasPrevThumb'),
      wordTex: gl.getUniformLocation(program, 'u_wordTex'),
      logoTex: gl.getUniformLocation(program, 'u_logoTex'),
      thumbTex: gl.getUniformLocation(program, 'u_thumbTex'),
      prevThumbTex: gl.getUniformLocation(program, 'u_prevThumbTex'),
    };

    gl.activeTexture(gl.TEXTURE0);
    const wordTex = createLinearTexture(gl);
    gl.activeTexture(gl.TEXTURE1);
    const logoTex = createLinearTexture(gl);
    gl.activeTexture(gl.TEXTURE2);
    const thumbTex = createLinearTexture(gl);
    gl.activeTexture(gl.TEXTURE3);
    const prevThumbTex = createLinearTexture(gl);
    gl.activeTexture(gl.TEXTURE0);

    gl.uniform1i(loc.wordTex, 0);
    gl.uniform1i(loc.logoTex, 1);
    gl.uniform1i(loc.thumbTex, 2);
    gl.uniform1i(loc.prevThumbTex, 3);

    // Static crisp codencoffee emblem texture (uploaded once)
    const logoCanvas = document.createElement('canvas');
    logoCanvas.width = 160;
    logoCanvas.height = 160;
    const logoCtx = logoCanvas.getContext('2d');
    if (logoCtx) {
      logoCtx.clearRect(0, 0, 160, 160);
      drawCodeNCoffeeEmblem(logoCtx, 80, 80, 128, 'rgba(255, 255, 255, 1.0)');
      gl.activeTexture(gl.TEXTURE1);
      uploadCanvasTexture(gl, logoTex, logoCanvas);
    }

    // Offscreen alternating-row CODENCOFFEE texture (warped seamlessly per pixel in GLSL)
    const wordCanvas = document.createElement('canvas');
    wordCanvas.width = 1024;
    wordCanvas.height = 512;
    const wordCtx = wordCanvas.getContext('2d');
    const wordFontSize = 112;
    let cachedPhraseW = 760;
    if (wordCtx) {
      wordCtx.font = `900 ${wordFontSize}px "Archivo", "Helvetica Neue", Arial, sans-serif`;
      cachedPhraseW = Math.max(120, wordCtx.measureText('CODENCOFFEE   ').width);
    }

    // Pre-blurred card thumbnail caches (updated strictly once per card change)
    const thumbBlurCanvas = document.createElement('canvas');
    thumbBlurCanvas.width = 256;
    thumbBlurCanvas.height = 176;
    const thumbBlurCtx = thumbBlurCanvas.getContext('2d');

    const prevThumbBlurCanvas = document.createElement('canvas');
    prevThumbBlurCanvas.width = 256;
    prevThumbBlurCanvas.height = 176;
    const prevThumbBlurCtx = prevThumbBlurCanvas.getContext('2d');

    let rafId = 0;
    let dpr = 1;
    let lastWordDrawT = -1;
    let lastThumbKey = '';
    let hasThumb = false;
    let hasPrevThumb = false;
    let thumbCrossFade = 1;
    let moodClock = 0;
    let lookTargetX = 0;
    let lookTargetY = 0;
    let lookX = 0;
    let lookY = 0;
    let lastFrameNow = performance.now();
    const startTime = performance.now();

    const drawWordmarkTexture = (t: number) => {
      if (!wordCtx) return;
      if (lastWordDrawT >= 0 && t - lastWordDrawT < 0.033) return;
      lastWordDrawT = t;

      const cw = wordCanvas.width;
      const ch = wordCanvas.height;
      wordCtx.clearRect(0, 0, cw, ch);

      wordCtx.save();
      wordCtx.font = `900 ${wordFontSize}px "Archivo", "Helvetica Neue", Arial, sans-serif`;
      wordCtx.textAlign = 'left';
      wordCtx.textBaseline = 'middle';

      const phrase = 'CODENCOFFEE   ';
      const rowCount = 4;
      const rowGap = ch * 0.255;
      const baseTop = ch * 0.125;

      for (let ri = 0; ri < rowCount; ri++) {
        const dir = ri % 2 === 0 ? -1 : 1;
        const speedPx = cachedPhraseW * 0.055;
        const rawOffset =
          (((t * speedPx * dir + ri * 240) % cachedPhraseW) + cachedPhraseW) % cachedPhraseW;
        const y = baseTop + ri * rowGap;
        const rowAlpha = ri % 2 === 0 ? 0.96 : 0.68;
        wordCtx.fillStyle = `rgba(255, 255, 255, ${rowAlpha.toFixed(3)})`;

        for (let x = -cachedPhraseW * 1.4 + rawOffset; x < cw + cachedPhraseW * 1.2; x += cachedPhraseW) {
          wordCtx.fillText(phrase, x, y);
        }
      }
      wordCtx.restore();

      gl.activeTexture(gl.TEXTURE0);
      uploadCanvasTexture(gl, wordTex, wordCanvas);
    };

    const updateThumbBlurCache = (
      srcCanvas: HTMLCanvasElement,
      key: string,
      isDarkCard: boolean
    ) => {
      if (!thumbBlurCtx || key === lastThumbKey) return;
      if (hasThumb && prevThumbBlurCtx) {
        prevThumbBlurCtx.clearRect(0, 0, prevThumbBlurCanvas.width, prevThumbBlurCanvas.height);
        prevThumbBlurCtx.drawImage(thumbBlurCanvas, 0, 0);
        gl.activeTexture(gl.TEXTURE3);
        uploadCanvasTexture(gl, prevThumbTex, prevThumbBlurCanvas);
        hasPrevThumb = true;
        thumbCrossFade = 0;
      } else {
        hasPrevThumb = false;
        thumbCrossFade = 1;
      }

      const dw = thumbBlurCanvas.width;
      const dh = thumbBlurCanvas.height;
      thumbBlurCtx.clearRect(0, 0, dw, dh);
      thumbBlurCtx.fillStyle = '#050508';
      thumbBlurCtx.fillRect(0, 0, dw, dh);

      const sw = Math.max(1, srcCanvas.width);
      const sh = Math.max(1, srcCanvas.height);
      const scale = Math.max(dw / sw, dh / sh) * 1.12;
      const drawW = sw * scale;
      const drawH = sh * scale;
      const dx = (dw - drawW) * 0.5;
      const dy = (dh - drawH) * 0.5;

      thumbBlurCtx.save();
      if ('filter' in thumbBlurCtx) {
        thumbBlurCtx.filter = isDarkCard
          ? 'blur(5px) brightness(1.75) contrast(1.18)'
          : 'blur(7px) saturate(1.26) brightness(1.16) contrast(1.08)';
      }
      thumbBlurCtx.drawImage(srcCanvas, dx, dy, drawW, drawH);
      thumbBlurCtx.restore();

      gl.activeTexture(gl.TEXTURE2);
      uploadCanvasTexture(gl, thumbTex, thumbBlurCanvas);

      lastThumbKey = key;
      hasThumb = true;
    };

    const resize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();

    const updateLookTarget = (clientX: number, clientY: number) => {
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      lookTargetX = Math.max(-1, Math.min(1, (clientX / vw) * 2 - 1));
      lookTargetY = Math.max(-1, Math.min(1, 1 - (clientY / vh) * 2));
    };

    const handlePointerMove = (e: PointerEvent | MouseEvent) => {
      updateLookTarget(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        updateLookTarget(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handlePointerReset = () => {
      lookTargetX = 0;
      lookTargetY = 0;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('mousemove', handlePointerMove, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('mouseleave', handlePointerReset);
    window.addEventListener('blur', handlePointerReset);

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameNow) * 0.001));
      lastFrameNow = now;
      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.001;

      if (
        document.hidden ||
        (wrapperRef?.current && parseFloat(wrapperRef.current.style.opacity || '1') <= 0.005)
      ) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      // Active card thumbnail state (freezes background color cycling while any card is shown)
      const thumbState = activeCardThumbRef?.current;
      const thumbBlend = thumbState ? Math.max(0, Math.min(1, thumbState.blend)) : 0;
      if (thumbState && thumbState.canvas && thumbState.key && thumbBlend > 0.01) {
        updateThumbBlurCache(
          thumbState.canvas,
          thumbState.key,
          Boolean(thumbState.isDarkCard)
        );
      }
      if (thumbCrossFade < 1) {
        thumbCrossFade = Math.min(1, thumbCrossFade + dt * 4.5);
      }

      if (!prefersReducedMotion && thumbBlend < 0.05) {
        moodClock += dt;
      }
      const moodPhase = prefersReducedMotion ? 0 : (moodClock / 2.8) % 4.0;
      if (heroPalettePhaseRef) {
        heroPalettePhaseRef.current = moodPhase;
      }
      const mood = sampleHeroMood(moodPhase);

      const worksAmt = worksIntroRef ? Math.max(0, Math.min(1, worksIntroRef.current)) : 0;
      const heroAmt = heroGlitchRef ? Math.max(0, Math.min(1, heroGlitchRef.current)) : 0;
      const wallGraphicAmt = heroAmt * (1 - worksAmt) * (1 - thumbBlend);
      const moodStrength = 0.78 + Math.max(heroAmt, worksAmt * 0.85) * 0.22;

      if (mood.graphicMode === 'wordmark' && wallGraphicAmt > 0.005) {
        drawWordmarkTexture(t);
      }

      // Speed-matched exponential follow so slow drifts stay silky and fast flicks track cursor speed immediately
      if (prefersReducedMotion) {
        lookX = 0;
        lookY = 0;
      } else {
        const dx = lookTargetX - lookX;
        const dy = lookTargetY - lookY;
        const dist = Math.hypot(dx, dy);
        const followRate = 7.5 + Math.min(16.0, dist * 16.0);
        const alpha = 1 - Math.exp(-followRate * dt);
        lookX += dx * alpha;
        lookY += dy * alpha;
      }

      gl.uniform2f(loc.res, canvas.width, canvas.height);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.time, t);
      gl.uniform2f(loc.look, lookX, lookY);
      gl.uniform3f(loc.primary, mood.primary[0] / 255, mood.primary[1] / 255, mood.primary[2] / 255);
      gl.uniform3f(loc.secondary, mood.secondary[0] / 255, mood.secondary[1] / 255, mood.secondary[2] / 255);
      gl.uniform3f(loc.highlight, mood.highlight[0] / 255, mood.highlight[1] / 255, mood.highlight[2] / 255);
      gl.uniform3f(loc.glow, mood.glow[0] / 255, mood.glow[1] / 255, mood.glow[2] / 255);
      gl.uniform1f(loc.wallGraphicAmt, wallGraphicAmt);
      gl.uniform1f(loc.graphicMode, mood.graphicMode === 'wordmark' ? 1.0 : 0.0);
      gl.uniform1f(loc.moodStrength, moodStrength);
      gl.uniform1f(loc.thumbBlend, thumbBlend);
      gl.uniform1f(loc.thumbFade, hasPrevThumb ? thumbCrossFade : 1.0);
      gl.uniform1f(loc.hasThumb, hasThumb ? 1.0 : 0.0);
      gl.uniform1f(loc.hasPrevThumb, hasPrevThumb ? 1.0 : 0.0);

      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('mousemove', handlePointerMove);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('mouseleave', handlePointerReset);
      window.removeEventListener('blur', handlePointerReset);
      gl.deleteTexture(wordTex);
      gl.deleteTexture(logoTex);
      gl.deleteTexture(thumbTex);
      gl.deleteTexture(prevThumbTex);
      gl.deleteBuffer(quadBuf);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [wrapperRef, heroGlitchRef, heroPalettePhaseRef, worksIntroRef, activeCardThumbRef]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      style={{ opacity: 1 }}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030306]"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
