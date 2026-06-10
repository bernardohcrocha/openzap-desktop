"use client"

import { useEffect, useState, useMemo } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { Button, buttonVariants } from "@/components/ui/button"
import { FilterChip } from "@/components/ui/filter-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Progress } from "@/components/ui/progress"
import { Input } from "@/components/ui/input"
import { StatusBadge } from "@/components/ui/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { ErrorState } from "@/components/error-state"
import { Loader2, Plus, Send, Play, Pause, Eye, CheckCircle2, Trash2, Activity, FileSpreadsheet, Search, Filter, Pencil } from "lucide-react"
import { toast } from "sonner"

interface Campaign {
  id: string
  name: string
  status: string
  total_contacts: number
  sent_count: number
  failed_count: number
  min_interval_sec: number
  max_interval_sec: number
  created_at: string
  contact_lists: { name: string } | null
  whatsapp_connections: { session_name: string } | null
}

function CampaignsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardHeader className="pb-2">
              <Skeleton className="h-4 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-8 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Skeleton className="h-9 w-full max-w-md" />
      <div className="rounded-lg border">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-4 border-b last:border-0">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function CampaignsPage() {
  const t = useTranslations("campaigns")
  const toastT = useTranslations("toasts")
  const locale = useLocale()
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [deleteId, setDeleteId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [statusFilter, setStatusFilter] = useState("all")
  const [searchQuery, setSearchQuery] = useState("")
  const dateFormatter = useMemo(
    () => new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" }),
    [locale]
  )

  const statusFilters = [
    { value: "all", label: t("status.all") },
    { value: "active", label: t("status.active") },
    { value: "scheduled", label: t("status.scheduled") },
    { value: "completed", label: t("status.completed") },
  ]

  const fetchCampaigns = async () => {
    try {
      setError(false)
      const res = await fetch("/api/campaigns")
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setCampaigns(data)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void fetchCampaigns()
    const refresh = () => {
      if (document.visibilityState === "visible") void fetchCampaigns()
    }
    const interval = setInterval(refresh, 5000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])

  const handleDelete = async () => {
    if (!deleteId) return
    setDeleting(true)

    try {
      const res = await fetch(`/api/campaigns/${deleteId}`, { method: "DELETE" })
      if (!res.ok) {
        const err = await res.json()
        toast.error(err.error || toastT("campaignDeleteError"))
        setDeleting(false)
        setDeleteId(null)
        return
      }
      setDeleting(false)
      setDeleteId(null)
      await fetchCampaigns()
      toast.success(toastT("campaignDeleted"))
    } catch {
      toast.error(toastT("campaignDeleteError"))
      setDeleting(false)
      setDeleteId(null)
    }
  }

  const filteredCampaigns = useMemo(() => {
    let result = campaigns
    if (statusFilter !== "all") {
      result = result.filter(c => c.status === statusFilter)
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase()
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.contact_lists?.name?.toLowerCase().includes(q) ||
        c.whatsapp_connections?.session_name?.toLowerCase().includes(q)
      )
    }
    return result
  }, [campaigns, statusFilter, searchQuery])

  if (error) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="app-page-title">{t("pageTitle")}</h1>
          <p className="app-page-subtitle mt-1">{t("pageDescription")}</p>
        </div>
        <ErrorState onRetry={() => { setLoading(true); fetchCampaigns() }} />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <div>
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-4 w-72 mt-2" />
        </div>
        <CampaignsSkeleton />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header & Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="app-page-title">{t("pageTitle")}</h1>
          <p className="app-page-subtitle mt-1">{t("pageDescription")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64 lg:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-40" />
            <Input
              placeholder={t("searchPlaceholder")}
              aria-label={t("searchAriaLabel")}
              className="w-full pl-10 text-sm"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-1">
            {statusFilters.map((filter) => (
              <FilterChip
                key={filter.value}
                active={statusFilter === filter.value}
                onClick={() => setStatusFilter(filter.value)}
              >
                {filter.label}
              </FilterChip>
            ))}
          </div>
          <Link href="/dashboard/campaigns/new" className={buttonVariants()}>
            <Plus className="h-4 w-4" />
            {t("newCampaign")}
          </Link>
        </div>
      </div>

      {filteredCampaigns.length === 0 ? (
        <EmptyState
          icon={Send}
          title={searchQuery || statusFilter !== "all" ? t("emptyWithSearchTitle") : t("emptyTitle")}
          description={searchQuery || statusFilter !== "all"
            ? t("emptyWithSearchDescription")
            : t("emptyDescription")
          }
          action={!searchQuery && statusFilter === "all" ? {
            label: t("emptyAction"),
            onClick: () => window.location.href = "/dashboard/campaigns/new",
          } : undefined}
        />
      ) : (
        <div className="app-table-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead>{t("table.status")}</TableHead>
                <TableHead>{t("table.recipients")}</TableHead>
                <TableHead>{t("table.sentBy")}</TableHead>
                <TableHead>{t("table.progress")}</TableHead>
                <TableHead>{t("table.interval")}</TableHead>
                <TableHead>{t("table.createdAt")}</TableHead>
                <TableHead className="text-right">{t("table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCampaigns.map(c => {
                const pct = c.total_contacts > 0
                  ? Math.round((c.sent_count / c.total_contacts) * 100)
                  : 0
                const isDone = c.status === "completed" || c.status === "cancelled"

                return (
                  <TableRow key={c.id} className="group">
                    <TableCell className="py-4">
                      <span className="text-sm font-semibold text-ink">{c.name}</span>
                    </TableCell>
                    <TableCell className="py-4">
                      <StatusBadge status={c.status} />
                    </TableCell>
                    <TableCell className="text-sm text-ink-40">{c.contact_lists?.name || "-"}</TableCell>
                    <TableCell className="text-sm text-ink-40">{c.whatsapp_connections?.session_name || "-"}</TableCell>
                    <TableCell className="py-4 min-w-[160px]">
                      <div className="flex items-center gap-3">
                        <div className="h-[5px] w-24 overflow-hidden rounded-full bg-surface">
                          <div 
                            className={`h-full rounded-full transition-all duration-500 ${
                              c.failed_count > 0
                                ? "bg-neg"
                                : "bg-primary"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="whitespace-nowrap font-mono text-[11px] text-ink-40">
                          {t("progress.sentOfTotal", { sent: c.sent_count, total: c.total_contacts })}
                          {c.failed_count > 0 && <span className="ml-1 text-neg">{t("progress.failedSuffix", { failed: c.failed_count })}</span>}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-[11px] text-ink-60">{c.min_interval_sec}-{c.max_interval_sec}s</TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[11px] text-ink-60">{dateFormatter.format(new Date(c.created_at))}</TableCell>
                    <TableCell className="py-4">
                      <div className="flex justify-end gap-1">
                        {c.status === "draft" ? (
                          <Link href={`/dashboard/campaigns/${c.id}/edit`} className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-ink-40 hover:bg-surface hover:text-ink" aria-label={t("actions.edit")}>
                            <Pencil className="h-4 w-4" />
                          </Link>
                        ) : (
                          <Link href={`/dashboard/campaigns/${c.id}`} className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-ink-40 hover:bg-surface hover:text-ink">
                            <Eye className="h-4 w-4" />
                          </Link>
                        )}
                        <Button variant="ghost" size="icon-sm" className="text-ink-40 hover:bg-destructive/10 hover:text-destructive" aria-label={t("actions.deleteAriaLabel")} onClick={() => setDeleteId(c.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                        {(c.status === "draft" || c.status === "scheduled") && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={async () => {
                              const res = await fetch(`/api/campaigns/${c.id}/start`, { method: "POST" })
                              if (res.ok) {
                                toast.success(toastT("campaignStarted"))
                                await fetchCampaigns()
                              } else {
                                const err = await res.json()
                                toast.error(err.error || toastT("campaignStartError"))
                              }
                            }}
                          >
                            <Play className="h-3 w-3" />
                            {c.status === "scheduled" ? t("actions.startNow") : t("actions.start")}
                          </Button>
                        )}
                        {c.status === "active" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={async () => {
                              const res = await fetch(`/api/campaigns/${c.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: "paused" }),
                              })
                              if (res.ok) {
                                toast.success(toastT("campaignPaused"))
                                await fetchCampaigns()
                              } else {
                                const err = await res.json()
                                toast.error(err.error || toastT("campaignPauseError"))
                              }
                            }}
                          >
                            <Pause className="h-3 w-3" />
                            {t("actions.pause")}
                          </Button>
                        )}
                        {c.status === "paused" && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="gap-2"
                            onClick={async () => {
                              const res = await fetch(`/api/campaigns/${c.id}`, {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ status: "active" }),
                              })
                              if (res.ok) {
                                toast.success(toastT("campaignResumed"))
                                await fetchCampaigns()
                              } else {
                                const err = await res.json()
                                toast.error(err.error || toastT("campaignResumeError"))
                              }
                            }}
                          >
                            <Play className="h-3 w-3" />
                            {t("actions.resume")}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={!!deleteId} onOpenChange={(open) => { if (!open) setDeleteId(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteId(null)}>{t("deleteDialog.cancel")}</Button>
            <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("deleteDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
