"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { StatusBadge } from "@/components/ui/status-badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { EmptyState } from "@/components/empty-state"
import { ErrorState } from "@/components/error-state"
import { Loader2, Phone, Plus, QrCode, Trash2, Pencil, Smartphone, Clock } from "lucide-react"
import { toast } from "sonner"
import { formatPhone, cn } from "@/lib/utils"

function toEngineSessionName(name: string): string {
  const slug = name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
  return slug.length >= 3 ? slug : `session-${slug || "conn"}`
}

interface Connection {
  id: string
  session_name: string
  phone_number: string | null
  status: string
  created_at: string
}

function ConnectionsSkeleton() {
  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-5 w-64" />
        </div>
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="p-5 space-y-5">
              <div className="flex items-center gap-3">
                <Skeleton className="h-10 w-10 rounded-xl" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-24" />
                </div>
              </div>
              <Skeleton className="h-8 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function WhatsAppSettingsCard({ embedded = false }: { embedded?: boolean }) {
  const t = useTranslations("connections")
  const settingsT = useTranslations("settings")
  const locale = useLocale()
  const [connections, setConnections] = useState<Connection[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [newName, setNewName] = useState("")
  const [creating, setCreating] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [qrDialog, setQrDialog] = useState<string | null>(null)
  const [qrImage, setQrImage] = useState<string | null>(null)

  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [connectingText, setConnectingText] = useState<string | null>(null)
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastQrCodeRef = useRef<string | null>(null)

  const [qrCountdown, setQrCountdown] = useState(40)
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const QR_EXPIRE_SECONDS = 40
  const dateFormatter = new Intl.DateTimeFormat(locale)

  const [editDialog, setEditDialog] = useState<string | null>(null)
  const [editName, setEditName] = useState("")
  const [editing, setEditing] = useState(false)

  const [deleteDialog, setDeleteDialog] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Watchdog: track when each connection first appeared stuck (authenticating/qr_ready)
  const stuckSince = useRef<Map<string, number>>(new Map())
  const STUCK_THRESHOLD_MS = 120_000 // 2 minutes

  const loadConnections = useCallback(async () => {
    try {
      setError(false)
      const res = await fetch("/api/connections")
      if (!res.ok) throw new Error("Failed to fetch")
      const data: Connection[] = await res.json()

      // Verify connected sessions still exist in the engine (server may have restarted).
      if (data.some(c => c.status === "connected")) {
        try {
          const waRes = await fetch("/api/whatsapp/sessions")
          if (waRes.ok) {
            const waData = await waRes.json()
            const sessions: any[] = Array.isArray(waData) ? waData : waData?.sessions || []
            const sessionNames = new Set(sessions.map((s: any) => s.name))

            const stale = data.filter(c => c.status === "connected" && !sessionNames.has(c.session_name) && !sessionNames.has(toEngineSessionName(c.session_name)))
            if (stale.length > 0) {
              for (const c of stale) {
                await fetch("/api/connections", {
                  method: "PATCH",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ id: c.id, status: "disconnected" }),
                })
              }
              toast.warning(
                t("toasts.staleWarning", { count: stale.length }),
                { duration: 8000 }
              )
              const fresh = data.map(c =>
                stale.some(s => s.id === c.id) ? { ...c, status: "disconnected" as const } : c
              )
              setConnections(fresh)
              setLoading(false)
              return
            }
          }
        } catch {
          // Engine unreachable - keep current state.
        }
      }

      // Reverse sync: engine is ready but DB says disconnected → update DB
      if (data.some(c => c.status === "disconnected")) {
        try {
          const waRes2 = await fetch("/api/whatsapp/sessions")
          if (waRes2.ok) {
            const waData2 = await waRes2.json()
            const sessions2: any[] = Array.isArray(waData2) ? waData2 : waData2?.sessions || []
            const readySessions = new Map(
              sessions2
                .filter((s: any) => s.status === "ready")
                .map((s: any) => [s.name, s])
            )
            const toReconnect = data.filter(c => {
              if (c.status !== "disconnected") return false
              return readySessions.has(c.session_name) || readySessions.has(toEngineSessionName(c.session_name))
            })
            for (const c of toReconnect) {
              const engineSession = readySessions.get(c.session_name) ?? readySessions.get(toEngineSessionName(c.session_name))
              await fetch("/api/connections", {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: c.id, status: "connected", phone_number: engineSession?.phone || null }),
              }).catch(() => {})
            }
            if (toReconnect.length > 0) {
              const synced = data.map(c => {
                const engineSession = readySessions.get(c.session_name) ?? readySessions.get(toEngineSessionName(c.session_name))
                return engineSession ? { ...c, status: "connected" as const, phone_number: engineSession.phone || c.phone_number } : c
              })
              setConnections(synced)
              setLoading(false)
              return
            }
          }
        } catch {
          // Engine unreachable - keep current state.
        }
      }

      // Watchdog: detect sessions stuck in authenticating/qr_ready for > 2 minutes
      try {
        const waRes3 = await fetch("/api/whatsapp/sessions")
        if (waRes3.ok) {
          const waData3 = await waRes3.json()
          const sessions3: any[] = Array.isArray(waData3) ? waData3 : waData3?.sessions || []
          const STUCK = new Set(["authenticating", "qr_ready", "initializing"])
          const now = Date.now()

          for (const conn of data) {
            const engineSess = sessions3.find((s: any) =>
              s.name === conn.session_name || s.name === toEngineSessionName(conn.session_name)
            )
            const isStuck = engineSess && STUCK.has(engineSess.status)
            if (isStuck) {
              if (!stuckSince.current.has(conn.id)) stuckSince.current.set(conn.id, now)
              const elapsed = now - (stuckSince.current.get(conn.id) ?? now)
              if (elapsed > STUCK_THRESHOLD_MS) {
                toast.error(t("toasts.reconnectNeeded", { name: conn.session_name }), {
                  id: `stuck-${conn.id}`,
                  duration: 30_000,
                })
              }
            } else {
              stuckSince.current.delete(conn.id)
            }
          }
        }
      } catch {
        // ignore
      }

      setConnections(data)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [t, stuckSince])

  useEffect(() => {
    void loadConnections()
    const refresh = () => {
      if (document.visibilityState === "visible" && !qrDialog) {
        void loadConnections()
      }
    }
    const interval = setInterval(refresh, 5000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadConnections, qrDialog])

  useEffect(() => {
    return () => {
      if (pollRef.current) clearTimeout(pollRef.current)
      if (countdownRef.current) clearInterval(countdownRef.current)
    }
  }, [])

  // Countdown timer for QR Code expiration
  useEffect(() => {
    if (!qrImage) {
      if (countdownRef.current) clearInterval(countdownRef.current)
      return
    }

    setQrCountdown(QR_EXPIRE_SECONDS)
    countdownRef.current = setInterval(() => {
      setQrCountdown(prev => {
        if (prev <= 1) {
          if (countdownRef.current) clearInterval(countdownRef.current)
          // Reset so polling accepts the next QR the engine generates
          lastQrCodeRef.current = null
          setQrImage(null)
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current)
    }
  }, [qrImage])

  useEffect(() => {
    const connectedWithoutPhone = connections.filter(c => c.status === "connected" && !c.phone_number)
    if (connectedWithoutPhone.length === 0) return

    const backfill = async () => {
      const res = await fetch("/api/whatsapp/sessions")
      if (!res.ok) return
      const data = await res.json()
      const sessions: any[] = Array.isArray(data) ? data : data?.sessions || []
      if (sessions.length === 0) return

      const sessionMap = new Map(sessions.map((s: any) => [s.name, s]))

      let changed = false
      const updated = connections.map(c => {
        if (c.status === "connected" && !c.phone_number) {
          const session = sessionMap.get(c.session_name) ?? sessionMap.get(toEngineSessionName(c.session_name))
          if (session?.phone) {
            changed = true
            return { ...c, phone_number: session.phone }
          }
        }
        return c
      })

      if (changed) {
        setConnections(updated)
        for (const c of updated) {
          if (c.phone_number && !connections.find(oc => oc.id === c.id)?.phone_number) {
            fetch("/api/connections", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id: c.id, session_name: c.session_name, phone_number: c.phone_number }),
            }).catch(() => {})
          }
        }
      }
    }

    backfill()
  }, [connections])

  const handleCreate = async () => {
    if (!newName.trim()) return
    setCreating(true)

    try {
      const res = await fetch("/api/connections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_name: newName.trim() }),
      })

      if (!res.ok) {
        const err = await res.json()
        toast.error(err.error)
        setCreating(false)
        return
      }

      const connection: Connection = await res.json()
      setNewName("")
      setCreating(false)
      setCreateOpen(false)
      await loadConnections()
      toast.success(t("toasts.created"))
      await handleConnect(connection)
    } catch {
      toast.error(t("toasts.createError"))
      setCreating(false)
    }
  }

  const handleEdit = async () => {
    if (!editName.trim() || !editDialog) return
    setEditing(true)

    try {
      const res = await fetch("/api/connections", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: editDialog, session_name: editName.trim() }),
      })

      if (!res.ok) {
        const err = await res.json()
        toast.error(err.error || t("toasts.saveError"))
        setEditing(false)
        return
      }

      setEditing(false)
      setEditDialog(null)
      await loadConnections()
      toast.success(t("toasts.renamed"))
    } catch {
      toast.error(t("toasts.saveError"))
      setEditing(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteDialog) return
    setDeleting(true)

    try {
      const res = await fetch("/api/connections", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: deleteDialog }),
      })

      if (!res.ok) {
        const err = await res.json()
        toast.error(err.error || t("toasts.deleteError"))
        setDeleting(false)
        setDeleteDialog(null)
        return
      }

      setDeleting(false)
      setDeleteDialog(null)
      await loadConnections()
      toast.success(t("toasts.deleted"))
    } catch {
      toast.error(t("toasts.removeError"))
      setDeleting(false)
      setDeleteDialog(null)
    }
  }

  const handleConnect = async (connection: Connection) => {
    setQrDialog(connection.id)
    setQrImage(null)

    try {
      const res = await fetch("/api/whatsapp/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_name: connection.session_name,
          connection_id: connection.id,
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        toast.error(data.error || t("toasts.connectError"))
        setQrDialog(null)
        return
      }

      if (data.sessionId) {
        setActiveSessionId(data.sessionId)
        // Start the WhatsApp engine to generate QR code
        const startRes = await fetch("/api/whatsapp/sessions", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: data.sessionId }),
        })
        if (!startRes.ok) {
          const startData = await startRes.json().catch(() => ({}))
          // If session is already started, just continue polling
          if (!startData.message?.toLowerCase().includes("already started")) {
            toast.error(startData.error || t("toasts.connectError"))
            setQrDialog(null)
            return
          }
        }
        startPolling(data.sessionId, connection.id)
      }
    } catch {
      toast.error(t("toasts.connectError"))
      setQrDialog(null)
    }
  }

  const startPolling = (sessionId: string, connectionId: string) => {
    let attempts = 0
    lastQrCodeRef.current = null
    setConnectingText(t("qrDialog.starting"))

    const poll = async () => {
      if (attempts >= 120) {
        setConnectingText(t("qrDialog.timeout"))
        return
      }
      attempts++

      try {
        const res = await fetch(`/api/whatsapp/sessions?sessionId=${sessionId}`)
        const data = await res.json()

        if (data.qrCode && data.qrCode !== lastQrCodeRef.current) {
          lastQrCodeRef.current = data.qrCode
          setQrImage(data.qrCode)
          setConnectingText(t("qrDialog.scanQr"))
        }

        if (data.status === "connected" || data.rawStatus === "ready") {
          await fetch("/api/whatsapp/sessions", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sessionId, connectionId }),
          })
          setQrDialog(null)
          setQrImage(null)
          setActiveSessionId(null)
          setConnectingText(null)
          await loadConnections()
          toast.success(t("toasts.connected"))
          // Notify other components (e.g., navbar) that connections changed
          window.dispatchEvent(new CustomEvent("connections:updated"))
          return
        }

        if (data.rawStatus === "qr_ready") {
          setConnectingText(t("qrDialog.scanQr"))
        } else if (data.rawStatus === "initializing") {
          setConnectingText(t("qrDialog.starting"))
        } else if (data.rawStatus === "authenticating") {
          setConnectingText(t("qrDialog.authenticating"))
        }
      } catch {}

      pollRef.current = setTimeout(poll, 2000)
    }

    poll()
  }

  if (error) {
    return (
      <div id="whatsapp" className="space-y-6 scroll-mt-24">
        {!embedded && (
          <div>
            <h1 className="app-page-title">{t("pageTitle")}</h1>
            <p className="app-page-subtitle mt-1">{t("pageDescription")}</p>
          </div>
        )}
        <ErrorState onRetry={() => { setLoading(true); loadConnections() }} />
      </div>
    )
  }

  if (loading) {
    return (
      <div id="whatsapp" className="space-y-6 scroll-mt-24">
        {!embedded && (
          <div>
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-5 w-80 mt-2" />
          </div>
        )}
        <ConnectionsSkeleton />
      </div>
    )
  }

  const connectedCount = connections.filter(c => c.status === "connected").length
  const createConnectionDialog = () => (
    <Dialog open={createOpen} onOpenChange={setCreateOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("createDialog.title")}</DialogTitle>
          <DialogDescription>
            {t("createDialog.description")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label htmlFor="conn-name">{t("createDialog.nameLabel")}</Label>
          <Input
            id="conn-name"
            placeholder={t("createDialog.namePlaceholder")}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setCreateOpen(false)}>{t("createDialog.cancel")}</Button>
          <Button onClick={handleCreate} disabled={creating || !newName.trim()}>
            {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {t("createDialog.create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return (
    <div id={embedded ? undefined : "whatsapp"} className={cn("space-y-6", !embedded && "scroll-mt-24")}>
      {embedded && (
        <CardHeader className="py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="icon-tile h-10 w-10">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg">{settingsT("whatsappCard.title")}</CardTitle>
                <p className="text-sm text-ink-40">{settingsT("whatsappCard.description")}</p>
              </div>
            </div>
            <Button className="shrink-0" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              {t("connectButton")}
            </Button>
          </div>
        </CardHeader>
      )}

      <div className={cn(embedded && "px-6 pb-5")}>
      {createConnectionDialog()}
      {/* Header */}
      {!embedded && <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="app-page-title">{t("pageTitle")}</h1>
          <p className="app-page-subtitle mt-1">
            {connectedCount > 0
              ? t("connectedDescription", { count: connectedCount })
            : t("noConnectionsDescription")}
          </p>
        </div>
        <button className={cn(buttonVariants(), "shrink-0")} onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          {t("connectButton")}
        </button>
      </div>}

      {/* Empty State */}
      {connections.length === 0 ? (
        <EmptyState
          icon={Smartphone}
          title={t("emptyState.title")}
          description={t("emptyState.description")}
          action={embedded ? undefined : {
            label: t("emptyState.action"),
            onClick: () => setCreateOpen(true),
          }}
        />
      ) : embedded ? (
        <div className="overflow-hidden rounded-[var(--r-card)] border border-line">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("table.account")}</TableHead>
                  <TableHead>{t("table.phone")}</TableHead>
                  <TableHead>{t("table.status")}</TableHead>
                  <TableHead>{t("table.created")}</TableHead>
                  <TableHead className="text-right">{t("table.actions")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {connections.map((conn) => {
                  const isConnected = conn.status === "connected"
                  return (
                    <TableRow key={conn.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className={cn(
                            "icon-tile h-9 w-9 shrink-0",
                            !isConnected && "bg-coral"
                          )}>
                            <Phone className={cn("h-4 w-4", isConnected ? "text-deep" : "text-neg")} />
                          </div>
                          <span className="font-semibold text-sm">{conn.session_name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-[12px] text-ink-60">
                        {conn.phone_number ? formatPhone(conn.phone_number) : "-"}
                      </TableCell>
                      <TableCell>
                        {isConnected ? (
                          <StatusBadge status={conn.status} size="sm" />
                        ) : (
                          <Button
                            size="sm"
                            onClick={() => handleConnect(conn)}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            {t("card.connect")}
                          </Button>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-ink-40">
                        {dateFormatter.format(new Date(conn.created_at))}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("ariaLabels.rename")}
                            onClick={() => { setEditName(conn.session_name); setEditDialog(conn.id) }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("ariaLabels.remove")}
                            onClick={() => setDeleteDialog(conn.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      ) : (
        /* Connection Cards Grid */
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {connections.map((conn) => {
            const isConnected = conn.status === "connected"
            return (
              <Card
                key={conn.id}
                className={cn(
                  "transition-colors hover:border-ink-20",
                  isConnected && "border-brand-soft"
                )}
              >
                <CardContent className="p-5 space-y-5">
                  {/* Top row: icon + name + status */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                      <div className={cn(
                        "icon-tile h-10 w-10 shrink-0",
                        !isConnected && "bg-coral"
                      )}>
                        <Phone className={cn("h-5 w-5", isConnected ? "text-deep" : "text-neg")} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm truncate">{conn.session_name}</p>
                        <StatusBadge status={conn.status} size="sm" />
                      </div>
                    </div>
                  </div>

                  {/* Phone number */}
                  <div className="space-y-1">
                    {conn.phone_number ? (
                      <p className="font-mono text-[12px] text-ink-60">
                        {formatPhone(conn.phone_number)}
                      </p>
                    ) : (
                      <p className="flex items-center gap-1.5 text-sm text-ink-40">
                        <Smartphone className="h-3.5 w-3.5" />
                        {isConnected ? t("card.numberNotIdentified") : t("card.disconnected")}
                      </p>
                    )}
                    <p className="flex items-center gap-1 font-mono text-[11px] text-ink-40">
                      <Clock className="h-3 w-3" />
                      {t("card.createdAt", { date: dateFormatter.format(new Date(conn.created_at)) })}
                    </p>
                  </div>

                   {/* Actions */}
                  <div className="flex items-center gap-2 pt-1">
                    {isConnected ? (
                      <Button
                        variant="outline"
                        className="flex-1 border-brand-soft bg-brand-tint text-deep"
                        disabled
                      >
                        <Phone className="h-4 w-4 mr-1.5" />
                        {t("card.connected")}
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        className="flex-1"
                        onClick={() => handleConnect(conn)}
                      >
                        <QrCode className="h-4 w-4 mr-1.5" />
                        {t("card.connect")}
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("ariaLabels.rename")}
                      onClick={() => { setEditName(conn.session_name); setEditDialog(conn.id) }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t("ariaLabels.remove")}
                      onClick={() => setDeleteDialog(conn.id)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      </div>

      {/* QR Code Dialog */}
      <Dialog open={!!qrDialog} onOpenChange={(open) => { if (!open) { setQrDialog(null); setQrImage(null); setActiveSessionId(null); setConnectingText(null); lastQrCodeRef.current = null; void loadConnections(); }}}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("qrDialog.title")}</DialogTitle>
            <DialogDescription>
              {connectingText || t("qrDialog.waiting")}
            </DialogDescription>
          </DialogHeader>
          {/* QR Countdown Timer */}
          {qrImage && (
            <div className="px-4 pt-2">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="text-ink-40">
                  {qrCountdown > 0 ? t("qrDialog.scanBeforeExpire") : t("qrDialog.qrExpired")}
                </span>
                <span className={cn(
                  "font-mono font-medium tabular-nums",
                  qrCountdown <= 10 ? "text-destructive" : "text-ink-40"
                )}>
                  {t("qrDialog.countdownSeconds", { seconds: qrCountdown })}
                </span>
              </div>
              <div className="h-[5px] w-full overflow-hidden rounded-full bg-surface">
                <div
                  className={cn(
                    "h-full rounded-full transition-all duration-1000 ease-linear",
                    qrCountdown <= 10 ? "bg-destructive" : "bg-primary"
                  )}
                  style={{ width: `${(qrCountdown / QR_EXPIRE_SECONDS) * 100}%` }}
                />
              </div>
            </div>
          )}
          <div className="flex justify-center p-4">
            {qrImage ? (
              <img src={qrImage} alt="QR Code" className="w-64 h-64" />
            ) : (
              <div className="w-64 h-64 flex items-center justify-center">
                <Loader2 className="h-8 w-8 animate-spin" />
              </div>
            )}
          </div>
          {qrImage && qrCountdown > 0 && (
            <div className="space-y-2 rounded-lg bg-surface p-4">
              <p className="text-sm font-medium flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-deep" />
                {t("qrDialog.howToConnect")}
              </p>
              <ol className="list-inside list-decimal space-y-1.5 text-xs text-ink-40">
                <li>{t("qrDialog.step1")}</li>
                <li>{t.rich("qrDialog.step2", { strong: (chunks) => <strong>{chunks}</strong> })}</li>
                <li>{t.rich("qrDialog.step3", { strong: (chunks) => <strong>{chunks}</strong> })}</li>
                <li>{t("qrDialog.step4")}</li>
              </ol>
            </div>
          )}
          {qrImage && qrCountdown <= 0 && (
            <p className="flex items-center justify-center gap-2 py-2 text-center text-sm text-destructive">
              <Loader2 className="h-3 w-3 animate-spin" />
              {t("qrDialog.expiredMessage")}
            </p>
          )}
          {connectingText && !qrImage && (
            <p className="flex items-center justify-center gap-2 text-center text-sm text-ink-40">
              <Loader2 className="h-3 w-3 animate-spin" />
              {connectingText}
            </p>
          )}
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={!!editDialog} onOpenChange={(open) => { if (!open) setEditDialog(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("editDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("editDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="edit-name">{t("editDialog.nameLabel")}</Label>
            <Input
              id="edit-name"
              placeholder={t("editDialog.namePlaceholder")}
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(null)}>{t("editDialog.cancel")}</Button>
            <Button onClick={handleEdit} disabled={editing || !editName.trim()}>
              {editing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("editDialog.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={!!deleteDialog} onOpenChange={(open) => { if (!open) setDeleteDialog(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialog(null)}>{t("deleteDialog.cancel")}</Button>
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

export default WhatsAppSettingsCard
