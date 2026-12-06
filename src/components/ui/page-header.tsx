'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { DimensionalIcon, DimensionalIconType, DimensionalIconVariant } from './dimensional-icon';

export interface PageHeaderProps {
  eyebrow?: string;
  title: string;
  description?: string;
  icon?: DimensionalIconType;
  iconVariant?: DimensionalIconVariant;
  children?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  icon,
  iconVariant = 'navy',
  children,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3.5 border-b border-[var(--color-border)]',
        className
      )}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        {icon && (
          <DimensionalIcon
            name={icon}
            variant={iconVariant}
            size="lg"
            className="mt-0.5 hidden sm:flex shrink-0"
          />
        )}
        <div className="min-w-0 flex-1 space-y-0.5">
          {eyebrow && (
            <div className="eyebrow-kicker">
              <span className="eyebrow-rule" />
              <span>{eyebrow}</span>
            </div>
          )}
          <h1 className="text-lg sm:text-[1.375rem] font-extrabold tracking-tight text-[#001840] leading-tight">
            {title}
          </h1>
          {description && (
            <p className="text-xs sm:text-[13px] text-[var(--color-text-muted)] max-w-2xl leading-snug">
              {description}
            </p>
          )}
        </div>
      </div>

      {children && (
        <div className="flex items-center gap-2 flex-wrap shrink-0 md:justify-end">
          {children}
        </div>
      )}
    </header>
  );
}
