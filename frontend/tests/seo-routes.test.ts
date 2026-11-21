// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import { GET as sitemap } from "@/app/sitemap.xml/route";
import robots from "@/app/robots";
import { siteOrigin } from "@/lib/site-url";
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it("omits invented URLs when the public origin is unset", async () => {
  vi.stubEnv("SITE_URL", "");
  expect((await sitemap()).status).toBe(500);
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
      Response.json({
        items: [{ slug: "published-project" }],
        totalCount: 1,
        page: 1,
        pageSize: 50,
      }),
    );
  vi.stubGlobal("fetch", fetcher);
  const response = await sitemap();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe(
    "application/xml; charset=utf-8",
  );
  const body = await response.text();
  expect([...body.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])).toEqual([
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
  const result = await sitemap();
  expect(result.status).toBe(503);
  expect(await result.text()).toBe("Sitemap temporarily unavailable");
});

const setup = () => {
  vi.stubEnv("SITE_URL", "https://portfolio.example.invalid");
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
};
const listing = (items: unknown[] = [], totalCount = items.length, page = 1) =>
  Response.json({ items, totalCount, page, pageSize: 50 });
it("returns healthy empty XML, escapes URLs, and preserves robots reference", async () => {
  setup();
  vi.stubEnv("SITE_URL", "https://a&b.example.invalid");
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation(async () => listing()),
  );
  const response = await sitemap();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("cdn-cache-control")).toBe("no-store");
  expect(response.headers.get("vercel-cdn-cache-control")).toBe("no-store");
  const text = await response.text();
  expect(text.match(/<loc>/g)).toHaveLength(4);
  expect(text).toContain("https://a&amp;b.example.invalid/en");
  expect(robots().sitemap).toBe("https://a&b.example.invalid/sitemap.xml");
});
it.each([
  "timeout",
  "500",
  "503",
  "json",
  "missing",
  "incomplete",
  "slug",
  "draft",
  "duplicate",
])("fails closed for %s without partial XML", async (failure) => {
  setup();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(listing([{ slug: "published" }]));
  if (failure === "timeout")
    fetcher.mockRejectedValueOnce(
      new DOMException("internal secret", "TimeoutError"),
    );
  else if (["500", "503"].includes(failure))
    fetcher.mockResolvedValueOnce(
      new Response("internal secret", { status: Number(failure) }),
    );
  else if (failure === "json")
    fetcher.mockResolvedValueOnce(new Response("not json"));
  else if (failure === "missing")
    fetcher.mockResolvedValueOnce(Response.json({}));
  else if (failure === "incomplete")
    fetcher.mockResolvedValueOnce(listing([], 2));
  else if (failure === "slug")
    fetcher.mockResolvedValueOnce(listing([{ slug: "bad<&" }]));
  else if (failure === "draft")
    fetcher.mockResolvedValueOnce(
      listing([{ slug: "draft", isPublished: false }]),
    );
  else
    fetcher.mockResolvedValueOnce(
      listing([{ slug: "same" }, { slug: "same" }]),
    );
  vi.stubGlobal("fetch", fetcher);
  const response = await sitemap();
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("retry-after")).toBeNull();
  expect(await response.text()).toBe("Sitemap temporarily unavailable");
});
it("fails on page two and recovers next request without caching the partial listing", async () => {
  setup();
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      listing(
        Array.from({ length: 50 }, (_, i) => ({ slug: `project-${i}` })),
        51,
      ),
    )
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockImplementation(async () => listing());
  vi.stubGlobal("fetch", fetcher);
  expect((await sitemap()).status).toBe(503);
  expect((await sitemap()).status).toBe(200);
});
it("handles concurrent fresh requests independently", async () => {
  setup();
  const fetcher = vi
    .fn()
    .mockImplementation(async () => listing([{ slug: "current" }]));
  vi.stubGlobal("fetch", fetcher);
  const responses = await Promise.all(
    Array.from({ length: 4 }, () => sitemap()),
  );
  expect(responses.every((r) => r.status === 200)).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(8);
});
