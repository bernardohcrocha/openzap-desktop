import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound, badRequest } from "@/lib/api-auth"
import { resolveTemplate } from "@/lib/template-variables"

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  // Verify ownership and get campaign details
  const { rows: campRows } = await pool.query(
    "SELECT id, list_id, connection_id, message_template, status FROM campaigns WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (campRows.length === 0) return notFound()
  const campaign = campRows[0]

  if (campaign.status === "active") {
    return badRequest("Campaign is already active")
  }

  if (!campaign.connection_id) {
    return badRequest("No connection assigned to campaign")
  }

  const { rows: connectionRows } = await pool.query(
    "SELECT status FROM whatsapp_connections WHERE id = $1 AND user_id = $2",
    [campaign.connection_id, user.id]
  )
  if (connectionRows[0]?.status !== "connected") {
    return badRequest("Connection is not online")
  }

  // Get contacts from the list
  const { rows: contacts } = await pool.query(
    "SELECT id, phone, full_name, first_name, metadata FROM contacts WHERE list_id = $1",
    [campaign.list_id]
  )

  if (contacts.length === 0) {
    return badRequest("No contacts in the selected list")
  }

  // Get message blocks and variations for assembly
  const { rows: blocks } = await pool.query(
    "SELECT id, position, original_text FROM message_blocks WHERE campaign_id = $1 ORDER BY position",
    [id]
  )

  if (blocks.length === 0) {
    return badRequest("Campaign has no message blocks")
  }

  const { rows: variations } = await pool.query(
    "SELECT id, block_id, content FROM block_variations WHERE block_id = ANY($1::uuid[])",
    [blocks.map(b => b.id)]
  )

  const variationMap = new Map<string, Array<{ id: string; content: string }>>()
  for (const v of variations) {
    if (!variationMap.has(v.block_id)) {
      variationMap.set(v.block_id, [])
    }
    variationMap.get(v.block_id)!.push({ id: v.id, content: v.content })
  }

  // Assemble messages for each contact
  const messages = contacts.map((contact) => {
    const assembledParts: string[] = []
    const selectedVariations: Array<{ block_id: string; variation_id: string | null }> = []
    for (const block of blocks) {
      const blockVariations = [
        { id: null, content: block.original_text },
        ...(variationMap.get(block.id) || []),
      ]
      const chosen = blockVariations[Math.floor(Math.random() * blockVariations.length)]
      const replaced = resolveTemplate(chosen.content, contact)
      assembledParts.push(replaced)
      selectedVariations.push({ block_id: block.id, variation_id: chosen.id })
    }

    return {
      campaign_id: id,
      contact_id: contact.id,
      phone: contact.phone,
      assembled_text: assembledParts.join("\n\n"),
      selected_variations: JSON.stringify(selectedVariations),
    }
  })

  // Insert messages
  if (messages.length > 0) {
    const values = messages.map((m, i) =>
      `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`
    ).join(", ")
    const params = messages.flatMap(m => [m.campaign_id, m.contact_id, m.phone, m.assembled_text, m.selected_variations])

    await pool.query(
      `INSERT INTO campaign_messages (campaign_id, contact_id, phone, assembled_text, selected_variations) VALUES ${values}`,
      params
    )
  }

  // Update campaign status and total
  await pool.query(
    "UPDATE campaigns SET status = 'active', scheduled_at_utc = NULL, total_contacts = $1 WHERE id = $2",
    [contacts.length, id]
  )

  return NextResponse.json({ success: true, queued: messages.length })
}
