"use client"

import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useState } from "react"
import { useTranslations } from "next-intl"
import { ArrowRight, CheckCircle2, Loader2, Sparkles } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { toast } from "sonner"

type StandardField = "phone" | "name" | "first_name"
type ColumnUse = StandardField | "custom" | "ignore"

type Analysis = {
  headers: string[]
  samples: Array<Record<string, string>>
  rowCount: number
  aiAssisted: boolean
  mapping: {
    phone: string | null
    name: string | null
    first_name: string | null
  }
}

type ColumnMapping = {
  header: string
  use: ColumnUse
  key: string
}

export interface ImportedContact {
  full_name: string
  first_name: string
  phone: string
  metadata: Record<string, string>
}

interface ContactImportMappingProps {
  file: File
}

export interface ContactImportMappingRef {
  getContacts: () => Promise<ImportedContact[] | null>
}

function FieldLabel({ label, required = false }: { label: string; required?: boolean }) {
  return (
    <span className="font-semibold text-ink">
      {label}
      {required && <span className="ml-1 text-deep">*</span>}
    </span>
  )
}

function variableKey(header: string, index: number) {
  const value = header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
  return value && /^[a-z]/.test(value) ? value : `field_${index + 1}`
}

export const ContactImportMapping = forwardRef<ContactImportMappingRef, ContactImportMappingProps>(function ContactImportMapping({ file }, ref) {
  const t = useTranslations("contactMapping")
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [columns, setColumns] = useState<ColumnMapping[]>([])
  const [analyzing, setAnalyzing] = useState(true)

  useEffect(() => {
    const analyze = async () => {
      setAnalyzing(true)
      setAnalysis(null)
      const data = new FormData()
      data.append("file", file)
      try {
        const response = await fetch("/api/normalize-contacts", { method: "POST", body: data })
        const result: Analysis = await response.json()
        if (!response.ok) throw new Error()
        const usedKeys = new Set(["phone", "name", "first_name", "full_name"])
        setAnalysis(result)
        setColumns(result.headers.map((header, index) => {
          const use = result.mapping.phone === header
            ? "phone"
            : result.mapping.name === header
              ? "name"
              : result.mapping.first_name === header
                ? "first_name"
                : "custom"
          const baseKey = variableKey(header, index)
          let key = baseKey
          let suffix = 2
          while (usedKeys.has(key)) key = `${baseKey}_${suffix++}`
          if (use === "custom") usedKeys.add(key)
          return { header, use, key }
        }))
      } catch {
        toast.error(t("analysisError"))
      } finally {
        setAnalyzing(false)
      }
    }
    void analyze()
  }, [file, t])

  const mapped = useMemo(() => ({
    phone: columns.find(column => column.use === "phone")?.header || null,
    name: columns.find(column => column.use === "name")?.header || null,
    first_name: columns.find(column => column.use === "first_name")?.header || null,
    extras: columns
      .filter(column => column.use === "custom")
      .map(column => ({ header: column.header, key: column.key })),
  }), [columns])

  const updateUse = (header: string, use: ColumnUse) => {
    setColumns(current => current.map(column => {
      if (column.header === header) return { ...column, use }
      if (use !== "custom" && use !== "ignore" && column.use === use) {
        return { ...column, use: "custom" }
      }
      return column
    }))
  }

  const updateKey = (header: string, key: string) => {
    setColumns(current => current.map(column =>
      column.header === header ? { ...column, key: variableKey(key, 0) } : column
    ))
  }

  const columnUseLabel = (use: ColumnUse) => {
    if (use === "phone") return t("phone")
    if (use === "name") return t("name")
    if (use === "first_name") return t("firstName")
    if (use === "custom") return t("customVariable")
    return t("ignoreColumn")
  }

  const getContacts = useCallback(async () => {
    if (!mapped.phone) {
      toast.error(t("phoneRequired"))
      return null
    }
    const customKeys = mapped.extras.map(extra => extra.key)
    const reserved = new Set(["phone", "name", "first_name", "full_name"])
    if (new Set(customKeys).size !== customKeys.length || customKeys.some(key => reserved.has(key))) {
      toast.error(t("duplicateVariable"))
      return null
    }

    const data = new FormData()
    data.append("file", file)
    data.append("mapping", JSON.stringify(mapped))
    try {
      const response = await fetch("/api/normalize-contacts", { method: "POST", body: data })
      const result = await response.json()
      if (!response.ok) throw new Error()
      return result.contacts as ImportedContact[]
    } catch {
      toast.error(t("confirmError"))
      return null
    }
  }, [file, mapped, t])

  useImperativeHandle(ref, () => ({ getContacts }), [getContacts])

  if (analyzing) {
    return <p className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{t("analyzing")}</p>
  }
  if (!analysis) return null

  return (
    <div className="space-y-4">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium">
          {analysis.aiAssisted && <Sparkles className="h-4 w-4 text-deep" />}
          {t("title", { count: analysis.rowCount })}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">{t("reviewHelp")}</p>
      </div>

      <div className="overflow-hidden rounded-xl border">
        <div className="grid grid-cols-[minmax(130px,1fr)_32px_minmax(130px,1fr)_minmax(180px,1.35fr)] gap-2 bg-paper px-3 py-3 font-mono text-[11px] font-semibold uppercase tracking-[0.8px] text-ink-40">
          <span>{t("sourceColumn")}</span>
          <span />
          <span>{t("exampleValue")}</span>
          <span>{t("mapAs")}</span>
        </div>
        {columns.map(column => {
          const example = analysis.samples
            .map(sample => sample[column.header])
            .find(value => Boolean(value)) || "-"
          return (
            <div key={column.header} className="grid grid-cols-[minmax(130px,1fr)_32px_minmax(130px,1fr)_minmax(180px,1.35fr)] items-center gap-2 border-t px-3 py-3 text-sm">
              <span className="font-medium truncate" title={column.header}>{column.header}</span>
              <ArrowRight className="h-4 w-4 text-ink-20" />
              <span className="truncate text-ink-40" title={example}>
                {example}
              </span>
              <div className="space-y-2">
                <Select value={column.use} onValueChange={value => value && updateUse(column.header, value as ColumnUse)}>
                  <SelectTrigger className="w-full">
                    <SelectValue>
                      <FieldLabel label={columnUseLabel(column.use)} required={column.use === "phone"} />
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="phone"><FieldLabel label={t("phone")} required /></SelectItem>
                    <SelectItem value="name"><FieldLabel label={t("name")} /></SelectItem>
                    <SelectItem value="first_name"><FieldLabel label={t("firstName")} /></SelectItem>
                    <SelectItem value="custom"><FieldLabel label={t("customVariable")} /></SelectItem>
                    <SelectItem value="ignore"><span className="text-ink-40">{t("ignoreColumn")}</span></SelectItem>
                  </SelectContent>
                </Select>
                {column.use === "custom" && (
                  <div className="flex items-center rounded-md border bg-card px-2 text-xs">
                    <span className="text-ink-40">{"{{"}</span>
                    <Input
                      value={column.key}
                      onChange={event => updateKey(column.header, event.target.value)}
                      className="h-7 border-0 px-1 text-xs shadow-none focus-visible:ring-0"
                    />
                    <span className="text-ink-40">{"}}"}</span>
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>

      <div className="rounded-lg bg-brand-tint p-3 text-sm text-deep">
        {mapped.phone && (
          <p>
            <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
            {t.rich("phoneMapped", { header: () => <strong className="font-semibold text-ink">{mapped.phone}</strong> })}
          </p>
        )}
        {mapped.name && !mapped.first_name && (
          <p>
            <CheckCircle2 className="mr-1.5 inline h-4 w-4" />
            {t.rich("firstNameDerived", { header: () => <strong className="font-semibold text-ink">{mapped.name}</strong> })}
          </p>
        )}
        {mapped.extras.length > 0 && (
          <p><CheckCircle2 className="mr-1.5 inline h-4 w-4" />{t("variablesCount", { count: mapped.extras.length })}</p>
        )}
      </div>

    </div>
  )
})
