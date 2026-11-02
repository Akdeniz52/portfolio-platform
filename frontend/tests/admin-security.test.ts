import { expect, it, vi } from "vitest";
import {
  allowedAdminPath,
  trustedMutation,
  safeAdminReturn,
} from "@/lib/admin-security";
import { sessionCookie, requireAdmin, adminFetch } from "@/lib/admin-server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
vi.mock("next/headers", () => ({ cookies: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: vi.fn((path: string) => {
    throw new Error("redirect:" + path);
  }),
}));
it.each([
  null,
  "https://evil.invalid",
  "null",
  "http://localhost:3000.evil.invalid",
])("rejects untrusted mutation origin %s", (origin) => {
  const headers = new Headers({
    "Content-Type": "application/json",
    "X-Admin-Request": "1",
  });
  if (origin) headers.set("Origin", origin);
  expect(trustedMutation(headers, "http://localhost:3000")).toBe(false);
});
it("requires JSON, custom header and same-site fetch metadata", () => {
  const h = new Headers({
    Origin: "http://localhost:3000",
    "Content-Type": "application/json",
    "X-Admin-Request": "1",
  });
  expect(trustedMutation(h, "http://localhost:3000")).toBe(true);
  h.set("Sec-Fetch-Site", "cross-site");
  expect(trustedMutation(h, "http://localhost:3000")).toBe(false);
  h.delete("Sec-Fetch-Site");
  h.delete("X-Admin-Request");
  expect(trustedMutation(h, "http://localhost:3000")).toBe(false);
});
it.each([
  ["..", "session"],
  ["users"],
  ["projects", "bad-id"],
  ["projects", "11111111-1111-1111-1111-111111111111", "other"],
  ["https://evil.invalid"],
])("rejects arbitrary backend path %j", (...path) =>
  expect(allowedAdminPath(path)).toBe(false),
);
it("uses a fixed localized return target", () => {
  expect(safeAdminReturn("en")).toBe("/en/admin");
  expect(safeAdminReturn("tr")).toBe("/tr/admin");
});
it("uses secure host-only production cookies and HttpOnly for local development", () => {
  vi.stubEnv("ADMIN_APP_ORIGIN", "https://portfolio.example");
  expect(sessionCookie()).toMatchObject({
    name: "__Host-portfolio-admin",
    options: { httpOnly: true, secure: true, sameSite: "strict", path: "/" },
  });
  expect(sessionCookie().options).not.toHaveProperty("domain");
  vi.stubEnv("ADMIN_APP_ORIGIN", "http://localhost:3000");
  expect(sessionCookie().options.secure).toBe(false);
});
it("refuses insecure nonlocal cookie configuration", () => {
  vi.stubEnv("ADMIN_APP_ORIGIN", "http://portfolio.example");
  expect(sessionCookie).toThrow();
});
it("server-side protection redirects before reading private data without cookie", async () => {
  vi.stubEnv("ADMIN_APP_ORIGIN", "http://localhost:3000");
  vi.mocked(cookies).mockResolvedValue({ get: () => undefined } as never);
  await expect(requireAdmin("tr")).rejects.toThrow("redirect:/tr/admin/login");
  expect(redirect).toHaveBeenCalledWith("/tr/admin/login");
});
it("expired backend authorization redirects to localized login", async () => {
  vi.stubEnv("ADMIN_APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://api:8080");
  vi.mocked(cookies).mockResolvedValue({
    get: () => ({ value: "test-token" }),
  } as never);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 401 })),
  );
  await expect(requireAdmin("en")).rejects.toThrow("expired=1");
});
it("backend outage fails closed without pretending the administrator is authenticated", async () => {
  vi.stubEnv("ADMIN_APP_ORIGIN", "http://localhost:3000");
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://api:8080");
  vi.mocked(cookies).mockResolvedValue({
    get: () => ({ value: "test-token" }),
  } as never);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  );
  await expect(requireAdmin("en")).rejects.toMatchObject({ status: 503 });
});
it("forwards only server-held authorization and disables cache and redirects", async () => {
  vi.stubEnv("API_INTERNAL_BASE_URL", "http://api:8080");
  const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetcher);
  await adminFetch(
    "projects",
    { headers: { "X-Untrusted": "value" } },
    "private-token",
  );
  const [url, options] = fetcher.mock.calls[0];
  expect(String(url)).toBe("http://api:8080/api/admin/projects");
  expect(options).toMatchObject({ cache: "no-store", redirect: "error" });
  expect(options.headers.get("Authorization")).toBe("Bearer private-token");
  expect(options.headers.has("X-Untrusted")).toBe(false);
});
