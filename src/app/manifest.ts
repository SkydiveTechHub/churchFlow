import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "ChurchFlow",
    short_name: "ChurchFlow",
    description: "One church. Many departments. One coordinated workflow.",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#34449a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
