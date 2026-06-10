"use client"

import { resolveTemplate, type TemplateContact } from "@/lib/template-variables"

interface WhatsAppPreviewProps {
  text: string
  contactName?: string
  contact?: TemplateContact | null
  className?: string
}

function renderWhatsAppMarkdown(text: string): (string | { type: string; content: string })[] {
  const parts: (string | { type: string; content: string })[] = []
  const regex = /(\*[^*]+\*|_[^_]+_|~[^~]+~|`[^`]+`)/g
  let lastIndex = 0
  let match

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const matched = match[0]
    if (matched.startsWith("*") && matched.endsWith("*")) {
      parts.push({ type: "bold", content: matched.slice(1, -1) })
    } else if (matched.startsWith("_") && matched.endsWith("_")) {
      parts.push({ type: "italic", content: matched.slice(1, -1) })
    } else if (matched.startsWith("~") && matched.endsWith("~")) {
      parts.push({ type: "strikethrough", content: matched.slice(1, -1) })
    } else if (matched.startsWith("`") && matched.endsWith("`")) {
      parts.push({ type: "mono", content: matched.slice(1, -1) })
    }
    lastIndex = match.index + matched.length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

export function WhatsAppPreview({ text, contactName = "Contato", contact, className }: WhatsAppPreviewProps) {
  const resolvedContactName = contact?.full_name || contactName
  const rendered = resolveTemplate(text, contact || {
    full_name: resolvedContactName,
    first_name: resolvedContactName.split(" ")[0],
    phone: "(11) 99999-0000",
  })

  return (
    <div className={`bg-[#e5ddd5] dark:bg-[#1f2c33] rounded-lg p-4 min-h-[200px] bg-[url(data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjQwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz48cGF0dGVybiBpZD0iYSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgd2lkdGg9IjIwIiBoZWlnaHQ9IjIwIiBwYXR0ZXJuVHJhbnNmb3JtPSJyb3RhdGUoNDUpIj48cGF0aCBkPSJNMCAwaDEwdjEwSDB6IiBmaWxsPSIjMDAwIiBmaWxsLW9wYWNpdHk9IjAuMDMiLz48L3BhdHRlcm4+PC9kZWZzPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9InVybCgjYSkiLz48L3N2Zz4=)] dark:bg-[url(data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNDAwIiBoZWlnaHQ9IjQwMCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZGVmcz48cGF0dGVybiBpZD0iYSIgcGF0dGVyblVuaXRzPSJ1c2VyU3BhY2VPblVzZSIgd2lkdGg9IjIwIiBoZWlnaHQ9IjIwIiBwYXR0ZXJuVHJhbnNmb3JtPSJyb3RhdGUoNDUpIj48cGF0aCBkPSJNMCAwaDEwdjEwSDB6IiBmaWxsPSIjZmZmIiBmaWxsLW9wYWNpdHk9IjAuMDMiLz48L3BhdHRlcm4+PC9kZWZzPjxyZWN0IHdpZHRoPSIxMDAlIiBoZWlnaHQ9IjEwMCUiIGZpbGw9InVybCgjYSkiLz48L3N2Zz4=)] ${className ?? ""}`}>
      <div className="bg-background rounded-lg p-3 shadow-sm max-w-[85%]">
        <div className="text-sm whitespace-pre-wrap leading-relaxed">
          {rendered.split("\n").map((line, i) => (
            <span key={i}>
              {renderWhatsAppMarkdown(line).map((part, j) => {
                if (typeof part === "string") {
                  return <span key={j}>{part}</span>
                }
                switch (part.type) {
                  case "bold":
                    return <strong key={j} className="font-bold">{part.content}</strong>
                  case "italic":
                    return <em key={j} className="italic">{part.content}</em>
                  case "strikethrough":
                    return <span key={j} className="line-through">{part.content}</span>
                  case "mono":
                    return <code key={j} className="font-mono text-xs bg-muted px-1 rounded">{part.content}</code>
                  default:
                    return <span key={j}>{part.content}</span>
                }
              })}
              {i < rendered.split("\n").length - 1 && <br />}
            </span>
          ))}
        </div>
      </div>
    </div>
  )
}
