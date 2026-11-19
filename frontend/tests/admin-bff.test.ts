// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST, GET, PUT, PATCH, DELETE } from "@/app/api/admin/[...path]/route";
import { adminFetch, sessionToken } from "@/lib/admin-server";
import { refreshPublicContent } from "@/lib/admin-revalidation";
const { setCookie } = vi.hoisted(() => ({ setCookie: vi.fn() }));
vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ set: setCookie })),
}));
vi.mock("@/lib/admin-server", () => ({
  adminFetch: vi.fn(),
  adminOrigin: () => "http://localhost:3000",
  sessionToken: vi.fn(),
  sessionCookie: () => ({
    name: "portfolio-admin-dev",
    options: { httpOnly: true, secure: false, sameSite: "strict", path: "/" },
  }),
}));
vi.mock("@/lib/admin-revalidation", () => ({ refreshPublicContent: vi.fn() }));
beforeEach(() => {
  vi.mocked(adminFetch).mockReset();
  vi.mocked(sessionToken).mockResolvedValue("session-secret");
  vi.mocked(refreshPublicContent).mockReset();
});
function request(
  path: string,
  method = "POST",
  data: unknown = {},
  origin = "http://localhost:3000",
) {
  return new NextRequest("http://localhost:3000/api/admin/" + path, {
    method,
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "X-Admin-Request": "1",
    },
    ...(method === "GET" ? {} : { body: JSON.stringify(data) }),
  });
}
const context = (path: string) => ({
  params: Promise.resolve({ path: path.split("/") }),
});
const handlers = { GET, POST, PUT, PATCH, DELETE };
const fixtureId = "00000000-0000-0000-0000-000000000001";
const protectedRoutes: [keyof typeof handlers, string][] = [
  ["GET", "dashboard"],
  ["GET", "profile"],
  ["PUT", "profile"],
  ["GET", "settings"],
  ["PUT", "settings"],
  ["GET", "contact-messages"],
  ["GET", `contact-messages/${fixtureId}`],
  ["PATCH", `contact-messages/${fixtureId}`],
  ["DELETE", `contact-messages/${fixtureId}`],
  ["GET", "session"],
  ["POST", "refresh"],
];
for (const resource of [
  "projects",
  "project-categories",
  "experiences",
  "education",
  "skills",
  "skill-categories",
  "social-links",
])
  protectedRoutes.push(
    ["GET", resource],
    ["GET", `${resource}/${fixtureId}`],
    ["POST", resource],
    ["PUT", `${resource}/${fixtureId}`],
    ["DELETE", `${resource}/${fixtureId}`],
  );

it.each(["anonymous", "expired", "non-admin"] as const)(
  "protects every BFF operation for %s requests",
  async (state) => {
    vi.mocked(sessionToken).mockResolvedValue(
      state === "anonymous" ? undefined : "invalid-session",
    );
    vi.mocked(adminFetch).mockImplementation(
      async () =>
        new Response(null, { status: state === "non-admin" ? 403 : 401 }),
    );
    expect(protectedRoutes).toHaveLength(46);
    for (const [method, path] of protectedRoutes) {
      const response = await handlers[method](
        request(path, method),
        context(path),
      );
      expect(response.status, `${method} ${path}`).toBe(
        state === "non-admin" ? 403 : 401,
      );
      expect(response.headers.get("cache-control")).toContain("no-store");
    }
    expect(refreshPublicContent).not.toHaveBeenCalled();
    if (state === "anonymous") expect(adminFetch).not.toHaveBeenCalled();
    else
      expect(
        vi.mocked(adminFetch).mock.calls.every(([path]) => path === "session"),
      ).toBe(true);
  },
);

