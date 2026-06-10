import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound, badRequest } from "@/lib/api-auth"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rows } = await pool.query(
    `SELECT cl.*,
            json_build_array(json_build_object('count', COUNT(c.id)::int)) AS contacts
     FROM contact_lists cl
     LEFT JOIN contacts c ON c.list_id = cl.id
     WHERE cl.id = $1 AND cl.user_id = $2
     GROUP BY cl.id`,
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

  const allowed = ["name", "description"]
  const updates: string[] = []
  const values: unknown[] = []
  let idx = 1

  for (const key of allowed) {
    if (body[key] !== undefined) {
      updates.push(`"${key}" = $${idx}`)
      values.push(body[key])
      idx++
    }
  }

  if (updates.length === 0) return badRequest("No fields to update")

  values.push(id, user.id)

  const { rows } = await pool.query(
    `UPDATE contact_lists SET ${updates.join(", ")}, updated_at = NOW()
     WHERE id = $${idx} AND user_id = $${idx + 1}
     RETURNING *`,
    values
  )

  if (rows.length === 0) return notFound()

  const { rows: responseRows } = await pool.query(
    `SELECT cl.*,
            json_build_array(json_build_object('count', COUNT(c.id)::int)) AS contacts
     FROM contact_lists cl
     LEFT JOIN contacts c ON c.list_id = cl.id
     WHERE cl.id = $1 AND cl.user_id = $2
     GROUP BY cl.id`,
    [id, user.id]
  )

  return NextResponse.json(responseRows[0])
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rowCount } = await pool.query(
    "DELETE FROM contact_lists WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )

  if (rowCount === 0) return notFound()

  return NextResponse.json({ success: true })
}
