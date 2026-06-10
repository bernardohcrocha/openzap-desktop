"use client"

import { useEffect, useState, useCallback, useRef } from "react"
import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { ErrorState } from "@/components/error-state"
import { ContactImportMapping, type ContactImportMappingRef, type ImportedContact } from "@/components/contacts/contact-import-mapping"
import { Loader2, Plus, Trash2, FileSpreadsheet, Search, Users, Pencil, X, FileUp } from "lucide-react"
import { toast } from "sonner"

interface ContactList {
  id: string
  name: string
  description: string | null
  contacts: { count: number }[]
  created_at: string
}

function ContactsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-9 w-32" />
      </div>
      <div className="rounded-lg border">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 p-4 border-b last:border-0">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
        ))}
      </div>
    </div>
  )
}

export default function ContactsPage() {
  const t = useTranslations("contacts")
  const mapT = useTranslations("contactMapping")
  const locale = useLocale()

  const handleExpiredSession = useCallback(() => {
    toast.error(t("errors.sessionExpired"))
    window.setTimeout(() => {
      window.location.href = "/auth/login"
    }, 700)
  }, [t])

  async function saveContacts(contacts: ImportedContact[], listId: string, onProgress: (msg: string) => void) {
    if (!contacts.length) throw new Error(t("errors.noValidContacts"))
    onProgress(t("csvProcessing.saving", { count: contacts.length }))
    const saveRes = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ list_id: listId, contacts }),
    })

    if (!saveRes.ok) {
      if (saveRes.status === 401) {
        handleExpiredSession()
        throw new Error(t("errors.sessionExpired"))
      }
      const err = await saveRes.json()
      throw new Error(err.error || t("errors.csvSaveError"))
    }

    return contacts.length
  }

  const [lists, setLists] = useState<ContactList[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")

  // Create modal
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [createName, setCreateName] = useState("")
  const [createDesc, setCreateDesc] = useState("")
  const [createFile, setCreateFile] = useState<File | null>(null)
  const [createStep, setCreateStep] = useState<"details" | "mapping">("details")
  const [createIsDragging, setCreateIsDragging] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createProgress, setCreateProgress] = useState("")
  const createFileInputRef = useRef<HTMLInputElement>(null)
  const createMappingRef = useRef<ContactImportMappingRef>(null)

  // Delete modal
  const [deleteListId, setDeleteListId] = useState<string | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Upload modal (for existing lists)
  const [uploadListId, setUploadListId] = useState<string | null>(null)
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [uploadStep, setUploadStep] = useState<"file" | "mapping">("file")
  const [uploadDialogOpen, setUploadDialogOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState("")
  const [uploadIsDragging, setUploadIsDragging] = useState(false)
  const uploadFileInputRef = useRef<HTMLInputElement>(null)
  const uploadMappingRef = useRef<ContactImportMappingRef>(null)

  const loadLists = useCallback(async () => {
    try {
      setError(false)
      const res = await fetch("/api/contact-lists")
      if (res.status === 401) {
        handleExpiredSession()
        return
      }
      if (!res.ok) throw new Error("Failed to fetch")
      const data = await res.json()
      setLists(data)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [handleExpiredSession])

  useEffect(() => {
    void loadLists()
    const refresh = () => {
      if (document.visibilityState === "visible") void loadLists()
    }
    const interval = setInterval(refresh, 10000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadLists])

  const resetCreate = () => {
    setCreateName("")
    setCreateDesc("")
    setCreateFile(null)
    setCreateStep("details")
    setCreateProgress("")
    setCreateIsDragging(false)
  }

  const handleCreate = async () => {
    if (!createName.trim()) return
    setCreating(true)
    try {
      const mappedContacts = createFile ? await createMappingRef.current?.getContacts() : null
      if (createFile && !mappedContacts) {
        setCreating(false)
        return
      }
      const res = await fetch("/api/contact-lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: createName.trim(), description: createDesc.trim() || null }),
      })
      if (!res.ok) {
        if (res.status === 401) {
          handleExpiredSession()
          setCreating(false)
          return
        }
        const err = await res.json()
        toast.error(err.error || t("errors.createListFailed"))
        setCreating(false)
        return
      }
      const newList = await res.json()

      if (createFile) {
        await saveContacts(mappedContacts!, newList.id, setCreateProgress)
        toast.success(t("createSuccess.withImport"))
      } else {
        toast.success(t("createSuccess.default"))
      }

      resetCreate()
      setCreateDialogOpen(false)
      setCreating(false)
      await loadLists()
    } catch (e: any) {
      toast.error(e.message || t("errors.createListError"))
      setCreating(false)
    }
  }

  const continueCreate = () => {
    if (!createName.trim()) return
    if (createFile) {
      setCreateStep("mapping")
      return
    }
    void handleCreate()
  }

  const handleDeleteConfirm = async () => {
    if (!deleteListId) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/contact-lists/${deleteListId}`, {
        method: "DELETE",
      })
      if (!res.ok) {
        const err = await res.json()
        toast.error(err.error || t("errors.deleteListFailed"))
        setDeleting(false)
        setDeleteListId(null)
        return
      }
      setDeleting(false)
      setDeleteListId(null)
      await loadLists()
      toast.success(t("deleteSuccess.default"))
    } catch {
      toast.error(t("errors.deleteListFailed"))
      setDeleting(false)
      setDeleteListId(null)
    }
  }

  const handleUpload = async () => {
    if (!uploadFile || !uploadListId) return
    if (!uploadFile.name.endsWith(".csv")) {
      toast.error(t("errors.onlyCsvAllowed"))
      return
    }
    setUploading(true)
    try {
      const mappedContacts = await uploadMappingRef.current?.getContacts()
      if (!mappedContacts) {
        setUploading(false)
        return
      }
      const count = await saveContacts(mappedContacts, uploadListId, setUploadProgress)
      setUploading(false)
      setUploadProgress("")
      setUploadDialogOpen(false)
      setUploadListId(null)
      setUploadFile(null)
      await loadLists()
      toast.success(t("importSuccess.default", { count }))
    } catch (e: any) {
      toast.error(e.message || t("errors.importError"))
      setUploading(false)
      setUploadProgress("")
    }
  }

  const filteredLists = lists.filter(l => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return l.name.toLowerCase().includes(q) || (l.description && l.description.toLowerCase().includes(q))
  })
  const dateFormatter = new Intl.DateTimeFormat(locale, { day: "2-digit", month: "short", year: "numeric" })

  if (error) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">{t("pageTitle")}</h1>
        <ErrorState onRetry={() => { setLoading(true); loadLists() }} />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">{t("pageTitle")}</h1>
        <ContactsSkeleton />
      </div>
    )
  }

  const DropZone = ({
    isDragging,
    onDrop,
    onDragOver,
    onDragLeave,
    onClick,
    file,
    progress,
    inputRef,
    onFileSelect,
  }: {
    isDragging: boolean
    onDrop: (e: React.DragEvent) => void
    onDragOver: (e: React.DragEvent) => void
    onDragLeave: () => void
    onClick: () => void
    file: File | null
    progress: string
    inputRef: React.RefObject<HTMLInputElement | null>
    onFileSelect: (e: React.ChangeEvent<HTMLInputElement>) => void
  }) => (
    <div
      className={`cursor-pointer rounded-[var(--r-card)] border border-dashed bg-card p-5 text-center shadow-[var(--shadow-card)] transition-colors ${
        isDragging ? "border-ink bg-brand-tint" : "border-ink-20 hover:border-ink-40 hover:bg-paper"
      }`}
      onDrop={onDrop}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onClick={onClick}
    >
      {file ? (
        <div className="space-y-2">
          <div className="icon-tile mx-auto h-11 w-11">
            <FileSpreadsheet className="h-5 w-5 text-ink" />
          </div>
          <p className="text-sm font-medium">{file.name}</p>
          <p className="text-xs text-muted-foreground">{t("createDialog.dropzoneFileSelected")}</p>
        </div>
      ) : (
        <>
          <div className="icon-tile mx-auto mb-3 h-11 w-11">
            <FileUp className="h-5 w-5 text-ink" />
          </div>
          <p className="text-sm font-medium text-ink">
            {isDragging ? t("createDialog.dropzoneDragging") : t("createDialog.dropzoneIdle")}
          </p>
        </>
      )}
      <input
        ref={inputRef}
        type="file"
        accept=".csv"
        className="hidden"
        onChange={onFileSelect}
        disabled={!!progress}
      />
    </div>
  )

  return (
    <div className="space-y-6">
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
          <Button className="h-10" onClick={() => { resetCreate(); setCreateDialogOpen(true) }}>
            <Plus className="h-4 w-4 mr-2" />
            {t("newList")}
          </Button>
        </div>
      </div>

      {filteredLists.length === 0 ? (
        <EmptyState
          icon={Users}
          title={searchQuery ? t("emptyWithSearchTitle") : t("emptyTitle")}
          description={searchQuery ? t("emptyWithSearchDescription") : t("emptyDescription")}
          action={
            !searchQuery
              ? {
                  label: t("newList"),
                  onClick: () => {
                    resetCreate()
                    setCreateDialogOpen(true)
                  },
                }
              : undefined
          }
        />
      ) : (
        <div className="app-table-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("table.name")}</TableHead>
                <TableHead>{t("table.contacts")}</TableHead>
                <TableHead>{t("table.description")}</TableHead>
                <TableHead>{t("table.createdAt")}</TableHead>
                <TableHead className="text-right">{t("table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLists.map(list => (
                <TableRow key={list.id}>
                  <TableCell className="py-4 px-4">
                    <Link href={`/dashboard/contacts/${list.id}`} className="font-medium hover:underline">
                      {list.name}
                    </Link>
                  </TableCell>
                  <TableCell className="py-4 px-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-tint px-[9px] py-[3px] font-mono text-[11px] font-bold text-deep">
                      <Users className="h-3 w-3" />
                      {list.contacts?.[0]?.count ?? 0}
                    </span>
                  </TableCell>
                  <TableCell className="text-ink-40">{list.description || "-"}</TableCell>
                  <TableCell className="font-mono text-[11px] text-ink-60">
                    {dateFormatter.format(new Date(list.created_at))}
                  </TableCell>
                  <TableCell className="text-right py-4 px-4">
                    <div className="flex justify-end gap-1">
                      <Link href={`/dashboard/contacts/${list.id}`} className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-ink-40 hover:bg-surface hover:text-ink" aria-label={t("edit")}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Link>
                      <Button variant="ghost" size="icon-sm" aria-label={t("deleteAriaLabel")} onClick={() => setDeleteListId(list.id)}>
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Create Dialog with inline upload */}
      <Dialog open={createDialogOpen} onOpenChange={(open) => {
        setCreateDialogOpen(open)
        if (!open) resetCreate()
      }}>
        <DialogContent className={createStep === "mapping" ? "sm:max-w-4xl" : "sm:max-w-lg"}>
          <DialogHeader>
            <DialogTitle>{t("createDialog.title")}</DialogTitle>
            <DialogDescription>
              {createStep === "details" ? t("createDialog.description") : mapT("stepDescription")}
            </DialogDescription>
          </DialogHeader>
          {createStep === "details" ? <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="create-name">{t("createDialog.nameLabel")}</Label>
              <Input id="create-name" placeholder={t("createDialog.namePlaceholder")} value={createName} onChange={e => setCreateName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="create-desc">{t("createDialog.descriptionLabel")}</Label>
              <Textarea id="create-desc" placeholder={t("createDialog.descriptionPlaceholder")} value={createDesc} onChange={e => setCreateDesc(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("createDialog.importLabel")}</Label>
              <DropZone
                isDragging={createIsDragging}
                onDrop={e => {
                  e.preventDefault()
                  setCreateIsDragging(false)
                  const file = e.dataTransfer.files[0]
                  if (file) setCreateFile(file)
                }}
                onDragOver={e => { e.preventDefault(); setCreateIsDragging(true) }}
                onDragLeave={() => setCreateIsDragging(false)}
                onClick={() => createFileInputRef.current?.click()}
                file={createFile}
                progress={createProgress}
                inputRef={createFileInputRef}
                onFileSelect={e => {
                  const file = e.target.files?.[0]
                  if (file) setCreateFile(file)
                }}
              />
            </div>
            {createProgress && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />
                {createProgress}
              </div>
            )}
          </div> : createFile && (
            <ContactImportMapping ref={createMappingRef} file={createFile} />
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              if (createStep === "mapping") {
                setCreateStep("details")
              } else {
                setCreateDialogOpen(false)
              }
            }}>{createStep === "mapping" ? mapT("back") : t("createDialog.cancel")}</Button>
            <Button onClick={createStep === "details" ? continueCreate : handleCreate} disabled={creating || !createName.trim()}>
              {creating && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {createStep === "details" && createFile ? mapT("continue") : createFile ? t("createDialog.createAndImport") : t("createDialog.createList")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Upload Dialog for existing lists */}
      <Dialog open={uploadDialogOpen} onOpenChange={(open) => {
        setUploadDialogOpen(open)
        if (!open) { setUploadListId(null); setUploadFile(null); setUploadStep("file"); setUploadProgress(""); setUploadIsDragging(false); }
      }}>
        <DialogContent className={uploadStep === "mapping" ? "sm:max-w-4xl" : "sm:max-w-lg"}>
          <DialogHeader>
            <DialogTitle>{t("importDialog.title")}</DialogTitle>
            <DialogDescription>{uploadStep === "file" ? t("importDialog.description") : mapT("stepDescription")}</DialogDescription>
          </DialogHeader>
          {uploadStep === "file" ? <DropZone
            isDragging={uploadIsDragging}
            onDrop={e => {
              e.preventDefault()
              setUploadIsDragging(false)
              const file = e.dataTransfer.files[0]
              if (file) setUploadFile(file)
            }}
            onDragOver={e => { e.preventDefault(); setUploadIsDragging(true) }}
            onDragLeave={() => setUploadIsDragging(false)}
            onClick={() => uploadFileInputRef.current?.click()}
            file={uploadFile}
            progress={uploadProgress}
            inputRef={uploadFileInputRef}
            onFileSelect={e => {
              const file = e.target.files?.[0]
              if (file) setUploadFile(file)
            }}
          /> : uploadFile && <ContactImportMapping ref={uploadMappingRef} file={uploadFile} />}
          {uploading && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground mt-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              {uploadProgress}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              if (uploadStep === "mapping") {
                setUploadStep("file")
              } else {
                setUploadDialogOpen(false)
              }
            }}>{uploadStep === "mapping" ? mapT("back") : t("importDialog.cancel")}</Button>
            <Button
              onClick={uploadStep === "file" ? () => setUploadStep("mapping") : handleUpload}
              disabled={uploading || !uploadFile}
            >
              {uploadStep === "file" ? mapT("continue") : t("importDialog.import")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <Dialog open={!!deleteListId} onOpenChange={open => { if (!open) setDeleteListId(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteListId(null)}>{t("deleteDialog.cancel")}</Button>
            <Button variant="destructive" onClick={handleDeleteConfirm} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("deleteDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
