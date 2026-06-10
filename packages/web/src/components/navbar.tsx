"use client"

import { usePathname } from "next/navigation"
import { useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { cn, formatPhone } from "@/lib/utils"
import { useEffect, useState, useRef, useCallback } from "react"
import { Send, FileSpreadsheet, Settings2, WifiOff, Phone, ChevronDown } from "lucide-react"
import { LocaleSwitcher } from "./locale-switcher"
import Image from "next/image"

interface Connection {
  id: string
  session_name: string
  phone_number: string | null
  status: string
}

export function Navbar() {
  const t = useTranslations("navbar")
  const pathname = usePathname()
  const [engineStatus, setEngineStatus] = useState<"checking" | "connected" | "error">("checking")
  const [connectedConns, setConnectedConns] = useState<Connection[]>([])
  const [phonesDropdownOpen, setPhonesDropdownOpen] = useState(false)
  const phonesDropdownRef = useRef<HTMLDivElement>(null)

  const navItems = [
    { href: "/dashboard/campaigns", label: t("campaigns"), icon: Send },
    { href: "/dashboard/contacts", label: t("lists"), icon: FileSpreadsheet },
    { href: "/dashboard/settings", label: t("settings"), icon: Settings2 },
  ]

  const check = useCallback(async () => {
    try {
      const res = await fetch("/api/whatsapp/health")
      const data = await res.json()
      setEngineStatus(res.ok && data.ok === true ? "connected" : "error")
    } catch {
      setEngineStatus("error")
    }

    try {
      const connRes = await fetch("/api/connections")
      const connections: Connection[] = await connRes.json()
      setConnectedConns(connections.filter(c => c.status === "connected"))
    } catch {
      setConnectedConns([])
    }
  }, [])

  useEffect(() => {
    void check()
    const interval = setInterval(() => void check(), 5000)
    return () => clearInterval(interval)
  }, [check])

  useEffect(() => {
    const handleUpdate = () => void check()
    window.addEventListener("connections:updated", handleUpdate)
    return () => window.removeEventListener("connections:updated", handleUpdate)
  }, [check])

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") void check()
    }
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [check])

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (phonesDropdownRef.current && !phonesDropdownRef.current.contains(e.target as Node)) {
        setPhonesDropdownOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const connectedCount = connectedConns.length

  const getEngineBadge = () => {
    if (engineStatus === "checking") {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-[11px] font-semibold text-ink-40">
          <span className="h-1.5 w-1.5 rounded-full bg-ink-20 animate-pulse" />
          {t("apiStatusChecking")}
        </span>
      )
    }

    if (engineStatus === "connected" && connectedCount > 0) {
      const firstPhone = connectedConns.find(c => c.phone_number)?.phone_number

      if (connectedCount === 1 && firstPhone) {
        return (
          <Link href="/dashboard/settings#whatsapp" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-brand-tint px-3 py-1.5 font-mono text-[11px] font-semibold text-deep transition-colors hover:bg-brand-soft">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pos/60 opacity-60" />
              <span className="relative inline-flex h-full w-full rounded-full bg-pos" />
            </span>
            <span className="flex items-center gap-1">
              <Phone className="h-3 w-3 opacity-70" />
              <span>{formatPhone(firstPhone)}</span>
            </span>
          </Link>
        )
      }

      return (
        <div className="relative" ref={phonesDropdownRef}>
          <button
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-brand-tint px-3 py-1.5 font-mono text-[11px] font-semibold text-deep hover:bg-brand-soft"
            onClick={() => setPhonesDropdownOpen(v => !v)}
          >
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-pos/60 opacity-60" />
              <span className="relative inline-flex h-full w-full rounded-full bg-pos" />
            </span>
            {connectedCount} {t("online")}
            <ChevronDown className={cn("h-3 w-3 transition-transform duration-200", phonesDropdownOpen && "rotate-180")} />
          </button>
          {phonesDropdownOpen && (
            <div className="absolute right-0 top-full z-50 mt-2 min-w-48 rounded-xl border bg-popover p-2 shadow-[var(--shadow-pop)]">
              <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">
                {t("connectedNumbers")}
              </p>
              {connectedConns.map(conn => (
                <div key={conn.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm">
                  <Phone className="h-3.5 w-3.5 text-deep shrink-0" />
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-ink leading-tight">
                      {conn.phone_number ? formatPhone(conn.phone_number) : conn.session_name}
                    </p>
                    {conn.phone_number && conn.session_name && (
                      <p className="text-[10px] text-ink-40 leading-tight truncate">{conn.session_name}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )
    }

    return (
      <Link href="/dashboard/settings#whatsapp" className="inline-flex items-center gap-1.5 rounded-full bg-coral px-3 py-1.5 font-mono text-[11px] font-semibold text-neg transition-colors hover:bg-coral/80">
        <WifiOff className="h-3 w-3" />
        {t("disconnected")}
      </Link>
    )
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-card">
      <div className="px-4 lg:px-7">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center">
          <Link href="/dashboard/campaigns" className="mr-7 flex shrink-0 items-center">
            <Image src="/brand/symbol.svg" alt="OpenZap" width={30} height={30} priority className="sm:hidden" />
            <Image src="/brand/logo-horizontal.svg" alt="OpenZap" width={120} height={30} priority className="hidden sm:block" />
          </Link>

          <nav className="flex items-center gap-0.5 flex-1">
            {navItems.map(({ href, label, icon: Icon }) => {
              const active = pathname === href || pathname.startsWith(href + "/")
              return (
                <Link
                  key={href}
                  href={href}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-[13px] font-semibold transition-colors",
                    active ? "bg-brand-tint text-ink" : "text-ink-40 hover:bg-surface hover:text-ink-60"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  <span className="hidden md:inline">{label}</span>
                </Link>
              )
            })}
          </nav>

          <div className="flex items-center gap-2">
            <LocaleSwitcher />
            <div className="hidden sm:flex items-center">
              {getEngineBadge()}
            </div>
          </div>
        </div>
      </div>
    </header>
  )
}
