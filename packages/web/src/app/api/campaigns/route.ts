import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, badRequest } from "@/lib/api-auth"
import { isValidLocalTime, isValidTimeZone, localDateTimeToUtc } from "@/lib/scheduling"

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { rows } = await pool.query(
    `SELECT c.*, cl.name AS contact_list_name,
            wc.session_name, wc.phone_number, wc.status AS connection_status,
            COUNT(cm.id) FILTER (WHERE cm.status = 'failed')::int AS failed_count
     FROM campaigns c
     JOIN contact_lists cl ON cl.id = c.list_id
     LEFT JOIN whatsapp_connections wc ON wc.id = c.connection_id
     LEFT JOIN campaign_messages cm ON cm.campaign_id = c.id
     WHERE c.user_id = $1
     GROUP BY c.id, cl.name, wc.session_name, wc.phone_number, wc.status
     ORDER BY c.created_at DESC`,
    [user.id]
  )

  return NextResponse.json(rows.map(campaign => ({
    ...campaign,
    contact_lists: { name: campaign.contact_list_name },
    whatsapp_connections: campaign.connection_id
      ? {
          session_name: campaign.session_name,
          phone_number: campaign.phone_number,
          status: campaign.connection_status,
        }
      : null,
  })))
}

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const body = await req.json()
  const {
    name,
    connection_id,
    list_id,
    message_template,
    min_interval_sec,
    max_interval_sec,
    blocks,
    variations,
    scheduled_at_local,
    timezone,
    send_window_start_local,
    send_window_end_local,
  } = body

  if (!name || !list_id || !Array.isArray(blocks) || blocks.length === 0) {
    return badRequest("name, list_id and blocks required")
  }

  if (!connection_id) {
    return badRequest("connection_id is required")
  }

  if (variations !== null && variations !== undefined && !Array.isArray(variations)) {
    return badRequest("variations must be an array when provided")
  }

  const minInterval = Number(min_interval_sec ?? 300)
  const maxInterval = Number(max_interval_sec ?? 600)
  if (!Number.isInteger(minInterval) || !Number.isInteger(maxInterval) || minInterval < 1 || maxInterval <= minInterval) {
    return badRequest("A valid send interval is required")
  }

  const campaignTimeZone = typeof timezone === "string" && timezone.trim() ? timezone.trim() : "UTC"
  if (!isValidTimeZone(campaignTimeZone)) {
    return badRequest("A valid timezone is required")
  }

  const scheduledAtUtc = typeof scheduled_at_local === "string" && scheduled_at_local.trim()
    ? localDateTimeToUtc(scheduled_at_local.trim(), campaignTimeZone)
    : null
  if (scheduled_at_local && !scheduledAtUtc) {
    return badRequest("A valid schedule date and time is required")
  }
  if (scheduledAtUtc && scheduledAtUtc.getTime() <= Date.now()) {
    return badRequest("Schedule time must be in the future")
  }

  const windowStart = send_window_start_local || null
  const windowEnd = send_window_end_local || null
  if ((windowStart && !isValidLocalTime(windowStart)) || (windowEnd && !isValidLocalTime(windowEnd))) {
    return badRequest("Send window times must use HH:mm format")
  }
  if ((windowStart && !windowEnd) || (!windowStart && windowEnd)) {
    return badRequest("Send window needs both start and end times")
  }

  const client = await pool.connect()
  try {
    await client.query("BEGIN")

    const { rows: connRows } = await client.query(
      "SELECT id, status FROM whatsapp_connections WHERE id = $1 AND user_id = $2",
      [connection_id, user.id]
    )

    if (connRows.length === 0) {
      await client.query("ROLLBACK")
      return NextResponse.json({ error: "Connection not found or unauthorized" }, { status: 403 })
    }

    if (connRows[0].status !== "connected") {
      await client.query("ROLLBACK")
      return badRequest("Connection is not online")
    }

    const { rows: countRows } = await client.query(
      `SELECT COUNT(c.id)
       FROM contact_lists cl
       LEFT JOIN contacts c ON c.list_id = cl.id
       WHERE cl.id = $1 AND cl.user_id = $2
       GROUP BY cl.id`,
      [list_id, user.id]
    )
    if (countRows.length === 0) {
      await client.query("ROLLBACK")
      return NextResponse.json({ error: "Contact list not found or unauthorized" }, { status: 403 })
    }
    const contactCount = parseInt(countRows[0].count, 10)

    const { rows } = await client.query(
      `INSERT INTO campaigns (
         user_id, name, connection_id, list_id, message_template,
         min_interval_sec, max_interval_sec, total_contacts, status,
         scheduled_at_utc, timezone, send_window_start_local, send_window_end_local
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [
        user.id,
        name,
        connection_id,
        list_id,
        message_template ? JSON.stringify(message_template) : null,
        minInterval,
        maxInterval,
        contactCount,
        scheduledAtUtc ? "scheduled" : "draft",
        scheduledAtUtc?.toISOString() ?? null,
        campaignTimeZone,
        windowStart,
        windowEnd,
      ]
    )
    const campaign = rows[0]

    for (let i = 0; i < blocks.length; i++) {
      const text = typeof blocks[i]?.text === "string" ? blocks[i].text.trim() : ""
      if (!text) {
        await client.query("ROLLBACK")
        return badRequest("Every message block needs content.")
      }

      const { rows: blockRows } = await client.query(
        `INSERT INTO message_blocks (campaign_id, position, original_text)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [campaign.id, i, text]
      )
      const generated = Array.isArray(variations)
        ? variations.find((block: { block_index?: number }) => block.block_index === i)?.variations
        : undefined
      if (generated !== undefined && !Array.isArray(generated)) {
        await client.query("ROLLBACK")
        return badRequest("Block variations must be arrays when provided.")
      }
      const distinctVariations = [...new Set(
        (generated || [])
          .filter((item: unknown) => typeof item === "string" && item.trim())
          .map((item: string) => item.trim())
      )]
      for (const content of distinctVariations) {
        await client.query(
          "INSERT INTO block_variations (block_id, content) VALUES ($1, $2)",
          [blockRows[0].id, content]
        )
      }
    }

    await client.query("COMMIT")
    return NextResponse.json(campaign)
  } catch (error) {
    await client.query("ROLLBACK")
    return NextResponse.json({ error: error instanceof Error ? error.message : "Failed to create campaign" }, { status: 500 })
  } finally {
    client.release()
  }
}
