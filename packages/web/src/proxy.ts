import { type NextRequest, NextResponse } from "next/server"
import { verifyToken, getCookieValue } from "@/lib/auth"

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl

  if (pathname.startsWith("/api/auth") || pathname.startsWith("/auth/callback")) {
    return NextResponse.next()
  }

  const token = getCookieValue(request.headers.get("cookie") || null, "session")

  if (!token) {
    if (pathname.startsWith("/auth/login")) {
      return NextResponse.next()
    }
    const url = request.nextUrl.clone()
    url.pathname = "/auth/login"
    return NextResponse.redirect(url)
  }

  const payload = await verifyToken(token)

  if (!payload) {
    if (pathname.startsWith("/auth/login")) {
      return NextResponse.next()
    }
    const url = request.nextUrl.clone()
    url.pathname = "/auth/login"
    return NextResponse.redirect(url)
  }

  // Redirect logged-in users away from login page
  if (pathname.startsWith("/auth/login")) {
    const url = request.nextUrl.clone()
    url.pathname = "/dashboard/campaigns"
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|manifest.webmanifest|manifest.json|robots.txt|sitemap.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
