import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound } from "@/lib/api-auth"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rows: campRows } = await pool.query(
    "SELECT id, status FROM campaigns WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )
  if (campRows.length === 0) return notFound()

  // Only retry non-permanent failures (exclude "not on WhatsApp" type errors)
  const PERMANENT_ERRORS = ["Número não está cadastrado no WhatsApp", "Number not registered"]
  const placeholders = PERMANENT_ERRORS.map((_, i) => `$${i + 2}`).join(", ")
  const { rowCount } = await pool.query(
    `UPDATE campaign_messages SET status = 'pending', error = NULL, retry_count = 0
     WHERE campaign_id = $1 AND status = 'failed'
     AND (error IS NULL OR error NOT IN (${placeholders}))`,
    [id, ...PERMANENT_ERRORS]
  )

  if (campRows[0].status !== "active") {
    await pool.query(
      "UPDATE campaigns SET status = 'active' WHERE id = $1",
      [id]
    )
  }

  return NextResponse.json({ retried: rowCount ?? 0 })
}
