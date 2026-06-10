import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized } from "@/lib/api-auth"

export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { rows: campaignRows } = await pool.query(
    "SELECT COUNT(*) FROM campaigns WHERE user_id = $1",
    [user.id]
  )
  const { rows: listRows } = await pool.query(
    "SELECT COUNT(*) FROM contact_lists WHERE user_id = $1",
    [user.id]
  )
  const { rows: connRows } = await pool.query(
    "SELECT COUNT(*) FROM whatsapp_connections WHERE user_id = $1 AND status = 'connected'",
    [user.id]
  )
  const { rows: aiRows } = await pool.query(
    "SELECT COUNT(*) FROM ai_settings WHERE user_id = $1 AND api_key_encrypted IS NOT NULL",
    [user.id]
  )

  const step1 = parseInt(connRows[0].count, 10) > 0
  const step2 = Boolean(process.env.OPENAI_API_KEY) || parseInt(aiRows[0].count, 10) > 0
  const step3 = parseInt(listRows[0].count, 10) > 0
  const step4 = parseInt(campaignRows[0].count, 10) > 0

  return NextResponse.json({
    step1,
    step2,
    step3,
    step4,
    complete: step1 && step2 && step3 && step4,
  })
}
