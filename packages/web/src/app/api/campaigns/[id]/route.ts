import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound, badRequest } from "@/lib/api-auth"
import { isValidLocalTime, isValidTimeZone, localDateTimeToUtc } from "@/lib/scheduling"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rows } = await pool.query(
    `SELECT c.*, cl.name as contact_list_name, wc.session_name, wc.phone_number, wc.status as connection_status
     FROM campaigns c
     JOIN contact_lists cl ON cl.id = c.list_id
     LEFT JOIN whatsapp_connections wc ON wc.id = c.connection_id
     WHERE c.id = $1 AND c.user_id = $2`,
    [id, user.id]
  )

  if (rows.length === 0) return notFound()

  const campaign = rows[0]
  const { rows: blockRows } = await pool.query(
    `SELECT mb.id, mb.position, mb.original_text, bv.id as variation_id, bv.content as variation_content
     FROM message_blocks mb
     LEFT JOIN block_variations bv ON bv.block_id = mb.id
     WHERE mb.campaign_id = $1
     ORDER BY mb.position, bv.created_at`,
    [id]
  )
  const blocks = Array.from(
    blockRows.reduce((map, row) => {
      if (!map.has(row.id)) {
        map.set(row.id, {
          id: row.id,
          position: row.position,
          original_text: row.original_text,
          block_variations: [],
        })
      }
      if (row.variation_id) {
        map.get(row.id).block_variations.push({ id: row.variation_id, content: row.variation_content })
      }
      return map
    }, new Map<string, { id: string; position: number; original_text: string; block_variations: Array<{ id: string; content: string }> }>())
      .values()
  )

  return NextResponse.json({
    ...campaign,
    contact_lists: { name: campaign.contact_list_name },
    whatsapp_connections: campaign.connection_id
      ? { session_name: campaign.session_name, phone_number: campaign.phone_number, status: campaign.connection_status }
      : null,
    blocks,
  })
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const body = await req.json()
  const allowed = [
    "name",
    "connection_id",
    "list_id",
    "message_template",
    "min_interval_sec",
    "max_interval_sec",
    "status",
    "timezone",
    "send_window_start_local",
    "send_window_end_local",
  ]
  const updates: string[] = []
  const values: unknown[] = []
  let idx = 1

  const nextTimezone = typeof body.timezone === "string" && body.timezone.trim() ? body.timezone.trim() : undefined
  if (nextTimezone && !isValidTimeZone(nextTimezone)) {
    return badRequest("A valid timezone is required")
  }

  if (body.send_window_start_local !== undefined || body.send_window_end_local !== undefined) {
    const start = body.send_window_start_local || null
    const end = body.send_window_end_local || null
    if ((start && !isValidLocalTime(start)) || (end && !isValidLocalTime(end))) {
      return badRequest("Send window times must use HH:mm format")
    }
    if ((start && !end) || (!start && end)) {
      return badRequest("Send window needs both start and end times")
    }
  }

  if (body.scheduled_at_local !== undefined) {
    const timeZone = nextTimezone || body.current_timezone || "UTC"
    const scheduledAtUtc = body.scheduled_at_local
      ? localDateTimeToUtc(String(body.scheduled_at_local), timeZone)
      : null
    if (body.scheduled_at_local && !scheduledAtUtc) {
      return badRequest("A valid schedule date and time is required")
    }
    if (scheduledAtUtc && scheduledAtUtc.getTime() <= Date.now()) {
      return badRequest("Schedule time must be in the future")
    }
    updates.push(`scheduled_at_utc = $${idx}`)
    values.push(scheduledAtUtc?.toISOString() ?? null)
    idx++
  }

  for (const key of allowed) {
    if (body[key] !== undefined) {
      updates.push(`"${key}" = $${idx}`)
      values.push(key === "message_template" ? JSON.stringify(body[key]) : body[key])
      idx++
    }
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 })
  }

  values.push(id, user.id)

  try {
    const { rows } = await pool.query(
      `UPDATE campaigns SET ${updates.join(", ")}, updated_at = NOW()
       WHERE id = $${idx} AND user_id = $${idx + 1}
       RETURNING *`,
      values
    )

    if (rows.length === 0) return notFound()

    // Replace blocks for draft campaigns
    if (Array.isArray(body.blocks) && body.blocks.length > 0 && rows[0].status === "draft") {
      await pool.query("DELETE FROM message_blocks WHERE campaign_id = $1", [id])
      let position = 0
      for (const rawBlock of body.blocks) {
        const text = typeof rawBlock?.text === "string" ? rawBlock.text.trim() : ""
        if (!text) continue
        const blockResult = await pool.query(
          "INSERT INTO message_blocks (campaign_id, position, original_text) VALUES ($1, $2, $3) RETURNING id",
          [id, position, text]
        )
        const blockId = blockResult.rows[0]?.id
        if (blockId && Array.isArray(body.variations)) {
          const blockVars = body.variations.find((v: any) => v.block_index === position)
          if (blockVars?.variations) {
            for (const content of blockVars.variations) {
              await pool.query("INSERT INTO block_variations (block_id, content) VALUES ($1, $2)", [blockId, content])
            }
          }
        }
        position++
      }
    }

    return NextResponse.json(rows[0])
  } catch (err: any) {
    console.error("[PATCH /campaigns/:id]", err)
    return NextResponse.json({ error: err?.message ?? "Failed to update campaign" }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rowCount } = await pool.query(
    "DELETE FROM campaigns WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (rowCount === 0) return notFound()

  return NextResponse.json({ success: true })
}
