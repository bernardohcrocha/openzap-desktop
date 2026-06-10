"use client"

import { useEditor, EditorContent } from "@tiptap/react"
import StarterKit from "@tiptap/starter-kit"
import Placeholder from "@tiptap/extension-placeholder"
import { useTranslations } from "next-intl"
import { Bold, Italic, List, ListOrdered, Variable } from "lucide-react"
import { Toggle } from "@/components/ui/toggle"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"

interface MessageEditorProps {
  content: string
  onChange: (html: string, text: string) => void
  variables?: string[]
}

const DEFAULT_VARIABLES = ["name", "first_name", "phone"]

export function MessageEditor({ content, onChange, variables = DEFAULT_VARIABLES }: MessageEditorProps) {
  const t = useTranslations("messageEditor")
  const uniqueVariables = Array.from(new Set(variables)).filter(Boolean)
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: t("placeholder") }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML(), editor.getText())
    },
  })

  if (!editor) return null

  const insertVariable = (value: string) => {
    editor.chain().focus().insertContent(value).run()
  }

  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-1 border-b bg-surface p-2">
        <Toggle
          size="sm"
          aria-label={t("bold")}
          pressed={editor.isActive("bold")}
          onPressedChange={() => editor.chain().focus().toggleBold().run()}
        >
          <Bold className="h-4 w-4" />
        </Toggle>
        <Toggle
          size="sm"
          aria-label={t("italic")}
          pressed={editor.isActive("italic")}
          onPressedChange={() => editor.chain().focus().toggleItalic().run()}
        >
          <Italic className="h-4 w-4" />
        </Toggle>
        <Toggle
          size="sm"
          aria-label={t("bulletList")}
          pressed={editor.isActive("bulletList")}
          onPressedChange={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </Toggle>
        <Toggle
          size="sm"
          aria-label={t("orderedList")}
          pressed={editor.isActive("orderedList")}
          onPressedChange={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </Toggle>
        <span className="w-px h-5 bg-border mx-2" />
        <Select
          value=""
          onValueChange={(key) => {
            if (!key) return
            insertVariable(`{{${key}}}`)
          }}
        >
          <SelectTrigger
            size="sm"
            className="ml-1 h-8 w-[180px] bg-card text-xs"
            disabled={uniqueVariables.length === 0}
          >
            <Variable className="h-3.5 w-3.5 text-ink-40" />
            <SelectValue placeholder={uniqueVariables.length > 0 ? t("insertVariable") : t("noVariables")} />
          </SelectTrigger>
          <SelectContent align="start" className="max-h-64">
            {uniqueVariables.map((key) => (
              <SelectItem key={key} value={key}>
                <span className="font-mono text-xs">{`{{${key}}}`}</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <EditorContent editor={editor} className="prose prose-sm max-w-none p-4 min-h-[200px] focus:outline-none" />
    </div>
  )
}
