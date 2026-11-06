import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-url";
export const dynamic = "force-dynamic";
export default function robots(): MetadataRoute.Robots {
  const origin = siteOrigin();
  return {
    rules: {
      userAgent: "*",
      allow: ["/en", "/tr"],
      disallow: ["/en/admin", "/tr/admin", "/api/", "/diagnostics"],
    },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