it.each(["POST", "PUT", "PATCH", "DELETE"] as const)(
  "rejects invalid CSRF headers for %s before any backend call",
  async (method) => {
    for (const [header, value] of [
      ["Origin", null],
      ["Origin", "null"],
      ["Origin", "http://localhost:3000.evil.invalid"],
      ["X-Admin-Request", null],
      ["Content-Type", "text/plain"],
      ["Sec-Fetch-Site", "cross-site"],
    ]) {
      const req = request("projects", method);
      if (value === null) req.headers.delete(header!);
      else req.headers.set(header!, value!);
      expect((await handlers[method](req, context("projects"))).status).toBe(
        403,
      );
    }
    expect(adminFetch).not.toHaveBeenCalled();
  },
);
it("blocks cross-origin login and mutations before accessing backend", async () => {
  const response = await POST(
    request("session", "POST", {}, "https://evil.invalid"),
    context("session"),
  );
  expect(response.status).toBe(403);
  expect(adminFetch).not.toHaveBeenCalled();
});
it("blocks unauthenticated cache purge", async () => {
  vi.mocked(sessionToken).mockResolvedValue(undefined);
  expect((await POST(request("refresh"), context("refresh"))).status).toBe(401);
  expect(refreshPublicContent).not.toHaveBeenCalled();
});
it("blocks non-admin cache purge", async () => {
  vi.mocked(adminFetch).mockResolvedValue(new Response(null, { status: 403 }));
  expect((await POST(request("refresh"), context("refresh"))).status).toBe(403);
  expect(refreshPublicContent).not.toHaveBeenCalled();
});
it("returns no token to browser and stores the grant only in HttpOnly cookie", async () => {
  vi.mocked(adminFetch).mockResolvedValue(
    Response.json({ token: "A".repeat(64), expiresAt: "2030-01-01T00:00:00Z" }),
  );
  const response = await POST(
    request("session", "POST", {
      email: "private@example.invalid",
      password: "not-logged",
    }),
    context("session"),
  );
  expect(await response.json()).toEqual({ signedIn: true });
  expect(setCookie).toHaveBeenCalledWith(
    "portfolio-admin-dev",
    "A".repeat(64),
    expect.objectContaining({
      httpOnly: true,
      sameSite: "strict",
      expires: expect.any(Date),
    }),
  );
  expect(response.headers.get("cache-control")).toContain("no-store");
});
it("login failure remains generic and does not set a session", async () => {
  vi.mocked(adminFetch).mockResolvedValue(
    Response.json({ email: "private@example.invalid" }, { status: 401 }),
  );
  const response = await POST(request("session"), context("session"));
  expect(await response.json()).toEqual({ error: "credentials" });
  expect(setCookie).not.toHaveBeenCalled();
});
it.each(["1", "60", "0", "61", "1, 2", "01"])(
  "selectively forwards Retry-After %s on 429",
  async (value) => {
    vi.mocked(adminFetch).mockResolvedValue(
      new Response(null, {
        status: 429,
        headers: { "Retry-After": value, "X-Private": "never-forward" },
      }),
    );
    const response = await POST(request("session"), context("session"));
    expect(response.status).toBe(429);
    expect(await response.json()).toEqual({ error: "rate-limit" });
    expect(response.headers.get("retry-after")).toBe(
      ["1", "60"].includes(value) ? value : null,
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.has("x-private")).toBe(false);
    expect(setCookie).not.toHaveBeenCalled();
  },
);
it("validates backend session before forwarding a protected read", async () => {
  vi.mocked(adminFetch)
    .mockResolvedValueOnce(Response.json({ role: "Administrator" }))
    .mockResolvedValueOnce(Response.json({ items: [] }));
  const response = await GET(request("projects", "GET"), context("projects"));
  expect(response.status).toBe(200);
  expect(vi.mocked(adminFetch).mock.calls.map((c) => c[0])).toEqual([
    "session",
    "projects",
  ]);
});
it("invalidates only after a successful committed mutation", async () => {
  vi.mocked(adminFetch)
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ id: "test" }, { status: 201 }));
  const response = await POST(request("projects"), context("projects"));
  expect(await response.json()).toMatchObject({ saved: true, refreshed: true });
  expect(refreshPublicContent).toHaveBeenCalledTimes(1);
});
it("does not invalidate after rejected writes", async () => {
  vi.mocked(adminFetch)
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(
      Response.json({ errors: { slug: ["duplicate"] } }, { status: 409 }),
    );
  expect((await POST(request("projects"), context("projects"))).status).toBe(
    409,
  );
  expect(refreshPublicContent).not.toHaveBeenCalled();
});
it("reports partial success without asking the browser to repeat the saved write", async () => {
  vi.mocked(adminFetch)
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json({ id: "saved" }));
  vi.mocked(refreshPublicContent).mockImplementation(() => {
    throw new Error("cache offline");
  });
  const response = await POST(request("projects"), context("projects"));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    saved: true,
    refreshed: false,
    data: { id: "saved" },
  });
});
it("authorized retry refreshes fixed public caches without another content write", async () => {
  vi.mocked(adminFetch).mockResolvedValue(Response.json({}));
  const response = await POST(request("refresh"), context("refresh"));
  expect(await response.json()).toEqual({ refreshed: true });
  expect(adminFetch).toHaveBeenCalledTimes(1);
  expect(refreshPublicContent).toHaveBeenCalledOnce();
});
it("private inbox writes never purge public caches", async () => {
  vi.mocked(adminFetch)
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(new Response(null, { status: 204 }));
  const path = "contact-messages/11111111-1111-1111-1111-111111111111";
  await DELETE(request(path, "DELETE"), context(path));
  expect(refreshPublicContent).not.toHaveBeenCalled();
});
it("logout clears cookie after confirmed revocation", async () => {
  vi.mocked(adminFetch).mockResolvedValue(new Response(null, { status: 204 }));
  const response = await DELETE(
    request("session", "DELETE"),
    context("session"),
  );
  expect(await response.json()).toEqual({ signedOut: true, revoked: true });
  expect(setCookie).toHaveBeenCalledWith(
    "portfolio-admin-dev",
    "",
    expect.objectContaining({ maxAge: 0 }),
  );
});
it("logout during outage clears local cookie but reports unconfirmed backend revocation", async () => {
  vi.mocked(adminFetch).mockRejectedValue(new Error("offline"));
  const response = await DELETE(
    request("session", "DELETE"),
    context("session"),
  );
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ signedOut: true, revoked: false });
  expect(setCookie).toHaveBeenCalledWith(
    "portfolio-admin-dev",
    "",
    expect.objectContaining({ maxAge: 0 }),
  );
});
it("rejects unknown proxy destinations and oversized requests", async () => {
  expect((await GET(request("users", "GET"), context("users"))).status).toBe(
    404,
  );
  const large = request("projects", "POST", { text: "x".repeat(262145) });
  expect((await POST(large, context("projects"))).status).toBe(413);
  expect(adminFetch).not.toHaveBeenCalled();
});
