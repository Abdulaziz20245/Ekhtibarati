import type { Metadata } from "next";
import { AboutApp } from "@/components/about-app";
import { REGISTRAR_PAGE_URL } from "@/lib/exams/registrar";
import { GITHUB_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "عن الموقع · About",
  description:
    "اختباراتي أداة طلابية مستقلة تحوّل جدول الاختبارات النهائية إلى ودجت لآيفون. MyExams is an independent, student-made tool that turns the final exam schedule into an iPhone widget.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  return <AboutApp githubUrl={GITHUB_URL} officialUrl={REGISTRAR_PAGE_URL} />;
}
