import React, { useEffect, useRef } from 'react';

interface Point3D {
  x: number;
  y: number;
  z: number;
  group: 'sphere' | 'cradle';
  phase: number;
}

/**
 * Recreates the centered 3D animated white particle-dot orb and cradling dot streams
 * with a luminous white core glow, strictly for the Social page.
 */
export const SocialDotOrb: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Generate 3D points:
    // 1) Central Fibonacci lattice dot sphere
    // 2) Cradling lower helical dot ribbons wrapping around the sphere from below
    const points: Point3D[] = [];
    const sphereCount = 680;
    const sphereRadius = 118;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));

    for (let i = 0; i < sphereCount; i++) {
      const yNorm = 1 - (i / (sphereCount - 1)) * 2; // 1 to -1
      const rSlice = Math.sqrt(1 - yNorm * yNorm);
      const theta = goldenAngle * i;

      points.push({
        x: Math.cos(theta) * rSlice * sphereRadius,
        y: yNorm * sphereRadius - 28,
        z: Math.sin(theta) * rSlice * sphereRadius,
        group: 'sphere',
        phase: i * 0.08,
      });
    }

    // Cradling particle ribbons rising from bottom stem and wrapping around the sphere
    const ribbonBands = 4;
    const rowsPerBand = 28;
    const colsPerBand = 6;

    for (let b = 0; b < ribbonBands; b++) {
      const baseAngle = (b / ribbonBands) * Math.PI * 2;
      for (let r = 0; r < rowsPerBand; r++) {
        const v = r / (rowsPerBand - 1); // 0 (bottom stem) -> 1 (upper cradle)
        const yPos = 225 - v * 235; // +225 down at bottom stem up to -10 around orb equator
        // Radius widens as it rises from the stem to cup around the sphere
        const cradleRadius = 34 + Math.sin(v * Math.PI * 0.72) * 116;
        const twist = baseAngle + v * 1.85;

        for (let c = 0; c < colsPerBand; c++) {
          const bandSpread = ((c - (colsPerBand - 1) / 2) / colsPerBand) * 0.52;
          const angle = twist + bandSpread;
          points.push({
            x: Math.cos(angle) * cradleRadius,
            y: yPos,
            z: Math.sin(angle) * cradleRadius,
            group: 'cradle',
            phase: r * 0.22 + c * 0.3,
          });
        }
      }
    }

    let animationFrameId: number;
    const startTime = performance.now();

    const render = (now: number) => {
      if (document.hidden) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }
      const elapsed = (now - startTime) * 0.001;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = 520;
      const height = 540;

      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2 - 10;

      // 1. Volumetric White Core Glow Inside the Sphere
      const pulse = 1 + Math.sin(elapsed * 1.8) * 0.06;
      const coreGrad = ctx.createRadialGradient(
        centerX,
        centerY - 22,
        4,
        centerX,
        centerY - 12,
        155 * pulse
      );
      coreGrad.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
      coreGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.52)');
      coreGrad.addColorStop(0.62, 'rgba(255, 255, 255, 0.14)');
      coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY - 15, 160 * pulse, 0, Math.PI * 2);
      ctx.fill();

      // Secondary lower glow for the cradling base
      const lowerGrad = ctx.createRadialGradient(
        centerX,
        centerY + 75,
        4,
        centerX,
        centerY + 75,
        120
      );
      lowerGrad.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
      lowerGrad.addColorStop(0.6, 'rgba(255, 255, 255, 0.08)');
      lowerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

      ctx.fillStyle = lowerGrad;
      ctx.beginPath();
      ctx.arc(centerX, centerY + 75, 120, 0, Math.PI * 2);
      ctx.fill();

      // 2. Rotate & Project All 3D Particle Dots
      const rotY = elapsed * 0.42;
      const rotX = Math.sin(elapsed * 0.7) * 0.14;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected: {
        sx: number;
        sy: number;
        z: number;
        size: number;
        alpha: number;
      }[] = [];

      const focalLength = 420;

      for (let i = 0; i < points.length; i++) {
        const p = points[i];

        // Subtle organic surface wave ripple
        const wave =
          p.group === 'sphere'
            ? 1 + Math.sin(elapsed * 2.2 + p.phase * 0.25) * 0.035
            : 1 + Math.sin(elapsed * 1.9 + p.phase) * 0.045;

        const px = p.x * wave;
        const py = p.y;
        const pz = p.z * wave;

        // Rotate around Y axis
        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;

        // Rotate around X axis
        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX;

        const perspective = focalLength / (focalLength - z2);
        const sx = centerX + x1 * perspective;
        const sy = centerY + y2 * perspective;

        // Map depth (-140..+140) to alpha and dot radius
        const depthNorm = Math.max(0, Math.min(1, (z2 + 150) / 300));
        const alpha = 0.18 + depthNorm * 0.82;
        const size = (0.9 + depthNorm * 1.45) * perspective * 0.88;

        projected.push({ sx, sy, z: z2, size, alpha });
      }

      // Depth-sort back to front
      projected.sort((a, b) => a.z - b.z);

      for (let i = 0; i < projected.length; i++) {
        const dot = projected[i];
        ctx.fillStyle = `rgba(255, 255, 255, ${dot.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(dot.sx, dot.sy, dot.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      animationFrameId = requestAnimationFrame(render);
    };

    animationFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  return (
    <div className="social-dot-orb-root relative flex items-center justify-center w-full select-none pointer-events-none">
      <canvas
        ref={canvasRef}
        className="w-[320px] h-[335px] sm:w-[460px] sm:h-[480px] lg:w-[520px] lg:h-[540px]"
      />
    </div>
  );
};
