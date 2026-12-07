import React from 'react';
import { PageKey } from '../types';

interface MessyWhiteFlowProps {
  page: PageKey;
}

/**
 * Sleek luminous pure-white horizon arc inspired by the reference design.
 * Animates in smoothly in real-time from one side to the other after the page loads fully.
 */
export const MessyWhiteFlow: React.FC<MessyWhiteFlowProps> = ({ page }) => {
  const glowFilterId = `horizon-arc-glow-${page}`;
  const gradId = `horizon-arc-grad-${page}`;

  return (
    <div
      key={`horizon-arc-${page}`}
      aria-hidden="true"
      className="messy-white-flow-root pointer-events-none absolute inset-x-0 top-0 h-[760px] overflow-hidden z-0 select-none"
    >
      {/* Subtle radial atmospheric backlight behind the horizon crest */}
      <div
        className="absolute left-1/2 top-[220px] -translate-x-1/2 w-[1100px] h-[420px] rounded-full opacity-20 blur-[90px]"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.12) 45%, rgba(0,0,0,0) 75%)',
        }}
      />

      <svg
        viewBox="0 0 1600 700"
        preserveAspectRatio="xMidYMin slice"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full"
      >
        <defs>
          <filter
            id={glowFilterId}
            x="-20%"
            y="-40%"
            width="140%"
            height="180%"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="12"
              result="blur1"
            />
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation="28"
              result="blur2"
            />
            <feMerge>
              <feMergeNode in="blur2" />
              <feMergeNode in="blur1" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
            <stop offset="22%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
            <stop offset="78%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.35" />
          </linearGradient>
        </defs>

        {/* Outer soft white atmospheric halo arc */}
        <path
          pathLength={1000}
          d="M -120 560 Q 800 -30 1720 560"
          stroke={`url(#${gradId})`}
          strokeWidth="6"
          strokeLinecap="round"
          filter={`url(#${glowFilterId})`}
          className="liquid-stream-main"
        />

        {/* Razor-sharp 100% pure white (#FFFFFF) core horizon line */}
        <path
          pathLength={1000}
          d="M -120 560 Q 800 -30 1720 560"
          stroke="#FFFFFF"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="liquid-stream-main"
        />
      </svg>
    </div>
  );
};
