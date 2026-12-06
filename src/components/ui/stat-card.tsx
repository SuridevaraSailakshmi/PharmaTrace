import { cn } from '@/lib/utils';
import { DimensionalIcon, DimensionalIconType, DimensionalIconVariant } from './dimensional-icon';

export interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: DimensionalIconType;
  iconVariant?: DimensionalIconVariant;
  trend?: {
    value: string;
    isPositive?: boolean;
    label?: string;
  };
  badge?: string;
  className?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon,
  iconVariant = 'navy',
  trend,
  badge,
  className,
}: StatCardProps) {
  return (
    <div
      className={cn(
        'card-3d card-3d-interactive p-4 min-h-[118px] flex flex-col justify-between gap-2.5 group',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2.5 relative z-10">
        <div className="min-w-0 flex-1 space-y-1">
          <span className="eyebrow-kicker text-[10px] flex items-center gap-1.5">
            <span className="eyebrow-rule !w-2.5" />
            <span className="leading-snug">{title}</span>
          </span>
          <div className="text-lg xl:text-[1.25rem] font-extrabold tracking-tight text-[#001840] leading-snug break-words">
            {value}
          </div>
        </div>
        <DimensionalIcon name={icon} variant={iconVariant} size="lg" className="shrink-0" />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-[var(--color-border-subtle)] relative z-10">
        {subtitle && (
          <span className="text-[var(--color-text-muted)] font-medium leading-snug break-words min-w-0 flex-1">
            {subtitle}
          </span>
        )}

        {badge && (
          <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider bg-[var(--color-bg-secondary)] text-[var(--color-accent-accessible)] border border-[var(--color-accent-border)]">
            {badge}
          </span>
        )}

        {trend && (
          <span
            className={cn(
              'shrink-0 inline-flex items-center gap-1 font-bold',
              trend.isPositive ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'
            )}
          >
            <span>{trend.isPositive ? '↑' : '↓'}</span>
            <span>{trend.value}</span>
            {trend.label && (
              <span className="text-[var(--color-text-muted)] font-medium">{trend.label}</span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}
