"use client"

import { useEffect, useState, useRef, useCallback, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import Link from "next/link"
import { useLocale, useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { FilterChip } from "@/components/ui/filter-chip"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { StatusBadge } from "@/components/ui/status-badge"
import { ErrorState } from "@/components/error-state"
import { WhatsAppPreview } from "@/components/campaign/whatsapp-preview"
import { TimezoneSelect } from "@/components/timezone-select"
import type { TemplateContact } from "@/lib/template-variables"
import { Loader2, ArrowLeft, Play, Pause, Clock, Send, Trash2, Search, Filter, RotateCcw, Pencil } from "lucide-react"
import { toast } from "sonner"

interface Variation {
  id: string
  block_id: string
  content: string
}

interface Block {
  id: string
  campaign_id: string
  position: number
  original_text: string
  block_variations: Variation[]
}

interface Campaign {
  id: string
  list_id: string
  name: string
  status: string
  total_contacts: number
  sent_count: number
  min_interval_sec: number
  max_interval_sec: number
  scheduled_at_utc: string | null
  timezone: string
  send_window_start_local: string | null
  send_window_end_local: string | null
  created_at: string
  contact_lists: { name: string } | null
  whatsapp_connections: { session_name: string; phone_number: string } | null
  blocks: Block[]
}

interface ProgressData {
  status: string
  total: number
  sent: number
  pending: number
  failed: number
  last_error: string | null
  last_error_phone: string | null
  last_sent_at: string | null
  last_phone: string | null
  next_send_at: string | null
  countdown_sec: number
  min_interval_sec: number
  max_interval_sec: number
  scheduled_at_utc: string | null
  timezone: string
  send_window_start_local: string | null
  send_window_end_local: string | null
}

interface MessageLogEntry {
  id: string
  phone: string
  assembled_text: string
  status: string
  error: string | null
  sent_at: string | null
  created_at: string
  ack_status: number
  contact_name: string | null
}

function formatDateTimeLocalInTimeZone(value: string, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(value))
  const map = Object.fromEntries(parts.map(part => [part.type, part.value]))
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`
}

export default function CampaignDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const t = useTranslations("campaignDetail")
  const toastT = useTranslations("toasts")
  const locale = useLocale()

  const timeFormatter = useMemo(() => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", second: "2-digit" }), [locale])

  function formatCountdown(sec: number) {
    if (sec <= 0) return t("countdown.now")
    const m = Math.floor(sec / 60)
    const s = sec % 60
    if (m > 0) return t("countdown.minutesSeconds", { m, s })
    return t("countdown.seconds", { s })
  }

  const logStatusFilters = [
    { value: "all", label: t("logCard.filters.all") },
    { value: "sent", label: t("logCard.filters.sent") },
    { value: "pending", label: t("logCard.filters.pending") },
    { value: "failed", label: t("logCard.filters.failed") },
  ]

  const [campaign, setCampaign] = useState<Campaign | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [previewContact, setPreviewContact] = useState<TemplateContact | null>(null)
  const [progress, setProgress] = useState<ProgressData | null>(null)
  const [countdown, setCountdown] = useState(0)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const [showDeleteDialog, setShowDeleteDialog] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [messageLog, setMessageLog] = useState<MessageLogEntry[]>([])
  const [loadingMessages, setLoadingMessages] = useState(false)
  const [retryingMessageId, setRetryingMessageId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [searchInput, setSearchInput] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [totalMessages, setTotalMessages] = useState(0)
  const [logStatusFilter, setLogStatusFilter] = useState("all")
  const perPage = 50
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale), [locale])
  const dateTimeFormatter = useMemo(() => new Intl.DateTimeFormat(locale, {
    dateStyle: "short",
    timeStyle: "short",
  }), [locale])

  const [fullMessage, setFullMessage] = useState("")
  const [rulesSaving, setRulesSaving] = useState(false)
  const [rules, setRules] = useState({
    minInterval: "300",
    maxInterval: "600",
    scheduledAt: "",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    sendWindowStart: "",
    sendWindowEnd: "",
  })

  useEffect(() => {
    if (!campaign) return
    setRules({
      minInterval: String(campaign.min_interval_sec),
      maxInterval: String(campaign.max_interval_sec),
      timezone: campaign.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
      scheduledAt: campaign.scheduled_at_utc
        ? formatDateTimeLocalInTimeZone(campaign.scheduled_at_utc, campaign.timezone || "UTC")
        : "",
      sendWindowStart: campaign.send_window_start_local?.slice(0, 5) || "",
      sendWindowEnd: campaign.send_window_end_local?.slice(0, 5) || "",
    })
  }, [campaign])

  const fetchMessages = useCallback(async (p: number, s: string, status: string) => {
    if (!id) return
    setLoadingMessages(true)
    const params = new URLSearchParams({ page: String(p), perPage: String(perPage) })
    if (s) params.set("search", s)
    if (status !== "all") params.set("status", status)

    const res = await fetch(`/api/campaigns/${id}/messages?${params}`)
    const data = await res.json()

    if (Array.isArray(data)) {
      setMessageLog(data)
      setTotalMessages(data.length)
    } else {
      setMessageLog(data.messages || [])
      setTotalMessages(data.total ?? 0)
    }
    setLoadingMessages(false)
  }, [id])

  const totalPages = Math.ceil(totalMessages / perPage)

  useEffect(() => {
    if (!campaign?.blocks) {
      setFullMessage("")
      return
    }
    const selected = campaign.blocks
      .map(b => {
        const vars = b.block_variations
        const content = vars?.length
          ? vars[Math.floor(Math.random() * vars.length)].content
          : b.original_text
        return content
      })
      .join("\n\n")
    setFullMessage(selected)
  }, [campaign?.blocks])

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput)
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Fetch when page or debounced search changes
  useEffect(() => {
    fetchMessages(page, debouncedSearch, logStatusFilter)
  }, [page, debouncedSearch, logStatusFilter, fetchMessages])

  useEffect(() => {
    fetch(`/api/campaigns/${id}`)
      .then(r => {
        if (!r.ok) throw new Error("Not found")
        return r.json()
      })
      .then(data => { setCampaign(data); setLoading(false); setError(false) })
      .catch(() => { setLoading(false); setError(true) })
  }, [id])

  useEffect(() => {
    if (!campaign?.list_id) {
      setPreviewContact(null)
      return
    }
    fetch(`/api/contacts?listId=${campaign.list_id}`)
      .then(response => response.ok ? response.json() : [])
      .then(data => {
        const contact = Array.isArray(data) ? data[0] : null
        setPreviewContact(contact ? {
          full_name: contact.full_name,
          first_name: contact.first_name,
          phone: contact.phone,
          metadata: contact.metadata,
        } : null)
      })
      .catch(() => setPreviewContact(null))
  }, [campaign?.list_id])

  // Poll progress for active campaigns
  const campaignRef = useRef(campaign)
  campaignRef.current = campaign

  useEffect(() => {
    if (!campaign || (campaign.status !== "active" && campaign.status !== "draft")) return

    const fetchProgress = async () => {
      const res = await fetch(`/api/campaigns/${id}/progress`)
      if (!res.ok) return
      const data: ProgressData = await res.json()
      setProgress(data)
      setCountdown(data.countdown_sec)
      if (data.status === "active") {
        void fetchMessages(page, debouncedSearch, logStatusFilter)
      }

      // Refresh campaign data when progress changes
      const current = campaignRef.current!
      if (data.sent !== current.sent_count || data.status !== current.status) {
        fetch(`/api/campaigns/${id}`)
          .then(r => r.json())
          .then(c => setCampaign(c))
      }
    }

    fetchProgress()
    pollRef.current = setInterval(fetchProgress, 5000)

    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [id, campaign?.status, fetchMessages, page, debouncedSearch, logStatusFilter])

  // Tick countdown every second
  const countdownActive = useRef(false)
  useEffect(() => {
    if (countdown <= 0 || countdownActive.current) return
    countdownActive.current = true
    const tick = setInterval(() => {
      setCountdown(prev => {
        if (prev <= 1) {
          countdownActive.current = false
          clearInterval(tick)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => { countdownActive.current = false; clearInterval(tick) }
  }, [countdown])

  const handleStart = async () => {
    const res = await fetch(`/api/campaigns/${id}/start`, { method: "POST" })
    if (res.ok) {
      toast.success(toastT("campaignStarted"))
      const data = await fetch(`/api/campaigns/${id}`).then(r => r.json())
      setCampaign(data)
    } else {
      const err = await res.json()
      toast.error(err.error || toastT("campaignStartErrorConnection"))
    }
  }

  const handleRetryFailed = async () => {
    const res = await fetch(`/api/campaigns/${id}/retry-failed`, { method: "POST" })
    if (res.ok) {
      const data = await res.json()
      toast.success(toastT("retryQueued", { count: data.retried }))
      const updated = await fetch(`/api/campaigns/${id}`).then(r => r.json())
      setCampaign(updated)
    } else {
      const err = await res.json()
      toast.error(err.error || toastT("campaignStartError"))
    }
  }

  const handlePause = async () => {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "paused" }),
    })
    if (res.ok) {
      toast.success(toastT("campaignPaused"))
      const data = await res.json()
      setCampaign((prev) => prev ? { ...prev, ...data } : prev)
    } else {
      const err = await res.json()
      toast.error(err.error || toastT("campaignPauseError"))
    }
  }

  const handleResume = async () => {
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "active" }),
    })
    if (res.ok) {
      toast.success(toastT("campaignResumed"))
      const data = await res.json()
      setCampaign((prev) => prev ? { ...prev, ...data } : prev)
    } else {
      const err = await res.json()
      toast.error(err.error || toastT("campaignResumeError"))
    }
  }

  const handleSaveRules = async () => {
    const min = Number(rules.minInterval)
    const max = Number(rules.maxInterval)
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max <= min) {
      toast.error(t("rulesCard.invalidInterval"))
      return
    }
    if ((rules.sendWindowStart && !rules.sendWindowEnd) || (!rules.sendWindowStart && rules.sendWindowEnd)) {
      toast.error(t("rulesCard.invalidWindow"))
      return
    }

    setRulesSaving(true)
    const body: Record<string, unknown> = {
      min_interval_sec: min,
      max_interval_sec: max,
      timezone: rules.timezone,
      send_window_start_local: rules.sendWindowStart || null,
      send_window_end_local: rules.sendWindowEnd || null,
    }
    if (campaign?.status === "scheduled") {
      body.scheduled_at_local = rules.scheduledAt || null
    }
    const res = await fetch(`/api/campaigns/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      const data = await res.json()
      setCampaign((prev) => prev ? { ...prev, ...data } : prev)
      toast.success(t("rulesCard.saved"))
    } else {
      const err = await res.json().catch(() => ({}))
      toast.error(err.error || t("rulesCard.saveError"))
    }
    setRulesSaving(false)
  }

  const handleRetryMessage = async (messageId: string) => {
    setRetryingMessageId(messageId)
    const res = await fetch(`/api/campaigns/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messageId }),
    })
    if (res.ok) {
      toast.success(t("logCard.retrySuccess"))
      await fetchMessages(page, debouncedSearch, logStatusFilter)
      const data = await fetch(`/api/campaigns/${id}`).then(r => r.json())
      setCampaign(data)
    } else {
      const err = await res.json().catch(() => ({}))
      toast.error(err.error || t("logCard.retryError"))
    }
    setRetryingMessageId(null)
  }

  const handleDelete = async () => {
    setDeleting(true)

    const res = await fetch(`/api/campaigns/${id}`, { method: "DELETE" })

    if (!res.ok) {
      const err = await res.json()
      toast.error(err.error || toastT("campaignDeletedActiveError"))
      setDeleting(false)
      setShowDeleteDialog(false)
      return
    }

    setDeleting(false)
    setShowDeleteDialog(false)
    toast.success(toastT("campaignDeletedShort"))
    router.push("/dashboard/campaigns")
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" aria-label={t("backAriaLabel")} onClick={() => router.push("/dashboard/campaigns")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <h1 className="app-page-title">{t("errorTitle")}</h1>
        </div>
        <ErrorState
          title={t("errorStateTitle")}
          description={t("errorStateDescription")}
          onRetry={() => { setLoading(true); setError(false); window.location.reload() }}
        />
      </div>
    )
  }

  if (!campaign) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" aria-label={t("backAriaLabel")} onClick={() => router.push("/dashboard/campaigns")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="app-page-title">{t("notFoundTitle")}</h1>
            <p className="app-page-subtitle">{t("notFoundDescription")}</p>
          </div>
        </div>
      </div>
    )
  }

  const pct = campaign.total_contacts > 0
    ? Math.round((campaign.sent_count / campaign.total_contacts) * 100)
    : 0

  const isActive = campaign.status === "active"

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="ghost" size="icon" aria-label={t("backAriaLabel")} onClick={() => router.push("/dashboard/campaigns")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <div className="flex items-center gap-3">
            <h1 className="app-page-title">{campaign.name}</h1>
            <StatusBadge status={campaign.status} />
          </div>
          <p className="app-page-subtitle">
            {t("createdAt", { date: dateFormatter.format(new Date(campaign.created_at)) })}
          </p>
        </div>
        {campaign.status === "draft" && (
          <Link href={`/dashboard/campaigns/${campaign.id}/edit`} className="inline-flex items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground">
            <Pencil className="h-4 w-4" />
            Edit
          </Link>
        )}
        {(campaign.status === "draft" || campaign.status === "scheduled") && (
          <Button onClick={handleStart}>
            <Play className="h-4 w-4 mr-2" />
            {campaign.status === "scheduled" ? t("actions.startNow") : t("actions.startCampaign")}
          </Button>
        )}
        {isActive && (
          <Button variant="outline" onClick={handlePause}>
            <Pause className="h-4 w-4 mr-2" />
            {t("actions.pause")}
          </Button>
        )}
        {campaign.status === "paused" && (
          <>
            <Button variant="outline" onClick={handleResume}>
              <Play className="h-4 w-4 mr-2" />
              {t("actions.resume")}
            </Button>
            <Button variant="outline" onClick={handleRetryFailed}>
              <RotateCcw className="h-4 w-4 mr-2" />
              {t("actions.retryFailed")}
            </Button>
          </>
        )}
        {(isActive || campaign.status === "completed") && progress && progress.failed > 0 && (
          <Button variant="outline" onClick={handleRetryFailed}>
            <RotateCcw className="h-4 w-4 mr-2" />
            {t("actions.retryFailed")} ({progress.failed})
          </Button>
        )}
        <Button variant="ghost" size="icon" aria-label={t("actions.deleteAriaLabel")} onClick={() => setShowDeleteDialog(true)}>
          <Trash2 className="h-4 w-4 text-destructive" />
        </Button>
      </div>

      {/* Progress Card */}
      {isActive && (
        <Card>
          <CardContent className="pt-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Send className="h-4 w-4 text-success" />
                  <span className="text-sm font-medium">{t("progressCard.title")}</span>
                </div>
                <span className="text-sm text-ink-40">
                  {t("progressCard.sentOfTotal", { sent: campaign.sent_count, total: campaign.total_contacts })}
                  {progress && progress.pending > 0 && ` · ${t("progressCard.pending", { pending: progress.pending })}`}
                  {progress && progress.failed > 0 && ` · ${t("progressCard.failed", { failed: progress.failed })}`}
                </span>
              </div>
              <Progress
                value={pct}
                className={`h-2 rounded-full ${
                  progress && progress.failed > 0
                    ? "[&>div]:bg-destructive"
                    : ""
                }`}
              />
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink-40">{t("progressCard.percentComplete", { pct })}</span>
                {progress?.last_phone && (
                  <span className="text-xs text-ink-40">
                    {t("progressCard.lastPhone", { phone: progress.last_phone })}
                  </span>
                )}
              </div>
              {progress && progress.pending > 0 && (
                <div className="rounded-lg bg-surface px-4 py-3 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-ink-40 shrink-0" />
                    {countdown > 0 ? (
                      <div>
                        <span className="font-semibold text-ink">
                          {timeFormatter.format(new Date(Date.now() + countdown * 1000))}
                        </span>
                        <span className="ml-2 text-ink-40">
                          ({t("progressCard.nextMessageIn", { countdown: formatCountdown(countdown) })})
                        </span>
                      </div>
                    ) : (
                      <span className="font-semibold text-success">{t("progressCard.sending")}</span>
                    )}
                  </div>
                  <div className="text-xs text-ink-40 text-right shrink-0">
                    <div>{t("progressCard.intervalNote", {
                      min: Math.round(campaign.min_interval_sec / 60),
                      max: Math.round(campaign.max_interval_sec / 60),
                    })}</div>
                    <div className="font-medium text-ink">
                      {t("progressCard.eta", {
                        eta: (() => {
                          const avgSec = (campaign.min_interval_sec + campaign.max_interval_sec) / 2
                          const remainSec = progress.pending * avgSec
                          const h = Math.floor(remainSec / 3600)
                          const m = Math.floor((remainSec % 3600) / 60)
                          return h > 0 ? `~${h}h ${m}min` : `~${m}min`
                        })(),
                      })}
                    </div>
                  </div>
                </div>
              )}
              {(!progress || progress.pending === 0) && (
                <div className="text-sm font-semibold text-success flex items-center gap-2">
                  <Clock className="h-4 w-4" />
                  {t("progressCard.allSent")}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Campaign summary */}
      <Card>
        <CardHeader className="flex justify-between pb-4">
          <CardTitle className="text-lg">{t("detailsCard.title")}</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-lg bg-surface p-4">
              <dt className="text-xs font-medium text-ink-40">{t("detailsCard.recipients")}</dt>
              <dd className="mt-1 font-semibold text-ink">{campaign.contact_lists?.name || "-"}</dd>
            </div>
            <div className="rounded-lg bg-surface p-4">
              <dt className="text-xs font-medium text-ink-40">{t("detailsCard.sentBy")}</dt>
              <dd className="mt-1 font-semibold text-ink">{campaign.whatsapp_connections?.session_name || "-"}</dd>
              {campaign.whatsapp_connections?.phone_number && (
                <p className="mt-1 font-mono text-[11px] text-ink-40">{campaign.whatsapp_connections.phone_number}</p>
              )}
            </div>
            <div className="rounded-lg bg-surface p-4">
              <dt className="text-xs font-medium text-ink-40">{t("detailsCard.interval")}</dt>
              <dd className="mt-1 font-mono text-sm font-semibold text-ink">
                {campaign.min_interval_sec}-{campaign.max_interval_sec}s
              </dd>
            </div>
            <div className="rounded-lg bg-surface p-4">
              <dt className="text-xs font-medium text-ink-40">{t("detailsCard.messageParts")}</dt>
              <dd className="mt-1 font-semibold text-ink">{campaign.blocks.length}</dd>
              {progress && progress.failed > 0 && (
                <p className="mt-1 text-xs font-medium text-destructive">
                  {t("detailsCard.failures")}: {progress.failed}
                </p>
              )}
            </div>
          </dl>
          {progress?.last_error && (
            <div className="mt-4 rounded-lg border border-destructive/20 bg-destructive/5 p-3">
              <p className="text-xs font-medium text-destructive">{t("detailsCard.lastError")}</p>
              <p className="mt-1 break-words text-xs text-destructive">{progress.last_error}</p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex justify-between pb-4">
          <CardTitle className="text-lg">{t("rulesCard.title")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-ink-40">{t("rulesCard.description")}</p>
          {campaign.status === "scheduled" && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="rules-scheduled-at">{t("rulesCard.startAtLabel")}</Label>
                <Input
                  id="rules-scheduled-at"
                  type="datetime-local"
                  value={rules.scheduledAt}
                  onChange={event => setRules(prev => ({ ...prev, scheduledAt: event.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rules-timezone">{t("rulesCard.timezoneLabel")}</Label>
                <TimezoneSelect
                  id="rules-timezone"
                  value={rules.timezone}
                  onChange={value => setRules(prev => ({ ...prev, timezone: value }))}
                  placeholder={t("rulesCard.timezonePlaceholder")}
                />
              </div>
            </div>
          )}
          {campaign.status !== "scheduled" && (
            <div className="space-y-2">
              <Label htmlFor="rules-timezone">{t("rulesCard.timezoneLabel")}</Label>
              <TimezoneSelect
                id="rules-timezone"
                value={rules.timezone}
                onChange={value => setRules(prev => ({ ...prev, timezone: value }))}
                placeholder={t("rulesCard.timezonePlaceholder")}
              />
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rules-min-interval">{t("rulesCard.minIntervalLabel")}</Label>
              <Input
                id="rules-min-interval"
                type="number"
                value={rules.minInterval}
                onChange={event => setRules(prev => ({ ...prev, minInterval: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rules-max-interval">{t("rulesCard.maxIntervalLabel")}</Label>
              <Input
                id="rules-max-interval"
                type="number"
                value={rules.maxInterval}
                onChange={event => setRules(prev => ({ ...prev, maxInterval: event.target.value }))}
              />
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="rules-window-start">{t("rulesCard.windowStartLabel")}</Label>
              <Input
                id="rules-window-start"
                type="time"
                value={rules.sendWindowStart}
                onChange={event => setRules(prev => ({ ...prev, sendWindowStart: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="rules-window-end">{t("rulesCard.windowEndLabel")}</Label>
              <Input
                id="rules-window-end"
                type="time"
                value={rules.sendWindowEnd}
                onChange={event => setRules(prev => ({ ...prev, sendWindowEnd: event.target.value }))}
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button onClick={handleSaveRules} disabled={rulesSaving}>
              {rulesSaving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("rulesCard.save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Variations + Preview */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card className="h-full">
          <CardHeader className="flex justify-between pb-4">
            <CardTitle className="text-lg">{t("messageCard.title")}</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue={`block-0`}>
              <TabsList className="max-w-full overflow-x-auto">
                {campaign.blocks.map((b, i) => (
                  <TabsTrigger key={b.id} value={`block-${i}`}>
                    {t("messageCard.partLabel", { number: i + 1 })}
                  </TabsTrigger>
                ))}
              </TabsList>
              {campaign.blocks.map((block, i) => (
                <TabsContent key={block.id} value={`block-${i}`} className="mt-4 space-y-3">
                  <div className="rounded-lg border border-brand-soft bg-brand-tint p-3 text-sm">
                    <p className="mb-1 text-xs text-ink-40">{t("messageCard.originalLabel")}</p>
                    {block.original_text}
                  </div>
                  {block.block_variations?.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-ink-40">{t("messageCard.variationsLabel", { count: block.block_variations.length })}</p>
                      <div className="grid gap-2">
                        {block.block_variations.map((v, vi) => (
                          <div key={v.id} className="rounded-lg border border-line bg-surface p-3 text-sm">
                            <span className="mr-2 font-mono text-xs font-semibold text-ink-40">#{vi + 1}</span>
                            {v.content}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {(!block.block_variations?.length) && (
                    <p className="text-xs text-ink-40">{t("messageCard.singleVariation")}</p>
                  )}
                </TabsContent>
              ))}
            </Tabs>
          </CardContent>
        </Card>

        <Card className="h-full lg:sticky lg:top-24 lg:self-start">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">{t("previewCard.title")}</CardTitle>
            <p className="text-xs text-ink-40">
              {previewContact?.full_name
                ? t("previewCard.sampleContact", { name: previewContact.full_name })
                : t("previewCard.selectListHint")}
            </p>
          </CardHeader>
          <CardContent>
            <WhatsAppPreview text={fullMessage} contact={previewContact} contactName="Ana Paula" className="min-h-[360px]" />
          </CardContent>
        </Card>
      </div>

      {/* Message Log */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <CardTitle className="text-lg">{t("logCard.title")}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1">
              <Filter className="ml-2 h-3.5 w-3.5 text-ink-40" />
              {logStatusFilters.map((filter) => (
                <FilterChip
                  key={filter.value}
                  active={logStatusFilter === filter.value}
                  onClick={() => {
                    setLogStatusFilter(filter.value)
                    setPage(1)
                  }}
                  className="h-7 px-2.5 text-xs"
                >
                  {filter.label}
                </FilterChip>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-40" />
              <Input
                placeholder={t("logCard.searchPlaceholder")}
                className="h-9 w-48 pl-7 text-xs"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loadingMessages ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin" />
            </div>
          ) : messageLog.length === 0 && (debouncedSearch || logStatusFilter !== "all") ? (
              <p className="py-8 text-center text-sm text-ink-40">
              {t("logCard.noResults")}
              {debouncedSearch && t("logCard.noResultsForSearch", { search: debouncedSearch })}
            </p>
          ) : messageLog.length === 0 ? (
            <p className="py-8 text-center text-sm text-ink-40">{t("logCard.noLogYet")}</p>
          ) : (
            <>
              <div className="max-h-[400px] overflow-y-auto overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("logCard.table.recipient")}</TableHead>
                      <TableHead>{t("logCard.table.phone")}</TableHead>
                      <TableHead>{t("logCard.table.status")}</TableHead>
                      <TableHead>{t("logCard.table.sentAt")}</TableHead>
                      <TableHead className="text-right">{t("logCard.table.actions")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {messageLog.map(msg => (
                      <TableRow
                        key={msg.id}
                        className={msg.status === "failed" ? "bg-destructive/10 dark:bg-destructive/20" : ""}
                      >
                        <TableCell className="font-medium text-sm py-3">{msg.contact_name || "-"}</TableCell>
                        <TableCell className="font-mono text-xs py-3">{msg.phone}</TableCell>
                        <TableCell className="py-3">
                          <StatusBadge status={msg.status} />
                          {msg.status === "failed" && msg.error && (
                            <p className="mt-1 text-[11px] text-destructive leading-tight max-w-[180px]">
                              {msg.error.includes("LID") || msg.error.includes("cadastrado") || msg.error.includes("registered")
                                ? t("logCard.errorNotOnWhatsApp")
                                : msg.error}
                            </p>
                          )}
                        </TableCell>
                        <TableCell className="py-3 font-mono text-xs text-ink-40">
                          {msg.sent_at ? dateTimeFormatter.format(new Date(msg.sent_at)) : "-"}
                        </TableCell>
                        <TableCell className="py-3 text-right">
                          {msg.status === "failed" ? (
                            <Button
                              variant="ghost"
                              size="icon-sm"
                              title={msg.error ? `${t("logCard.retry")}: ${msg.error}` : t("logCard.retry")}
                              aria-label={t("logCard.retry")}
                              disabled={retryingMessageId === msg.id}
                              onClick={() => void handleRetryMessage(msg.id)}
                            >
                              {retryingMessageId === msg.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          ) : (
                            <span className="font-mono text-xs text-ink-20">-</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {totalMessages > perPage && (
                <div className="flex items-center justify-between pt-4">
                  <p className="text-sm text-ink-40">
                    {t("logCard.pagination.showing", { start: (page - 1) * perPage + 1, end: Math.min(page * perPage, totalMessages), total: totalMessages })}
                  </p>
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
                      {t("logCard.pagination.previous")}
                    </Button>
                    <span className="font-mono text-sm text-ink-40">
                      {t("logCard.pagination.pageOf", { page, totalPages })}
                    </span>
                    <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)}>
                      {t("logCard.pagination.next")}
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDialog(false)}>{t("deleteDialog.cancel")}</Button>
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
