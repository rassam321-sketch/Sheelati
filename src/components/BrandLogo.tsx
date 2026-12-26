import React from 'react';

interface BrandLogoProps {
  className?: string;
  size?: number;
}

/**
 * Distinctive symbolic emblem for SHEELATI AI:
 * Combines a Najdi geometric diamond frame, sculpted soundwave bars,
 * and a flowing Arabic calligraphic ribbon representing rhythm and poetry.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({ className = '', size = 34 }) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Subtle Najdi octagonal architectural frame */}
      <rect
        x="3"
        y="3"
        width="34"
        height="34"
        rx="8"
        stroke="#D4A853"
        strokeWidth="1.4"
        strokeOpacity="0.65"
      />
      {/* Rhythm & Soundwave Vertical Bars */}
      <path
        d="M11 22V18M15.5 26V14M20 29V11M24.5 25V15M29 22V18"
        stroke="#D4A853"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      {/* Calligraphic Poetic Crest Arc */}
      <path
        d="M9 28.5C14.5 31.5 25.5 31.5 31 27"
        stroke="#F5F2EB"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      {/* Accent Diacritic Dot (Nuqta) */}
      <rect
        x="18.6"
        y="6.2"
        width="2.8"
        height="2.8"
        transform="rotate(45 20 7.6)"
        fill="#D4A853"
      />
    </svg>
  );
};
