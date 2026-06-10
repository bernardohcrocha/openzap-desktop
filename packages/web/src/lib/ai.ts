import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto"
import pool from "@/lib/db"
import { extractTemplateTokens } from "@/lib/template-variables"

export const DEFAULT_AI_MODEL = "gpt-5.4-mini"

export interface VariationBlock {
  block_index: number
  variations: string[]
}

export interface SuggestedColumnMapping {
  phone: string | null
  name: string | null
  first_name: string | null
}

function encryptionKey(): Buffer | null {
  const secret = process.env.SECRETS_ENCRYPTION_KEY || process.env.APP_ENCRYPTION_KEY
  return secret ? createHash("sha256").update(secret).digest() : null
}

export function encryptApiKey(value: string): string {
  const key = encryptionKey()
  if (!key) {
    throw new Error("Configure SECRETS_ENCRYPTION_KEY before saving an OpenAI API key.")
  }
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", key, iv)
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return [iv, tag, encrypted].map(part => part.toString("base64url")).join(".")
}

export function decryptApiKey(value: string): string {
  const key = encryptionKey()
  if (!key) {
    throw new Error("SECRETS_ENCRYPTION_KEY is required to read the saved OpenAI API key.")
  }
  const [ivValue, tagValue, encryptedValue] = value.split(".")
  if (!ivValue || !tagValue || !encryptedValue) {
    throw new Error("Saved OpenAI API key has an invalid format.")
  }
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivValue, "base64url"))
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"))
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, "base64url")),
    decipher.final(),
  ]).toString("utf8")
}

export async function getAiConfiguration(userId: string) {
  const { rows } = await pool.query(
    "SELECT api_key_encrypted, model FROM ai_settings WHERE user_id = $1",
    [userId]
  )
  const stored = rows[0]
  const storedKey = stored?.api_key_encrypted ? decryptApiKey(stored.api_key_encrypted) : null
  const apiKey = storedKey || process.env.OPENAI_API_KEY || null
  return {
    apiKey,
    configured: Boolean(apiKey),
    stored: Boolean(storedKey),
    model: stored?.model || process.env.OPENAI_MODEL || DEFAULT_AI_MODEL,
  }
}

function getResponseText(data: Record<string, unknown>): string | null {
  if (typeof data.output_text === "string") return data.output_text
  const output = Array.isArray(data.output) ? data.output : []
  for (const item of output) {
    if (!item || typeof item !== "object") continue
    const content = Array.isArray((item as { content?: unknown[] }).content)
      ? (item as { content: unknown[] }).content
      : []
    for (const part of content) {
      if (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string") {
        return (part as { text: string }).text
      }
    }
  }
  return null
}

export async function suggestColumnMapping(
  userId: string,
  headers: string[],
  samples: Array<Record<string, string>>
): Promise<SuggestedColumnMapping | null> {
  const configuration = await getAiConfiguration(userId)
  if (!configuration.apiKey) return null

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${configuration.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: configuration.model,
      input: [
        {
          role: "system",
          content: "Map columns from a contact import in any language. Only map a phone/WhatsApp destination column, a full/person name column, and an explicit first/given name column. Use the exact header strings supplied. A phone column is required only when strongly indicated by header or sample values. Return null for uncertain or absent optional fields.",
        },
        {
          role: "user",
          content: JSON.stringify({ headers, samples }),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "contact_column_mapping",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              phone: { type: ["string", "null"] },
              name: { type: ["string", "null"] },
              first_name: { type: ["string", "null"] },
            },
            required: ["phone", "name", "first_name"],
          },
        },
      },
    }),
    signal: AbortSignal.timeout(30000),
  })

  if (!response.ok) return null
  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  const text = getResponseText(data)
  if (!text) return null

  const suggested = JSON.parse(text) as SuggestedColumnMapping
  const valid = (header: string | null) => header === null || headers.includes(header)
  return valid(suggested.phone) && valid(suggested.name) && valid(suggested.first_name)
    ? suggested
    : null
}

export async function generateVariations(userId: string, blocks: Array<{ text: string }>): Promise<VariationBlock[]> {
  const configuration = await getAiConfiguration(userId)
  if (!configuration.apiKey) {
    throw new Error("Configure your OpenAI API key in Settings before generating variations.")
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${configuration.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: configuration.model,
      input: [
        {
          role: "system",
          content: "Create three natural variations for each WhatsApp message block, preserving the original language and tone of each block. Preserve every placeholder exactly as received, including dynamic tokens like {{name}}, {{first_name}}, {{phone}}, {{any_field}}, and legacy one-key tokens. Do not add or remove placeholders. Do not add misleading promises, pressure, new links, or extra formatting. Return only the requested JSON.",
        },
        {
          role: "user",
          content: JSON.stringify(blocks.map((block, index) => ({ block_index: index, text: block.text }))),
        },
      ],
      text: {
        format: {
          type: "json_schema",
          name: "whatsapp_message_variations",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            properties: {
              blocks: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  properties: {
                    block_index: { type: "integer" },
                    variations: {
                      type: "array",
                      minItems: 3,
                      maxItems: 3,
                      items: { type: "string" },
                    },
                  },
                  required: ["block_index", "variations"],
                },
              },
            },
            required: ["blocks"],
          },
        },
      },
    }),
    signal: AbortSignal.timeout(45000),
  })

  const data = await response.json().catch(() => ({})) as Record<string, unknown>
  if (!response.ok) {
    const error = data.error as { message?: string } | undefined
    throw new Error(error?.message || "OpenAI request failed.")
  }

  const text = getResponseText(data)
  if (!text) throw new Error("OpenAI did not return variations.")
  const parsed = JSON.parse(text) as { blocks?: VariationBlock[] }
  if (!Array.isArray(parsed.blocks) || parsed.blocks.length !== blocks.length) {
    throw new Error("Incomplete variations response.")
  }
  for (const [index, block] of blocks.entries()) {
    const expectedTokens = extractTemplateTokens(block.text)
    const generated = parsed.blocks.find(item => item.block_index === index)
    if (!generated || generated.variations.some(variation =>
      JSON.stringify(extractTemplateTokens(variation)) !== JSON.stringify(expectedTokens)
    )) {
      throw new Error("A variation changed the message variables. Generate again.")
    }
  }
  return parsed.blocks
}
