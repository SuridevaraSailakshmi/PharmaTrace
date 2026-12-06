'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { DimensionalIcon, DimensionalIconType } from './dimensional-icon';

export interface EmptyStateProps {
  icon?: DimensionalIconType;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({
  icon = 'search',
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'card-3d p-6 sm:p-8 text-center flex flex-col items-center justify-center gap-3 bg-gradient-to-b from-[#FFFFFF] to-[#FAF8F3]',
        className
      )}
    >
      <div className="relative">
        <div className="absolute inset-0 bg-[#B8975A]/20 blur-xl rounded-full scale-150 pointer-events-none" />
        <DimensionalIcon name={icon} variant="navy" size="2xl" className="relative z-10" />
      </div>

      <div className="max-w-md space-y-1.5">
        <h3 className="text-base font-bold tracking-tight text-[#001840]">
          {title}
        </h3>
        <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
          {description}
        </p>
      </div>

      {action && <div className="pt-1.5">{action}</div>}
    </div>
  );
}
