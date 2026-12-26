import React, { useEffect, useRef } from 'react';

interface HeroMatrixBackgroundProps {
  /** Ref controlled by HomePage's fade opacity (0 = hidden, 1 = visible) */
  wrapperRef?: React.RefObject<HTMLDivElement | null>;
}

interface MosaicTile {
  col: number;
  row: number;
  spanCols: number;
  spanRows: number;
  hue: 'cobalt' | 'deepBlue' | 'slate' | 'silver' | 'charcoal';
  baseAlpha: number;
  phase: number;
  speed: number;
  hasScan: boolean;
}

const GRID_COLS = 22;
const GRID_ROWS = 12;

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildMosaicTiles(): MosaicTile[] {
  const rand = seededRandom(42079);
  const tiles: MosaicTile[] = [];

  // Rich clustered architectural wall inspired by the reference dark-grid mosaic
  for (let i = 0; i < 68; i++) {
    const col = Math.floor(rand() * GRID_COLS);
    const row = Math.floor(rand() * GRID_ROWS);
    const spanCols = rand() > 0.72 ? 2 : 1;
    const spanRows = rand() > 0.62 ? (rand() > 0.85 ? 3 : 2) : 1;

    // Bias vibrant cobalt & royal blue tiles slightly right-of-center and around the focal middle
    const distFromCenter = Math.abs(col / GRID_COLS - 0.56);
    const pick = rand();
    let hue: MosaicTile['hue'] = 'charcoal';
    if (pick < (distFromCenter < 0.24 ? 0.34 : 0.14)) {
      hue = 'cobalt';
    } else if (pick < (distFromCenter < 0.24 ? 0.56 : 0.30)) {
      hue = 'deepBlue';
    } else if (pick < 0.64) {
      hue = 'slate';
    } else if (pick < 0.78) {
      hue = 'silver';
    }

    tiles.push({
      col,
      row,
      spanCols,
      spanRows,
      hue,
      baseAlpha:
        hue === 'cobalt'
          ? 0.28 + rand() * 0.34
          : hue === 'deepBlue'
          ? 0.26 + rand() * 0.32
          : hue === 'silver'
          ? 0.14 + rand() * 0.18
          : hue === 'slate'
          ? 0.16 + rand() * 0.20
          : 0.14 + rand() * 0.14,
      phase: rand() * Math.PI * 2,
      speed: 0.45 + rand() * 0.85,
      hasScan: rand() > 0.74,
    });
  }

  return tiles;
}

const TILE_PALETTE: Record<MosaicTile['hue'], [number, number, number]> = {
  cobalt: [46, 108, 224],
  deepBlue: [24, 58, 146],
  slate: [58, 68, 86],
  silver: [122, 134, 152],
  charcoal: [32, 36, 44],
};

