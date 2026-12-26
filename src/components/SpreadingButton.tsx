import React, { useState, useRef } from 'react';

interface SpreadingButtonProps {
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  active?: boolean;
  inverted?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  type?: 'button' | 'submit' | 'reset';
}

export const SpreadingButton: React.FC<SpreadingButtonProps> = ({
  children,
  onClick,
  href,
  active = false,
  inverted = false,
  className = '',
  size = 'md',
  ariaLabel,
  type = 'button',
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [coords, setCoords] = useState({ x: 50, y: 50 });
  const ref = useRef<HTMLButtonElement | HTMLAnchorElement | null>(null);

  const updateOrigin = (clientX: number, clientY: number) => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const x = ((clientX - rect.left) / rect.width) * 100;
    const y = ((clientY - rect.top) / rect.height) * 100;
    setCoords({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    });
  };

  const handlePointerEnter = (e: React.PointerEvent) => {
    updateOrigin(e.clientX, e.clientY);
    setIsHovered(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (isHovered) {
      updateOrigin(e.clientX, e.clientY);
    }
  };

  const handlePointerLeave = () => {
    setIsHovered(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length > 0) {
      updateOrigin(e.touches[0].clientX, e.touches[0].clientY);
    }
    setIsHovered(true);
  };

  const handleTouchEnd = () => {
    setTimeout(() => setIsHovered(false), 240);
  };

  const sizeClasses = {
    sm: 'px-3.5 sm:px-5 py-2 text-xs min-h-[36px] sm:min-h-[40px]',
    md: 'px-6 sm:px-7 py-3 text-xs sm:text-sm min-h-[44px]',
    lg: 'px-8 sm:px-9 py-3.5 text-sm sm:text-base min-h-[50px]',
  }[size];

  const isFilled = active || isHovered;

  const sharedClassName = `group relative inline-flex items-center justify-center gap-2.5 rounded-full overflow-hidden border transition-colors duration-300 select-none cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 ${
    inverted
      ? isFilled
        ? 'border-[#0a0b0d] text-white focus-visible:ring-[#0a0b0d]'
        : 'bg-transparent border-black/30 text-[#0a0b0d] hover:border-[#0a0b0d] focus-visible:ring-[#0a0b0d]'
      : isFilled
      ? 'border-white text-black focus-visible:ring-white'
      : 'bg-[#050505] border-white/30 text-white hover:border-white focus-visible:ring-white'
  } ${sizeClasses} ${className}`;

  const innerContent = (
    <>
      <span
        aria-hidden="true"
        style={{
          left: `${coords.x}%`,
          top: `${coords.y}%`,
        }}
        className={`pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-[250%] pb-[250%] rounded-full transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
          inverted ? 'bg-[#0a0b0d]' : 'bg-white'
        } ${isFilled ? 'scale-100' : 'scale-0'}`}
      />
      <span
        className={`relative z-10 inline-flex items-center justify-center gap-2 font-medium tracking-tight transition-colors duration-300 ${
          inverted
            ? isFilled
              ? 'text-white'
              : 'text-[#0a0b0d] group-hover:text-white'
            : isFilled
            ? 'text-black'
            : 'text-white group-hover:text-black'
        }`}
      >
        {children}
      </span>
    </>
  );

  if (href) {
    return (
      <a
        ref={(el) => {
          ref.current = el;
        }}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        onPointerEnter={handlePointerEnter}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={sharedClassName}
      >
        {innerContent}
      </a>
    );
  }

  return (
    <button
      ref={(el) => {
        ref.current = el;
      }}
      type={type}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={sharedClassName}
    >
      {innerContent}
    </button>
  );
};
