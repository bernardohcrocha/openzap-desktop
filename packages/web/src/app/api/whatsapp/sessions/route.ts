import { NextResponse } from "next/server"
import pool from "@/lib/db"
import { getUser, unauthorized } from "@/lib/api-auth"

const OPENZAP_API_URL = process.env.OPENZAP_API_URL || "http://api:2785/api"
const OPENZAP_KEY = process.env.OPENZAP_API_KEY || ""

// GET /api/whatsapp/sessions - list sessions or get session status + QR code
export async function GET(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  try {
    const { searchParams } = new URL(req.url)
    const sessionId = searchParams.get("sessionId")

    const headers: Record<string, string> = {}
    if (OPENZAP_KEY) headers["X-API-Key"] = OPENZAP_KEY

    if (!sessionId) {
      // List all sessions
      const res = await fetch(`${OPENZAP_API_URL}/sessions`, {
        headers,
        signal: AbortSignal.timeout(10000),
      })

      if (!res.ok) {
        return NextResponse.json({ error: "WhatsApp engine unavailable" }, { status: 502 })
      }

      const data = await res.json()
      const sessions: any[] = Array.isArray(data) ? data : data?.sessions || []
      return NextResponse.json({ sessions })
    }

    // Get session details + QR code (if available)
    const [sessionRes, qrRes] = await Promise.all([
      fetch(`${OPENZAP_API_URL}/sessions/${sessionId}`, {
        headers,
        signal: AbortSignal.timeout(10000),
      }).catch(() => null),
      fetch(`${OPENZAP_API_URL}/sessions/${sessionId}/qr`, {
        headers,
        signal: AbortSignal.timeout(10000),
      }).catch(() => null),
    ])

    if (!sessionRes || !sessionRes.ok) {
      return NextResponse.json({ error: "Session not found" }, { status: 404 })
    }

    const session = await sessionRes.json()

    // Merge QR code data if available
    let qrCode: string | null = null
    if (qrRes && qrRes.ok) {
      const qrData = await qrRes.json()
      qrCode = qrData.qrCode || null
    }

    // Transform to match frontend expectations
    return NextResponse.json({
      id: session.id,
      name: session.name,
      status: session.status === "ready" ? "connected" : session.status,
      rawStatus: session.status,
      phone: session.phone || null,
      pushName: session.pushName || null,
      qrCode,
      connectedAt: session.connectedAt,
      createdAt: session.createdAt,
    })
  } catch {
    return NextResponse.json({ error: "WhatsApp engine unavailable" }, { status: 502 })
  }
}

function toSessionSlug(name: string): string {
  const slug = name
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
  // Ensure minimum length of 3 required by the engine
  return slug.length >= 3 ? slug : `session-${slug || "conn"}`
}

// POST /api/whatsapp/sessions - create/start a session
export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  try {
    const body = await req.json()
    const { session_name, connection_id } = body

    if (!session_name) {
      return NextResponse.json({ error: "session_name is required" }, { status: 400 })
    }

    const engineName = toSessionSlug(session_name)

    const headers: Record<string, string> = { "Content-Type": "application/json" }
    if (OPENZAP_KEY) headers["X-API-Key"] = OPENZAP_KEY

    // First, create the session on the WhatsApp engine.
    const createRes = await fetch(`${OPENZAP_API_URL}/sessions`, {
      method: "POST",
      headers,
      body: JSON.stringify({ name: engineName }),
      signal: AbortSignal.timeout(10000),
    })

    if (createRes.ok) {
      const session = await createRes.json()
      return NextResponse.json({ sessionId: session.id, name: session.name })
    }

    // If creation failed due to duplicate name, try to reuse existing session
    const errData = await createRes.json().catch(() => ({ message: "Failed to create session" }))

    if (createRes.status === 409 || errData.message?.toLowerCase().includes("already exists")) {
      // Find existing session by name
      const listRes = await fetch(`${OPENZAP_API_URL}/sessions`, {
        headers,
        signal: AbortSignal.timeout(10000),
      })

      if (listRes.ok) {
        const sessions = await listRes.json()
        const existing = (Array.isArray(sessions) ? sessions : sessions?.sessions || [])
          .find((s: any) => s.name === engineName)

        if (existing) {
          return NextResponse.json({ sessionId: existing.id, name: existing.name })
        }
      }
    }

    return NextResponse.json({ error: errData.message || "Failed to create session" }, { status: 502 })
  } catch {
    return NextResponse.json({ error: "WhatsApp engine unavailable" }, { status: 502 })
  }
}

// PUT /api/whatsapp/sessions - start a session (initialize WhatsApp engine)
export async function PUT(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  try {
    const body = await req.json()
    const { sessionId } = body

    if (!sessionId) {
      return NextResponse.json({ error: "sessionId is required" }, { status: 400 })
    }

    const headers: Record<string, string> = { "Content-Type": "application/json" }
    if (OPENZAP_KEY) headers["X-API-Key"] = OPENZAP_KEY

    const startRes = await fetch(`${OPENZAP_API_URL}/sessions/${sessionId}/start`, {
      method: "POST",
      headers,
      signal: AbortSignal.timeout(30000),
    })

    if (!startRes.ok) {
      const err = await startRes.json().catch(() => ({ message: "Failed to start session" }))
      return NextResponse.json({ error: err.message || "Failed to start session" }, { status: 502 })
    }

    const session = await startRes.json()
    return NextResponse.json({ sessionId: session.id, status: session.status })
  } catch {
    return NextResponse.json({ error: "WhatsApp engine unavailable" }, { status: 502 })
  }
}

// PATCH /api/whatsapp/sessions - update connection status after successful connection
export async function PATCH(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  try {
    const body = await req.json()
    const { sessionId, connectionId } = body

    if (!sessionId || !connectionId) {
      return NextResponse.json({ error: "sessionId and connectionId are required" }, { status: 400 })
    }

    const headers: Record<string, string> = {}
    if (OPENZAP_KEY) headers["X-API-Key"] = OPENZAP_KEY

    // Get session details from the WhatsApp engine.
    const res = await fetch(`${OPENZAP_API_URL}/sessions/${sessionId}`, {
      headers,
      signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
      return NextResponse.json({ error: "Failed to fetch session" }, { status: 502 })
    }

    const session = await res.json()

    const { rowCount } = await pool.query(
      `UPDATE whatsapp_connections
       SET status = 'connected', phone_number = $1, updated_at = NOW()
       WHERE id = $2 AND user_id = $3`,
      [session.phone || null, connectionId, user.id]
    )

    if (rowCount === 0) {
      return NextResponse.json({ error: "Connection not found" }, { status: 404 })
    }

    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "WhatsApp engine unavailable" }, { status: 502 })
  }
}
