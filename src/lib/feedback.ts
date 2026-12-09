/**
 * Feedback form rules shared by the page and the API route. The site stores
 * nothing: a valid message is forwarded once and then forgotten.
 */
export const FEEDBACK_KINDS = ["idea", "problem", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
export const CONTACT_MAX = 120;
/** People need more than this to write anything; bots post at once. */
export const MIN_FILL_MS = 3000;

export interface Feedback {
  kind: FeedbackKind;
  message: string;
  /** Optional way to reply, as typed by the sender. Empty when left out. */
  contact: string;
  lang: "ar" | "en";
}

export type FeedbackError = "invalid" | "too_short" | "too_long" | "spam";

/** Drops control characters (keeping line breaks and tabs) and normalizes newlines. */
export function cleanText(s: string): string {
  return s
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}

export function parseFeedback(
  input: unknown,
): { ok: true; value: Feedback } | { ok: false; error: FeedbackError } {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "invalid" };
  const o = input as Record<string, unknown>;
  // Honeypot: a field people never see. Anything typed there is a bot.
  if (o.website !== undefined && o.website !== "") return { ok: false, error: "spam" };
  if (typeof o.elapsed !== "number" || !Number.isFinite(o.elapsed) || o.elapsed < MIN_FILL_MS) {
    return { ok: false, error: "spam" };
  }
  if (typeof o.kind !== "string" || !(FEEDBACK_KINDS as readonly string[]).includes(o.kind)) {
    return { ok: false, error: "invalid" };
  }
  if (typeof o.message !== "string") return { ok: false, error: "invalid" };
  const message = cleanText(o.message);
  if (message.length < MESSAGE_MIN) return { ok: false, error: "too_short" };
  if (message.length > MESSAGE_MAX) return { ok: false, error: "too_long" };
  if (o.contact !== undefined && typeof o.contact !== "string") return { ok: false, error: "invalid" };
  const contact = cleanText(o.contact ?? "").replace(/\s+/g, " ");
  if (contact.length > CONTACT_MAX) return { ok: false, error: "too_long" };
  return { ok: true, value: { kind: o.kind as FeedbackKind, message, contact, lang: o.lang === "en" ? "en" : "ar" } };
}
