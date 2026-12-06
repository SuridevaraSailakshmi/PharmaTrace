import * as React from "react"
import { cn } from "@/lib/utils"

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        type={type}
        className={cn(
          "flex h-8 w-full rounded-md border border-[var(--color-border-control)] bg-white px-2.5 py-1 text-xs text-[#001840] placeholder:text-[#6B7D99] shadow-[var(--shadow-3d-inset)] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B8975A] focus-visible:border-[#B8975A] disabled:cursor-not-allowed disabled:bg-[var(--color-disabled-bg)] disabled:text-[#526582] disabled:opacity-80 read-only:bg-[var(--color-bg-secondary)] read-only:text-[#334460]",
          className
        )}
        ref={ref}
        {...props}
      />
    )
  }
)
Input.displayName = "Input"

export { Input }
