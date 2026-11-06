import type { Metadata } from "next";
import type { Locale } from "./i18n";
import { siteOrigin } from "./site-url";

export function publicMetadata(
  locale: Locale,
  suffix: string,
  title: string,
  description: string,
  counterpart = true,
): Metadata {
  const origin = siteOrigin();
  const url = origin ? `${origin}/${locale}${suffix}` : undefined;
  return {
    title,
    description,
    ...(url
      ? {
          alternates: {
            canonical: url,
            languages: counterpart
              ? {
                  en: `${origin}/en${suffix}`,
                  tr: `${origin}/tr${suffix}`,
                  "x-default": `${origin}/en${suffix}`,
                }
              : { [locale]: url },
          },
        }
      : {}),
    openGraph: {
      title,
      description,
      type: "website",
      locale: locale === "en" ? "en_GB" : "tr_TR",
      ...(url ? { url } : {}),
    },
    twitter: { card: "summary", title, description },
  };
}
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
export function personSchema(name: string, title: string, locale: Locale) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name,
    jobTitle: title,
    ...(origin ? { url: `${origin}/${locale}` } : {}),
  };
}
export function projectSchema(
  title: string,
  summary: string,
  slug: string,
  locale: Locale,
) {
  const origin = siteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: title,
    description: summary,
    inLanguage: locale,
    ...(origin
      ? { url: `${origin}/${locale}/projects/${encodeURIComponent(slug)}` }
      : {}),
  };
}
