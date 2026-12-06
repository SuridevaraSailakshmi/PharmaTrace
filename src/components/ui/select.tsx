import * as React from "react"
import { cn } from "@/lib/utils"

export type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement>

const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ className, children, ...props }, ref) => {
    return (
      <select
        ref={ref}
        className={cn(
          "flex h-8 w-full rounded-md border border-[var(--color-border-control)] bg-white px-2.5 py-1 text-xs text-[#001840] shadow-[var(--shadow-3d-inset)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8975A] focus-visible:border-[#B8975A] disabled:cursor-not-allowed disabled:bg-[var(--color-disabled-bg)] disabled:text-[#526582] disabled:opacity-80",
          className
        )}
        {...props}
      >
        {children}
      </select>
    )
  }
)
Select.displayName = "Select"

export { Select }
