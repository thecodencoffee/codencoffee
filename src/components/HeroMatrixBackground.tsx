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

interface HeroMatrixBackgroundProps {
  /** Ref controlled by HomePage's fade opacity (0 = hidden, 1 = visible) */
  wrapperRef?: React.RefObject<HTMLDivElement | null>;
  /** Optional 0..1 ref enabling full-intensity hero mode strictly on the top Home hero */
  heroGlitchRef?: React.MutableRefObject<number>;
  /** Shared real-time mood cycle phase ref (0..4) synced with CoffeeCup3D */
  heroPalettePhaseRef?: React.MutableRefObject<number>;
  /** Optional 0..1 ref hiding competing wall wordmarks/logos during the WORKS intro beat */
  worksIntroRef?: React.MutableRefObject<number>;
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

    const renderFrame = (now: number) => {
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

      // Instant crisp scene snap every 2.8s cycling STRICTLY between:
      // 0: Indigo-Violet (Logo columns) -> 1: Monochrome Silver (CODENCOFFEE wall)
      // 2: Emerald Green (Logo columns) -> 3: Deep Teal-Cyan (CODENCOFFEE wall)
      const moodPhase = prefersReducedMotion ? 0 : (t / 2.8) % 4.0;
      if (heroPalettePhaseRef) {
        heroPalettePhaseRef.current = moodPhase;
      }
      const mood = sampleHeroMood(moodPhase);

      const worksAmt = worksIntroRef ? Math.max(0, Math.min(1, worksIntroRef.current)) : 0;
      const heroAmt = heroGlitchRef ? Math.max(0, Math.min(1, heroGlitchRef.current)) : 0;
      const wallGraphicAmt = heroAmt * (1 - worksAmt);

      const showLogoWall = mood.graphicMode === 'logo' && wallGraphicAmt > 0.02;
      const showWordmarkWall = mood.graphicMode === 'wordmark' && wallGraphicAmt > 0.02;
      const moodStrength = 0.72 + Math.max(heroAmt, worksAmt * 0.85) * 0.28;

      if (showWordmarkWall) {
        drawWordmarkLayer(t, mood.highlight);
      }

      // 1. Deep jet-black studio void + subtle centered mood cyclorama glow
      ctx.fillStyle = '#020204';
      ctx.fillRect(0, 0, width, height);

      const [gr, gg, gb] = mood.glow;
      const coreGlow = ctx.createRadialGradient(
        width * (0.5 - smoothMouseX * 0.03),
        height * (0.48 - smoothMouseY * 0.02),
        Math.min(width, height) * 0.04,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.74
      );
      coreGlow.addColorStop(0, `rgba(${gr}, ${gg}, ${gb}, ${(0.28 * moodStrength).toFixed(3)})`);
      coreGlow.addColorStop(
        0.48,
        `rgba(${Math.round(gr * 0.48)}, ${Math.round(gg * 0.48)}, ${Math.round(gb * 0.52)}, ${(0.14 * moodStrength).toFixed(3)})`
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
        const popZ = tunnelPulse + wave * tile.depthAmp * (0.45 + 0.55 * Math.max(heroAmt, worksAmt * 0.75));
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

      const [hr, hg, hb] = mood.highlight;

      const darkSubStroke = `rgba(${Math.round(92 + hr * 0.22)}, ${Math.round(96 + hg * 0.22)}, ${Math.round(104 + hb * 0.22)}, 0.14)`;
      const litSubStroke = `rgba(${Math.round(145 + hr * 0.38)}, ${Math.round(150 + hg * 0.38)}, ${Math.round(158 + hb * 0.38)}, 0.22)`;

      // 2. Render EVERY curved architectural LED square tile individually with batched paths & zero gradient churn
      for (let i = 0; i < activeTiles.length; i++) {
        const { tile, u0, u1, v0, v1, popZ, alpha } = activeTiles[i];
        const color =
          tile.tone === 'primary'
            ? mood.primary
            : tile.tone === 'highlight'
            ? mood.highlight
            : tile.tone === 'secondary'
            ? mood.secondary
            : ([10, 12, 16] as [number, number, number]);

        const [r, g, b] = color;
        const hasLogo = showLogoWall && (tile.col + tile.row) % 2 === 0;
        const needsClip = showWordmarkWall || hasLogo;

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
          ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${Math.min(0.84, alpha * 0.88).toFixed(3)})`;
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
  }, [wrapperRef, heroGlitchRef, heroPalettePhaseRef, worksIntroRef]);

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
