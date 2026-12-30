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
  // Scene 0: Indigo-Violet / Rose (image_a2e26620.png) — Logo emblem columns ONLY
  {
    primary: [92, 62, 232],
    secondary: [62, 34, 152],
    highlight: [198, 158, 255],
    glow: [78, 46, 178],
    cupDeep: [18, 12, 42],
    cupMain: [124, 72, 224],
    cupAccent: [232, 124, 210],
    graphicMode: 'logo',
  },
  // Scene 1: Monochrome Silver / B&W (image_fd033745.png) — Monumental CODENCOFFEE rows ONLY
  {
    primary: [168, 172, 180],
    secondary: [58, 62, 68],
    highlight: [246, 248, 255],
    glow: [118, 122, 132],
    cupDeep: [14, 16, 20],
    cupMain: [198, 204, 214],
    cupAccent: [255, 255, 255],
    graphicMode: 'wordmark',
  },
  // Scene 2: Vivid Emerald Green (image_dc2f045f.png) — Logo emblem columns ONLY
  {
    primary: [18, 172, 86],
    secondary: [10, 88, 46],
    highlight: [124, 255, 176],
    glow: [16, 138, 68],
    cupDeep: [6, 28, 16],
    cupMain: [26, 204, 108],
    cupAccent: [126, 255, 188],
    graphicMode: 'logo',
  },
  // Scene 3: Deep Teal-Cyan (image_6c2cbc94.png) — Monumental CODENCOFFEE rows ONLY
  {
    primary: [18, 128, 124],
    secondary: [10, 58, 64],
    highlight: [108, 240, 234],
    glow: [14, 102, 100],
    cupDeep: [6, 22, 24],
    cupMain: [32, 176, 168],
    cupAccent: [112, 248, 242],
    graphicMode: 'wordmark',
  },
];

/**
 * Shared real-time color mood cycle (0..4 switches INSTANTLY every ~2.8s):
 * Indigo-Violet (Logo) -> Monochrome Silver (Wordmark) -> Emerald Green (Logo) -> Deep Teal-Cyan (Wordmark)
 * Syncs the curved LED wall squares, active wall graphic, AND translucent glass 3D coffee cup in exact lockstep.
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

interface WallTile {
  col: number;
  row: number;
  tone: 'dark' | 'secondary' | 'primary' | 'highlight';
  baseAlpha: number;
  phase: number;
  depthSpeed: number;
  depthAmp: number;
  /** Direction for the scrolling logo column that this square belongs to */
  colDir: 1 | -1;
}

// Architectural uniform LED wall tile grid (matches the large square blocks in all 3 references!)
const TILE_COLS = 10;
const TILE_ROWS = 5;
const SUB_GRID = 4; // fine 4x4 internal hairline grid inside every single square tile

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildWallTiles(): WallTile[] {
  const rand = seededRandom(73219);
  const tiles: WallTile[] = [];

  for (let c = 0; c < TILE_COLS; c++) {
    const colDir: 1 | -1 = c % 2 === 0 ? -1 : 1; // alternating UP / DOWN motion per column
    for (let r = 0; r < TILE_ROWS; r++) {
      const distCenter = Math.abs((c + 0.5) / TILE_COLS - 0.5);
      const pick = rand();

      let tone: WallTile['tone'] = 'dark';
      if (pick < (distCenter < 0.34 ? 0.34 : 0.22)) {
        tone = 'primary';
      } else if (pick < (distCenter < 0.38 ? 0.62 : 0.48)) {
        tone = 'secondary';
      } else if (pick < 0.74) {
        tone = 'highlight';
      }

      tiles.push({
        col: c,
        row: r,
        tone,
        baseAlpha:
          tone === 'primary'
            ? 0.56 + rand() * 0.28
            : tone === 'highlight'
            ? 0.24 + rand() * 0.22
            : tone === 'secondary'
            ? 0.36 + rand() * 0.26
            : 0.14 + rand() * 0.12,
        phase: rand() * Math.PI * 2,
        depthSpeed: 0.45 + rand() * 0.65,
        depthAmp: tone === 'dark' ? 0.0 : 0.032 + rand() * 0.088,
        colDir,
      });
    }
  }
  return tiles;
}

