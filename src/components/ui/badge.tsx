import * as React from "react"
import { cn } from "@/lib/utils"

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: "default" | "gold" | "secondary" | "destructive" | "outline" | "success" | "warning" | "info"
}

function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const variants = {
    default: "bg-[#001840] text-white border-[#001840] shadow-xs",
    gold: "bg-[#FCF8EC] text-[#7D612C] border-[rgba(184,151,90,0.45)] shadow-xs font-bold",
    secondary: "bg-[var(--color-surface-muted)] text-[#001840] border-[var(--color-border)]",
    destructive: "bg-[var(--color-error-bg)] text-[var(--color-error)] border-[var(--color-error-border)]",
    outline: "text-[#001840] border-[var(--color-border-control)] bg-white",
    success: "bg-[var(--color-success-bg)] text-[var(--color-success)] border-[var(--color-success-border)]",
    warning: "bg-[var(--color-warning-bg)] text-[var(--color-warning)] border-[var(--color-warning-border)]",
    info: "bg-[var(--color-info-bg)] text-[var(--color-info)] border-[var(--color-info-border)]",
  }

  return (
    <div
      className={cn(
        "badge-3d uppercase tracking-wider text-[9.5px] font-bold",
        variants[variant],
        className
      )}
      {...props}
    />
  )
}

export { Badge }
