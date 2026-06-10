import type { MetadataRoute } from "next"

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OpenZap",
    short_name: "OpenZap",
    description: "Create and manage personalized WhatsApp campaigns at scale.",
    start_url: "/",
    display: "standalone",
    background_color: "#F6F6F4",
    theme_color: "#95F08F",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
      {
        src: "/favicon.svg",
        sizes: "any",
        type: "image/svg+xml",
      },
    ],
  }
}
