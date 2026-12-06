'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

export function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('skeleton-shimmer', className)}
      {...props}
    />
  );
}

export function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('card-3d p-4 space-y-3 min-h-[118px]', className)}>
      <div className="flex justify-between items-start gap-2.5">
        <div className="space-y-1.5 flex-1">
          <Skeleton className="h-2.5 w-20" />
          <Skeleton className="h-6 w-28" />
        </div>
        <Skeleton className="h-9 w-9 rounded-lg shrink-0" />
      </div>
      <div className="pt-2 border-t border-[var(--color-border-subtle)] flex justify-between items-center">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-3.5 w-14 rounded-full" />
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  cols = 5,
  className,
}: {
  rows?: number;
  cols?: number;
  className?: string;
}) {
  return (
    <div className={cn('card-3d overflow-hidden', className)}>
      <div className="p-3 border-b border-[var(--color-border)] bg-[var(--color-bg-secondary)] flex justify-between items-center">
        <Skeleton className="h-3.5 w-28" />
        <Skeleton className="h-7 w-36 rounded-md" />
      </div>
      <div className="divide-y divide-[var(--color-border-subtle)]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="p-3 flex items-center justify-between gap-3">
            {Array.from({ length: cols }).map((_, cIdx) => (
              <Skeleton
                key={cIdx}
                className={cn(
                  'h-3.5',
                  cIdx === 0 ? 'w-24' : cIdx === 1 ? 'w-36' : cIdx === cols - 1 ? 'w-14' : 'w-20'
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function FormSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn('card-3d p-4 sm:p-5 space-y-4', className)}>
      <div className="space-y-1.5 pb-3 border-b border-[var(--color-border)]">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-3.5 w-60" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3.5 w-24" />
            <Skeleton className="h-8 w-full rounded-md" />
          </div>
        ))}
      </div>
      <div className="pt-4 border-t border-[var(--color-border)] flex justify-end gap-2.5">
        <Skeleton className="h-8 w-20 rounded-md" />
        <Skeleton className="h-8 w-36 rounded-md" />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div className="space-y-8 animate-in fade-in duration-300">
      <div className="flex justify-between items-center pb-6 border-b border-[var(--color-border)]">
        <div className="space-y-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-8 w-64" />
        </div>
        <Skeleton className="h-10 w-36 rounded-lg" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
        <div>
          <Skeleton className="h-56 w-full rounded-2xl" />
        </div>
      </div>

      <TableSkeleton rows={5} cols={5} />
    </div>
  );
}
