import { NextIntlClientProvider } from "next-intl"
import { getMessages } from "next-intl/server"
import { getLocale } from "@/lib/i18n"
import type { Metadata } from "next"
import "./globals.css"
import { Toaster } from "@/components/ui/sonner"

const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "https://openzap.app"
const appDescription = "Create and manage personalized WhatsApp campaigns at scale."

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  applicationName: "OpenZap",
  title: {
    default: "OpenZap",
    template: "%s | OpenZap",
  },
  description: appDescription,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
    ],
    shortcut: "/favicon.ico",
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "OpenZap",
    description: appDescription,
    url: "/",
    siteName: "OpenZap",
    images: [
      {
        url: "/opengraph-image.png",
        width: 1200,
        height: 630,
        alt: "OpenZap - WhatsApp campaigns at scale",
      },
    ],
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "OpenZap",
    description: appDescription,
    images: ["/twitter-image.png"],
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getLocale()
  const messages = await getMessages({ locale })

  return (
    <html lang={locale} className="h-full antialiased light">
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider messages={messages} locale={locale}>
          {children}
          <Toaster />
        </NextIntlClientProvider>
      </body>
    </html>
  )
}
