// @vitest-environment node
import { createHmac } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import {
  clientAttribution,
  normalizeClientIp,
  safeRetryAfter,
} from "@/lib/admin-client-attribution";
import { adminFetch } from "@/lib/admin-server";
import { headers } from "next/headers";
vi.mock("next/headers", () => ({ headers: vi.fn(), cookies: vi.fn() }));
const secret = "test-only-gateway-".repeat(5);
const env = {
  ADMIN_GATEWAY_KEY: secret,
  ADMIN_CLIENT_INGRESS: "vercel",
  VERCEL: "1",
  VERCEL_ENV: "production",
};
const input = (ip?: string) =>
  new Headers(ip === undefined ? {} : { "x-forwarded-for": ip });
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
it.each([
  ["192.0.2.1", "192.0.2.1"],
  ["::ffff:192.0.2.1", "192.0.2.1"],
  ["::ffff:c000:201", "192.0.2.1"],
  ["2001:0DB8:0000:0:0:0:0:1", "2001:db8::1"],
])("normalizes %s", (ip, expected) =>
  expect(normalizeClientIp(ip)).toBe(expected),
);
it.each([
  "",
  "bad",
  "192.0.2.1, 198.51.100.1",
  "192.0.2.1:80",
  "[::1]",
  "fe80::1%eth0",
  "192.000.2.1",
])("rejects ambiguous IP %s", (ip) => {
  expect(normalizeClientIp(ip)).toBeUndefined();
  expect(clientAttribution(input(ip), env)).toBeUndefined();
});
it("raw parser rejects surrounding whitespace (Headers itself trims HTTP whitespace)", () =>
  expect(normalizeClientIp(" 192.0.2.1")).toBeUndefined());
it("uses exact versioned domain-separated HMAC without exposing identity or secret", () => {
  const result = clientAttribution(input("192.0.2.1"), env)!;
  expect(result).toBe(
    "v1:" +
      createHmac("sha256", secret)
        .update("portfolio:admin-login:client:v1\0" + "192.0.2.1")
        .digest("hex"),
  );
  expect(result).toMatch(/^v1:[a-f0-9]{64}$/);
  expect(result).not.toContain("192.0.2.1");
  expect(result).not.toContain(secret);
  expect(clientAttribution(input("192.0.2.2"), env)).not.toBe(result);
  expect(clientAttribution(input("::ffff:c000:201"), { ...env })).toBe(result);
  expect(clientAttribution(input("192.0.2.1"), { ...env })).toBe(result);
});
it("does not infer trust from forwarding or arbitrary custom headers", () => {
  const h = input("192.0.2.1");
  h.set("x-admin-client", "v1:" + "0".repeat(64));
  expect(clientAttribution(h, { ADMIN_GATEWAY_KEY: secret })).toBeUndefined();
  expect(clientAttribution(h, env)).toBe(
    clientAttribution(input("192.0.2.1"), env),
  );
  expect(clientAttribution(input(), env)).toBeUndefined();
});
it("keeps the same key across independently loaded modules", async () => {
  const first = clientAttribution(input("2001:db8::1"), { ...env });
  vi.resetModules();
  const second = await import("@/lib/admin-client-attribution");
  expect(
    second.clientAttribution(input("2001:0db8:0:0:0:0:0:1"), { ...env }),
  ).toBe(first);
});
it("rejects missing gateway configuration without exposing input", () => {
  expect(() => clientAttribution(input("192.0.2.1"), {})).toThrow(
    "Invalid admin gateway configuration",
  );
});
it.each([
  { ADMIN_GATEWAY_KEY: "short" },
  { VERCEL: "0" },
  { VERCEL_ENV: "preview" },
  { ADMIN_CLIENT_INGRESS: "trust-all" },
])("fails closed for invalid configuration %j", (change) => {
  expect(() =>
    clientAttribution(input("192.0.2.1"), { ...env, ...change }),
  ).toThrow();
});
it("rehearsal requires exact local origin and a proxy-produced signature", () => {
  const e = {
    ADMIN_GATEWAY_KEY: secret,
    ADMIN_CLIENT_INGRESS: "rehearsal",
    ADMIN_APP_ORIGIN: "https://portfolio.example.invalid:55443",
  };
  const h = input("127.0.0.2");
  expect(clientAttribution(h, e)).toBeUndefined();
  h.set("x-portfolio-rehearsal-identity", "a".repeat(64));
  expect(clientAttribution(h, e)).toBeUndefined();
  h.set(
    "x-portfolio-rehearsal-identity",
    createHmac("sha256", secret)
      .update("portfolio:rehearsal-ingress:v1\0" + "127.0.0.2")
      .digest("hex"),
  );
  expect(clientAttribution(h, e)).toMatch(/^v1:[a-f0-9]{64}$/);
  expect(() =>
    clientAttribution(h, { ...e, ADMIN_APP_ORIGIN: "https://other.invalid" }),
  ).toThrow();
});
it("attaches only server-generated attribution and gateway on login forwarding", async () => {
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  vi.stubEnv("API_INTERNAL_BASE_URL", "https://api.example.invalid");
  vi.mocked(headers).mockResolvedValue(input("192.0.2.1") as never);
  const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetcher);
  await adminFetch("session", {
    method: "POST",
    headers: { "X-Admin-Client": "attacker", "X-Forwarded-For": "attacker" },
  });
  const sent = fetcher.mock.calls[0][1].headers as Headers;
  expect(sent.get("x-admin-client")).toBe(
    clientAttribution(input("192.0.2.1"), env),
  );
  expect(sent.get("x-admin-gateway")).toBe(secret);
  expect(sent.has("x-forwarded-for")).toBe(false);
});
it.each([
  null,
  "0",
  "61",
  "01",
  "-1",
  "1.0",
  "1, 2",
  "Wed, 01 Jan 2030 00:00:00 GMT",
  " 2",
])("rejects Retry-After %s", (value) =>
  expect(safeRetryAfter(value)).toBeUndefined(),
);
it.each(["1", "30", "60"])("accepts Retry-After %s", (value) =>
  expect(safeRetryAfter(value)).toBe(value),
);

