import { NextResponse } from "next/server"

const OPENZAP_API_URL = process.env.OPENZAP_API_URL || "http://api:2785/api"

export async function GET() {
  try {
    const res = await fetch(`${OPENZAP_API_URL}/health`, {
      signal: AbortSignal.timeout(5000),
    })
    return NextResponse.json({ ok: res.ok })
  } catch {
    return NextResponse.json({ ok: false })
  }
}
