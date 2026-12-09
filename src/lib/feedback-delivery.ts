import type { Feedback, FeedbackKind } from "./feedback";

/**
 * Server-only: forwards feedback to the maker's Discord channel through a
 * webhook. The webhook URL is a secret (anyone holding it can post to the
 * channel), so it lives in FEEDBACK_DISCORD_WEBHOOK_URL and never reaches the
 * browser. Only Discord webhook addresses are accepted.
 */
const DISCORD_WEBHOOK = /^https:\/\/(?:canary\.|ptb\.)?discord(?:app)?\.com\/api\/webhooks\/\d+\/[\w-]+$/;

export function discordWebhookUrl(env: Record<string, string | undefined> = process.env): string | null {
  const url = env.FEEDBACK_DISCORD_WEBHOOK_URL?.trim();
  return url && DISCORD_WEBHOOK.test(url) ? url : null;
}

export function feedbackEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return discordWebhookUrl(env) !== null;
}

const KIND: Record<FeedbackKind, { title: string; color: number }> = {
  idea: { title: "💡 Idea", color: 0x0b5e48 },
  problem: { title: "🐞 Problem", color: 0xc2410c },
  other: { title: "💬 Other", color: 0x64748b },
};

export function discordPayload(f: Feedback, now: Date = new Date()) {
  return {
    username: "MyExams feedback",
    // Never let a message ping @everyone, roles or users.
    allowed_mentions: { parse: [] as string[] },
    embeds: [
      {
        title: KIND[f.kind].title,
        description: f.message,
        color: KIND[f.kind].color,
        fields: [
          { name: "Reply to", value: f.contact || "Not given", inline: true },
          { name: "Site language", value: f.lang === "ar" ? "Arabic" : "English", inline: true },
        ],
        timestamp: now.toISOString(),
      },
    ],
  };
}

export type DeliveryResult = "sent" | "not_configured" | "rate_limited" | "failed";

export async function deliverFeedback(
  f: Feedback,
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<DeliveryResult> {
  const url = discordWebhookUrl(env);
  if (!url) return "not_configured";
  try {
    const res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(discordPayload(f)),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) return "rate_limited";
    if (!res.ok) {
      // Log the status only: the message itself is never written to logs.
      console.error(`feedback: Discord answered ${res.status}`);
      return "failed";
    }
    return "sent";
  } catch {
    console.error("feedback: Discord could not be reached");
    return "failed";
  }
}
