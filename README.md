# اختباراتي | MyExams

**اختباراتك، بنظرة واحدة.** A web app for KFUPM students that turns the
Registrar's published final exam schedule into a personal iPhone Home Screen
widget, built with the free [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) app.

Pick your courses, design the widget (size, layout, theme, color, font,
language, what to show), see a live preview, then copy or download the script.
The widget refreshes itself from this site's data feed and keeps working
offline.

> **Unofficial.** MyExams is an independent, student-made tool. It is not
> affiliated with or endorsed by King Fahd University of Petroleum and
> Minerals. The [official schedule](https://registrar.kfupm.edu.sa/exams-grades/final-exam-schedule/)
> and university announcements always take precedence.

| Phone (Arabic) | Phone (English, dark) | Desktop |
| --- | --- | --- |
| <img src="docs/screenshots/phone-ar-light.png" width="220"> | <img src="docs/screenshots/phone-en-dark.png" width="220"> | <img src="docs/screenshots/desktop-ar-light.png" width="420"> |

<img src="docs/screenshots/widgets.png" alt="Widget previews in several sizes, layouts, languages and themes">

## Features

- **Course picker**: search by code or title (`swe363`, `SWE 363`, `ICS-321` all work), keyboard and screen-reader friendly, up to 12 courses, clash and same-day warnings, room picker for courses with several rooms, calendar export (`.ics`).
- **Widget designer**: small, medium and large; the default **Finals** design (dark card with a soft glow, a color per course, a big days-and-hours countdown that turns into a live timer on the last day, and a segmented progress bar of finished exams), plus countdown, list and timeline layouts; automatic, light or dark theme; plain, tinted, gradient or bold backgrounds; 7 accent colors plus a custom color (adjusted automatically when contrast is too low); default or rounded font; comfortable or compact spacing; Arabic or English; 12/24-hour time; weekday/date style; toggles for countdown, course name, room, title, term, last update, finished exams, highlighting the next exam, and how many exams to show.
- **Live preview** rendered from the same view model the widget uses, at the current Riyadh time, in light and dark.
- **Install**: copy (with fallbacks), download `MyExams.js`, view the code, step-by-step instructions.
- **Arabic first**, full RTL, with English. Course codes stay readable inside Arabic text.
- **No accounts, no cookies.** Choices stay in this browser. Visits are counted anonymously with Vercel Web Analytics.
- **About page** (`/about`): what the site is, how it works, the unofficial-site notice, and an optional card about the maker.
- **Feedback page** (`/feedback`): students send an idea, a problem or anything else, with an optional way to reply. Messages go to the maker's Discord channel; the site stores nothing.

## How it works

```
Registrar JSON API ──► /api/exams/[term] (ISR, 1 h) ──► widget sync (every ~6 h)
        │                       ▲
        ▼                       │ last good version kept on failure
   page (ISR, 1 h) ──► browser: picker, designer, preview, script generator
```

### Data source and accuracy

- The Registrar's schedule page loads its data from a public JSON endpoint:
  `GET https://registrar.kfupm.edu.sa/api/final-examination-schedule?term_code=<code>`
  (no authentication). The server requests only the terms listed in
  [`src/lib/exams/terms.ts`](src/lib/exams/terms.ts): that list is the upstream allowlist, and no URL is ever taken from user input.
- Rows are validated and normalized in [`normalize.ts`](src/lib/exams/normalize.ts): course codes (`"AE  211"` → `AE 211`), dates, times, whitespace. Invalid rows are dropped and counted; a response with fewer than 20 usable rows is treated as a failure.
- The schedule has **no end times**. Exams count as "started" for 3 hours, and calendar events assume 2 hours; the UI says so.
- All times are Riyadh time (UTC+3, no daylight saving). Countdowns count Riyadh calendar days.
- A verified snapshot of Term 261 (all 720 courses, retrieved 2026-12-09 from the official API, SHA-256 recorded in the file and checked by a test) lives in [`src/data/snapshots/202610.json`](src/data/snapshots/202610.json). It is used only when the Registrar cannot be reached during a build or in development, and the page then says it is showing a verified copy.

### Three caching layers

1. **Server**: the page and `/api/exams/[term]` are statically generated and revalidated hourly (Incremental Static Regeneration). In production, if the Registrar fails during revalidation, the error is thrown on purpose so Next.js keeps serving the **last successfully generated version** (last-known-good). The API also sends `Cache-Control: public, max-age=600, s-maxage=3600, stale-while-revalidate=86400`.
2. **Browser**: preferences are saved in `localStorage` under `myexams:prefs` as a versioned envelope `{ v: 1, data }`. Everything restored is validated (unknown values fall back to defaults), there is a migration hook for future versions, corrupted data is ignored, private-mode storage failures are reported, and "Clear all my choices" resets everything (two taps). Preferences are per browser: they do not sync between devices.
3. **Widget**: the script keeps `myexams-<term>.json` in Scriptable's local documents. It uses the cached copy for 6 hours, then fetches fresh data (12 s timeout, validated before use), falls back to the stale cache, then to the data embedded in the script. If it has not reached the site for 48 hours, or the data is more than 7 days old, the widget shows "Not updated · date".

### The widget script

- [`src/lib/widget/core.ts`](src/lib/widget/core.ts) holds everything the preview and the widget share: time math, formatting (with Arabic number agreement), settings validation, color contrast, and the view model with a height budget so content never overflows a widget.
- [`src/lib/widget/runtime.ts`](src/lib/widget/runtime.ts) is the Scriptable renderer and data loader.
- `npm run gen` transpiles both into [`core.generated.ts`](src/lib/widget/core.generated.ts), which the generator inlines into every script; a test fails if it is out of date.
- [`script.ts`](src/lib/widget/script.ts) serializes settings and data with `JSON.stringify` only (line separators escaped), never by string concatenation, so no input can inject code. The script downloads JSON data only, never code, and contains no secrets or tracking. Only the selected exams are embedded.
- Tapping the widget opens the site with the courses in the link (`/#ICS321-SWE363`), which re-selects them.

### Security and privacy

- No accounts, passwords, student IDs or university credentials. No cookies, fingerprinting or IP-based storage.
- Analytics: [Vercel Web Analytics](https://vercel.com/docs/analytics) (anonymous, cookie-free page-view counts) and [Speed Insights](https://vercel.com/docs/speed-insights) (page-speed measurements), served from the site's own domain so the CSP stays `'self'`. Both strip the query and the `#` part of the URL (which holds course codes) before sending, and only load when deployed on Vercel. Turn them on in the project's Analytics and Speed Insights tabs. The Hobby plan includes 50,000 page views a month; custom events need Pro.
- Strict security headers (CSP, `frame-ancestors 'none'`, `nosniff`, HSTS, referrer and permissions policies) in [`next.config.ts`](next.config.ts).
- The only upstream request goes to the fixed Registrar URL for allowlisted terms, with a timeout and two retries.
- Feedback is forwarded once to a Discord webhook and not stored or logged. The webhook URL stays on the server, only `discord.com` webhook addresses are accepted, and messages cannot ping anyone. The endpoint accepts same-origin JSON posts only, caps size, and filters bots with a hidden field, a minimum fill time and a small per-instance rate limit (no IP addresses involved).

## Development

Requires Node.js 20.9+.

```bash
npm install
npm run dev          # http://localhost:3000
npm run check        # typecheck + lint + unit tests
npm run build && npm run start
npm run test:e2e     # Playwright, against the production build on :3100
npm run screenshots  # 60 screenshots: 6 widths × AR/EN × light/dark, and every widget variant
npm run gen          # after editing src/lib/widget/core.ts or runtime.ts
```

Set `CHROME_PATH` to use an installed Chrome for Playwright, or run `npx playwright install chromium`.

### Tests

- **Unit (Vitest, 110 tests)**: snapshot checksum and exact entries, normalization, time and Arabic formatting, settings sanitizing, contrast for every preset, view model and overflow budget for every size × layout × density × language, the generated script's syntax and allowed APIs, injection attempts, and the script running end to end in a mock Scriptable runtime (offline, sync, cache reuse, corrupt cache, invalid data, stale warning, exam-day timer), and feedback validation, spam filtering, same-origin checks and Discord delivery.
- **End to end (Playwright, desktop and phone)**: search and select, customize, preview, copy and download, calendar export, reload and restore, language and theme, reset, shared links, warnings, API contract and allowlist, security headers, the About and feedback pages, no horizontal scrolling, and an axe-core WCAG 2.2 AA scan. Build with `FEEDBACK_DISCORD_WEBHOOK_URL=https://discord.com/api/webhooks/0/test` so the feedback form is included; the tests never contact Discord.

### Adding a new term

1. Add it to `TERMS` in [`src/lib/exams/terms.ts`](src/lib/exams/terms.ts) and make it current.
2. Optionally save a verified snapshot in `src/data/snapshots/<code>.json` (same format) and register it in [`snapshots.ts`](src/lib/exams/snapshots.ts).
3. Deploy. Students generate a new script for the new term.

### The About page and the maker card

The maker card on `/about` and the "Made by" line in the footer come from [`src/lib/maker.ts`](src/lib/maker.ts). Set `MAKER` to your name and a short bio in Arabic and English, and add any links (GitHub, LinkedIn, X, Instagram, website). For a photo, put a square image in `public/brand/` and set `photo` to its path. With `MAKER = null` the card and the footer line are hidden.

### Feedback to Discord

1. In your Discord server, open a channel's settings, then **Integrations → Webhooks → New Webhook**, and copy its URL.
2. In Vercel, add it as `FEEDBACK_DISCORD_WEBHOOK_URL` (Project → Settings → Environment Variables), then redeploy.
3. Without it, `/feedback` shows your profile links from `maker.ts` instead of the form.

Keep the webhook URL private: anyone who has it can post in that channel. If it leaks, delete the webhook in Discord and create a new one.

## Deployment (Vercel)

1. Import this repository at [vercel.com/new](https://vercel.com/new) (framework: Next.js, no build settings needed).
2. Optional environment variables (see [`.env.example`](.env.example)):
   - `NEXT_PUBLIC_SITE_URL`: the public URL, for example a custom domain. Generated scripts sync from it.
   - `NEXT_PUBLIC_GITHUB_URL`: shows a source-code link.
   - `FEEDBACK_DISCORD_WEBHOOK_URL`: turns on the feedback form (see above).
3. Deploy. After the first deploy, open `/api/exams/202610` and check that `"source"` is `"live"`. If it says `"snapshot"`, Vercel's servers could not reach the Registrar during the build; the site still works with the verified copy, and you can try setting the function region closer to Saudi Arabia (for example `dxb1`) in the project settings.

No paid services are needed.

## Known limitations

- **Not yet tested on a physical iPhone.** The scripts are tested against a mock of Scriptable's documented API, not the real app. Worth checking on a device: Arabic right-to-left layout (Scriptable widgets lay out left to right, so Arabic is mirrored manually), exact line heights and fonts, the exam-day timer, refresh timing, and Lock Screen accessory sizes.
- iOS decides when widgets refresh; "about every 6 hours" is a request, not a guarantee.
- The schedule has no end times, so the "started" window and calendar durations are assumptions.
- Changing courses or design means pasting a new script over the old one.
- Mobile Lighthouse performance measured 89–94 in the build container (desktop 100; accessibility, best practices and SEO 100 on both).

## Credits

Exam data: KFUPM Deanship of Admissions and Registration, published schedule. Widget runtime: [Scriptable](https://scriptable.app) by Simon B. Støvring. Font: IBM Plex Sans Arabic (SIL Open Font License). Icons: [Lucide](https://lucide.dev) (ISC).