/**
 * Draws ONLY the codencoffee cup-code emblem (crisp geometric stroke) clipped cleanly inside an LED wall square.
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

  ctx.lineWidth = 2.05;
  ctx.beginPath();
  ctx.arc(16, 16, 14, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(11, 7.5);
  ctx.lineTo(12.5, 5.5);
  ctx.moveTo(15.5, 7.5);
  ctx.lineTo(17, 5.5);
  ctx.stroke();

  ctx.lineWidth = 2.05;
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

  ctx.lineWidth = 1.65;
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

function createHalftonePattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 6;
  tile.height = 6;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  // Fine tactile stadium LED pixel dot-matrix inside every lit wall square
  tctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  tctx.fillRect(0, 0, 6, 1);
  tctx.fillRect(0, 0, 1, 6);
  tctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  tctx.fillRect(2, 2, 2, 2);

  return ctx.createPattern(tile, 'repeat');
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
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const tiles = buildWallTiles();
    const halftonePattern = createHalftonePattern(ctx);

    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mouseX = 0;
    let mouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;
    const startTime = performance.now();

    // Offscreen canvas for monumental tilted / alternating-row CODENCOFFEE LED graphic (Scenes 1 & 3)
    const wordCanvas = document.createElement('canvas');
    const wordCtx = wordCanvas.getContext('2d');

    // Offscreen pre-blurred canvases for projecting the active card thumbnail BIG behind the curved LED wall
    const thumbBlurCanvas = document.createElement('canvas');
    thumbBlurCanvas.width = 256;
    thumbBlurCanvas.height = 176;
    const thumbBlurCtx = thumbBlurCanvas.getContext('2d');

    const prevThumbBlurCanvas = document.createElement('canvas');
    prevThumbBlurCanvas.width = 256;
    prevThumbBlurCanvas.height = 176;
    const prevThumbBlurCtx = prevThumbBlurCanvas.getContext('2d');

    let lastThumbKey = '';
    let hasThumb = false;
    let hasPrevThumb = false;
    let thumbCrossFade = 1;
    let moodClock = 0;
    let lastFrameNow = performance.now();

    let cachedVignette: CanvasGradient | null = null;
    let cachedPhraseW = 240;
    let cachedFontSize = 52;
    let lastWordDrawT = -1;
    let lastWordRgbKey = '';

    const activeTiles: {
      tile: WallTile;
      u0: number;
      u1: number;
      v0: number;
      v1: number;
      popZ: number;
      alpha: number;
    }[] = tiles.map((tile) => ({
      tile,
      u0: 0,
      u1: 0,
      v0: 0,
      v1: 0,
      popZ: 0,
      alpha: 0,
    }));

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      // Dark atmospheric LED wall renders crisply at DPR 1.0 with 75% less GPU/CPU fill-rate
      dpr = Math.min(window.devicePixelRatio || 1, 1.0);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      cachedVignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.28,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      cachedVignette.addColorStop(0, 'rgba(2, 2, 4, 0)');
      cachedVignette.addColorStop(0.7, 'rgba(2, 3, 6, 0.24)');
      cachedVignette.addColorStop(1, 'rgba(1, 1, 3, 0.76)');

      wordCanvas.width = Math.max(384, Math.min(640, Math.floor(width * 0.45)));
      wordCanvas.height = Math.max(192, Math.min(360, Math.floor(height * 0.45)));
      cachedFontSize = Math.round(Math.max(28, wordCanvas.width * 0.105));
      if (wordCtx) {
        wordCtx.font = `900 ${cachedFontSize}px "Archivo", "Helvetica Neue", Arial, sans-serif`;
        cachedPhraseW = Math.max(60, wordCtx.measureText('CODENCOFFEE   ').width);
      }
      lastWordDrawT = -1;
    };

    resize();

    const handlePointerMove = (e: PointerEvent) => {
      mouseX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      mouseY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    /**
     * Deep concave curved amphitheater projection matching the curved LED monolith wall
     * seen in image_fd033745.png, image_dc2f045f.png, and image_6c2cbc94.png.
     */
    const project = (
      u: number,
      v: number,
      popZ: number,
      mx: number,
      my: number,
      out: { x: number; y: number }
    ) => {
      const nx = (u - 0.5) * 2.22;
      const ny = (v - 0.5) * 2.18;
      const r2 = nx * nx * 0.46 + ny * ny * 0.56;
      const curve = 1.0 - 0.195 * r2 + 0.036 * r2 * r2;
      const depthScale = 1.0 + popZ;
      const tiltX = nx * 0.032 * my;
      const px = (nx * curve + tiltX - mx * 0.045) * depthScale;
      const py = (ny * curve * (1.0 - 0.068 * Math.abs(nx)) - my * 0.032) * depthScale;

      out.x = width * 0.5 + px * width * 0.50;
      out.y = height * 0.5 + py * height * 0.50;
    };

    const pt = { x: 0, y: 0 };
    const pTL = { x: 0, y: 0 };
    const pBR = { x: 0, y: 0 };
    const pC = { x: 0, y: 0 };
    const pR = { x: 0, y: 0 };

    /** Traces a true curved quad along the concave dome so every single square bends naturally! */
    const traceCurvedQuad = (
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      popZ: number,
      mx: number,
      my: number,
      segs = 5
    ) => {
      ctx.beginPath();
      for (let i = 0; i <= segs; i++) {
        project(u0 + ((u1 - u0) * i) / segs, v0, popZ, mx, my, pt);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      for (let i = 1; i <= segs; i++) {
        project(u1, v0 + ((v1 - v0) * i) / segs, popZ, mx, my, pt);
        ctx.lineTo(pt.x, pt.y);
      }
      for (let i = 1; i <= segs; i++) {
        project(u1 - ((u1 - u0) * i) / segs, v1, popZ, mx, my, pt);
        ctx.lineTo(pt.x, pt.y);
      }
      for (let i = 1; i < segs; i++) {
        project(u0, v1 - ((v1 - v0) * i) / segs, popZ, mx, my, pt);
        ctx.lineTo(pt.x, pt.y);
      }
      ctx.closePath();
    };

    /** Updates the offscreen alternating-direction CODENCOFFEE graphic for Wordmark Scenes (1 & 3) */
    const drawWordmarkLayer = (t: number, rgb: [number, number, number]) => {
      if (!wordCtx) return;
      const rgbKey = `${rgb[0]},${rgb[1]},${rgb[2]}`;
      // Throttle wordmark offscreen redraw to ~24 fps (zero noticeable difference, huge CPU saving!)
      if (lastWordDrawT >= 0 && t - lastWordDrawT < 0.042 && lastWordRgbKey === rgbKey) {
        return;
      }
      lastWordDrawT = t;
      lastWordRgbKey = rgbKey;

      const cw = wordCanvas.width;
      const ch = wordCanvas.height;
      wordCtx.clearRect(0, 0, cw, ch);

      const [r, g, b] = rgb;
      wordCtx.save();
      wordCtx.translate(cw * 0.5, ch * 0.5);
      wordCtx.rotate((-6.5 * Math.PI) / 180);
      wordCtx.translate(-cw * 0.5, -ch * 0.5);

      wordCtx.font = `900 ${cachedFontSize}px "Archivo", "Helvetica Neue", Arial, sans-serif`;
      wordCtx.textAlign = 'left';
      wordCtx.textBaseline = 'middle';

      const phrase = 'CODENCOFFEE   ';
      const phraseW = cachedPhraseW;
      const rowCount = 5;
      const rowGap = ch * 0.235;
      const baseTop = ch * 0.04;

      for (let ri = 0; ri < rowCount; ri++) {
        const dir = ri % 2 === 0 ? -1 : 1;
        const speedPx = phraseW * 0.12;
        const rawOffset = ((t * speedPx * dir + ri * 170) % phraseW + phraseW) % phraseW;
        const y = baseTop + ri * rowGap;
        const rowAlpha = ri % 2 === 0 ? 0.92 : 0.62;
        wordCtx.fillStyle = `rgba(${r}, ${g}, ${b}, ${rowAlpha.toFixed(3)})`;

        for (let x = -phraseW * 1.5 + rawOffset; x < cw + phraseW * 1.2; x += phraseW) {
          wordCtx.fillText(phrase, x, y);
        }
      }
      wordCtx.restore();
    };

    /** Updates the small pre-blurred thumbnail cache once whenever the active card changes */
    const updateThumbBlurCache = (
      srcCanvas: HTMLCanvasElement,
      key: string,
      isDarkCard: boolean
    ) => {
      if (!thumbBlurCtx || key === lastThumbKey) return;
      if (hasThumb && prevThumbBlurCtx) {
        prevThumbBlurCtx.clearRect(0, 0, prevThumbBlurCanvas.width, prevThumbBlurCanvas.height);
        prevThumbBlurCtx.drawImage(thumbBlurCanvas, 0, 0);
        hasPrevThumb = true;
        thumbCrossFade = 0;
      } else {
        hasPrevThumb = false;
        thumbCrossFade = 1;
      }

      const dw = thumbBlurCanvas.width;
      const dh = thumbBlurCanvas.height;
      thumbBlurCtx.clearRect(0, 0, dw, dh);
      thumbBlurCtx.fillStyle = '#050507';
      thumbBlurCtx.fillRect(0, 0, dw, dh);

      // Cover-fit crop so the card thumbnail fills the entire curved LED wall with zero stretching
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

      lastThumbKey = key;
      hasThumb = true;
    };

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

      smoothMouseX += (mouseX - smoothMouseX) * 0.045;
      smoothMouseY += (mouseY - smoothMouseY) * 0.045;

      // Active card thumbnail state (freezes background color cycling while any card is shown!)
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
      const showThumbWall = hasThumb && thumbBlend > 0.01;

      // Freeze mood color cycling completely while cards are displayed so background stays calm
      // and ONLY the active card's big thumbnail drives the wall behind the curved grid!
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

      const showLogoWall = mood.graphicMode === 'logo' && wallGraphicAmt > 0.02;
      const showWordmarkWall = mood.graphicMode === 'wordmark' && wallGraphicAmt > 0.02;
      const moodStrength = 0.72 + Math.max(heroAmt, worksAmt * 0.85) * 0.28;

      if (showWordmarkWall) {
        drawWordmarkLayer(t, mood.highlight);
      }

      // Smoothly neutralize mood tile colors toward dark graphite while showing card thumbnails
      const lerpC = (a: number, b: number, k: number) => Math.round(a + (b - a) * k);
      const wallPrimary: [number, number, number] = [
        lerpC(mood.primary[0], 26, thumbBlend),
        lerpC(mood.primary[1], 28, thumbBlend),
        lerpC(mood.primary[2], 32, thumbBlend),
      ];
      const wallSecondary: [number, number, number] = [
        lerpC(mood.secondary[0], 16, thumbBlend),
        lerpC(mood.secondary[1], 17, thumbBlend),
        lerpC(mood.secondary[2], 20, thumbBlend),
      ];
      const wallHighlight: [number, number, number] = [
        lerpC(mood.highlight[0], 165, thumbBlend),
        lerpC(mood.highlight[1], 168, thumbBlend),
        lerpC(mood.highlight[2], 175, thumbBlend),
      ];
      const wallGlow: [number, number, number] = [
        lerpC(mood.glow[0], 12, thumbBlend),
        lerpC(mood.glow[1], 12, thumbBlend),
        lerpC(mood.glow[2], 15, thumbBlend),
      ];

      // 1. Deep jet-black studio void + subtle centered mood cyclorama glow
      ctx.fillStyle = '#020204';
      ctx.fillRect(0, 0, width, height);

      const [gr, gg, gb] = wallGlow;
      const coreGlow = ctx.createRadialGradient(
        width * (0.5 - smoothMouseX * 0.03),
        height * (0.48 - smoothMouseY * 0.02),
        Math.min(width, height) * 0.04,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.74
      );
      coreGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${(0.28 * moodStrength * (1 - thumbBlend * 0.65)).toFixed(3)})`);
      coreGlow.addColorStop(
        0.48,
        `rgba(${Math.round(gr * 0.48)}, ${Math.round(gg * 0.48)}, ${Math.round(gb * 0.52)}, ${(0.14 * moodStrength * (1 - thumbBlend * 0.65)).toFixed(3)})`
      );
      coreGlow.addColorStop(1, 'rgba(2, 2, 4, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, 0, width, height);

      const tunnelPulse = 0.012 * Math.sin(t * 0.6);

      const gapU = 0.0022;
      const gapV = 0.0038;

      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        const entry = activeTiles[i];
        const u0 = tile.col / TILE_COLS + gapU;
        const u1 = (tile.col + 1) / TILE_COLS - gapU;
        const v0 = tile.row / TILE_ROWS + gapV;
        const v1 = (tile.row + 1) / TILE_ROWS - gapV;
        const wave = 0.5 + 0.5 * Math.sin(t * tile.depthSpeed + tile.phase);
        const popZ = tunnelPulse + wave * tile.depthAmp * (0.45 + 0.55 * Math.max(heroAmt, worksAmt * 0.75)) * (1 - thumbBlend * 0.45);
        const edgeFade = Math.sin(((tile.col + 0.5) / TILE_COLS) * Math.PI);
        const alpha =
          tile.baseAlpha * (0.50 + 0.50 * wave) * (0.34 + 0.66 * edgeFade) * moodStrength;

        entry.tile = tile;
        entry.u0 = u0;
        entry.u1 = u1;
        entry.v0 = v0;
        entry.v1 = v1;
        entry.popZ = popZ;
        entry.alpha = alpha;
      }

      activeTiles.sort((a, b) => a.popZ - b.popZ);

      const [hr, hg, hb] = wallHighlight;

      const darkSubStroke = `rgba(${Math.round(92 + hr * 0.22)}, ${Math.round(96 + hg * 0.22)}, ${Math.round(104 + hb * 0.22)}, 0.14)`;
      const litSubStroke = `rgba(${Math.round(145 + hr * 0.38)}, ${Math.round(150 + hg * 0.38)}, ${Math.round(158 + hb * 0.38)}, 0.22)`;

      // 2. Render EVERY curved architectural LED square tile individually with batched paths & zero gradient churn
      for (let i = 0; i < activeTiles.length; i++) {
        const { tile, u0, u1, v0, v1, popZ, alpha } = activeTiles[i];
        const color =
          tile.tone === 'primary'
            ? wallPrimary
            : tile.tone === 'highlight'
            ? wallHighlight
            : tile.tone === 'secondary'
            ? wallSecondary
            : ([10, 12, 16] as [number, number, number]);

        const [r, g, b] = color;
        const hasLogo = showLogoWall && (tile.col + tile.row) % 2 === 0;
        const needsClip = showWordmarkWall || hasLogo || showThumbWall;

        // Soft recessed drop shadow behind popped-forward tiles
        if (popZ > 0.024 && tile.tone !== 'dark') {
          traceCurvedQuad(u0, v0, u1, v1, popZ * 0.35, smoothMouseX, smoothMouseY, 2);
          ctx.fillStyle = `rgba(0, 0, 0, ${Math.min(0.72, popZ * 4.4).toFixed(3)})`;
          ctx.fill();
        }

        traceCurvedQuad(u0, v0, u1, v1, popZ, smoothMouseX, smoothMouseY, 2);
        if (tile.tone === 'dark') {
          ctx.fillStyle = 'rgba(4, 6, 9, 0.95)';
        } else {
          const tileFillA = Math.min(0.84, alpha * 0.88) * (1 - thumbBlend * 0.72);
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${tileFillA.toFixed(3)})`;
        }
        ctx.fill();

        // Measure screen bounds of this square tile once
        project(u0, v0, popZ, smoothMouseX, smoothMouseY, pTL);
        project(u1, v1, popZ, smoothMouseX, smoothMouseY, pBR);
        const minX = Math.min(pTL.x, pBR.x) - 4;
        const minY = Math.min(pTL.y, pBR.y) - 4;
        const boxW = Math.abs(pBR.x - pTL.x) + 8;
        const boxH = Math.abs(pBR.y - pTL.y) + 8;

        if (needsClip) {
          ctx.save();
          ctx.clip();

          // - Active Card Thumbnail Wall: Big blurred card thumbnail bent across EVERY curved LED tile (matches Alche!)
          if (showThumbWall) {
            const centerU = (u0 + u1) * 0.5 - 0.5;
            const centerV = (v0 + v1) * 0.5 - 0.5;
            const radial = Math.max(0.28, 1.0 - (centerU * centerU * 1.45 + centerV * centerV * 1.25));
            const tileBoost =
              tile.tone === 'dark' ? 0.56 : tile.tone === 'secondary' ? 0.72 : 0.86;
            const baseThumbA = Math.min(0.88, thumbBlend * radial * tileBoost * 1.15);
            const sx = u0 * thumbBlurCanvas.width;
            const sy = v0 * thumbBlurCanvas.height;
            const sw = (u1 - u0) * thumbBlurCanvas.width;
            const sh = (v1 - v0) * thumbBlurCanvas.height;

            if (hasPrevThumb && thumbCrossFade < 1) {
              ctx.globalAlpha = baseThumbA * (1 - thumbCrossFade);
              ctx.drawImage(
                prevThumbBlurCanvas,
                sx,
                sy,
                sw,
                sh,
                pTL.x - 2,
                pTL.y - 2,
                pBR.x - pTL.x + 4,
                pBR.y - pTL.y + 4
              );
            }
            ctx.globalAlpha = baseThumbA * (hasPrevThumb ? thumbCrossFade : 1);
            ctx.drawImage(
              thumbBlurCanvas,
              sx,
              sy,
              sw,
              sh,
              pTL.x - 2,
              pTL.y - 2,
              pBR.x - pTL.x + 4,
              pBR.y - pTL.y + 4
            );
            ctx.globalAlpha = 1.0;
          }

          // - Wordmark Mode (Scenes 1 & 3): Monumental alternating-row CODENCOFFEE etched continuously across tiles
          if (showWordmarkWall) {
            ctx.globalAlpha =
              tile.tone === 'dark'
                ? 0.24 * wallGraphicAmt
                : Math.min(0.92, (0.36 + alpha * 0.82) * wallGraphicAmt);
            ctx.drawImage(
              wordCanvas,
              u0 * wordCanvas.width,
              v0 * wordCanvas.height,
              (u1 - u0) * wordCanvas.width,
              (v1 - v0) * wordCanvas.height,
              pTL.x - 2,
              pTL.y - 2,
              pBR.x - pTL.x + 4,
              pBR.y - pTL.y + 4
            );
            ctx.globalAlpha = 1.0;
          }

          // - Logo Mode (Scenes 0 & 2): Clean codencoffee cup-code emblems scrolling UP/DOWN per column INSIDE the tiles
          if (hasLogo) {
            const uCenter = (u0 + u1) * 0.5;
            const vSpan = v1 - v0;
            const scrollFrac = ((t * 0.42 * tile.colDir + tile.col * 0.31) % 1.0 + 1.0) % 1.0;
            const vBase = v0 + (scrollFrac - 0.5) * vSpan * 1.4;
            project(uCenter, vBase, popZ, smoothMouseX, smoothMouseY, pC);
            project(u1, vBase, popZ, smoothMouseX, smoothMouseY, pR);
            const embSize = Math.max(22, Math.abs(pR.x - pC.x) * 1.38);
            const embAlpha =
              (tile.tone === 'dark' ? 0.24 : 0.22 + alpha * 0.38) * wallGraphicAmt;
            drawCodeNCoffeeEmblem(
              ctx,
              pC.x,
              pC.y,
              embSize,
              `rgba(${hr}, ${hg}, ${hb}, ${Math.min(0.72, embAlpha).toFixed(3)})`
            );
          }

          ctx.restore();
        }

        // Fine LED dot-matrix pixel texture inside every lit square
        if (halftonePattern && tile.tone !== 'dark') {
          ctx.globalAlpha = Math.min(0.85, 0.36 + alpha * 0.62);
          ctx.fillStyle = halftonePattern;
          ctx.fillRect(minX, minY, boxW, boxH);
          ctx.globalAlpha = 1.0;
        }

        // Batched internal 4x4 architectural hairline sub-grid (1 draw call per tile instead of 6!)
        ctx.strokeStyle = tile.tone === 'dark' ? darkSubStroke : litSubStroke;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let sc = 1; sc < SUB_GRID; sc++) {
          const su = u0 + ((u1 - u0) * sc) / SUB_GRID;
          for (let k = 0; k <= 2; k++) {
            project(su, v0 + ((v1 - v0) * k) / 2, popZ, smoothMouseX, smoothMouseY, pt);
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
        }
        for (let sr = 1; sr < SUB_GRID; sr++) {
          const sv = v0 + ((v1 - v0) * sr) / SUB_GRID;
          for (let k = 0; k <= 2; k++) {
            project(u0 + ((u1 - u0) * k) / 2, sv, popZ, smoothMouseX, smoothMouseY, pt);
            if (k === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
        }
        ctx.stroke();

        // Thick crisp dark structural mullion seam + subtle bright rim on popped tiles
        traceCurvedQuad(u0, v0, u1, v1, popZ, smoothMouseX, smoothMouseY, 2);
        ctx.strokeStyle = 'rgba(2, 3, 6, 0.94)';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.strokeStyle =
          tile.tone === 'dark'
            ? 'rgba(255, 255, 255, 0.06)'
            : `rgba(${hr}, ${hg}, ${hb}, ${(0.14 + popZ * 2.1 * alpha).toFixed(3)})`;
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // 3. Minimal crisp '+' crosshairs strictly on major curved tile intersections (1 batched stroke call!)
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
      ctx.lineWidth = 1.05;
      const arm = 4.5;
      ctx.beginPath();
      for (let c = 1; c < TILE_COLS; c++) {
        const u = c / TILE_COLS;
        for (let r = 1; r < TILE_ROWS; r++) {
          if ((c + r) % 2 !== 0) continue;
          const v = r / TILE_ROWS;
          project(u, v, tunnelPulse + 0.008, smoothMouseX, smoothMouseY, pt);
          ctx.moveTo(pt.x - arm, pt.y);
          ctx.lineTo(pt.x + arm, pt.y);
          ctx.moveTo(pt.x, pt.y - arm);
          ctx.lineTo(pt.x, pt.y + arm);
        }
      }
      ctx.stroke();

      // 4. Cached outer edge vignette (zero per-frame gradient allocation)
      if (cachedVignette) {
        ctx.fillStyle = cachedVignette;
        ctx.fillRect(0, 0, width, height);
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', handlePointerMove);
    };
  }, [wrapperRef, heroGlitchRef, heroPalettePhaseRef, worksIntroRef, activeCardThumbRef]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      style={{ opacity: 1 }}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#020204]"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
