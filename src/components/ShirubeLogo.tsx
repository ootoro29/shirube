'use client';

import React from 'react';

interface ShirubeLogoProps {
  size?: 'sm' | 'md';
  showWordmark?: boolean;
}

/**
 * Light ink-line branching signpost mark drawn directly on paper — no heavy box fill.
 */
function ShirubeMark({ className }: { className: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <g
        stroke="#1B1A18"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="14" y1="24.5" x2="14" y2="8.5" />
        <path d="M14 19.5 C14 16 10.5 15.5 7 13" />
        <path d="M14 16.5 C14 13 17.5 12.5 21 10" />
      </g>
      <circle cx="7" cy="13" r="1.5" fill="#1B1A18" />
      <circle cx="21" cy="10" r="1.5" fill="#1B1A18" />
      <polygon points="14,3.5 16.4,5.9 14,8.3 11.6,5.9" fill="#2B4C7E" />
    </svg>
  );
}

export default function ShirubeLogo({
  size = 'md',
  showWordmark = true,
}: ShirubeLogoProps) {
  const isSm = size === 'sm';

  return (
    <span className="inline-flex items-center select-none">
      <ShirubeMark
        className={isSm ? 'h-[18px] w-[18px] shrink-0' : 'h-[26px] w-[26px] shrink-0'}
      />
      <span
        className={`font-editorial font-medium leading-none text-[#1B1A18] ${
          isSm ? 'ml-1.5 text-[15px]' : 'ml-2 text-[23px]'
        }`}
      >
        導
      </span>
      {showWordmark && (
        <>
          <span
            aria-hidden="true"
            className={`inline-block bg-[#CFC9BC] ${
              isSm ? 'mx-2 h-3 w-px' : 'mx-2.5 h-4 w-px'
            }`}
          />
          <span
            className={`font-editorial tracking-[0.08em] text-[#6E6A63] ${
              isSm ? 'text-[11px]' : 'text-[13px]'
            }`}
          >
            Shirube
          </span>
        </>
      )}
    </span>
  );
}
