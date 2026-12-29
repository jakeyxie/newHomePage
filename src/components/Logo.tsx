import React from 'react';

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({ size = 34, showWordmark = true, className = '' }) => {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0 drop-shadow-sm"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nhpLogoGrad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F68E32" />
            <stop offset="55%" stopColor="#E5681D" />
            <stop offset="100%" stopColor="#D24E12" />
          </linearGradient>
          <linearGradient id="nhpLogoSheen" x1="32" y1="0" x2="32" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="16" fill="url(#nhpLogoGrad)" />
        <rect width="64" height="64" rx="16" fill="url(#nhpLogoSheen)" />
        <rect x="12" y="12" width="22" height="22" rx="6" fill="#FFFBF5" />
        <rect x="12" y="38" width="14" height="14" rx="4.5" fill="#FFFBF5" fillOpacity="0.76" />
        <rect x="30" y="38" width="22" height="14" rx="4.5" fill="#FFFBF5" />
        <path
          d="M45 12C45.85 18.25 46.75 19.15 53 20C46.75 20.85 45.85 21.75 45 28C44.15 21.75 43.25 20.85 37 20C43.25 19.15 44.15 18.25 45 12Z"
          fill="#FFFBF5"
        />
      </svg>
      {showWordmark && (
        <span className="text-[19px] font-bold tracking-tight text-[var(--nhp-text)]">
          new<span style={{ color: 'var(--nhp-accent)' }}>Home</span>Page
        </span>
      )}
    </div>
  );
};
