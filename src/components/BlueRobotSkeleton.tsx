import React from 'react';
import { PageKey } from '../types';

interface BlueRobotIconProps {
  size?: number;
  className?: string;
}

/**
 * Small Claude-like blocky pixel robot in blue with animated moving eyes.
 */
export const BlueClaudeRobot: React.FC<BlueRobotIconProps> = ({
  size = 38,
  className = '',
}) => {
  return (
    <div
      className={`relative inline-flex items-center justify-center select-none shrink-0 robot-float-anim ${className}`}
      style={{ width: size, height: Math.round(size * 0.82) }}
      aria-hidden="true"
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 22 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="crispEdges"
        className="overflow-visible"
      >
        <rect x="0" y="6" width="2" height="4" fill="#3B82F6" />
        <rect x="20" y="6" width="2" height="4" fill="#3B82F6" />
        <rect x="2" y="2" width="18" height="11" fill="#3B82F6" />
        <rect x="4" y="0" width="14" height="2" fill="#60A5FA" />
        <rect x="3" y="13" width="2" height="4" fill="#2563EB" />
        <rect x="7" y="13" width="2" height="4" fill="#2563EB" />
        <rect x="13" y="13" width="2" height="4" fill="#2563EB" />
        <rect x="17" y="13" width="2" height="4" fill="#2563EB" />

        <g className="robot-eyes-anim">
          <rect x="6" y="5" width="2.5" height="4.5" fill="#020617" />
          <rect x="6.5" y="5.5" width="1.2" height="1.5" fill="#BFDBFE" />
          <rect x="13.5" y="5" width="2.5" height="4.5" fill="#020617" />
          <rect x="14" y="5.5" width="1.2" height="1.5" fill="#BFDBFE" />
        </g>
      </svg>
    </div>
  );
};

interface PageSkeletonProps {
  page: PageKey;
}

const ShimmerBlock: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`relative overflow-hidden rounded-3xl bg-[#0A0A0A] ${className}`}>
    <div className="skeleton-shimmer-bar absolute inset-0 bg-gradient-to-r from-transparent via-blue-500/15 to-transparent" />
  </div>
);

export const BlueRobotSkeleton: React.FC<PageSkeletonProps> = ({ page }) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className="w-full space-y-6 transition-all duration-300"
    >
      <div className="w-full h-16 sm:h-20 rounded-full bg-[#0A0A0A] px-6 sm:px-10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <BlueClaudeRobot size={36} />
          <span className="text-xs sm:text-sm text-blue-400 font-medium truncate">
            {page}
          </span>
        </div>
        <ShimmerBlock className="h-7 sm:h-8 w-28 sm:w-36 !rounded-full shrink-0" />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 w-full">
        <ShimmerBlock className="h-32 w-full" />
        <ShimmerBlock className="h-32 w-full" />
        <ShimmerBlock className="h-32 w-full" />
        <ShimmerBlock className="h-32 w-full" />
      </div>
    </div>
  );
};
