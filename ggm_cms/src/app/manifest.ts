import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GGM CMS — Galilean Gospel Mission",
    short_name: "GGM CMS",
    description:
      "Church Management System for Cross Zones, Church Levels, Attendance, and Calendar.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#2563eb",
    icons: [
      {
        src: "/images/ggm-logo.jpg",
        sizes: "192x192",
        type: "image/jpeg",
      },
      {
        src: "/images/ggm-logo.jpg",
        sizes: "512x512",
        type: "image/jpeg",
      },
    ],
  };
}
