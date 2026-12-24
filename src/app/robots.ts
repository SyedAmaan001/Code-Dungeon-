import type { MetadataRoute } from "next";

/** Read the environment per request, not at build time: one build may serve staging and public. */
export const dynamic = "force-dynamic";

/** Crawlers are kept out unless SITE_PUBLIC is exactly "true", so staging is private by default. */
export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_PUBLIC?.trim() !== "true")
    return { rules: { userAgent: "*", disallow: "/" } };
  return { rules: { userAgent: "*", allow: "/", disallow: ["/play", "/auth", "/onboarding"] } };
}
