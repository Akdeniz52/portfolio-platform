import { afterEach, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  publicMetadata,
  personSchema,
  projectSchema,
  serializeJsonLd,
} from "@/lib/seo";
import { StructuredData } from "@/components/structured-data";
afterEach(() => vi.unstubAllEnvs());
it.each(["en", "tr"] as const)(
  "constructs localized canonical and matching alternatives for %s",
  (locale) => {
    vi.stubEnv("SITE_URL", "https://portfolio.example.invalid");
    const metadata = publicMetadata(
      locale,
      "/projects?page=2&category=web",
      "Projects",
      "Verified description",
    );
    expect(metadata.alternates?.canonical).toBe(
      `https://portfolio.example.invalid/${locale}/projects?page=2&category=web`,
    );
    expect(metadata.alternates?.languages).toEqual({
      en: "https://portfolio.example.invalid/en/projects?page=2&category=web",
      tr: "https://portfolio.example.invalid/tr/projects?page=2&category=web",
      "x-default":
        "https://portfolio.example.invalid/en/projects?page=2&category=web",
    });
    expect(metadata.twitter).toEqual(
      expect.objectContaining({
        title: "Projects",
        description: "Verified description",
      }),
    );
  },
);
it("omits an unverified counterpart and all absolute URLs when unconfigured", () => {
  vi.stubEnv("SITE_URL", "https://portfolio.example.invalid");
  expect(
    publicMetadata("tr", "/projects/real", "Real", "Summary", false).alternates
      ?.languages,
  ).toEqual({ tr: "https://portfolio.example.invalid/tr/projects/real" });
  vi.stubEnv("SITE_URL", "");
  expect(
    publicMetadata("en", "", "Name", "Summary").alternates,
  ).toBeUndefined();
});
it("serializes hostile API text without creating executable script nodes", () => {
  const value = { name: "</script><script>alert(1)</script>\u2028" };
  const encoded = serializeJsonLd(value);
  expect(encoded).not.toContain("<");
  expect(JSON.parse(encoded)).toEqual(value);
  const html = renderToStaticMarkup(<StructuredData data={value} />);
  expect((html.match(/<script/g) ?? []).length).toBe(1);
  expect(html).toContain('type="application/ld+json"');
});
it("structured data uses only approved fields and no invented URLs", () => {
  vi.stubEnv("SITE_URL", "");
  expect(personSchema("Verified Name", "Verified Title", "en")).toEqual({
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Verified Name",
    jobTitle: "Verified Title",
  });
  expect(
    Object.keys(
      projectSchema("Actual project", "Actual summary", "actual", "tr"),
    ).sort(),
  ).toEqual(["@context", "@type", "description", "inLanguage", "name"]);
});
