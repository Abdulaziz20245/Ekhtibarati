/**
 * Canonical site URL for metadata. Set NEXT_PUBLIC_SITE_URL in production;
 * on Vercel the production domain is used automatically.
 */
export function getSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const GITHUB_URL = process.env.NEXT_PUBLIC_GITHUB_URL || "";
export const SCRIPTABLE_APP_URL = "https://apps.apple.com/app/scriptable/id1405459188";
