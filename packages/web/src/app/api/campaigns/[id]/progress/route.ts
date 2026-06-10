import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound } from "@/lib/api-auth"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  // Verify ownership
  const { rows: campRows } = await pool.query(
    `SELECT id, total_contacts, sent_count, status, min_interval_sec, max_interval_sec,
            scheduled_at_utc, timezone, send_window_start_local, send_window_end_local
     FROM campaigns WHERE id = $1 AND user_id = $2`,
    [id, user.id]
  )

  if (campRows.length === 0) return notFound()

  const campaign = campRows[0]

  // Count statuses
  const { rows: statusRows } = await pool.query(
    `SELECT status, COUNT(*) as count
     FROM campaign_messages
     WHERE campaign_id = $1
     GROUP BY status`,
    [id]
  )

  const statusMap: Record<string, number> = {}
  for (const row of statusRows) {
    statusMap[row.status] = parseInt(row.count, 10)
  }

  const { rows: recentRows } = await pool.query(
    `SELECT phone, error, sent_at
     FROM campaign_messages
     WHERE campaign_id = $1 AND (sent_at IS NOT NULL OR error IS NOT NULL)
     ORDER BY COALESCE(sent_at, created_at) DESC
     LIMIT 1`,
    [id]
  )
  const recent = recentRows[0] || null

  return NextResponse.json({
    total: campaign.total_contacts,
    sent: campaign.sent_count,
    pending: statusMap["pending"] || 0,
    sending: statusMap["sending"] || 0,
    failed: statusMap["failed"] || 0,
    status: campaign.status,
    last_error: recent?.error || null,
    last_error_phone: recent?.error ? recent.phone : null,
    last_sent_at: recent?.sent_at || null,
    last_phone: recent?.sent_at ? recent.phone : null,
    next_send_at: null,
    countdown_sec: 0,
    min_interval_sec: campaign.min_interval_sec,
    max_interval_sec: campaign.max_interval_sec,
    scheduled_at_utc: campaign.scheduled_at_utc,
    timezone: campaign.timezone,
    send_window_start_local: campaign.send_window_start_local,
    send_window_end_local: campaign.send_window_end_local,
  })
}
