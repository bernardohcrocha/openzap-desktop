"use client"

import { useEffect, useState } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { WhatsAppSettingsCard } from "@/components/settings/whatsapp-settings-card"
import { KeyRound, Loader2, Plus, Save, ShieldCheck, Trash2, Users } from "lucide-react"
import { toast } from "sonner"

const AI_MODEL_OPTIONS = ["gpt-5.4-mini", "gpt-5.4"]
const MASKED_KEY = "••••••••••••••••••••"

interface TeamMember {
  id: string
  email: string
  fullName: string | null
  role: "admin" | "member"
  createdAt: string
  isCurrentUser: boolean
}

export default function SettingsPage() {
  const t = useTranslations("settings")
  const locale = useLocale()
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [apiKey, setApiKey] = useState("")
  const [model, setModel] = useState("gpt-5.4-mini")
  const [configured, setConfigured] = useState(false)
  const [source, setSource] = useState<string | null>(null)
  const [keyFocused, setKeyFocused] = useState(false)
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([])
  const [teamLoading, setTeamLoading] = useState(true)
  const [teamSaving, setTeamSaving] = useState(false)
  const [teamDialogOpen, setTeamDialogOpen] = useState(false)
  const [confirmRemoveKey, setConfirmRemoveKey] = useState(false)
  const [memberPendingRemoval, setMemberPendingRemoval] = useState<TeamMember | null>(null)
  const [newMember, setNewMember] = useState({
    fullName: "",
    email: "",
    role: "member" as "admin" | "member",
    password: "",
  })
  const currentMember = teamMembers.find(member => member.isCurrentUser)
  const canManageTeam = currentMember?.role === "admin"
  const dateFormatter = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "2-digit", year: "numeric" })

  const loadTeamMembers = async () => {
    try {
      setTeamLoading(true)
      const response = await fetch("/api/team-members")
      if (!response.ok) throw new Error()
      const data = await response.json()
      setTeamMembers(data.members || [])
    } catch {
      toast.error(t("toasts.teamLoadError"))
    } finally {
      setTeamLoading(false)
    }
  }

  useEffect(() => {
    fetch("/api/ai/settings")
      .then(async response => {
        if (!response.ok) throw new Error()
        return response.json()
      })
      .then(settings => {
        setConfigured(Boolean(settings.configured))
        setSource(settings.source || null)
        setModel(settings.model || "gpt-5.4-mini")
      })
      .catch(() => toast.error(t("toasts.loadError")))
      .finally(() => setLoading(false))
    void loadTeamMembers()
  }, [t])

  const handleSave = async () => {
    setSaving(true)
    try {
      const response = await fetch("/api/ai/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, model }),
      })
      const settings = await response.json()
      if (!response.ok) {
        toast.error(response.status === 400 ? t("toasts.invalidApiKey") : t("toasts.saveError"))
        return
      }
      setApiKey("")
      setKeyFocused(false)
      setConfigured(Boolean(settings.configured))
      setSource(settings.stored ? "saved" : "environment")
      toast.success(t("toasts.saved"))
    } catch {
      toast.error(t("toasts.connectionError"))
    } finally {
      setSaving(false)
    }
  }

  const handleRemove = async () => {
    setSaving(true)
    try {
      const response = await fetch("/api/ai/settings", { method: "DELETE" })
      const settings = await response.json()
      if (!response.ok) throw new Error()
      setApiKey("")
      setKeyFocused(false)
      setConfigured(Boolean(settings.configured))
      setSource(settings.source || null)
      toast.success(settings.configured ? t("toasts.usingEnvironmentKey") : t("toasts.removed"))
    } catch {
      toast.error(t("toasts.removeError"))
    } finally {
      setSaving(false)
    }
  }

  const resetNewMember = () => {
    setNewMember({ fullName: "", email: "", role: "member", password: "" })
  }

  const getTeamRemoveError = (code?: string, fallback?: string) => {
    switch (code) {
      case "SELF_REMOVE":
        return t("teamCard.removeDialog.errors.selfRemove")
      case "LAST_ADMIN":
        return t("teamCard.removeDialog.errors.lastAdmin")
      case "MEMBER_HAS_DATA":
        return t("teamCard.removeDialog.errors.memberHasData")
      case "NOT_FOUND":
        return t("teamCard.removeDialog.errors.notFound")
      case "SESSION_INVALID":
        return t("teamCard.removeDialog.errors.sessionInvalid")
      default:
        return fallback || t("toasts.teamRemoveError")
    }
  }

  const handleAddMember = async () => {
    if (!newMember.email.trim() || newMember.password.length < 6) {
      toast.error(t("toasts.teamInvalidInput"))
      return
    }

    setTeamSaving(true)
    try {
      const response = await fetch("/api/team-members", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(newMember),
      })
      const data = await response.json()
      if (!response.ok) {
        toast.error(data.error || t("toasts.teamSaveError"))
        return
      }
      resetNewMember()
      setTeamDialogOpen(false)
      await loadTeamMembers()
      toast.success(t("toasts.teamMemberAdded"))
    } catch {
      toast.error(t("toasts.teamSaveError"))
    } finally {
      setTeamSaving(false)
    }
  }

  const handleRemoveMember = async (member: TeamMember) => {
    setTeamSaving(true)
    try {
      const response = await fetch(`/api/team-members/${member.id}`, { method: "DELETE" })
      const data = await response.json()
      if (!response.ok) {
        toast.error(getTeamRemoveError(data.code, data.error))
        return
      }
      await loadTeamMembers()
      toast.success(t("toasts.teamMemberRemoved"))
    } catch {
      toast.error(t("toasts.teamRemoveError"))
    } finally {
      setTeamSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    )
  }

  const modelOptions = AI_MODEL_OPTIONS.includes(model) ? AI_MODEL_OPTIONS : [model, ...AI_MODEL_OPTIONS]

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div>
        <h1 className="app-page-title">{t("pageTitle")}</h1>
        <p className="app-page-subtitle mt-1">{t("pageDescription")}</p>
      </div>

      <Card id="whatsapp" className="scroll-mt-24">
        <WhatsAppSettingsCard embedded />
      </Card>

      <Card id="openai" className="scroll-mt-24">
        <CardHeader className="py-5">
          <div className="flex items-center gap-3">
            <div className="icon-tile h-10 w-10">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">{t("openAiCard.title")}</CardTitle>
              <p className="text-sm text-ink-40">{t("openAiCard.description")}</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 py-5">
          <p className="text-sm text-ink-60">
            {t("openAiCard.optionalVariations")}
          </p>
          <p className="text-sm text-ink-60">
            {t("openAiCard.statusLabel")}{" "}
            {configured
              ? t("openAiCard.configuredStatus", {
                source: source === "environment"
                  ? t("openAiCard.environmentSource")
                  : t("openAiCard.savedSource"),
              })
              : t("openAiCard.notConfiguredStatus")}
          </p>
          <div className="space-y-2">
            <Label htmlFor="settings-openai-key">{t("openAiCard.apiKeyLabel")}</Label>
            <Input
              id="settings-openai-key"
              type="password"
              autoComplete="off"
              placeholder={configured ? t("openAiCard.apiKeyPlaceholderConfigured") : t("openAiCard.apiKeyPlaceholderEmpty")}
              value={configured && !keyFocused && !apiKey ? MASKED_KEY : apiKey}
              onFocus={() => setKeyFocused(true)}
              onBlur={() => {
                if (!apiKey.trim()) setKeyFocused(false)
              }}
              onChange={event => setApiKey(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="settings-openai-model">{t("openAiCard.modelLabel")}</Label>
            <Select value={model} onValueChange={(value) => { if (value) setModel(value) }}>
              <SelectTrigger id="settings-openai-model" className="w-full">
                <SelectValue placeholder="gpt-5.4-mini" />
              </SelectTrigger>
              <SelectContent>
                {modelOptions.map(option => (
                  <SelectItem key={option} value={option}>
                    {option}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-ink-40">{t("openAiCard.modelHelp")}</p>
          </div>
          <div className="flex items-center justify-end gap-2">
            {source === "saved" && (
              <Button variant="outline" onClick={() => setConfirmRemoveKey(true)} disabled={saving}>
                <Trash2 className="h-4 w-4 mr-2" />
                {t("actions.removeSavedKey")}
              </Button>
            )}
            <Button onClick={handleSave} disabled={saving || (!configured && !apiKey.trim())}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Save className="h-4 w-4 mr-2" />
              {t("actions.save")}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card id="team" className="scroll-mt-24">
        <CardHeader className="py-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="icon-tile h-10 w-10">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-lg">{t("teamCard.title")}</CardTitle>
                <p className="text-sm text-ink-40">{t("teamCard.description")}</p>
              </div>
            </div>
            <Button
              className="shrink-0"
              onClick={() => setTeamDialogOpen(true)}
              disabled={!canManageTeam}
            >
              <Plus className="h-4 w-4" />
              {t("teamCard.addMember")}
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4 py-5">
          {!canManageTeam && (
            <p className="rounded-[var(--r-lg)] border border-line bg-paper px-3 py-2 text-sm text-ink-40">
              {t("teamCard.adminOnly")}
            </p>
          )}
          <div className="overflow-hidden rounded-[var(--r-card)] border border-line">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("teamCard.table.member")}</TableHead>
                    <TableHead>{t("teamCard.table.role")}</TableHead>
                    <TableHead>{t("teamCard.table.status")}</TableHead>
                    <TableHead>{t("teamCard.table.added")}</TableHead>
                    <TableHead className="text-right">{t("teamCard.table.actions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {teamLoading ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-ink-40">
                        <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                      </TableCell>
                    </TableRow>
                  ) : teamMembers.map(member => {
                    const roleLabel = member.role === "admin" ? t("teamCard.roles.admin") : t("teamCard.roles.member")

                    return (
                    <TableRow key={member.id}>
                      <TableCell>
                        <div className="flex items-center gap-3">
                          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-tint text-sm font-bold text-ink">
                            {(member.fullName || member.email).charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <p className="font-semibold text-sm text-ink">
                              {member.fullName || member.email}
                              {member.isCurrentUser && (
                                <span className="ml-2 font-normal text-ink-40">{t("teamCard.you")}</span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-ink-40">{member.email}</p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-2.5 py-1 font-mono text-[11px] font-semibold text-deep">
                          <ShieldCheck className="h-3 w-3" />
                          {roleLabel}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-deep">
                        {t("teamCard.active")}
                      </TableCell>
                      <TableCell className="font-mono text-[11px] text-ink-40">
                        {dateFormatter.format(new Date(member.createdAt))}
                      </TableCell>
                      <TableCell className="text-right">
                        {!member.isCurrentUser && (
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t("teamCard.removeAriaLabel", { email: member.email })}
                            disabled={!canManageTeam || teamSaving}
                            onClick={() => setMemberPendingRemoval(member)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={teamDialogOpen} onOpenChange={(open) => {
        setTeamDialogOpen(open)
        if (!open) resetNewMember()
      }}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{t("teamCard.dialog.title")}</DialogTitle>
            <DialogDescription>{t("teamCard.dialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="team-full-name">{t("teamCard.dialog.nameLabel")}</Label>
              <Input
                id="team-full-name"
                value={newMember.fullName}
                placeholder={t("teamCard.dialog.namePlaceholder")}
                onChange={event => setNewMember(prev => ({ ...prev, fullName: event.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="team-email">{t("teamCard.dialog.emailLabel")}</Label>
              <Input
                id="team-email"
                type="email"
                value={newMember.email}
                placeholder={t("teamCard.dialog.emailPlaceholder")}
                onChange={event => setNewMember(prev => ({ ...prev, email: event.target.value }))}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="team-role">{t("teamCard.dialog.roleLabel")}</Label>
                <Select value={newMember.role} onValueChange={(value) => {
                  if (value === "admin" || value === "member") {
                    setNewMember(prev => ({ ...prev, role: value }))
                  }
                }}>
                  <SelectTrigger id="team-role" className="w-full">
                    <span className="flex flex-1 text-left">
                      {newMember.role === "admin" ? t("teamCard.roles.admin") : t("teamCard.roles.member")}
                    </span>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="member">{t("teamCard.roles.member")}</SelectItem>
                    <SelectItem value="admin">{t("teamCard.roles.admin")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="team-password">{t("teamCard.dialog.passwordLabel")}</Label>
                <Input
                  id="team-password"
                  type="password"
                  value={newMember.password}
                  placeholder={t("teamCard.dialog.passwordPlaceholder")}
                  onChange={event => setNewMember(prev => ({ ...prev, password: event.target.value }))}
                />
              </div>
            </div>
            <p className="text-xs text-ink-40">{t("teamCard.dialog.passwordHelp")}</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTeamDialogOpen(false)}>
              {t("teamCard.dialog.cancel")}
            </Button>
            <Button onClick={handleAddMember} disabled={teamSaving}>
              {teamSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("teamCard.dialog.create")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!memberPendingRemoval} onOpenChange={(open) => {
        if (!open) setMemberPendingRemoval(null)
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("teamCard.removeDialog.title")}</DialogTitle>
            <DialogDescription>
              {memberPendingRemoval
                ? t("teamCard.removeDialog.description", {
                    name: memberPendingRemoval.fullName || memberPendingRemoval.email,
                    email: memberPendingRemoval.email,
                  })
                : t("teamCard.removeDialog.fallbackDescription")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMemberPendingRemoval(null)}>
              {t("teamCard.removeDialog.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={teamSaving || !memberPendingRemoval}
              onClick={async () => {
                if (!memberPendingRemoval) return
                await handleRemoveMember(memberPendingRemoval)
                setMemberPendingRemoval(null)
              }}
            >
              {teamSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("teamCard.removeDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* OpenAI key removal confirmation */}
      <Dialog open={confirmRemoveKey} onOpenChange={setConfirmRemoveKey}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("openAiCard.removeDialog.title")}</DialogTitle>
            <DialogDescription>{t("openAiCard.removeDialog.description")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRemoveKey(false)}>
              {t("openAiCard.removeDialog.cancel")}
            </Button>
            <Button
              variant="destructive"
              disabled={saving}
              onClick={() => { setConfirmRemoveKey(false); void handleRemove() }}
            >
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("openAiCard.removeDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
