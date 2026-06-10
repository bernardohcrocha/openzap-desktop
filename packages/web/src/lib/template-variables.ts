export type TemplateContact = {
  full_name?: string | null
  first_name?: string | null
  phone?: string | null
  metadata?: Record<string, unknown> | null
}

const DYNAMIC_TOKEN = /\{\{([a-zA-Z][a-zA-Z0-9_]*)\}\}/g
const LEGACY_TOKENS = /\{(?:name|first_name|phone|full_name|NOME|NOME_COMPLETO|PRIMEIRO_NOME|TELEFONE)\}/g

export function variableKeyFromHeader(header: string, fallbackIndex = 0) {
  const key = header
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")

  return key && /^[a-z]/.test(key) ? key : `field_${fallbackIndex + 1}`
}

export function extractTemplateTokens(text: string) {
  return Array.from(new Set([
    ...(text.match(DYNAMIC_TOKEN) || []),
    ...(text.match(LEGACY_TOKENS) || []),
  ])).sort()
}

export function resolveTemplate(text: string, contact: TemplateContact) {
  const fullName = contact.full_name || ""
  const firstName = contact.first_name || fullName.split(/\s+/)[0] || ""
  const values: Record<string, string> = {
    ...(contact.metadata || {}),
    name: fullName,
    full_name: fullName,
    first_name: firstName,
    phone: contact.phone || "",
  } as Record<string, string>

  const dynamic = text.replace(DYNAMIC_TOKEN, (token, key: string) => {
    const value = values[key]
    return value === undefined || value === null ? token : String(value)
  })

  return dynamic
    // Single-brace placeholders remain supported for saved campaigns.
    .replace(/\{name\}/g, fullName)
    .replace(/\{first_name\}/g, firstName)
    .replace(/\{phone\}/g, contact.phone || "")
    .replace(/\{full_name\}/g, fullName)
    .replace(/\{NOME\}/g, fullName)
    .replace(/\{NOME_COMPLETO\}/g, fullName)
    .replace(/\{PRIMEIRO_NOME\}/g, firstName)
    .replace(/\{TELEFONE\}/g, contact.phone || "")
}
