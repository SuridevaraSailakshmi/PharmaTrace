import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "gold" | "destructive" | "outline" | "secondary" | "ghost" | "link"
  size?: "default" | "sm" | "lg" | "icon"
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, children, ...props }, ref) => {
    const variants = {
      default: "btn-3d-primary font-semibold tracking-wide",
      gold: "btn-3d-gold font-bold tracking-wide",
      destructive: "bg-gradient-to-b from-[#C53030] to-[#9B2222] text-white hover:from-[#D33838] hover:to-[#B02828] shadow-[0_4px_12px_rgba(197,48,48,0.28)] border border-[#9B2222] font-semibold",
      outline: "border border-[var(--color-border-control)] bg-white hover:bg-[var(--color-bg-secondary)] hover:border-[#B8975A] text-[#001840] shadow-xs font-semibold",
      secondary: "bg-[var(--color-surface-muted)] text-[#001840] border border-[var(--color-border)] hover:bg-[var(--color-surface-hover)] hover:border-[#B8975A]/50 shadow-xs font-semibold",
      ghost: "hover:bg-[var(--color-bg-secondary)] hover:text-[#001840] text-[#334460] font-medium",
      link: "text-[var(--color-accent-accessible)] hover:text-[#001840] underline-offset-4 hover:underline p-0 h-auto font-semibold",
    };

    const sizes = {
      default: "h-8 px-3 py-1.5 rounded-md text-xs",
      sm: "h-7 px-2.5 rounded-md text-[11px]",
      lg: "h-9 px-4 rounded-lg text-xs font-bold",
      icon: "h-8 w-8 rounded-md",
    };

    const combinedClassName = cn(
      "inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8975A] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 cursor-pointer active:scale-[0.98]",
      variants[variant],
      sizes[size],
      className
    );

    if (asChild && React.isValidElement(children)) {
      const child = children as React.ReactElement<{ className?: string }>;
      return React.cloneElement(child, {
        className: cn(combinedClassName, child.props.className),
        ...props,
      } as React.HTMLAttributes<HTMLElement>);
    }

    return (
      <button
        className={combinedClassName}
        ref={ref}
        {...props}
      >
        {children}
      </button>
    );
  }
)
Button.displayName = "Button"

export { Button }
