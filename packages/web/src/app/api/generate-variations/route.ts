import { NextResponse } from "next/server"
import { getUser, unauthorized, badRequest } from "@/lib/api-auth"
import { generateVariations } from "@/lib/ai"

export async function POST(req: Request) {
  const user = await getUser(req)
  if (!user) return unauthorized()

  const { blocks } = await req.json()

  if (!Array.isArray(blocks) || blocks.length === 0 || blocks.some(block => typeof block?.text !== "string" || !block.text.trim())) {
    return badRequest("blocks array required")
  }

  try {
    const variations = await generateVariations(user.id, blocks)
    return NextResponse.json({ variations })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not generate variations." },
      { status: 502 }
    )
  }
}
