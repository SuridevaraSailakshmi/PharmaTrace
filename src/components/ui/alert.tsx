import * as React from "react"
import { cn } from "@/lib/utils"
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react"

export interface AlertBannerProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "info" | "success" | "warning" | "error";
  title?: string;
}

const variantStyles: Record<
  NonNullable<AlertBannerProps["variant"]>,
  { box: string; icon: React.ElementType }
> = {
  info: {
    box: "bg-[var(--color-info-bg)] border-[var(--color-info-border)] text-[#102A71]",
    icon: Info,
  },
  success: {
    box: "bg-[var(--color-success-bg)] border-[var(--color-success-border)] text-[#0E8354]",
    icon: CheckCircle2,
  },
  warning: {
    box: "bg-[var(--color-warning-bg)] border-[var(--color-warning-border)] text-[#001840]",
    icon: AlertTriangle,
  },
  error: {
    box: "bg-[var(--color-error-bg)] border-[var(--color-error-border)] text-[#C53030]",
    icon: ShieldAlert,
  },
};

export function AlertBanner({
  variant = "info",
  title,
  children,
  className,
  ...props
}: AlertBannerProps) {
  const { box, icon: Icon } = variantStyles[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(
        "rounded-lg border p-3 text-xs leading-snug flex items-start gap-2.5",
        box,
        className
      )}
      {...props}
    >
      <Icon
        className={cn(
          "h-3.5 w-3.5 shrink-0 mt-0.5",
          variant === "warning" ? "text-[#8A6B32]" : ""
        )}
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title && <p className="font-bold text-xs">{title}</p>}
        <div className={variant === "warning" ? "text-[#334460]" : ""}>
          {children}
        </div>
      </div>
    </div>
  );
}
