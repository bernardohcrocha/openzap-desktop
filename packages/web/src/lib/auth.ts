import bcryptjs from "bcryptjs"
import { SignJWT, jwtVerify } from "jose"

const INSECURE_JWT_SECRETS = new Set([
  "",
  "openzap-dev-secret-change-in-production",
  "openzap-change-me-in-production",
  "change-this-to-a-random-string-in-production",
])

function getJwtSecret() {
  const secret = process.env.JWT_SECRET || ""
  if (process.env.NODE_ENV === "production" && INSECURE_JWT_SECRETS.has(secret)) {
    throw new Error("JWT_SECRET must be set to a strong random value in production.")
  }
  return secret || "openzap-dev-secret-change-in-production"
}

const SECRET = new TextEncoder().encode(getJwtSecret())
const COOKIE_NAME = "session"

export async function hashPassword(password: string): Promise<string> {
  return bcryptjs.hash(password, 10)
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcryptjs.compare(password, hash)
}

export async function createToken(payload: Record<string, unknown>): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET)
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, SECRET, { clockTolerance: 60 })
    return payload as { sub: string; email: string; full_name?: string; role: string }
  } catch {
    return null
  }
}

export function getCookieValue(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined
  const match = cookieHeader.match(new RegExp(`(^| )${name}=([^;]+)`))
  return match ? decodeURIComponent(match[2]) : undefined
}

export { COOKIE_NAME }
