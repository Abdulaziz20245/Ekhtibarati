import { parseFeedback } from "@/lib/feedback";
import { deliverFeedback, feedbackEnabled } from "@/lib/feedback-delivery";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 8_000;
// A small shared budget per server instance protects the Discord channel from
// floods without identifying anyone (no IP addresses are used or stored).
const WINDOW_MS = 60_000;
const WINDOW_MAX = 10;
const recent: number[] = [];

function reply(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

/** Accept posts from this site's own pages only. */
function sameOrigin(request: Request): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  if (!origin) return false;
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    return false;
  }
  const expected = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return host === expected;
}

export async function POST(request: Request) {
  if (!feedbackEnabled()) return reply(503, { error: "not_configured" });
  if (!sameOrigin(request)) return reply(403, { error: "forbidden" });
  if (!request.headers.get("content-type")?.startsWith("application/json")) {
    return reply(415, { error: "invalid" });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES) return reply(413, { error: "too_long" });
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return reply(413, { error: "too_long" });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return reply(400, { error: "invalid" });
  }
  const parsed = parseFeedback(body);
  if (!parsed.ok) {
    // Bots get a normal-looking answer so they have nothing to adjust to.
    return parsed.error === "spam" ? reply(200, { ok: true }) : reply(400, { error: parsed.error });
  }

  const now = Date.now();
  while (recent.length && now - recent[0] > WINDOW_MS) recent.shift();
  if (recent.length >= WINDOW_MAX) return reply(429, { error: "rate_limited" });
  recent.push(now);

  const result = await deliverFeedback(parsed.value);
  if (result === "sent") return reply(200, { ok: true });
  if (result === "rate_limited") return reply(429, { error: "rate_limited" });
  if (result === "not_configured") return reply(503, { error: "not_configured" });
  return reply(502, { error: "failed" });
}
