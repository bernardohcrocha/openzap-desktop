"use client"

import { useCallback, useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import {
  FileSpreadsheet,
  Send,
  CheckCircle2,
  ArrowRight,
  KeyRound,
  Smartphone,
  Users,
  MessageSquare,
} from "lucide-react"
import { cn } from "@/lib/utils"

interface OnboardingStatus {
  step1: boolean
  step2: boolean
  step3: boolean
  step4: boolean
  complete: boolean
}

const TOTAL_STEPS = 4

function QuickStartSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-5 w-96" />
      </div>
      <div className="space-y-5">
        {Array.from({ length: TOTAL_STEPS }).map((_, i) => (
          <Card key={i}>
            <CardContent className="py-5 px-6">
              <div className="flex items-center gap-5">
                <Skeleton className="h-12 w-12 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-5 w-40" />
                  <Skeleton className="h-4 w-full max-w-md" />
                </div>
                <Skeleton className="h-10 w-32 shrink-0" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export default function QuickStartPage() {
  const t = useTranslations("quickStart")
  const [status, setStatus] = useState<OnboardingStatus | null>(null)
  const [loading, setLoading] = useState(true)

  const loadStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/onboarding-status")
      if (!response.ok) throw new Error("Unable to load onboarding status")
      setStatus(await response.json())
    } catch {
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const steps = [
    {
      id: 1,
      title: t("steps.connectWhatsapp.title"),
      description: t("steps.connectWhatsapp.description"),
      href: "/dashboard/settings#whatsapp",
      icon: Smartphone,
      action: t("steps.connectWhatsapp.action"),
      doneAction: t("steps.connectWhatsapp.doneAction"),
    },
    {
      id: 2,
      title: t("steps.openAiKey.title"),
      description: t("steps.openAiKey.description"),
      href: "/dashboard/settings#openai",
      icon: KeyRound,
      action: t("steps.openAiKey.action"),
      doneAction: t("steps.openAiKey.doneAction"),
    },
    {
      id: 3,
      title: t("steps.createList.title"),
      description: t("steps.createList.description"),
      href: "/dashboard/contacts",
      icon: Users,
      action: t("steps.createList.action"),
      doneAction: t("steps.createList.doneAction"),
    },
    {
      id: 4,
      title: t("steps.sendCampaign.title"),
      description: t("steps.sendCampaign.description"),
      href: "/dashboard/campaigns/new",
      icon: MessageSquare,
      action: t("steps.sendCampaign.action"),
      doneAction: t("steps.sendCampaign.doneAction"),
    },
  ]

  useEffect(() => {
    void loadStatus()

    const handleConnectionUpdate = () => void loadStatus()
    const interval = setInterval(handleConnectionUpdate, 5000)
    window.addEventListener("connections:updated", handleConnectionUpdate)
    window.addEventListener("focus", handleConnectionUpdate)

    return () => {
      clearInterval(interval)
      window.removeEventListener("connections:updated", handleConnectionUpdate)
      window.removeEventListener("focus", handleConnectionUpdate)
    }
  }, [loadStatus])

  if (loading) return <QuickStartSkeleton />
  if (!status) return null

  return (
    <div className="space-y-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="space-y-2 text-center">
        <h1 className="app-page-title">{t("pageTitle")}</h1>
        <p className="app-page-subtitle">
          {t("pageDescription")}
        </p>
        {status.complete && (
          <div className="pt-2">
            <Link href="/dashboard/campaigns" className={buttonVariants()}>
              <Send className="h-4 w-4" />
              {t("goToCampaigns")}
            </Link>
          </div>
        )}
      </div>

      {/* Steps */}
      <div className="space-y-5">
        {steps.map((step, index) => {
          const done =
            (step.id === 1 && status.step1) ||
            (step.id === 2 && status.step2) ||
            (step.id === 3 && status.step3) ||
            (step.id === 4 && status.step4)
          const Icon = step.icon

          return (
            <Card
              key={step.id}
              className={cn(
                "overflow-hidden transition-colors",
                done ? "border-brand-soft bg-brand-tint/30" : ""
              )}
            >
              <CardContent className="py-5 px-6">
                <div className="flex items-center gap-5">
                  {/* Step number / check */}
                  <div
                    className={cn(
                      "icon-tile h-12 w-12 shrink-0 text-lg font-bold transition-colors",
                      done
                        ? "bg-brand-tint text-deep"
                        : "border-line bg-brand-tint text-ink"
                    )}
                  >
                    {done ? (
                      <CheckCircle2 className="h-6 w-6" />
                    ) : (
                      <span className="tabular-nums">0{step.id}</span>
                    )}
                  </div>

                  {/* Text */}
                  <div className="flex-1 min-w-0">
                    <h3
                      className={cn(
                        "text-base font-semibold transition-colors",
                        done && "line-through text-muted-foreground"
                      )}
                    >
                      {step.title}
                    </h3>
                    <p
                      className={cn(
                        "text-sm mt-0.5 leading-relaxed sm:truncate",
                        done ? "text-muted-foreground/70" : "text-muted-foreground"
                      )}
                    >
                      {step.description}
                    </p>
                  </div>

                  {/* Action */}
                  <div className="shrink-0">
                    <Link href={step.href}>
                      <Button
                        variant={done ? "outline" : "default"}
                        className={cn(
                          done && "border-brand-soft bg-brand-tint text-deep hover:bg-brand-soft hover:text-deep"
                        )}
                      >
                        {done ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" />
                            {step.doneAction}
                          </>
                        ) : (
                          <>
                            {step.id === 1 && <Smartphone className="h-4 w-4" />}
                            {step.id === 2 && <KeyRound className="h-4 w-4" />}
                            {step.id === 3 && <FileSpreadsheet className="h-4 w-4" />}
                            {step.id === 4 && <Send className="h-4 w-4" />}
                            {step.action}
                            <ArrowRight className="h-3.5 w-3.5" />
                          </>
                        )}
                      </Button>
                    </Link>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Hint */}
      <p className="text-center text-xs text-ink-40">
        {t("hint")}
      </p>
    </div>
  )
}