it("ambiguous repeated forwarding and rehearsal proofs select bounded unknown", () => {
  const h = input("192.0.2.1");
  h.append("x-forwarded-for", "192.0.2.1");
  expect(clientAttribution(h, env)).toBeUndefined();
  const local = {
    ...env,
    VERCEL: "0",
    ADMIN_CLIENT_INGRESS: "rehearsal",
    ADMIN_APP_ORIGIN: "https://portfolio.example.invalid:55443",
  };
  const single = input("192.0.2.1");
  const proof = createHmac("sha256", secret)
    .update("portfolio:rehearsal-ingress:v1\0" + "192.0.2.1")
    .digest("hex");
  single.append("x-portfolio-rehearsal-identity", proof);
  single.append("x-portfolio-rehearsal-identity", proof);
  expect(clientAttribution(single, local)).toBeUndefined();
});
it("equivalent IPv6 spellings share identity while distinct addresses and rotated keys do not", () => {
  const original = clientAttribution(input("2001:db8::a"), env);
  expect(
    clientAttribution(input("2001:0DB8:0000:0000:0000:0000:0000:000A"), env),
  ).toBe(original);
  expect(clientAttribution(input("2001:db8::b"), env)).not.toBe(original);
  expect(
    clientAttribution(input("2001:db8::a"), {
      ...env,
      ADMIN_GATEWAY_KEY: "rotated-test-only-".repeat(5),
    }),
  ).not.toBe(original);
});
it("the rehearsal ingress proof cannot be substituted for the client HMAC", () => {
  const h = input("192.0.2.1");
  const client = clientAttribution(h, env)!;
  h.set("x-portfolio-rehearsal-identity", client.slice(3));
  expect(
    clientAttribution(h, {
      ...env,
      VERCEL: "0",
      ADMIN_CLIENT_INGRESS: "rehearsal",
      ADMIN_APP_ORIGIN: "https://portfolio.example.invalid:55443",
    }),
  ).toBeUndefined();
});
