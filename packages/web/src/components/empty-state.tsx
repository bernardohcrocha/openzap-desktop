"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { type LucideIcon } from "lucide-react"

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: {
    label: string
    onClick: () => void
  }
  className?: string
}

export function EmptyState({ icon: Icon, title, description, action, className }: EmptyStateProps) {
  return (
    <Card className={cn("min-h-[190px] bg-card shadow-none", className)}>
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        <div className="icon-tile mb-3 h-12 w-12">
          <Icon className="h-6 w-6 text-ink" />
        </div>
        <h2 className="text-base font-semibold tracking-[-0.3px]">{title}</h2>
        <p className="mt-1 max-w-sm text-[13px] text-ink-40">{description}</p>
        {action && (
          <Button onClick={action.onClick} className="mt-4">
            {action.label}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
