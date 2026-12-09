import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "اختباراتي | MyExams",
    short_name: "اختباراتي",
    description: "ودجت جدول الاختبارات النهائية لشاشة آيفون — KFUPM final exam widget for iPhone (unofficial).",
    start_url: "/",
    display: "standalone",
    background_color: "#f6f6f2",
    theme_color: "#0b6b4f",
    lang: "ar",
    dir: "rtl",
    icons: [
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
