// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/contact/route";
import { validateDeploymentEnvironment } from "../scripts/validate-deployment-env.mjs";

const GATEWAY_KEY = "g".repeat(64);
const validBody = JSON.stringify({
  name: "Jane Doe",
  email: "jane@example.test",
  subject: "Contact BFF",
  message: "Testing contact route forwarding and verified attribution.",
  website: "",
  turnstileToken: "token-123",
});

function makeRequest(
  body: string = validBody,
  headers: Record<string, string> = {},
  lang = "en",
) {
  return new NextRequest(`https://portfolio.example.invalid/api/contact?lang=${lang}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body,
  });
}

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("contact BFF route (/api/contact)", () => {
  it("forwards verified Vercel client attribution with gateway key and returns 201", async () => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "https://api.example.invalid");
    vi.stubEnv("ADMIN_GATEWAY_KEY", GATEWAY_KEY);
    vi.stubEnv("ADMIN_CLIENT_INGRESS", "vercel");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");

    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ message: "Kaydedildi" }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetcher);

    const res = await POST(
      makeRequest(validBody, { "x-forwarded-for": "198.51.100.14" }, "tr"),
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("cache-control")).toBe("no-store");

    const [url, init] = fetcher.mock.calls[0];
    expect(String(url)).toBe("https://api.example.invalid/api/contact?lang=tr");
    const sentHeaders = init.headers as Headers;
    expect(sentHeaders.get("x-admin-gateway")).toBe(GATEWAY_KEY);
    expect(sentHeaders.get("x-contact-client")).toMatch(/^v1:[0-9a-f]{64}$/);
  });

  it("never attaches contact attribution when ingress is unverified or x-forwarded-for is ambiguous", async () => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "https://api.example.invalid");
    vi.stubEnv("ADMIN_GATEWAY_KEY", GATEWAY_KEY);
    vi.stubEnv("ADMIN_CLIENT_INGRESS", "unknown");

    const fetcher = vi
      .fn()
      .mockImplementation(
        async () => new Response(JSON.stringify({ message: "ok" }), { status: 201 }),
      );
    vi.stubGlobal("fetch", fetcher);

    await POST(makeRequest(validBody, { "x-forwarded-for": "198.51.100.14" }));
    const headersUnknown = fetcher.mock.calls[0][1].headers as Headers;
    expect(headersUnknown.get("x-contact-client")).toBeNull();
    expect(headersUnknown.get("x-admin-gateway")).toBeNull();

    vi.stubEnv("ADMIN_CLIENT_INGRESS", "vercel");
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("VERCEL_ENV", "production");
    await POST(
      makeRequest(validBody, {
        "x-forwarded-for": "198.51.100.14, 203.0.113.5",
      }),
    );
    const headersComma = fetcher.mock.calls[1][1].headers as Headers;
    expect(headersComma.get("x-contact-client")).toBeNull();
  });

  it("propagates 429 Retry-After, 400 validation errors, and 503 fail-closed on upstream failure", async () => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "https://api.example.invalid");

    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ title: "Too many requests" }), {
            status: 429,
            headers: { "Retry-After": "45" },
          }),
        )
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({ errors: { turnstile: ["Expired"] } }),
            { status: 400 },
          ),
        )
        .mockRejectedValueOnce(new Error("upstream down")),
    );

    const rate = await POST(makeRequest());
    expect(rate.status).toBe(429);
    expect(rate.headers.get("retry-after")).toBe("45");

    const invalid = await POST(makeRequest());
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toEqual({ errors: { turnstile: ["Expired"] } });

    const down = await POST(makeRequest());
    expect(down.status).toBe(503);
  });

  it("rejects non-JSON, malformed JSON, and oversized payloads before calling upstream", async () => {
    vi.stubEnv("API_INTERNAL_BASE_URL", "https://api.example.invalid");
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);

    const wrongType = await POST(
      new NextRequest("https://portfolio.example.invalid/api/contact", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: validBody,
      }),
    );
    expect(wrongType.status).toBe(415);

    const badJson = await POST(makeRequest("{broken"));
    expect(badJson.status).toBe(400);

    const huge = await POST(makeRequest(`{"message":"${"a".repeat(33000)}"}`));
    expect(huge.status).toBe(413);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("production deployment env validation for Turnstile", () => {
  const baseEnv = {
    ADMIN_CLIENT_INGRESS: "vercel",
    VERCEL: "1",
    VERCEL_ENV: "production",
    SITE_URL: "https://portfolio.example.invalid",
    ADMIN_APP_ORIGIN: "https://portfolio.example.invalid",
    API_INTERNAL_BASE_URL: "https://api.example.invalid",
    NEXT_PUBLIC_API_BASE_URL: "https://api.example.invalid",
    ADMIN_GATEWAY_KEY: GATEWAY_KEY,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x4AAAAAAA_real_shape_site_key",
  };

  it("accepts a real-shaped production site key", () => {
    expect(() => validateDeploymentEnvironment(baseEnv)).not.toThrow();
  });

  it.each([
    "",
    "   ",
    "short",
    "1x00000000000000000000AA",
    "2x00000000000000000000AB",
    "3x00000000000000000000FF",
    "REPLACE_SITE_KEY_HERE",
    "YOUR-TURNSTILE-KEY",
  ])("rejects missing, placeholder, or Cloudflare test site key '%s'", (badKey) => {
    expect(() =>
      validateDeploymentEnvironment({
        ...baseEnv,
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: badKey,
      }),
    ).toThrow(/NEXT_PUBLIC_TURNSTILE_SITE_KEY/);
  });
});
