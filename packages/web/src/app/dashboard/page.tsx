"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"

export default function DashboardPage() {
  const router = useRouter()

  useEffect(() => {
    async function checkOnboarding() {
      try {
        const res = await fetch("/api/onboarding-status")
        if (!res.ok) {
          router.push("/auth/login")
          return
        }
        const data = await res.json()
        if (data.step1 && data.step2 && data.step3) {
          router.push("/dashboard/campaigns")
        } else {
          router.push("/dashboard/quick-start")
        }
      } catch {
        router.push("/auth/login")
      }
    }

    checkOnboarding()
  }, [router])

  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="animate-pulse text-muted-foreground">Carregando...</div>
    </div>
  )
}