export const HeroMatrixBackground: React.FC<HeroMatrixBackgroundProps> = ({
  wrapperRef,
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

    const tiles = buildMosaicTiles();
    let rafId = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let mouseX = 0;
    let mouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;
    const startTime = performance.now();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const handlePointerMove = (e: PointerEvent) => {
      mouseX = (e.clientX / Math.max(1, width) - 0.5) * 2;
      mouseY = (e.clientY / Math.max(1, height) - 0.5) * 2;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    /**
     * Maps normalized grid coordinates (u, v in [0..1]) onto a wide concave
     * curved cyclorama wall with subtle barrel depth matching the reference.
     */
    const project = (
      u: number,
      v: number,
      mx: number,
      my: number,
      out: { x: number; y: number }
    ) => {
      const nx = (u - 0.5) * 2.18;
      const ny = (v - 0.5) * 2.18;
      const r2 = nx * nx * 0.42 + ny * ny * 0.65;
      // Smooth concave inward bow toward edges
      const barrel = 1.0 - 0.145 * r2 + 0.022 * r2 * r2;
      // Subtle 3D tilt following cursor
      const tiltX = nx * 0.028 * my;
      const px = nx * barrel + tiltX - mx * 0.045;
      const py = ny * barrel * (1.0 - 0.055 * Math.abs(nx)) - my * 0.032;

      out.x = width * 0.5 + px * width * 0.52;
      out.y = height * 0.5 + py * height * 0.52;
    };

    const p0 = { x: 0, y: 0 };
    const p1 = { x: 0, y: 0 };
    const p2 = { x: 0, y: 0 };
    const p3 = { x: 0, y: 0 };

    const drawQuad = (
      u0: number,
      v0: number,
      u1: number,
      v1: number,
      mx: number,
      my: number
    ) => {
      project(u0, v0, mx, my, p0);
      project(u1, v0, mx, my, p1);
      project(u1, v1, mx, my, p2);
      project(u0, v1, mx, my, p3);
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.lineTo(p3.x, p3.y);
      ctx.closePath();
    };

    const renderFrame = (now: number) => {
      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.001;

      // Skip expensive drawing if parent wrapper is faded out during later scroll sections
      if (wrapperRef?.current && parseFloat(wrapperRef.current.style.opacity || '1') <= 0.005) {
        rafId = requestAnimationFrame(renderFrame);
        return;
      }

      smoothMouseX += (mouseX - smoothMouseX) * 0.045;
      smoothMouseY += (mouseY - smoothMouseY) * 0.045;

      // 1. Deep dark base + rich cobalt/indigo radial cyclorama glow
      ctx.fillStyle = '#030407';
      ctx.fillRect(0, 0, width, height);

      const coreGlow = ctx.createRadialGradient(
        width * (0.56 - smoothMouseX * 0.04),
        height * (0.48 - smoothMouseY * 0.03),
        Math.min(width, height) * 0.05,
        width * 0.54,
        height * 0.5,
        Math.max(width, height) * 0.68
      );
      coreGlow.addColorStop(0, 'rgba(34, 72, 168, 0.24)');
      coreGlow.addColorStop(0.38, 'rgba(18, 36, 92, 0.16)');
      coreGlow.addColorStop(0.75, 'rgba(6, 9, 18, 0.06)');
      coreGlow.addColorStop(1, 'rgba(2, 2, 4, 0)');
      ctx.fillStyle = coreGlow;
      ctx.fillRect(0, 0, width, height);

      // Slow continuous horizontal drift across the curved wall
      const driftCols = (t * 0.28) % GRID_COLS;

      // 2. Animated vertical light columns sweeping gently along the wall
      for (let b = 0; b < 3; b++) {
        const bandU = ((t * (0.045 + b * 0.015) + b * 0.34) % 1.3) - 0.15;
        const bandWidth = 0.08 + b * 0.025;
        drawQuad(bandU, 0, bandU + bandWidth, 1, smoothMouseX, smoothMouseY);
        const grad = ctx.createLinearGradient(p0.x, p0.y, p1.x, p1.y);
        const alpha = b === 0 ? 0.10 : b === 1 ? 0.07 : 0.05;
        grad.addColorStop(0, 'rgba(42, 102, 224, 0)');
        grad.addColorStop(0.5, `rgba(42, 102, 224, ${alpha})`);
        grad.addColorStop(1, 'rgba(42, 102, 224, 0)');
        ctx.fillStyle = grad;
        ctx.fill();
      }

      // 3. Drifting luminous mosaic tiles (cobalt / deep blue / slate / silver / charcoal)
      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];
        const rawCol = (tile.col + driftCols) % GRID_COLS;
        const u0 = rawCol / GRID_COLS;
        const u1 = (rawCol + tile.spanCols) / GRID_COLS;
        const v0 = tile.row / GRID_ROWS;
        const v1 = (tile.row + tile.spanRows) / GRID_ROWS;

        // Avoid wrapping glitches across seam edge
        if (u1 > 1.04) continue;

        const breathe = 0.55 + 0.45 * Math.sin(t * tile.speed + tile.phase);
        const edgeFade = Math.sin(Math.max(0, Math.min(1, (u0 + u1) * 0.5)) * Math.PI);
        const alpha = tile.baseAlpha * breathe * (0.28 + 0.72 * edgeFade);
        if (alpha <= 0.01) continue;

        const [r, g, b] = TILE_PALETTE[tile.hue];
        drawQuad(u0, v0, u1, v1, smoothMouseX, smoothMouseY);

        const grad = ctx.createLinearGradient(p0.x, p0.y, p2.x, p2.y);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${(alpha * 1.12).toFixed(3)})`);
        grad.addColorStop(0.55, `rgba(${r}, ${g}, ${b}, ${(alpha * 0.62).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${Math.max(8, r - 18)}, ${Math.max(10, g - 22)}, ${Math.max(14, b - 28)}, ${(alpha * 0.28).toFixed(3)})`);
        ctx.fillStyle = grad;
        ctx.fill();

        // Subtle inner scan highlight gliding down selected tiles
        if (tile.hasScan && alpha > 0.1) {
          const scanV = v0 + ((t * 0.22 + tile.phase) % 1) * (v1 - v0);
          const scanH = (v1 - v0) * 0.16;
          drawQuad(u0, scanV, u1, Math.min(v1, scanV + scanH), smoothMouseX, smoothMouseY);
          ctx.fillStyle = `rgba(210, 228, 255, ${(alpha * 0.22).toFixed(3)})`;
          ctx.fill();
        }

        // Crisp subtle hairline border framing active tiles
        drawQuad(u0, v0, u1, v1, smoothMouseX, smoothMouseY);
        ctx.strokeStyle = `rgba(180, 205, 255, ${(alpha * 0.34).toFixed(3)})`;
        ctx.lineWidth = 0.75;
        ctx.stroke();
      }

      // 4. Fine Concave Curved Perspective Grid Lines (horizontal & vertical)
      const subSteps = 28;
      const fracDriftU = (driftCols % 1) / GRID_COLS;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.088)';
      ctx.lineWidth = 0.85;

      // Vertical warped grid lines (slowly drifting horizontally)
      for (let c = -1; c <= GRID_COLS + 1; c++) {
        const u = c / GRID_COLS + fracDriftU;
        if (u < -0.05 || u > 1.05) continue;
        ctx.beginPath();
        for (let s = 0; s <= subSteps; s++) {
          const v = s / subSteps;
          project(u, v, smoothMouseX, smoothMouseY, p0);
          if (s === 0) ctx.moveTo(p0.x, p0.y);
          else ctx.lineTo(p0.x, p0.y);
        }
        ctx.stroke();
      }

      // Horizontal warped grid lines
      for (let r = 0; r <= GRID_ROWS; r++) {
        const v = r / GRID_ROWS;
        ctx.beginPath();
        for (let s = 0; s <= subSteps; s++) {
          const u = s / subSteps;
          project(u, v, smoothMouseX, smoothMouseY, p0);
          if (s === 0) ctx.moveTo(p0.x, p0.y);
          else ctx.lineTo(p0.x, p0.y);
        }
        ctx.stroke();
      }

      // Fine sub-grid lines inside the concave dome for authentic technical density
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.032)';
      ctx.lineWidth = 0.6;
      for (let c = -1; c <= GRID_COLS; c++) {
        const u = (c + 0.5) / GRID_COLS + fracDriftU;
        if (u < -0.02 || u > 1.02) continue;
        ctx.beginPath();
        for (let s = 0; s <= subSteps; s++) {
          project(u, s / subSteps, smoothMouseX, smoothMouseY, p0);
          if (s === 0) ctx.moveTo(p0.x, p0.y);
          else ctx.lineTo(p0.x, p0.y);
        }
        ctx.stroke();
      }
      for (let r = 0; r < GRID_ROWS; r++) {
        const v = (r + 0.5) / GRID_ROWS;
        ctx.beginPath();
        for (let s = 0; s <= subSteps; s++) {
          project(s / subSteps, v, smoothMouseX, smoothMouseY, p0);
          if (s === 0) ctx.moveTo(p0.x, p0.y);
          else ctx.lineTo(p0.x, p0.y);
        }
        ctx.stroke();
      }

      // 5. Crisp rhythmic '+' crosshairs at grid intersections
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.30)';
      ctx.lineWidth = 1.0;
      const arm = 5;
      for (let c = 1; c < GRID_COLS; c += 3) {
        const u = c / GRID_COLS + fracDriftU;
        if (u < 0.02 || u > 0.98) continue;
        for (let r = 1; r < GRID_ROWS; r += 3) {
          const v = r / GRID_ROWS;
          project(u, v, smoothMouseX, smoothMouseY, p0);
          ctx.beginPath();
          ctx.moveTo(p0.x - arm, p0.y);
          ctx.lineTo(p0.x + arm, p0.y);
          ctx.moveTo(p0.x, p0.y - arm);
          ctx.lineTo(p0.x, p0.y + arm);
          ctx.stroke();
        }
      }

      // 6. Soft outer edge vignette so top nav & far corners stay deep and crisp
      const vignette = ctx.createRadialGradient(
        width * 0.5,
        height * 0.5,
        Math.min(width, height) * 0.28,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      vignette.addColorStop(0, 'rgba(2, 2, 4, 0)');
      vignette.addColorStop(0.7, 'rgba(2, 3, 6, 0.24)');
      vignette.addColorStop(1, 'rgba(1, 1, 3, 0.72)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, width, height);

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
  }, [wrapperRef]);

  return (
    <div
      ref={wrapperRef}
      aria-hidden="true"
      style={{ opacity: 1 }}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#030407]"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
};
