"use client"

import { useEffect, useState, useCallback, useRef, useMemo } from "react"
import { useParams, useRouter } from "next/navigation"
import { useLocale, useTranslations } from "next-intl"
import { Link } from "@/i18n/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { EmptyState } from "@/components/empty-state"
import { ErrorState } from "@/components/error-state"
import { ContactImportMapping, type ContactImportMappingRef, type ImportedContact } from "@/components/contacts/contact-import-mapping"
import {
  Loader2, Plus, Upload, Trash2, Search, Pencil, FileUp, ArrowLeft,
  ChevronLeft, ChevronRight, Users, FileSpreadsheet, X
} from "lucide-react"
import { toast } from "sonner"

interface ContactList {
  id: string
  name: string
  description: string | null
  contacts: { count: number }[]
  created_at: string
}

interface Contact {
  id: string
  full_name: string
  first_name: string
  phone: string
  metadata?: Record<string, string>
}

const PER_PAGE = 50

export default function ContactListDetailPage() {
  const t = useTranslations("contactDetail")
  const mapT = useTranslations("contactMapping")
  const locale = useLocale()

  async function saveContacts(contacts: ImportedContact[], listId: string, onProgress: (msg: string) => void) {
    if (!contacts.length) throw new Error(t("errors.noValidContacts"))
    onProgress(t("csvProcessing.saving", { count: contacts.length }))
    const saveRes = await fetch("/api/contacts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ list_id: listId, contacts }),
    })

    if (!saveRes.ok) {
      const err = await saveRes.json()
      throw new Error(err.error || t("errors.csvSaveError"))
    }

    return contacts.length
  }

  const params = useParams()
  const router = useRouter()
  const listId = params.id as string
  const dateFormatter = useMemo(() => new Intl.DateTimeFormat(locale), [locale])

  const [list, setList] = useState<ContactList | null>(null)
  const [contacts, setContacts] = useState<Contact[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [page, setPage] = useState(1)

  // Add contact
  const [addDialogOpen, setAddDialogOpen] = useState(false)
  const [addForm, setAddForm] = useState({ full_name: "", first_name: "", phone: "" })
  const [adding, setAdding] = useState(false)

  // Edit contact
  const [editContact, setEditContact] = useState<Contact | null>(null)
  const [editForm, setEditForm] = useState({ full_name: "", first_name: "", phone: "" })
  const [editing, setEditing] = useState(false)

  // Delete contact
  const [deleteContactId, setDeleteContactId] = useState<string | null>(null)
  const [deletingContact, setDeletingContact] = useState(false)

  // Import CSV
  const [importDialogOpen, setImportDialogOpen] = useState(false)
  const [importFile, setImportFile] = useState<File | null>(null)
  const [importStep, setImportStep] = useState<"file" | "mapping">("file")
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState("")
  const [importIsDragging, setImportIsDragging] = useState(false)
  const importFileInputRef = useRef<HTMLInputElement>(null)
  const importMappingRef = useRef<ContactImportMappingRef>(null)

  // Edit list
  const [editListDialogOpen, setEditListDialogOpen] = useState(false)
  const [editListName, setEditListName] = useState("")
  const [editListDesc, setEditListDesc] = useState("")
  const [editingList, setEditingList] = useState(false)

  // Delete list
  const [deleteListDialogOpen, setDeleteListDialogOpen] = useState(false)
  const [deletingList, setDeletingList] = useState(false)

  const loadData = useCallback(async () => {
    try {
      setError(false)
      const [listRes, contactsRes] = await Promise.all([
        fetch(`/api/contact-lists/${listId}`),
        fetch(`/api/contacts?listId=${listId}`),
      ])
      if (!listRes.ok || !contactsRes.ok) throw new Error("Failed")
      const listData = await listRes.json()
      const contactsData = await contactsRes.json()
      setList(listData)
      setContacts(contactsData || [])
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }, [listId])

  useEffect(() => {
    void loadData()
    const refresh = () => {
      if (document.visibilityState === "visible") void loadData()
    }
    const interval = setInterval(refresh, 10000)
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(interval)
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [loadData])

  useEffect(() => { setPage(1) }, [searchQuery])

  const filteredContacts = useMemo(() => {
    if (!searchQuery.trim()) return contacts
    const q = searchQuery.toLowerCase()
    return contacts.filter(c =>
      c.full_name.toLowerCase().includes(q) ||
      (c.first_name && c.first_name.toLowerCase().includes(q)) ||
      c.phone.includes(q)
    )
  }, [contacts, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredContacts.length / PER_PAGE))
  const startIdx = (page - 1) * PER_PAGE
  const paginatedContacts = filteredContacts.slice(startIdx, startIdx + PER_PAGE)

  const handleAddContact = async () => {
    if (!addForm.phone.trim()) return
    setAdding(true)
    try {
      const firstName = addForm.first_name.trim() || addForm.full_name.trim().split(" ")[0] || ""
      const res = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          list_id: listId,
          contacts: [{
            full_name: addForm.full_name.trim(),
            first_name: firstName,
            phone: addForm.phone.trim(),
            metadata: {},
          }],
        }),
      })
      if (!res.ok) throw new Error()
      setAddDialogOpen(false)
      setAddForm({ full_name: "", first_name: "", phone: "" })
      await loadData()
      toast.success(t("toast.contactAdded"))
    } catch {
      toast.error(t("toast.addContactError"))
    } finally {
      setAdding(false)
    }
  }

  const handleEditContact = async () => {
    if (!editContact || !editForm.phone.trim()) return
    setEditing(true)
    try {
      const res = await fetch(`/api/contacts/${editContact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: editForm.full_name.trim(),
          first_name: editForm.first_name.trim() || editForm.full_name.trim().split(" ")[0] || "",
          phone: editForm.phone.trim(),
        }),
      })
      if (!res.ok) throw new Error()
      setEditContact(null)
      await loadData()
      toast.success(t("toast.contactUpdated"))
    } catch {
      toast.error(t("toast.updateContactError"))
    } finally {
      setEditing(false)
    }
  }

  const handleDeleteContact = async () => {
    if (!deleteContactId) return
    setDeletingContact(true)
    try {
      const res = await fetch(`/api/contacts/${deleteContactId}`, { method: "DELETE" })
      if (!res.ok) throw new Error()
      setDeleteContactId(null)
      await loadData()
      toast.success(t("toast.contactRemoved"))
    } catch {
      toast.error(t("toast.removeContactError"))
    } finally {
      setDeletingContact(false)
    }
  }

  const handleImport = async () => {
    if (!importFile) return
    setImporting(true)
    try {
      const mappedContacts = await importMappingRef.current?.getContacts()
      if (!mappedContacts) {
        setImporting(false)
        return
      }
      const count = await saveContacts(mappedContacts, listId, setImportProgress)
      setImportDialogOpen(false)
      setImportFile(null)
      setImportProgress("")
      await loadData()
      toast.success(t("toast.contactsImported", { count }))
    } catch (e: any) {
      toast.error(e.message || t("toast.importError"))
    } finally {
      setImporting(false)
      setImportProgress("")
    }
  }

  const handleEditList = async () => {
    if (!list || !editListName.trim()) return
    setEditingList(true)
    try {
      const res = await fetch(`/api/contact-lists/${list.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editListName.trim(), description: editListDesc.trim() || null }),
      })
      if (!res.ok) throw new Error()
      setEditListDialogOpen(false)
      await loadData()
      toast.success(t("toast.listUpdated"))
    } catch {
      toast.error(t("toast.updateListError"))
    } finally {
      setEditingList(false)
    }
  }

  const handleDeleteList = async () => {
    if (!list) return
    setDeletingList(true)
    try {
      const res = await fetch(`/api/contact-lists/${list.id}`, {
        method: "DELETE",
      })
      if (!res.ok) throw new Error()
      toast.success(t("toast.listRemoved"))
      router.push("/dashboard/contacts")
    } catch {
      toast.error(t("toast.removeListError"))
      setDeletingList(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/contacts" className="inline-flex items-center text-sm text-ink-40 hover:text-ink transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1" />
          {t("backToLists")}
        </Link>
        <ErrorState onRetry={() => { setLoading(true); loadData() }} />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-6 w-48" />
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      </div>
    )
  }

  if (!list) {
    return (
      <div className="space-y-6">
        <Link href="/dashboard/contacts" className="inline-flex items-center text-sm text-ink-40 hover:text-ink transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1" />
          {t("backToLists")}
        </Link>
        <EmptyState icon={FileSpreadsheet} title={t("notFoundTitle")} description={t("notFoundDescription")} />
      </div>
    )
  }

  const contactCount = list.contacts?.[0]?.count ?? 0

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Link href="/dashboard/contacts" className="inline-flex items-center text-sm text-ink-40 hover:text-ink transition-colors">
          <ArrowLeft className="h-4 w-4 mr-1" />
          {t("back")}
        </Link>
      </div>

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="app-page-title">{list.name}</h1>
          <p className="text-muted-foreground text-sm flex items-center gap-3 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <Users className="h-3.5 w-3.5" />
              {t("contactCount", { count: contactCount })}
            </span>
            <span>&bull;</span>
            <span>{t("createdAt", { date: dateFormatter.format(new Date(list.created_at)) })}</span>
            {list.description && (
              <>
                <span>&bull;</span>
                <span>{list.description}</span>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => {
              setEditListName(list.name)
              setEditListDesc(list.description || "")
              setEditListDialogOpen(true)
            }}
          >
            <Pencil className="h-3.5 w-3.5" />
            {t("editList")}
          </Button>
          <Button variant="outline" className="gap-2 text-destructive hover:text-destructive" onClick={() => setDeleteListDialogOpen(true)}>
            <Trash2 className="h-3.5 w-3.5" />
            {t("removeList")}
          </Button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-end">
        <div className="relative w-full sm:w-72 lg:w-80">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-40" />
          <Input
            placeholder={t("searchPlaceholder")}
            aria-label={t("searchAriaLabel")}
            className="h-9 w-full pl-10 text-sm"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" className="gap-2" onClick={() => setImportDialogOpen(true)}>
            <Upload className="h-4 w-4" />
            {t("importCsv")}
          </Button>
          <Button className="gap-2" onClick={() => setAddDialogOpen(true)}>
            <Plus className="h-4 w-4" />
            {t("addContact")}
          </Button>
        </div>
      </div>

      {/* Contacts Table */}
      {paginatedContacts.length === 0 ? (
        <EmptyState
          icon={Users}
          title={searchQuery ? t("emptyWithSearchTitle") : t("emptyTitle")}
          description={searchQuery ? t("emptyWithSearchDescription") : t("emptyDescription")}
          action={
            !searchQuery
              ? {
                  label: t("addContact"),
                  onClick: () => setAddDialogOpen(true),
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
                <TableHead>{t("table.firstName")}</TableHead>
                <TableHead>{t("table.phone")}</TableHead>
                <TableHead className="w-24 text-right">{t("table.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedContacts.map(contact => (
                <TableRow key={contact.id} className="group">
                  <TableCell className="py-4 px-4 font-medium">{contact.full_name || "-"}</TableCell>
                  <TableCell className="py-4 px-4">{contact.first_name || "-"}</TableCell>
                  <TableCell className="font-mono text-sm text-ink-60">{contact.phone}</TableCell>
                  <TableCell className="py-4 px-4 text-right">
                    <div className="flex justify-end gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("editContactAriaLabel", { name: contact.full_name })}
                        onClick={() => {
                          setEditContact(contact)
                          setEditForm({
                            full_name: contact.full_name,
                            first_name: contact.first_name || "",
                            phone: contact.phone,
                          })
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5 text-ink-40" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={t("deleteContactAriaLabel", { name: contact.full_name })}
                        onClick={() => setDeleteContactId(contact.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-500" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Pagination */}
      {filteredContacts.length > 0 && (
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            {t("pagination.showing", { start: startIdx + 1, end: Math.min(startIdx + PER_PAGE, filteredContacts.length), total: filteredContacts.length })}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page <= 1}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm tabular-nums">
              {t("pagination.pageOf", { page, totalPages })}
            </span>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page >= totalPages}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Add Contact Dialog */}
      <Dialog open={addDialogOpen} onOpenChange={setAddDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("addDialog.title")}</DialogTitle>
            <DialogDescription>{t("addDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="add-full_name">{t("addDialog.fullNameLabel")}</Label>
              <Input
                id="add-full_name"
                placeholder={t("addDialog.fullNamePlaceholder")}
                value={addForm.full_name}
                onChange={e => setAddForm(prev => ({ ...prev, full_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-first_name">{t("addDialog.firstNameLabel")}</Label>
              <Input
                id="add-first_name"
                placeholder={t("addDialog.firstNamePlaceholder")}
                value={addForm.first_name}
                onChange={e => setAddForm(prev => ({ ...prev, first_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="add-phone">{t("addDialog.phoneLabel")}</Label>
              <Input
                id="add-phone"
                placeholder={t("addDialog.phonePlaceholder")}
                value={addForm.phone}
                onChange={e => setAddForm(prev => ({ ...prev, phone: e.target.value }))}
              />
              <p className="text-xs text-muted-foreground">{t("addDialog.phoneHelp")}</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDialogOpen(false)}>{t("addDialog.cancel")}</Button>
            <Button onClick={handleAddContact} disabled={adding || !addForm.phone.trim()}>
              {adding && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("addDialog.add")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Contact Dialog */}
      <Dialog open={!!editContact} onOpenChange={open => { if (!open) setEditContact(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("editDialog.title")}</DialogTitle>
            <DialogDescription>{t("editDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label htmlFor="edit-full-name">{t("editDialog.fullNameLabel")}</Label>
              <Input
                id="edit-full-name"
                value={editForm.full_name}
                onChange={e => setEditForm(prev => ({ ...prev, full_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-first-name">{t("editDialog.firstNameLabel")}</Label>
              <Input
                id="edit-first-name"
                value={editForm.first_name}
                onChange={e => setEditForm(prev => ({ ...prev, first_name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-phone">{t("editDialog.phoneLabel")}</Label>
              <Input
                id="edit-phone"
                value={editForm.phone}
                onChange={e => setEditForm(prev => ({ ...prev, phone: e.target.value }))}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditContact(null)}>{t("editDialog.cancel")}</Button>
            <Button onClick={handleEditContact} disabled={editing || !editForm.phone.trim()}>
              {editing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("editDialog.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Contact Confirmation */}
      <Dialog open={!!deleteContactId} onOpenChange={open => { if (!open) setDeleteContactId(null) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteContactDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteContactDialog.description")}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteContactId(null)}>{t("deleteContactDialog.cancel")}</Button>
            <Button variant="destructive" onClick={handleDeleteContact} disabled={deletingContact}>
              {deletingContact && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("deleteContactDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import CSV Dialog */}
      <Dialog open={importDialogOpen} onOpenChange={(open) => {
        setImportDialogOpen(open)
        if (!open) { setImportFile(null); setImportStep("file"); setImportProgress(""); setImportIsDragging(false); }
      }}>
        <DialogContent className={importStep === "mapping" ? "sm:max-w-4xl" : "sm:max-w-lg"}>
          <DialogHeader>
            <DialogTitle>{t("importDialog.title")}</DialogTitle>
            <DialogDescription>{importStep === "file" ? t("importDialog.description") : mapT("stepDescription")}</DialogDescription>
          </DialogHeader>
          {importStep === "file" ? <div
            role="button"
            tabIndex={0}
            aria-label={t("importDialogAriaLabel")}
            className={`cursor-pointer rounded-xl border border-dashed bg-card p-8 text-center shadow-[var(--shadow-card)] transition-colors ${
              importIsDragging ? "border-ink bg-brand-tint" : "border-ink-20 hover:border-ink-40 hover:bg-paper"
            }`}
            onDrop={e => {
              e.preventDefault()
              setImportIsDragging(false)
              const file = e.dataTransfer.files[0]
              if (file) setImportFile(file)
            }}
            onDragOver={e => { e.preventDefault(); setImportIsDragging(true) }}
            onDragLeave={() => setImportIsDragging(false)}
            onClick={() => importFileInputRef.current?.click()}
            onKeyDown={e => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                importFileInputRef.current?.click()
              }
            }}
          >
            {importFile ? (
              <div className="space-y-2">
                <FileSpreadsheet className="h-6 w-6 mx-auto text-primary" />
                <p className="text-sm font-medium">{importFile.name}</p>
                <p className="text-xs text-muted-foreground">{t("importDialog.dropzoneFileSelected")}</p>
              </div>
            ) : (
              <>
                <FileUp className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {importIsDragging ? t("importDialog.dropzoneDragging") : t("importDialog.dropzoneIdle")}
                </p>
              </>
            )}
            <input
              ref={importFileInputRef}
              type="file"
              accept=".csv"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0]
                if (file) setImportFile(file)
              }}
              disabled={importing}
            />
          </div> : importFile && <ContactImportMapping ref={importMappingRef} file={importFile} />}
          {importing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground mt-4">
              <Loader2 className="h-4 w-4 animate-spin" />
              {importProgress}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              if (importStep === "mapping") {
                setImportStep("file")
              } else {
                setImportDialogOpen(false)
              }
            }}>{importStep === "mapping" ? mapT("back") : t("importDialog.cancel")}</Button>
            <Button onClick={importStep === "file" ? () => setImportStep("mapping") : handleImport} disabled={importing || !importFile}>
              {importing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {importStep === "file" ? mapT("continue") : t("importDialog.import")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit List Dialog */}
      <Dialog open={editListDialogOpen} onOpenChange={setEditListDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("editListDialog.title")}</DialogTitle>
            <DialogDescription>{t("editListDialog.description")}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-2">
              <Label>{t("editListDialog.nameLabel")}</Label>
              <Input value={editListName} onChange={e => setEditListName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>{t("editListDialog.descriptionLabel")}</Label>
              <Input value={editListDesc} onChange={e => setEditListDesc(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditListDialogOpen(false)}>{t("editListDialog.cancel")}</Button>
            <Button onClick={handleEditList} disabled={editingList || !editListName.trim()}>
              {editingList && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("editListDialog.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete List Confirmation */}
      <Dialog open={deleteListDialogOpen} onOpenChange={setDeleteListDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("deleteListDialog.title")}</DialogTitle>
            <DialogDescription>
              {t("deleteListDialog.description", { name: list.name })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteListDialogOpen(false)}>{t("deleteListDialog.cancel")}</Button>
            <Button variant="destructive" onClick={handleDeleteList} disabled={deletingList}>
              {deletingList && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {t("deleteListDialog.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
