"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { MessageEditor } from "@/components/campaign/message-editor"
import { WhatsAppPreview } from "@/components/campaign/whatsapp-preview"
import { TimezoneSelect } from "@/components/timezone-select"
import { htmlToWhatsAppMarkdown } from "@/lib/whatsapp-markdown"
import type { TemplateContact } from "@/lib/template-variables"
import { Loader2, Wand2, AlertCircle, CalendarClock } from "lucide-react"
import { toast } from "sonner"

export default function NewCampaignPage() {
  const router = useRouter()
  const t = useTranslations("newCampaign")
  const [name, setName] = useState("")
  const [connectionId, setConnectionId] = useState("")
  const [listId, setListId] = useState("")
  const [minInterval, setMinInterval] = useState("300")
  const [maxInterval, setMaxInterval] = useState("600")
  const [scheduleMode, setScheduleMode] = useState<"now" | "scheduled">("now")
  const [scheduledAt, setScheduledAt] = useState("")
  const [timezone, setTimezone] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC")
  const [sendWindowStart, setSendWindowStart] = useState("09:00")
  const [sendWindowEnd, setSendWindowEnd] = useState("17:00")

  const [connections, setConnections] = useState<any[]>([])
  const [lists, setLists] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Editor state
  const [messageHtml, setMessageHtml] = useState("")
  const [messageText, setMessageText] = useState("")
  const [availableVariables, setAvailableVariables] = useState(["name", "first_name", "phone"])

  // Variation state
  const [generating, setGenerating] = useState(false)
  const [variations, setVariations] = useState<any[] | null>(null)
  const [previewContact, setPreviewContact] = useState<TemplateContact | null>(null)

  // Validation
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  const validate = () => {
    const newErrors: Record<string, string> = {}
    if (!name.trim()) newErrors.name = t("validation.campaignNameRequired")
    if (!connectionId) newErrors.connectionId = t("validation.whatsappRequired")
    if (!listId) newErrors.listId = t("validation.listRequired")
    if (!messageText.trim()) newErrors.message = t("validation.messageRequired")
    if (parseInt(minInterval) >= parseInt(maxInterval)) {
      newErrors.interval = t("validation.intervalInvalid")
    }
    if (scheduleMode === "scheduled" && !scheduledAt) {
      newErrors.schedule = t("validation.scheduleRequired")
    }
    if ((sendWindowStart && !sendWindowEnd) || (!sendWindowStart && sendWindowEnd)) {
      newErrors.sendWindow = t("validation.sendWindowInvalid")
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  const getConnectedConnections = () => connections.filter((c: any) => c.status === "connected")

  const loadOptions = useCallback(async () => {
    const [conns, listsData] = await Promise.all([
      fetch("/api/connections").then(r => r.json()),
      fetch("/api/contact-lists").then(r => r.json()),
    ])
    setConnections(conns)
    const connectedConns = conns.filter((connection: any) => connection.status === "connected")
    setConnectionId(current => current || (connectedConns.length === 1 ? connectedConns[0].id : ""))
    setLists(listsData)
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadOptions()
    const refresh = () => {
      if (document.visibilityState === "visible") void loadOptions()
    }
    const interval = setInterval(refresh, 5000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadOptions])

  useEffect(() => {
    if (!listId) {
      setAvailableVariables(["name", "first_name", "phone"])
      setPreviewContact(null)
      return
    }
    fetch(`/api/contact-lists/${listId}/variables`)
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (Array.isArray(data?.variables)) setAvailableVariables(data.variables)
      })
      .catch(() => {})
    fetch(`/api/contacts?listId=${listId}`)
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
  }, [listId])

  // Unsaved changes guard
  useEffect(() => {
    const hasUnsavedChanges = name.trim() || listId || messageText.trim()
    if (!hasUnsavedChanges) return

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", handleBeforeUnload)
    return () => window.removeEventListener("beforeunload", handleBeforeUnload)
  }, [name, listId, messageText])

  const handleGenerateVariations = async () => {
    if (!messageText.trim()) {
      toast.error(t("toasts.messageFirst"))
      return
    }

    setGenerating(true)

    // Detect message blocks (split by double newlines)
    const rawBlocks = messageText.split(/\n\n+/).filter(Boolean)
    const blocks = rawBlocks.map((text, index) => ({ index, text: text.trim() }))

    const res = await fetch("/api/generate-variations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ blocks }),
    })

    const data = await res.json()
    if (!res.ok) {
      toast.error(data.error || t("toasts.variationsError"))
      setGenerating(false)
      return
    }

    setVariations(data.variations || data)
    setGenerating(false)
    toast.success(t("toasts.variationsCreated"))
  }

  const handleSave = async () => {
    setTouched({ name: true, listId: true, message: true, interval: true, schedule: true, sendWindow: true })
    if (!validate()) {
      toast.error(t("toasts.requiredFields"))
      return
    }

    setSaving(true)

    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        connection_id: connectionId || null,
        list_id: listId,
        message_template: { html: messageHtml, text: messageText },
        min_interval_sec: parseInt(minInterval),
        max_interval_sec: parseInt(maxInterval),
        scheduled_at_local: scheduleMode === "scheduled" ? scheduledAt : null,
        timezone,
        send_window_start_local: sendWindowStart || null,
        send_window_end_local: sendWindowEnd || null,
        blocks: messageText.split(/\n\n+/).filter(Boolean).map((text, index) => ({ index, text: text.trim() })),
        variations,
      }),
    })

    if (!res.ok) {
      toast.error(t("toasts.campaignCreateError"))
      setSaving(false)
      return
    }

    setSaving(false)
    toast.success(t("toasts.campaignCreated"))
    router.push("/dashboard/campaigns")
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    )
  }

  const connectedConns = getConnectedConnections()
  const selectedConn = connections.find((c: any) => c.id === connectionId)

  return (
    <div className="space-y-6">
      <div>
        <h1 className="app-page-title">{t("pageTitle")}</h1>
        <p className="app-page-subtitle mt-1">{t("pageDescription")}</p>
      </div>

      <div>
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{t("settingsCard.title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="campaign-name">
                {t("settingsCard.campaignNameLabel")} <span className="text-destructive">*</span>
              </Label>
              <Input
                id="campaign-name"
                placeholder={t("settingsCard.campaignNamePlaceholder")}
                value={name}
                onChange={e => { setName(e.target.value); setTouched(prev => ({ ...prev, name: true })) }}
                className={touched.name && errors.name ? "border-destructive focus-visible:ring-destructive" : ""}
              />
              {touched.name && errors.name && (
                <p className="text-xs text-destructive flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {errors.name}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="campaign-connection">
                  {t("settingsCard.whatsappAccountLabel")} <span className="text-destructive">*</span>
                </Label>
                <Select value={connectionId} onValueChange={(v) => { if (v) { setConnectionId(v); setTouched(prev => ({ ...prev, connectionId: true })) } }}>
                  <SelectTrigger id="campaign-connection" className={`w-full ${touched.connectionId && errors.connectionId ? "border-destructive focus-visible:ring-destructive" : selectedConn?.status !== "connected" ? "border-warning" : ""}`}>
                    <SelectValue placeholder={t("settingsCard.whatsappPlaceholder")}>
                      {connectionId ? (() => {
                        const conn = connections.find((c: any) => c.id === connectionId)
                        return conn ? `${conn.session_name}` : ""
                      })() : t("settingsCard.whatsappPlaceholder")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {connections.map((c: any) => (
                      <SelectItem key={c.id} value={c.id} disabled={c.status !== "connected"}>
                        <span className="flex items-center gap-2">
                          <span className={`h-2 w-2 rounded-full ${c.status === "connected" ? "bg-success" : "bg-destructive"}`} />
                          {c.session_name}
                          {c.status !== "connected" && <span className="text-xs text-muted-foreground">{t("settingsCard.whatsappDisconnected")}</span>}
                        </span>
                      </SelectItem>
                    ))}
                    {connections.length === 0 && (
                      <p className="text-xs text-muted-foreground p-2 text-center">{t("settingsCard.noWhatsappAvailable")}</p>
                    )}
                  </SelectContent>
                </Select>
                {touched.connectionId && errors.connectionId && (
                  <p className="text-xs text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {errors.connectionId}
                  </p>
                )}
                {selectedConn?.status !== "connected" && connectionId && (
                  <p className="text-xs text-warning flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {t("settingsCard.whatsappDisconnectedWarning")}
                  </p>
                )}
                {connectedConns.length === 0 && (
                  <p className="text-xs text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {t("settingsCard.noConnectionsError")}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="campaign-list">
                  {t("settingsCard.recipientsLabel")} <span className="text-destructive">*</span>
                </Label>
                <Select value={listId} onValueChange={(v) => { v && setListId(v); setTouched(prev => ({ ...prev, listId: true })) }}>
                  <SelectTrigger id="campaign-list" className={`w-full ${touched.listId && errors.listId ? "border-destructive focus-visible:ring-destructive" : ""}`}>
                    <SelectValue placeholder={t("settingsCard.recipientsPlaceholder")}>
                      {listId ? (() => {
                        const list = lists.find((l: any) => l.id === listId)
                        return list ? t("settingsCard.recipientItemFormat", { name: list.name, count: list.contacts?.[0]?.count ?? 0 }) : ""
                      })() : t("settingsCard.recipientsPlaceholder")}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {lists.map((l: any) => (
                      <SelectItem key={l.id} value={l.id}>
                        {t("settingsCard.recipientItemFormat", { name: l.name, count: l.contacts?.[0]?.count ?? 0 })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {touched.listId && errors.listId && (
                  <p className="text-xs text-destructive flex items-center gap-1">
                    <AlertCircle className="h-3 w-3" />
                    {errors.listId}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="min-interval">{t("settingsCard.minIntervalLabel")}</Label>
                <Input id="min-interval" type="number" value={minInterval} onChange={e => setMinInterval(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="max-interval">{t("settingsCard.maxIntervalLabel")}</Label>
                <Input id="max-interval" type="number" value={maxInterval} onChange={e => { setMaxInterval(e.target.value); setTouched(prev => ({ ...prev, interval: true })) }} className={touched.interval && errors.interval ? "border-destructive" : ""} />
              </div>
            </div>
            {touched.interval && errors.interval && (
              <p className="text-xs text-destructive flex items-center gap-1">
                <AlertCircle className="h-3 w-3" />
                {errors.interval}
              </p>
            )}
            <p className="text-xs text-muted-foreground">{t("settingsCard.intervalHelp")}</p>

            <div className="rounded-[var(--r-lg)] border border-line bg-paper p-4">
              <div className="mb-4 flex items-start gap-3">
                <div className="icon-tile h-9 w-9">
                  <CalendarClock className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-ink">{t("scheduleCard.title")}</h2>
                  <p className="text-xs text-ink-40">{t("scheduleCard.description")}</p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="schedule-mode">{t("scheduleCard.modeLabel")}</Label>
                  <Select value={scheduleMode} onValueChange={(value) => {
                    if (value === "now" || value === "scheduled") setScheduleMode(value)
                  }}>
                    <SelectTrigger id="schedule-mode" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="now">{t("scheduleCard.sendNow")}</SelectItem>
                      <SelectItem value="scheduled">{t("scheduleCard.schedule")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="campaign-timezone">{t("scheduleCard.timezoneLabel")}</Label>
                  <TimezoneSelect
                    id="campaign-timezone"
                    value={timezone}
                    onChange={setTimezone}
                    placeholder={t("scheduleCard.timezonePlaceholder")}
                  />
                </div>
              </div>

              {scheduleMode === "scheduled" && (
                <div className="mt-4 space-y-2">
                  <Label htmlFor="scheduled-at">{t("scheduleCard.startAtLabel")}</Label>
                  <Input
                    id="scheduled-at"
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={event => { setScheduledAt(event.target.value); setTouched(prev => ({ ...prev, schedule: true })) }}
                    className={touched.schedule && errors.schedule ? "border-destructive" : ""}
                  />
                  {touched.schedule && errors.schedule && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3 w-3" />
                      {errors.schedule}
                    </p>
                  )}
                </div>
              )}

              <div className="mt-4 grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="window-start">{t("scheduleCard.windowStartLabel")}</Label>
                  <Input id="window-start" type="time" value={sendWindowStart} onChange={event => setSendWindowStart(event.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="window-end">{t("scheduleCard.windowEndLabel")}</Label>
                  <Input id="window-end" type="time" value={sendWindowEnd} onChange={event => setSendWindowEnd(event.target.value)} />
                </div>
              </div>
              {touched.sendWindow && errors.sendWindow && (
                <p className="mt-2 text-xs text-destructive flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {errors.sendWindow}
                </p>
              )}
              <p className="mt-3 text-xs text-ink-40">{t("scheduleCard.windowHelp")}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid items-stretch gap-6 lg:grid-cols-2">
        <Card className="h-full">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">
              {t("messageCard.title")} <span className="text-destructive text-base">*</span>
            </CardTitle>
            {messageText.trim() && (
              <Button variant="outline" size="sm" onClick={handleGenerateVariations} disabled={generating}>
                {generating ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4 mr-2" />
                )}
                {t("messageCard.createVariations")}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {touched.message && errors.message && (
              <p className="text-xs text-destructive flex items-center gap-1 mb-2">
                <AlertCircle className="h-3 w-3" />
                {errors.message}
              </p>
            )}
            <p className="text-xs text-muted-foreground mb-3">{t("messageCard.variationsOptionalHelp")}</p>
            <Tabs defaultValue="editor">
              <TabsList>
                <TabsTrigger value="editor">{t("messageCard.editorTab")}</TabsTrigger>
                {variations && <TabsTrigger value="variations">{t("messageCard.variationsTab", { count: variations.length })}</TabsTrigger>}
              </TabsList>
              <TabsContent value="editor" className="mt-2">
                <MessageEditor variables={availableVariables} content="" onChange={(html, text) => { setMessageHtml(html); setMessageText(htmlToWhatsAppMarkdown(html)); setVariations(null); setTouched(prev => ({ ...prev, message: true })) }} />
              </TabsContent>
              {variations && (
                <TabsContent value="variations" className="mt-2 space-y-6">
                  {(Array.isArray(variations) ? variations : []).length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      {t("messageCard.noVariations")}
                    </p>
                  ) : (messageText.split(/\n\n+/).filter(Boolean).length > 0 ? (
                    messageText.split(/\n\n+/).filter(Boolean).map((origText, bi) => {
                      const blockVars = (Array.isArray(variations) ? variations : []).find(
                        (b: any) => b.block_index === bi
                      )
                      return (
                        <div key={bi} className="space-y-2 rounded-lg border p-4">
                          <p className="text-sm font-semibold">{t("messageCard.partLabel", { number: bi + 1 })}</p>
                          <div className="rounded border border-brand-soft bg-brand-tint p-2 text-sm">
                            <p className="text-xs text-muted-foreground mb-1">{t("messageCard.originalLabel")}</p>
                            {origText}
                          </div>
                          {blockVars?.variations && (
                            <div className="space-y-1.5 mt-2">
                              <p className="text-xs text-muted-foreground">{t("messageCard.variationsLabel")}</p>
                              <div className="grid gap-1.5">
                                {blockVars.variations.map((v: string, vi: number) => (
                                  <div key={vi} className="p-2 bg-accent/30 rounded text-sm border border-accent">
                                    <span className="text-xs text-accent-foreground font-mono mr-2">#{vi + 1}</span>
                                    {v}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {(!blockVars?.variations) && (
                            <p className="text-xs text-muted-foreground mt-1">{t("messageCard.noBlockVariations")}</p>
                          )}
                        </div>
                      )
                    })
                  ) : (
                    <p className="text-sm text-muted-foreground text-center py-8">
                      {t("messageCard.noBlocksFound")}
                    </p>
                  ))}
                </TabsContent>
              )}
            </Tabs>
          </CardContent>
        </Card>

        <Card className="h-full lg:sticky lg:top-24">
          <CardHeader>
            <CardTitle className="text-lg">{t("previewCard.title")}</CardTitle>
            <p className="text-xs text-ink-40">
              {previewContact?.full_name
                ? t("previewCard.sampleContact", { name: previewContact.full_name })
                : t("previewCard.selectListHint")}
            </p>
          </CardHeader>
          <CardContent>
            <WhatsAppPreview text={messageText} contact={previewContact} contactName="Ana Paula" className="min-h-[360px]" />
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end gap-3">
        <Button variant="outline" onClick={() => router.push("/dashboard/campaigns")}>
          {t("cancel")}
        </Button>
        <Button onClick={handleSave} disabled={saving || !name.trim() || !listId} className="h-10">
          {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
          {t("create")}
        </Button>
      </div>
    </div>
  )
}
