"use client"

import { useLocale } from "next-intl"
import { routing } from "@/i18n/routing"
import { ChevronDown, Globe } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { cn } from "@/lib/utils"
import {
  BR,
  US,
  ES,
  FR,
  DE,
  IT,
  CN,
  ID as FlagID,
  SA,
  IN,
} from "country-flag-icons/react/3x2"

const localeShortLabels: Record<string, string> = {
  en: "EN",
  pt: "PT",
  es: "ES",
  ar: "AR",
  hi: "HI",
  fr: "FR",
  de: "DE",
  id: "ID",
  zh: "ZH",
  it: "IT",
}

const localeFullLabels: Record<string, string> = {
  en: "English",
  pt: "Português",
  es: "Español",
  ar: "العربية",
  hi: "हिन्दी",
  fr: "Français",
  de: "Deutsch",
  id: "Bahasa",
  zh: "中文",
  it: "Italiano",
}

const flagComponents: Record<string, React.FC<{ className?: string }>> = {
  en: US,
  pt: BR,
  es: ES,
  ar: SA,
  hi: IN,
  fr: FR,
  de: DE,
  id: FlagID,
  zh: CN,
  it: IT,
}

function LocaleFlag({ locale, className }: { locale: string; className?: string }) {
  const Flag = flagComponents[locale]
  if (!Flag) return null
  return <Flag className={cn("w-5 shadow-sm", className)} />
}

export function LocaleSwitcher() {
  const locale = useLocale()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  const switchLocale = (nextLocale: string) => {
    document.cookie = `NEXT_LOCALE=${nextLocale}; path=/; max-age=${60 * 60 * 24 * 365}`
    setOpen(false)
    window.location.reload()
  }

  return (
    <div className="relative" ref={ref}>
      <button
        className={cn(
          "inline-flex h-8 items-center gap-1.5 rounded-md px-2 font-mono text-xs font-semibold text-ink-60 hover:bg-surface hover:text-ink",
          open && "bg-surface"
        )}
        onClick={() => setOpen(!open)}
      >
        <Globe className="h-4 w-4 text-ink-40" />
        <span className="hidden sm:inline">{localeShortLabels[locale]}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform duration-200", open && "rotate-180")} />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute right-0 top-full z-50 mt-2 min-w-44 rounded-xl border bg-popover p-1.5 shadow-[var(--shadow-pop)]">
            {routing.locales.map((loc) => (
              <button
                key={loc}
                onClick={() => switchLocale(loc)}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                  locale === loc
                    ? "bg-brand-soft text-ink font-medium"
                    : "text-foreground hover:bg-surface"
                )}
              >
                <LocaleFlag locale={loc} />
                <span className="text-base">{localeFullLabels[loc]}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
