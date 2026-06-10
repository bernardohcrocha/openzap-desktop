import { NextResponse } from "next/server"
import { getUser, unauthorized, badRequest } from "@/lib/api-auth"
import { suggestColumnMapping, type SuggestedColumnMapping } from "@/lib/ai"
import { variableKeyFromHeader } from "@/lib/template-variables"
import * as XLSX from "xlsx"

type ImportMapping = SuggestedColumnMapping & {
  extras: Array<{ header: string; key: string }>
}

// ── Parsers ──────────────────────────────────────────────────────────────────

function parseCsv(text: string, delimiter: string) {
  const rows: string[][] = []
  let row: string[] = []
  let field = ""
  let quoted = false

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (character === "\"") {
      if (quoted && text[index + 1] === "\"") { field += "\""; index++ }
      else quoted = !quoted
    } else if (character === delimiter && !quoted) {
      row.push(field.trim()); field = ""
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index++
      row.push(field.trim())
      if (row.some(v => v)) rows.push(row)
      row = []; field = ""
    } else {
      field += character
    }
  }
  row.push(field.trim())
  if (row.some(v => v)) rows.push(row)
  return rows
}

function normalizedHeader(value: string) {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase()
}

const NAME_PARTICLES = new Set(["de", "da", "do", "dos", "das", "e", "von", "van", "del", "di", "du"])

function toTitleCase(name: string): string {
  if (!name) return name
  return name.trim().replace(/\s+/g, " ").split(" ")
    .map((word, i) => {
      const lower = word.toLowerCase()
      if (i > 0 && NAME_PARTICLES.has(lower)) return lower
      return lower.charAt(0).toUpperCase() + lower.slice(1)
    }).join(" ")
}

function findHeaderRowIndex(rows: string[][]): number {
  for (let i = 0; i < Math.min(rows.length, 10); i++) {
    const nonEmpty = rows[i].filter(cell => cell.trim())
    if (nonEmpty.length < 2) continue
    if (nonEmpty.some(cell => /[a-zA-ZÀ-ú]/.test(cell))) return i
  }
  return 0
}

function rowsToHeadersAndData(rows: string[][]): { headers: string[]; data: Array<Record<string, string>> } {
  const headerIndex = findHeaderRowIndex(rows)
  const sourceHeaders = rows[headerIndex] || []
  const sourceData = rows.slice(headerIndex + 1)
  const includedColumns = sourceHeaders
    .map((header, index) => ({ header: header.replace(/^﻿/, "").trim(), index }))
    .filter(({ header, index }) =>
      Boolean(header) && !/^\d+$/.test(header) && sourceData.some(row => Boolean(String(row[index] || "").trim()))
    )
  const headers = includedColumns.map(c => c.header)
  const data = sourceData.map(row =>
    Object.fromEntries(includedColumns.map(({ header, index }) => [header, row[index] || ""]))
  )
  return { headers, data }
}

function readCsv(text: string) {
  const firstLine = text.split(/\r?\n/, 1)[0] || ""
  const delimiter = (firstLine.match(/;/g)?.length || 0) > (firstLine.match(/,/g)?.length || 0) ? ";" : ","
  return rowsToHeadersAndData(parseCsv(text, delimiter))
}

function readTxt(text: string): { headers: string[]; data: Array<Record<string, string>> } {
  const phones = text.split(/\r?\n/)
    .map(line => line.trim().replace(/\D/g, ""))
    .filter(phone => phone.length >= 8)
  return {
    headers: ["phone"],
    data: phones.map(phone => ({ phone })),
  }
}

