import { getRequestConfig } from "next-intl/server"
import { routing } from "./routing"

export type Locale = (typeof routing.locales)[number]

export default getRequestConfig(async ({ locale }) => {
  const validLocale = locale && routing.locales.includes(locale as Locale)
    ? locale
    : routing.defaultLocale

  const messages = (await import(`../messages/${validLocale}.json`)).default

  return {
    messages,
    locale: validLocale,
    timeZone: "UTC",
  }
})
