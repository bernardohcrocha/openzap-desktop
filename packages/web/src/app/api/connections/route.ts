import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, badRequest, notFound } from "@/lib/api-auth"

const OPENZAP_API_URL = process.env.OPENZAP_API_URL || "http://api:2785/api"
const OPENZAP_KEY = process.env.OPENZAP_API_KEY || ""

function toEngineSessionName(name: string): string {
  const slug = name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
  return slug.length >= 3 ? slug : `session-${slug || "conn"}`
}

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { rows } = await pool.query(
    "SELECT * FROM whatsapp_connections WHERE user_id = $1 ORDER BY created_at DESC",
    [user.id]
  )

  try {
    const headers: Record<string, string> = {}
    if (OPENZAP_KEY) headers["X-API-Key"] = OPENZAP_KEY
    const response = await fetch(`${OPENZAP_API_URL}/sessions`, {
      headers,
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    })
    if (response.ok) {
      const data = await response.json()
      const sessions: Array<{ name?: string; status?: string; phone?: string | null }> =
        Array.isArray(data) ? data : data?.sessions || []
      const byName = new Map(sessions.map(session => [session.name, session]))

      for (const connection of rows) {
        const session = byName.get(connection.session_name) ?? byName.get(toEngineSessionName(connection.session_name))
        // Transitional states (initializing/authenticating) mean the session is reconnecting — don't flip to disconnected yet
        const transitional = session?.status === "initializing" || session?.status === "authenticating"
        if (transitional) continue
        const status = session?.status === "ready" ? "connected" : "disconnected"
        const phoneNumber = session?.phone || connection.phone_number
        if (connection.status !== status || connection.phone_number !== phoneNumber) {
          const updated = await pool.query(
            `UPDATE whatsapp_connections
             SET status = $1, phone_number = $2, updated_at = NOW()
             WHERE id = $3 AND user_id = $4
             RETURNING *`,
            [status, phoneNumber, connection.id, user.id]
          )
          Object.assign(connection, updated.rows[0])
        }
      }
    }
  } catch {
    // Preserve the last known status while the engine API is temporarily unavailable.
  }

  return NextResponse.json(rows)
}

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { session_name } = await req.json()

  if (!session_name) return badRequest("session_name is required")

  const { rows } = await pool.query(
    "INSERT INTO whatsapp_connections (user_id, session_name) VALUES ($1, $2) RETURNING *",
    [user.id, session_name]
  )

  return NextResponse.json(rows[0])
}

export async function PATCH(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const body = await req.json()
  const { id, session_name, phone_number, status } = body

  if (!id) return badRequest("id is required")

  const updates: string[] = []
  const values: unknown[] = []
  let idx = 1

  if (session_name !== undefined) {
    updates.push(`session_name = $${idx}`)
    values.push(session_name)
    idx++
  }
  if (phone_number !== undefined) {
    updates.push(`phone_number = $${idx}`)
    values.push(phone_number)
    idx++
  }
  if (status !== undefined) {
    updates.push(`status = $${idx}`)
    values.push(status)
    idx++
  }

  if (updates.length === 0) return badRequest("No fields to update")

  values.push(id, user.id)

  const { rows } = await pool.query(
    `UPDATE whatsapp_connections SET ${updates.join(", ")}, updated_at = NOW()
     WHERE id = $${idx} AND user_id = $${idx + 1}
     RETURNING *`,
    values
  )

  if (rows.length === 0) return notFound()

  return NextResponse.json(rows[0])
}

export async function DELETE(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { id } = await req.json()

  if (!id) return badRequest("id is required")

  // Unlink campaigns that reference this connection
  await pool.query(
    "UPDATE campaigns SET connection_id = NULL WHERE connection_id = $1 AND user_id = $2",
    [id, user.id]
  )

  const { rowCount } = await pool.query(
    "DELETE FROM whatsapp_connections WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (rowCount === 0) return notFound()

  return NextResponse.json({ success: true })
}
