import { ButtonHTMLAttributes } from "react"

import { cn } from "@/lib/utils"

interface FilterChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean
}

function FilterChip({ active, className, ...props }: FilterChipProps) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        "inline-flex h-8 items-center rounded-md px-3 text-[13px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/12",
        active
          ? "bg-brand-tint text-ink"
          : "text-ink-40 hover:bg-surface hover:text-ink-60",
        className
      )}
      {...props}
    />
  )
}

export { FilterChip }
