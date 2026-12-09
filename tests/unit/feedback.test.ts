import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/feedback/route";
import { MESSAGE_MAX, MIN_FILL_MS, parseFeedback } from "@/lib/feedback";
import { deliverFeedback, discordPayload, discordWebhookUrl } from "@/lib/feedback-delivery";

const HOOK = "https://discord.com/api/webhooks/123456789/abc_DEF-123";
const good = { kind: "idea", message: "Please add a dark widget icon.", contact: "@a8q.3", lang: "en", website: "", elapsed: 5000 };

describe("parseFeedback", () => {
  it("accepts a normal message and cleans it", () => {
    const r = parseFeedback({ ...good, message: "  Line one\r\nLine\u0007 two  ", contact: "  me \n @x  " });
    expect(r).toEqual({ ok: true, value: { kind: "idea", message: "Line one\nLine two", contact: "me @x", lang: "en" } });
  });

  it("treats the honeypot and instant posts as spam", () => {
    expect(parseFeedback({ ...good, website: "http://spam" })).toEqual({ ok: false, error: "spam" });
    expect(parseFeedback({ ...good, elapsed: MIN_FILL_MS - 1 })).toEqual({ ok: false, error: "spam" });
    expect(parseFeedback({ ...good, elapsed: "9999" })).toEqual({ ok: false, error: "spam" });
  });

  it("rejects unknown kinds, short, long and malformed input", () => {
    expect(parseFeedback({ ...good, kind: "praise" })).toEqual({ ok: false, error: "invalid" });
    expect(parseFeedback({ ...good, message: "   hi   " })).toEqual({ ok: false, error: "too_short" });
    expect(parseFeedback({ ...good, message: "x".repeat(MESSAGE_MAX + 1) })).toEqual({ ok: false, error: "too_long" });
    expect(parseFeedback({ ...good, contact: 42 })).toEqual({ ok: false, error: "invalid" });
    expect(parseFeedback([good])).toEqual({ ok: false, error: "invalid" });
    expect(parseFeedback(null)).toEqual({ ok: false, error: "invalid" });
  });

  it("defaults the language to Arabic", () => {
    const r = parseFeedback({ ...good, lang: "fr" });
    expect(r.ok && r.value.lang).toBe("ar");
  });
});

describe("Discord delivery", () => {
  it("only accepts Discord webhook addresses", () => {
    expect(discordWebhookUrl({ FEEDBACK_DISCORD_WEBHOOK_URL: HOOK })).toBe(HOOK);
    expect(discordWebhookUrl({ FEEDBACK_DISCORD_WEBHOOK_URL: ` ${HOOK} ` })).toBe(HOOK);
    expect(discordWebhookUrl({})).toBeNull();
    expect(discordWebhookUrl({ FEEDBACK_DISCORD_WEBHOOK_URL: "https://evil.example/api/webhooks/1/a" })).toBeNull();
    expect(discordWebhookUrl({ FEEDBACK_DISCORD_WEBHOOK_URL: "http://discord.com/api/webhooks/1/a" })).toBeNull();
    expect(discordWebhookUrl({ FEEDBACK_DISCORD_WEBHOOK_URL: "https://discord.com.evil.example/api/webhooks/1/a" })).toBeNull();
  });

  it("never lets a message ping anyone", () => {
    const p = discordPayload({ kind: "problem", message: "@everyone wrong date for ICS 321", contact: "", lang: "ar" });
    expect(p.allowed_mentions).toEqual({ parse: [] });
    expect(p.embeds[0].description).toBe("@everyone wrong date for ICS 321");
    expect(p.embeds[0].fields[0].value).toBe("Not given");
    expect(p.embeds[0].fields[1].value).toBe("Arabic");
  });

  it("reports Discord's answer", async () => {
    const f = { kind: "idea" as const, message: "A long enough message", contact: "", lang: "en" as const };
    const env = { FEEDBACK_DISCORD_WEBHOOK_URL: HOOK };
    const ok = vi.fn(async () => new Response(null, { status: 204 }));
    expect(await deliverFeedback(f, env, ok)).toBe("sent");
    expect(ok).toHaveBeenCalledWith(HOOK, expect.objectContaining({ method: "POST", redirect: "error" }));
    expect(await deliverFeedback(f, env, async () => new Response(null, { status: 429 }))).toBe("rate_limited");
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await deliverFeedback(f, env, async () => new Response(null, { status: 500 }))).toBe("failed");
    expect(await deliverFeedback(f, env, async () => Promise.reject(new Error("offline")))).toBe("failed");
    expect(await deliverFeedback(f, {}, ok)).toBe("not_configured");
  });
});

describe("POST /api/feedback", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const post = (body: unknown, headers: Record<string, string> = {}) =>
    POST(
      new Request("http://localhost:3100/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3100", host: "localhost:3100", ...headers },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );

  it("is off until a webhook is configured", async () => {
    vi.stubEnv("FEEDBACK_DISCORD_WEBHOOK_URL", "");
    expect((await post(good)).status).toBe(503);
  });

  it("forwards valid feedback and blocks other sites, spam and bad input", async () => {
    vi.stubEnv("FEEDBACK_DISCORD_WEBHOOK_URL", HOOK);
    const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    const res = await post(good);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect((await post(good, { origin: "https://evil.example" })).status).toBe(403);
    expect((await post(good, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post("{not json")).status).toBe(400);
    expect((await post({ ...good, message: "short" })).status).toBe(400);
    expect((await post({ ...good, message: "x".repeat(9000) })).status).toBe(413);
    // Spam gets an ordinary answer but is not forwarded.
    expect((await post({ ...good, website: "bot" })).status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
