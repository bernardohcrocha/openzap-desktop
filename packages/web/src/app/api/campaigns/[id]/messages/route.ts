import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound, badRequest } from "@/lib/api-auth"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params
  const url = new URL(req.url)
  const page = Math.max(parseInt(url.searchParams.get("page") || "1", 10), 1)
  const perPage = Math.min(Math.max(parseInt(url.searchParams.get("perPage") || "50", 10), 1), 100)
  const search = url.searchParams.get("search")?.trim() || ""
  const status = url.searchParams.get("status") || "all"

  // Verify ownership
  const { rows: campRows } = await pool.query(
    "SELECT id FROM campaigns WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (campRows.length === 0) return notFound()

  const filters = ["cm.campaign_id = $1"]
  const values: unknown[] = [id]
  if (status !== "all") {
    values.push(status)
    filters.push(`cm.status = $${values.length}`)
  }
  if (search) {
    values.push(`%${search}%`)
    filters.push(`(c.full_name ILIKE $${values.length} OR cm.phone ILIKE $${values.length})`)
  }

  const { rows: totalRows } = await pool.query(
    `SELECT COUNT(*) FROM campaign_messages cm
     JOIN contacts c ON c.id = cm.contact_id
     WHERE ${filters.join(" AND ")}`,
    values
  )
  values.push(perPage, (page - 1) * perPage)
  const { rows } = await pool.query(
    `SELECT cm.*, c.full_name AS contact_name
     FROM campaign_messages cm
     JOIN contacts c ON c.id = cm.contact_id
     WHERE ${filters.join(" AND ")}
     ORDER BY cm.created_at
     LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values
  )

  return NextResponse.json({ messages: rows, total: parseInt(totalRows[0].count, 10) })
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params
  const { messageId } = await req.json()

  if (!messageId) return badRequest("messageId is required")

  const { rows: campRows } = await pool.query(
    "SELECT id, status FROM campaigns WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (campRows.length === 0) return notFound()
  if (campRows[0].status === "cancelled") {
    return NextResponse.json({ error: "Cancelled campaigns cannot be retried" }, { status: 409 })
  }

  const { rows } = await pool.query(
    `UPDATE campaign_messages
        SET status = 'pending',
            error = NULL,
            sent_at = NULL,
            ack_status = 0,
            retry_count = retry_count + 1,
            updated_at = NOW()
      WHERE id = $1
        AND campaign_id = $2
        AND status = 'failed'
      RETURNING id`,
    [messageId, id]
  )

  if (rows.length === 0) {
    return NextResponse.json({ error: "Failed message not found" }, { status: 404 })
  }

  if (campRows[0].status === "completed") {
    await pool.query("UPDATE campaigns SET status = 'active', updated_at = NOW() WHERE id = $1", [id])
  }

  return NextResponse.json({ success: true })
}
