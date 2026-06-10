import { NextResponse } from "next/server"
import { DESKTOP_USER_ID } from "./db-init"

export interface AuthenticatedUser {
  id: string
  email: string
  role: string
}

const DESKTOP_USER: AuthenticatedUser = {
  id: DESKTOP_USER_ID,
  email: "user@openzap.local",
  role: "admin",
}

// Desktop: no auth — always returns the single local user
export async function getUser(_request: Request): Promise<AuthenticatedUser | null> {
  return DESKTOP_USER
}

export function unauthorized() {
  return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
}

export function badRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 })
}

export function notFound() {
  return NextResponse.json({ error: "Not found" }, { status: 404 })
}
