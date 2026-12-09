import type { Metadata } from "next";
import { FeedbackApp } from "@/components/feedback-app";
import { REGISTRAR_PAGE_URL } from "@/lib/exams/registrar";
import { feedbackEnabled } from "@/lib/feedback-delivery";
import { GITHUB_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "ملاحظات واقتراحات · Feedback",
  description:
    "شارك فكرة أو أبلغ عن مشكلة في اختباراتي. Share an idea or report a problem with MyExams.",
  alternates: { canonical: "/feedback" },
};

export default function FeedbackPage() {
  // Read at build time: after adding or changing the webhook on Vercel, redeploy.
  return <FeedbackApp githubUrl={GITHUB_URL} officialUrl={REGISTRAR_PAGE_URL} enabled={feedbackEnabled()} />;
}
