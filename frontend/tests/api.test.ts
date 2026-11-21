import { expect, it, vi } from "vitest";
import { getProjects, getProfile, getProject, optional } from "@/lib/api";
import { unstable_cache } from "next/cache";
vi.mock("next/cache", () => ({
  unstable_cache: vi.fn((callback) => callback),
}));
vi.mock("next/server", () => ({ connection: vi.fn(async () => {}) }));

it("reads project pagination without persistent cache", async () => {
  vi.mocked(unstable_cache).mockClear();
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
  const page = { items: [], page: 2, pageSize: 6, totalCount: 0 };
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify(page)));
  vi.stubGlobal("fetch", fetcher);
  expect(await getProjects("tr", 2, "full-stack")).toEqual(page);
  const [url, options] = fetcher.mock.calls[0];
  expect(String(url)).toBe(
    "http://internal-api:8080/api/projects?lang=tr&page=2&pageSize=6&category=full-stack",
  );
  expect(unstable_cache).not.toHaveBeenCalled();
  expect(options.signal).toBeDefined();
  expect(options.cache).toBe("no-store");
});
it("retains safe profile TTL and invalidation tags", async () => {
  vi.mocked(unstable_cache).mockClear();
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}")));
  await getProfile("tr");
  expect(vi.mocked(unstable_cache).mock.calls[0][2]).toEqual({
    revalidate: 300,
    tags: ["portfolio", "portfolio:tr", "portfolio:profile:tr"],
  });
  expect(vi.mocked(unstable_cache).mock.calls[0][1]).toContain(
    "public-content-v2-private-contact-removed",
  );
});
it("never revives a successful project after withdrawal or outage", async () => {
  vi.mocked(unstable_cache).mockClear();
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response('{"title":"Published"}'))
    .mockResolvedValueOnce(new Response("{}", { status: 404 }))
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce(new Response("{}", { status: 404 }));
  vi.stubGlobal("fetch", fetcher);
  expect(await getProject("en", "fixture")).toEqual({ title: "Published" });
  await expect(getProject("en", "fixture")).rejects.toMatchObject({
    status: 404,
  });
  await expect(getProject("en", "fixture")).rejects.toThrow("offline");
  await expect(getProject("en", "fixture")).rejects.toMatchObject({
    status: 404,
  });
  expect(fetcher).toHaveBeenCalledTimes(4);
  expect(unstable_cache).not.toHaveBeenCalled();
});
it("distinguishes an unpublished/missing project from a service outage", async () => {
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://internal-api:8080");
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(new Response("{}", { status: 404 }))
    .mockResolvedValueOnce(new Response("{}", { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  await expect(getProject("en", "unpublished")).rejects.toMatchObject({
    status: 404,
  });
  await expect(getProfile("en")).rejects.toMatchObject({ status: 503 });
});
it("returns an explicit absent state without fabricating portfolio content", async () => {
  expect(await optional(Promise.reject(new Error("offline")))).toBeNull();
});
