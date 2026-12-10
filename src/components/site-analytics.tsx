"use client";

import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";

/** Strips the query and the hash (which holds selected course codes) before anything is sent. */
function pathOnly<T extends { url: string }>(event: T): T {
  return { ...event, url: event.url.split(/[?#]/)[0] };
}

/**
 * Vercel Web Analytics and Speed Insights: anonymous, cookie-free page-view
 * counts and page-speed measurements, served from this site's own domain.
 */
export function SiteAnalytics() {
  return (
    <>
      <Analytics beforeSend={pathOnly} />
      <SpeedInsights beforeSend={pathOnly} />
    </>
  );
}
