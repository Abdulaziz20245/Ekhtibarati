import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "اختباراتي | MyExams",
    short_name: "اختباراتي",
    description: "ودجت جدول الاختبارات النهائية لشاشة آيفون — KFUPM final exam widget for iPhone (unofficial).",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f6f2",
    theme_color: "#0b5e48",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
