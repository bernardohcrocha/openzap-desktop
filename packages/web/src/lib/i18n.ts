import { cookies } from "next/headers"
import { routing } from "@/i18n/routing"

export async function getLocale() {
  const cookieStore = await cookies()
  const localeCookie = cookieStore.get("NEXT_LOCALE")?.value
  
  if (localeCookie && routing.locales.includes(localeCookie as any)) {
    return localeCookie
  }
  
  return routing.defaultLocale
}
