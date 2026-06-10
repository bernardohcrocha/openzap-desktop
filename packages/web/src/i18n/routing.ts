export const routing = {
  locales: ["en", "pt", "es", "ar", "hi", "fr", "de", "id", "zh", "it"],
  defaultLocale: "en",
  localePrefix: "never",
} as const

export type Locale = (typeof routing.locales)[number]
