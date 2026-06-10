import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized, notFound } from "@/lib/api-auth"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser(req)
  if (!user) return unauthorized()
  const { id } = await params

  const { rows: listRows } = await pool.query(
    "SELECT id FROM contact_lists WHERE id = $1 AND user_id = $2",
    [id, user.id]
  )
  if (listRows.length === 0) return notFound()

  const { rows } = await pool.query(
    `SELECT DISTINCT metadata_key.key AS key
     FROM contacts c
     CROSS JOIN LATERAL jsonb_object_keys(COALESCE(c.metadata, '{}'::jsonb)) AS metadata_key(key)
     WHERE c.list_id = $1
     ORDER BY metadata_key.key`,
    [id]
  )

  return NextResponse.json({
    variables: ["name", "first_name", "phone", ...rows.map(row => row.key)],
  })
}
