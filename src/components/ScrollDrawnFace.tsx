import React, { useEffect, useRef } from 'react';

/**
 * Scroll-driven live portrait drawing of the exact rim-lit face silhouette
 * from /assets/aistudio/image_8d50dfd1.png for the Home page "About Me" section.
 * As the user scrolls up or down, the face draws itself directly in front of the user.
 */
export const ScrollDrawnFace: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 360;
    const H = 432;
    canvas.width = W;
    canvas.height = H;

    let isDisposed = false;
    let rafId: number | null = null;

    // Precomputed pixel buffers from the exact cropped face image
    let sourceRGB: Uint8ClampedArray | null = null;
    let pixelOrder: Float32Array | null = null;
    let pixelLum: Float32Array | null = null;
    let activeIndices: Int32Array | null = null;
    let outputImageData: ImageData | null = null;

    let currentProgress = 0;
    let targetProgress = 0;
    let lastRenderedProgress = -1;

    const computeScrollTarget = () => {
      if (!container) return 0;
      const rect = container.getBoundingClientRect();
      const vh = window.innerHeight || 800;

      // Center of the face container relative to the viewport
      const elementCenter = rect.top + rect.height * 0.5;
      // Ideal viewing sweet spot slightly above dead-center of viewport
      const sweetSpotY = vh * 0.48;
      const dist = Math.abs(elementCenter - sweetSpotY);

      // Starts drawing as soon as the section enters the viewport (scrolling down OR scrolling up)
      // and completes 100% right in front of the user near the center of the screen.
      const maxRange = vh * 0.48;
      const fullZone = vh * 0.05;

      if (dist <= fullZone) return 1;
      if (dist >= maxRange) return 0;

      const raw = 1 - (dist - fullZone) / (maxRange - fullZone);
      return Math.max(0, Math.min(1, raw));
    };

    const drawFrame = () => {
      if (isDisposed) return;

      // Smoothly interpolate toward target scroll progress so every scroll tick visibly draws
      const diff = targetProgress - currentProgress;
      if (Math.abs(diff) > 0.0008) {
        currentProgress += diff * 0.14;
      } else {
        currentProgress = targetProgress;
      }

      if (
        sourceRGB &&
        pixelOrder &&
        pixelLum &&
        activeIndices &&
        outputImageData &&
        Math.abs(currentProgress - lastRenderedProgress) > 0.0005
      ) {
        lastRenderedProgress = currentProgress;
        const out = outputImageData.data;

        // Fill base background with #020202
        for (let p = 0; p < out.length; p += 4) {
          out[p] = 2;
          out[p + 1] = 2;
          out[p + 2] = 2;
          out[p + 3] = 255;
        }

        const pNow = currentProgress;
        const frontierWidth = 0.045;
        const count = activeIndices.length;

        for (let k = 0; k < count; k++) {
          const idx = activeIndices[k];
          const ord = pixelOrder[idx];

          if (ord <= pNow) {
            const p4 = idx * 4;
            let r = sourceRGB[p4];
            let g = sourceRGB[p4 + 1];
            let b = sourceRGB[p4 + 2];

            // Active drawing pen-tip glow right along the current scroll frontier
            const delta = pNow - ord;
            if (delta < frontierWidth && pNow < 0.995) {
              const tipFactor = 1 - delta / frontierWidth;
              const lum = pixelLum[idx];
              const boost = tipFactor * lum * 185;
              r = Math.min(255, r + boost);
              g = Math.min(255, g + boost);
              b = Math.min(255, b + boost);
            }

            out[p4] = r;
            out[p4 + 1] = g;
            out[p4 + 2] = b;
            out[p4 + 3] = 255;
          }
        }

        ctx.putImageData(outputImageData, 0, 0);
      }

      if (Math.abs(targetProgress - currentProgress) > 0.0008) {
        rafId = requestAnimationFrame(drawFrame);
      } else {
        rafId = null;
      }
    };

    const scheduleRender = () => {
      targetProgress = computeScrollTarget();
      if (rafId === null && !isDisposed) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    const img = new Image();
    img.src = '/assets/aistudio/image_8d50dfd1.png';
    img.onload = () => {
      if (isDisposed) return;

      const offscreen = document.createElement('canvas');
      offscreen.width = W;
      offscreen.height = H;
      const offCtx = offscreen.getContext('2d');
      if (!offCtx) return;

      // Crop strictly the exact face region [41%..87%] horizontally so no text or watermarks exist
      const sx = img.width * 0.41;
      const sy = img.height * 0.04;
      const sw = img.width * 0.46;
      const sh = img.height * 0.93;

      offCtx.fillStyle = '#020202';
      offCtx.fillRect(0, 0, W, H);
      offCtx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);

      const rawData = offCtx.getImageData(0, 0, W, H).data;
      const totalPixels = W * H;

      sourceRGB = new Uint8ClampedArray(rawData.length);
      pixelOrder = new Float32Array(totalPixels);
      pixelLum = new Float32Array(totalPixels);
      outputImageData = ctx.createImageData(W, H);

      const tempIndices: number[] = [];

      // Center of the head profile for continuous counter-clockwise contour tracing:
      // Crown -> Forehead -> Nose -> Lips -> Chin -> Neck -> Shoulder -> Nape -> Hair Bun -> Crown
      const cx = W * 0.52;
      const cy = H * 0.53;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const idx = y * W + x;
          const p4 = idx * 4;

          // Edge vignette fade so the face blends seamlessly into #020202
          const nx = (x / W - 0.52) / 0.48;
          const ny = (y / H - 0.5) / 0.5;
          const radialDist = Math.sqrt(nx * nx + ny * ny);
          const edgeFade = Math.max(
            0,
            Math.min(1, 1 - Math.max(0, radialDist - 0.72) / 0.28)
          );
          const bottomFade = y > H * 0.88 ? 1 - (y - H * 0.88) / (H * 0.12) : 1;
          const mask = edgeFade * Math.max(0, bottomFade);

          const r = Math.round(rawData[p4] * mask);
          const g = Math.round(rawData[p4 + 1] * mask);
          const b = Math.round(rawData[p4 + 2] * mask);

          sourceRGB[p4] = Math.max(2, r);
          sourceRGB[p4 + 1] = Math.max(2, g);
          sourceRGB[p4 + 2] = Math.max(2, b);
          sourceRGB[p4 + 3] = 255;

          const maxChannel = Math.max(r, g, b);
          if (maxChannel > 4) {
            tempIndices.push(idx);
            const lum = maxChannel / 255;
            pixelLum[idx] = lum;

            // Counter-clockwise angle starting from the top crown (-PI/2)
            // down the front facial profile (forehead -> nose -> lips -> chin -> neck)
            // and up the back (shoulder -> nape -> hair bun -> crown)
            const dx = x - cx;
            const dy = y - cy;
            let angle = Math.atan2(dy, dx); // [-PI, PI]
            // Shift so top (-PI/2) is 0 and counter-clockwise (decreasing angle) increases progress
            let ccw = -Math.PI / 2 - angle;
            while (ccw < 0) ccw += Math.PI * 2;
            while (ccw >= Math.PI * 2) ccw -= Math.PI * 2;

            const angularNorm = ccw / (Math.PI * 2); // 0..1 around the face contour
            // Bright rim-lit contour line draws slightly ahead of softer interior shading
            const ord = Math.max(
              0.001,
              Math.min(1, angularNorm * 0.88 + (1 - lum) * 0.12)
            );
            pixelOrder[idx] = ord;
          } else {
            pixelOrder[idx] = 2; // background
          }
        }
      }

      activeIndices = new Int32Array(tempIndices);

      // Start from 0 and animate to the current scroll position immediately
      currentProgress = 0;
      lastRenderedProgress = -1;
      scheduleRender();
    };

    window.addEventListener('scroll', scheduleRender, { passive: true });
    window.addEventListener('resize', scheduleRender, { passive: true });

    return () => {
      isDisposed = true;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      window.removeEventListener('scroll', scheduleRender);
      window.removeEventListener('resize', scheduleRender);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="scroll-drawn-face-root relative w-full max-w-[320px] sm:max-w-[360px] aspect-[5/6] overflow-hidden rounded-2xl bg-[#020202] flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        aria-label="About Me silhouette portrait"
        className="w-full h-full object-contain select-none pointer-events-none"
      />
    </div>
  );
};
