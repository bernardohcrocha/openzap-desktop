import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, badRequest } from "@/lib/api-auth"
import { DEFAULT_AI_MODEL, encryptApiKey, getAiConfiguration } from "@/lib/ai"

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  try {
    const settings = await getAiConfiguration(user.id)
    return NextResponse.json({
      configured: settings.configured,
      stored: settings.stored,
      model: settings.model,
      source: settings.stored ? "saved" : settings.configured ? "environment" : null,
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to read settings" }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const body = await req.json()
  const apiKey = typeof body.apiKey === "string" ? body.apiKey.trim() : ""
  const model = typeof body.model === "string" && body.model.trim() ? body.model.trim() : DEFAULT_AI_MODEL

  if (apiKey && !apiKey.startsWith("sk-")) {
    return badRequest("The OpenAI key must start with sk-.")
  }

  try {
    const encrypted = apiKey ? encryptApiKey(apiKey) : null
    await pool.query(
      `INSERT INTO ai_settings (user_id, api_key_encrypted, model)
       VALUES ($1, $2, $3)
       ON CONFLICT (user_id) DO UPDATE SET
         api_key_encrypted = COALESCE(EXCLUDED.api_key_encrypted, ai_settings.api_key_encrypted),
         model = EXCLUDED.model,
         updated_at = NOW()`,
      [user.id, encrypted, model]
    )
    const settings = await getAiConfiguration(user.id)
    return NextResponse.json({ configured: settings.configured, stored: settings.stored, model: settings.model })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to save settings" }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  await pool.query(
    "UPDATE ai_settings SET api_key_encrypted = NULL, updated_at = NOW() WHERE user_id = $1",
    [user.id]
  )
  const configured = Boolean(process.env.OPENAI_API_KEY)
  return NextResponse.json({ configured, stored: false, source: configured ? "environment" : null })
}
