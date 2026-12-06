'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export type DimensionalIconType = 
  | 'qr'
  | 'sscc'
  | 'product'
  | 'batch'
  | 'shield'
  | 'activity'
  | 'users'
  | 'settings'
  | 'document'
  | 'history'
  | 'search'
  | 'check'
  | 'database';

export type DimensionalIconVariant = 
  | 'navy' 
  | 'gold' 
  | 'royal' 
  | 'cream'
  | 'emerald'
  | 'amber';

export type DimensionalIconSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl';

interface DimensionalIconProps extends React.HTMLAttributes<HTMLDivElement> {
  name: DimensionalIconType;
  variant?: DimensionalIconVariant;
  size?: DimensionalIconSize;
  className?: string;
  glow?: boolean;
}

const sizeConfig: Record<DimensionalIconSize, { box: string; svg: number }> = {
  sm: { box: 'w-6 h-6 rounded-md', svg: 13 },
  md: { box: 'w-8 h-8 rounded-lg', svg: 17 },
  lg: { box: 'w-9 h-9 rounded-lg', svg: 20 },
  xl: { box: 'w-12 h-12 rounded-xl', svg: 27 },
  '2xl': { box: 'w-16 h-16 rounded-2xl', svg: 34 },
};

const variantClasses: Record<DimensionalIconVariant, string> = {
  navy: 'icon-box-3d-navy text-[#B8975A]',
  gold: 'icon-box-3d-gold text-[#001840]',
  royal: 'icon-box-3d-royal text-[#FFFFFF]',
  cream: 'icon-box-3d-cream text-[#001840]',
  emerald: 'bg-gradient-to-br from-[#0E8354] to-[#085A38] text-white border border-[#A6E3C7]/40 shadow-[0_8px_18px_-3px_rgba(14,131,84,0.35)]',
  amber: 'bg-gradient-to-br from-[#B8975A] to-[#8C6D34] text-white border border-[#EBD9B8]/40 shadow-[0_8px_18px_-3px_rgba(184,151,90,0.35)]',
};

export function DimensionalIcon({
  name,
  variant = 'navy',
  size = 'md',
  className,
  glow = false,
  ...props
}: DimensionalIconProps) {
  const { box, svg } = sizeConfig[size];

  return (
    <div
      className={cn(
        'icon-box-3d flex-shrink-0 transition-all duration-300',
        box,
        variantClasses[variant],
        glow && 'ring-4 ring-[#B8975A]/20',
        className
      )}
      {...props}
    >
      <IconGraphic name={name} size={svg} />
    </div>
  );
}

function IconGraphic({ name, size }: { name: DimensionalIconType; size: number }) {
  switch (name) {
    case 'qr':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect width="6" height="6" x="2" y="2" rx="1.5" />
          <rect width="6" height="6" x="16" y="2" rx="1.5" />
          <rect width="6" height="6" x="2" y="16" rx="1.5" />
          <path d="M10 2h4" />
          <path d="M10 6h1" />
          <path d="M14 6h.01" />
          <path d="M2 10v4" />
          <path d="M6 10h.01" />
          <path d="M10 10h4v4h-4z" />
          <path d="M14 14h6" />
          <path d="M14 18h2" />
          <path d="M22 10v4" />
          <path d="M20 22h2v-4" />
          <path d="M10 18v4" />
        </svg>
      );

    case 'sscc':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          {/* 3D Isometric Cargo / SSCC Logistics Unit */}
          <path d="M12 2L2 7l10 5 10-5-10-5z" />
          <path d="M2 17l10 5 10-5" />
          <path d="M2 12l10 5 10-5" />
        </svg>
      );

    case 'product':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          {/* Pharmaceutical capsule & medical badge */}
          <path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z" />
          <path d="m8.5 8.5 7 7" />
        </svg>
      );

    case 'batch':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
          <path d="m3.3 7 8.7 5 8.7-5" />
          <path d="M12 22V12" />
        </svg>
      );

    case 'shield':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );

    case 'activity':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
        </svg>
      );

    case 'users':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );

    case 'settings':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );

    case 'document':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <line x1="10" y1="9" x2="8" y2="9" />
        </svg>
      );

    case 'history':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l4 2" />
        </svg>
      );

    case 'search':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
      );

    case 'check':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      );

    case 'database':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <ellipse cx="12" cy="5" rx="9" ry="3" />
          <path d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />
          <path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />
        </svg>
      );

    default:
      return null;
  }
}
