import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, badRequest } from "@/lib/api-auth"

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { searchParams } = new URL(req.url)
  const listId = searchParams.get("listId")

  if (!listId) return badRequest("listId required")

  // Verify list ownership
  const { rows: listRows } = await pool.query(
    "SELECT id FROM contact_lists WHERE id = $1 AND user_id = $2",
    [listId, user.id]
  )

  if (listRows.length === 0) {
    return NextResponse.json({ error: "List not found" }, { status: 403 })
  }

  const { rows } = await pool.query(
    "SELECT * FROM contacts WHERE list_id = $1 ORDER BY created_at DESC",
    [listId]
  )

  return NextResponse.json(rows)
}

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { list_id, contacts } = await req.json()

  if (!list_id || !contacts?.length) {
    return badRequest("list_id and contacts required")
  }

  // Verify list ownership
  const { rows: listRows } = await pool.query(
    "SELECT id FROM contact_lists WHERE id = $1 AND user_id = $2",
    [list_id, user.id]
  )

  if (listRows.length === 0) {
    return NextResponse.json({ error: "List not found" }, { status: 403 })
  }

  const values = contacts.map((c: any, i: number) =>
    `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`
  ).join(", ")

  const params = contacts.flatMap((c: any) => [
    list_id,
    c.full_name || "",
    c.first_name || null,
    c.phone || "",
    c.metadata ? JSON.stringify(c.metadata) : null,
  ])

  const { rows } = await pool.query(
    `INSERT INTO contacts (list_id, full_name, first_name, phone, metadata) VALUES ${values} RETURNING *`,
    params
  )

  return NextResponse.json(rows)
}
