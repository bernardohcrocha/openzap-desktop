import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, badRequest, notFound } from "@/lib/api-auth"

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { rows } = await pool.query(
    `SELECT cl.*,
            json_build_array(json_build_object('count', COUNT(c.id)::int)) AS contacts
     FROM contact_lists cl
     LEFT JOIN contacts c ON c.list_id = cl.id
     WHERE cl.user_id = $1
     GROUP BY cl.id
     ORDER BY cl.created_at DESC`,
    [user.id]
  )

  return NextResponse.json(rows)
}

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { name, description } = await req.json()

  if (!name) return badRequest("name is required")

  const { rows } = await pool.query(
    "INSERT INTO contact_lists (user_id, name, description) VALUES ($1, $2, $3) RETURNING *",
    [user.id, name, description || null]
  )

  return NextResponse.json({ ...rows[0], contacts: [{ count: 0 }] })
}
