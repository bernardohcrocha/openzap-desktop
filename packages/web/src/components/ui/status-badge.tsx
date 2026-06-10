"use client"

import { cva, type VariantProps } from "class-variance-authority"
import { useTranslations } from "next-intl"
import { cn } from "@/lib/utils"

const statusBadgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border-0 px-[9px] py-[3px] font-mono text-[11px] font-semibold whitespace-nowrap",
  {
    variants: {
      variant: {
        // Success: completed, sent, online, connected
        success:
          "bg-brand-tint text-deep",
        completed:
          "bg-brand-tint text-deep",
        sent:
          "bg-brand-tint text-deep",
        online:
          "bg-brand-tint text-deep",
        connected:
          "bg-brand-tint text-deep",
        // Info: active, sending, loading
        active:
          "bg-brand-tint text-deep",
        sending:
          "bg-brand-tint text-deep",
        loading:
          "bg-brand-tint text-deep",
        info:
          "bg-sky text-ink",
        scheduled:
          "bg-sky text-ink",
        // Warning: paused, pending
        warning:
          "bg-cream text-ink",
        paused:
          "bg-cream text-ink",
        pending:
          "bg-cream text-ink",
        // Destructive: error, failed, disconnected, offline, cancelled
        error:
          "bg-coral text-neg",
        failed:
          "bg-coral text-neg",
        disconnected:
          "bg-coral text-neg",
        offline:
          "bg-coral text-neg",
        cancelled:
          "bg-coral text-neg",
        // Neutral: draft
        draft:
          "bg-surface text-ink-60",
        neutral:
          "bg-surface text-ink-60",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
)

interface StatusConfig {
  label: string
  variant: VariantProps<typeof statusBadgeVariants>["variant"]
  dotClassName: string
}

const STATUS_MAP: Record<string, StatusConfig> = {
  active: { label: "active", variant: "active", dotClassName: "bg-pos" },
  scheduled: { label: "scheduled", variant: "scheduled", dotClassName: "bg-info" },
  paused: { label: "paused", variant: "paused", dotClassName: "bg-warn" },
  draft: { label: "draft", variant: "draft", dotClassName: "bg-ink-20" },
  completed: { label: "completed", variant: "completed", dotClassName: "bg-pos" },
  cancelled: { label: "cancelled", variant: "cancelled", dotClassName: "bg-neg" },
  connected: { label: "connected", variant: "connected", dotClassName: "bg-pos" },
  disconnected: { label: "disconnected", variant: "disconnected", dotClassName: "bg-neg" },
  expired: { label: "expired", variant: "error", dotClassName: "bg-neg" },
  sent: { label: "sent", variant: "sent", dotClassName: "bg-pos" },
  sending: { label: "sending", variant: "sending", dotClassName: "bg-pos animate-pulse" },
  pending: { label: "pending", variant: "pending", dotClassName: "bg-warn" },
  failed: { label: "failed", variant: "failed", dotClassName: "bg-neg" },
  success: { label: "success", variant: "success", dotClassName: "bg-pos" },
  error: { label: "error", variant: "error", dotClassName: "bg-neg" },
  warning: { label: "warning", variant: "warning", dotClassName: "bg-warn" },
  info: { label: "info", variant: "info", dotClassName: "bg-info" },
  online: { label: "online", variant: "online", dotClassName: "bg-pos" },
  offline: { label: "offline", variant: "offline", dotClassName: "bg-neg" },
  loading: { label: "loading", variant: "loading", dotClassName: "bg-pos animate-pulse" },
  neutral: { label: "neutral", variant: "neutral", dotClassName: "bg-ink-20" },
}

interface StatusBadgeProps {
  status: string
  className?: string
  showIcon?: boolean
  size?: "sm" | "md"
}

export function StatusBadge({ status, className, showIcon = true, size = "sm" }: StatusBadgeProps) {
  const t = useTranslations("statusBadge")
  const config = STATUS_MAP[status] || STATUS_MAP["neutral"]
  return (
    <span className={cn(statusBadgeVariants({ variant: config.variant }), className)}>
      {showIcon && (
        <span className={cn("shrink-0 rounded-full", size === "sm" ? "h-[7px] w-[7px]" : "h-2 w-2", config.dotClassName)} />
      )}
      {t(config.label)}
    </span>
  )
}

interface StatusDotProps {
  status: "online" | "offline" | "warning" | "error"
  size?: "sm" | "md"
  pulse?: boolean
  className?: string
}

export function StatusDot({ status, size = "sm", pulse = false, className }: StatusDotProps) {
  const colors = {
    online: "bg-success",
    offline: "bg-destructive",
    warning: "bg-warning",
    error: "bg-destructive",
  }

  return (
    <span
      className={cn(
        "inline-block rounded-full",
        size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5",
        colors[status],
        pulse && status === "online" && "animate-pulse",
        className
      )}
    />
  )
}
