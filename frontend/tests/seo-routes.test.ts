// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { siteOrigin } from "@/lib/site-url";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("omits invented URLs when the public origin is unset", async () => {
  vi.stubEnv("SITE_URL", "");
  expect(await sitemap()).toEqual([]);
  expect(robots().sitemap).toBeUndefined();
});
it.each([
  "http://localhost:3000",
  "https://localhost",
  "https://example.invalid/path",
  "https://user:secret@example.invalid",
  "https://example.invalid?x=1",
])("rejects unsafe origin %s", (origin) => {
  vi.stubEnv("SITE_URL", origin);
  expect(() => siteOrigin()).toThrow();
});
it("uses both published localized listings and bypasses stale caches", async () => {
  vi.stubEnv("SITE_URL", "https://portfolio.example.invalid/");
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://localhost:5080");
  const fetcher = vi
    .fn()
    .mockImplementation(async () =>
      Response.json({ items: [{ slug: "published-project" }], totalCount: 1 }),
    );
  vi.stubGlobal("fetch", fetcher);
  const entries = await sitemap();
  expect(entries.map((e) => e.url)).toEqual([
    "https://portfolio.example.invalid/en",
    "https://portfolio.example.invalid/en/projects",
    "https://portfolio.example.invalid/en/projects/published-project",
    "https://portfolio.example.invalid/tr",
    "https://portfolio.example.invalid/tr/projects",
    "https://portfolio.example.invalid/tr/projects/published-project",
  ]);
  expect(fetcher).toHaveBeenCalledWith(
    expect.any(URL),
    expect.objectContaining({ cache: "no-store", redirect: "error" }),
  );
  expect(robots().rules).toEqual(
    expect.objectContaining({
      disallow: expect.arrayContaining([
        "/en/admin",
        "/tr/admin",
        "/api/",
        "/diagnostics",
      ]),
    }),
  );
});
it("does not turn API outages into a successful partial sitemap", async () => {
  vi.stubEnv("SITE_URL", "https://portfolio.example.invalid");
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://localhost:5080");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  );
  await expect(sitemap()).rejects.toThrow("temporarily unavailable");
});