function readXlsx(buffer: ArrayBuffer): { headers: string[]; data: Array<Record<string, string>> } {
  const wb = XLSX.read(buffer, { type: "array" })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const raw: unknown[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" })
  const rows = raw.map(row => (row as unknown[]).map(cell => String(cell ?? "").trim()))
  return rowsToHeadersAndData(rows)
}

// ── Mapping helpers ────────────────────────────────────────────────────────────

function suggestedLocally(headers: string[], data: Array<Record<string, string>>): SuggestedColumnMapping {
  const normalized = new Map(headers.map(header => [normalizedHeader(header), header]))
  const find = (aliases: string[]) => aliases.map(alias => normalized.get(alias)).find(Boolean) || null
  const phoneByValue = headers.find(header => {
    const values = data.slice(0, 5).map(row => row[header]).filter(Boolean)
    return values.length > 0 && values.every(value => value.replace(/\D/g, "").length >= 8)
  }) || null

  return {
    phone: find(["phone", "telefone", "celular", "whatsapp", "mobile", "telefono", "telephone", "téléphone"]) || phoneByValue,
    name: find(["name", "nome", "full_name", "full name", "nome completo", "contact name", "customer name", "cliente"]),
    first_name: find(["first_name", "first name", "firstname", "primeiro nome", "given name", "prenom", "prénom"]),
  }
}

function buildMapping(headers: string[], base: SuggestedColumnMapping): ImportMapping {
  const assigned = new Set([base.phone, base.name, base.first_name].filter(Boolean))
  const used = new Set(["phone", "name", "first_name", "full_name"])
  const extras = headers
    .filter(header => !assigned.has(header))
    .map((header, index) => {
      let key = variableKeyFromHeader(header, index)
      let suffix = 2
      while (used.has(key)) key = `${variableKeyFromHeader(header, index)}_${suffix++}`
      used.add(key)
      return { header, key }
    })
  return { ...base, extras }
}

function validMapping(headers: string[], value: unknown): value is ImportMapping {
  if (!value || typeof value !== "object") return false
  const mapping = value as ImportMapping
  const validHeader = (header: string | null) => header === null || headers.includes(header)
  const keys = Array.isArray(mapping.extras) ? mapping.extras.map(e => e.key) : []
  const reserved = new Set(["phone", "name", "first_name", "full_name"])
  return typeof mapping.phone === "string"
    && headers.includes(mapping.phone)
    && validHeader(mapping.name)
    && validHeader(mapping.first_name)
    && Array.isArray(mapping.extras)
    && mapping.extras.every(e => headers.includes(e.header) && /^[a-z][a-z0-9_]*$/.test(e.key))
    && new Set(keys).size === keys.length
    && keys.every(key => !reserved.has(key))
}

// ── Route ─────────────────────────────────────────────────────────────────────

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const formData = await req.formData()
  const file = formData.get("file")
  if (!(file instanceof File)) return badRequest("File required")

  const name = file.name.toLowerCase()
  let headers: string[]
  let data: Array<Record<string, string>>

  if (name.endsWith(".xlsx") || name.endsWith(".xls")) {
    const buffer = await file.arrayBuffer()
    ;({ headers, data } = readXlsx(buffer))
  } else if (name.endsWith(".txt")) {
    const text = await file.text()
    ;({ headers, data } = readTxt(text))
  } else {
    // CSV (default)
    const text = await file.text()
    ;({ headers, data } = readCsv(text))
  }

  if (headers.length === 0 || data.length === 0) {
    return badRequest("File must contain contacts")
  }

  const mappingValue = formData.get("mapping")
  if (!mappingValue) {
    const local = suggestedLocally(headers, data)
    const ai = await suggestColumnMapping(user.id, headers, data.slice(0, 3)).catch(() => null)
    const mapping = buildMapping(headers, {
      phone: ai?.phone || local.phone,
      name: ai?.name || local.name,
      first_name: ai?.first_name || local.first_name,
    })
    return NextResponse.json({ headers, samples: data.slice(0, 3), mapping, rowCount: data.length, aiAssisted: Boolean(ai) })
  }

  let mapping: unknown
  try { mapping = JSON.parse(String(mappingValue)) } catch { return badRequest("Invalid column mapping") }
  if (!validMapping(headers, mapping)) return badRequest("A phone column and valid mapping are required")

  const phoneHeader = mapping.phone
  if (!phoneHeader) return badRequest("A phone column is required")

  const contacts = data.map(row => {
    const fullName = toTitleCase(mapping.name ? String(row[mapping.name] || "").trim() : "")
    const explicitFirstName = toTitleCase(mapping.first_name ? String(row[mapping.first_name] || "").trim() : "")
    let phone = String(row[phoneHeader] || "").replace(/\D/g, "")
    if (phone.length > 10) phone = `+${phone}`
    return {
      full_name: fullName,
      first_name: explicitFirstName || fullName.split(/\s+/)[0] || "",
      phone,
      metadata: Object.fromEntries(mapping.extras.map(e => [e.key, row[e.header] || ""])),
    }
  }).filter(c => c.phone)

  return NextResponse.json({ contacts, variables: mapping.extras.map(e => e.key) })
}
