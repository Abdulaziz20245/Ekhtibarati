import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans_Arabic } from "next/font/google";
import { SiteAnalytics } from "@/components/site-analytics";
import { getSiteUrl } from "@/lib/site";
import { STORAGE_KEY } from "@/lib/prefs/storage";
import "./globals.css";

const plex = IBM_Plex_Sans_Arabic({
  subsets: ["arabic", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex",
  display: "swap",
});

const siteUrl = getSiteUrl();
const title = "اختباراتي | MyExams";
const description =
  "حوّل جدول الاختبارات النهائية في جامعة الملك فهد للبترول والمعادن إلى ودجت أنيق على شاشة آيفون. Turn the KFUPM final exam schedule into a personal iPhone widget.";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: `${title} — اختباراتك، بنظرة واحدة`, template: `%s | ${title}` },
  description,
  applicationName: "اختباراتي",
  alternates: { canonical: "/" },
  keywords: ["KFUPM", "final exams", "exam schedule", "Scriptable", "iPhone widget", "جدول الاختبارات", "اختبارات نهائية", "جامعة الملك فهد", "جامعة البترول", "اختبارات البترول"],
  openGraph: {
    type: "website",
    url: "/",
    siteName: "اختباراتي | MyExams",
    title: "اختباراتي — اختباراتك، بنظرة واحدة",
    description,
    locale: "ar_SA",
    alternateLocale: ["en_US"],
  },
  twitter: { card: "summary_large_image", title: "اختباراتي | MyExams", description },
  formatDetection: { telephone: false, date: false, address: false },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0f0e" },
  ],
};

// Applies the saved language and theme before first paint to avoid a flash.
// The page is rendered in Arabic on the server; English visitors see it once
// the client has switched languages (the attribute hides it for that moment).
const bootstrap = `(function(){try{var d=document.documentElement,p=JSON.parse(localStorage.getItem(${JSON.stringify(
  STORAGE_KEY,
)})||"null");p=p&&p.data||{};var l=p.siteLang==="en"?"en":"ar";d.lang=l;d.dir=l==="ar"?"rtl":"ltr";if(l==="en"){d.setAttribute("data-lang-pending","");setTimeout(function(){d.removeAttribute("data-lang-pending")},2500)}var t=p.siteTheme;if(t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark");}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" className={plex.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootstrap }} />
      </head>
      <body className="min-h-dvh">
        {children}
        {/* Only on Vercel, where the analytics endpoints exist. */}
        {process.env.VERCEL ? <SiteAnalytics /> : null}
      </body>
    </html>
  );
}
