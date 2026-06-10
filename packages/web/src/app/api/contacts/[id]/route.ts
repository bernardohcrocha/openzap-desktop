import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound } from "@/lib/api-auth"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rows } = await pool.query(
    `SELECT c.* FROM contacts c
     JOIN contact_lists cl ON cl.id = c.list_id
     WHERE c.id = $1 AND cl.user_id = $2`,
    [id, user.id]
  )

  if (rows.length === 0) return notFound()

  return NextResponse.json(rows[0])
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params
  const body = await req.json()

  const allowed = ["full_name", "first_name", "phone", "metadata"]
  const updates: string[] = []
  const values: unknown[] = []
  let idx = 1

  for (const key of allowed) {
    if (body[key] !== undefined) {
      updates.push(`"${key}" = $${idx}`)
      values.push(key === "metadata" ? JSON.stringify(body[key]) : body[key])
      idx++
    }
  }

  if (updates.length === 0) {
    return NextResponse.json({ error: "No fields to update" }, { status: 400 })
  }

  values.push(id, user.id)

  const { rows } = await pool.query(
    `UPDATE contacts SET ${updates.join(", ")}, updated_at = NOW()
     FROM contact_lists cl
     WHERE contacts.id = $${idx} AND contacts.list_id = cl.id AND cl.user_id = $${idx + 1}
     RETURNING contacts.*`,
    values
  )

  if (rows.length === 0) return notFound()

  return NextResponse.json(rows[0])
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rowCount } = await pool.query(
    `DELETE FROM contacts c
     USING contact_lists cl
     WHERE c.id = $1 AND c.list_id = cl.id AND cl.user_id = $2`,
    [id, user.id]
  )

  if (rowCount === 0) return notFound()

  return NextResponse.json({ success: true })
}
