import { describe, expect, it, vi } from "vitest";
import { contactSchema, submitContact, parseRetryAfter } from "@/lib/contact";
import { dictionaries } from "@/lib/i18n";
const valid = {
  name: " Test Visitor ",
  email: "visitor@example.test",
  subject: "An enquiry",
  message: "A sufficiently long message.",
  website: "",
};
describe("contact validation", () => {
  it.each(["en", "tr"] as const)(
    "trims input and localizes errors in %s",
    (locale) => {
      const schema = contactSchema(dictionaries[locale]);
      expect(schema.parse(valid).name).toBe("Test Visitor");
      const result = schema.safeParse({ ...valid, email: "invalid" });
      expect(result.success).toBe(false);
      if (!result.success)
        expect(result.error.issues[0].message).toBe(
          dictionaries[locale].emailError,
        );
    },
  );
  it.each([
    ["name", "x"],
    ["name", "x".repeat(101)],
    ["subject", "ab"],
    ["subject", "x".repeat(201)],
    ["message", "short"],
    ["message", "x".repeat(5001)],
    ["email", "x".repeat(255)],
    ["name", "a\u0000b"],
    ["message", "invalid\u0085control"],
  ])("rejects invalid %s", (key, value) => {
    expect(
      contactSchema(dictionaries.en).safeParse({ ...valid, [key]: value })
        .success,
    ).toBe(false);
  });
  it("allows multiline message and passes honeypot through to authoritative backend", () => {
    expect(
      contactSchema(dictionaries.en).parse({
        ...valid,
        message: "Line one\nLine two\twith tabs",
        website: "bot",
      }).website,
    ).toBe("bot");
  });
});
describe("contact HTTP outcomes", () => {
  function setup(status: number, body = {}, headers = {}) {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://localhost:5080");
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify(body), { status, headers }),
      );
    vi.stubGlobal("fetch", fetcher);
    return fetcher;
  }
  it("only confirms 201 and preserves language, honeypot and omit-credentials", async () => {
    const fetcher = setup(201);
    await submitContact(valid, "tr", new AbortController().signal);
    expect(fetcher).toHaveBeenCalledWith(
      "http://localhost:5080/api/contact?lang=tr",
      expect.objectContaining({
        credentials: "omit",
        body: JSON.stringify(valid),
      }),
    );
  });
  it.each([
    [200, "rejected"],
    [400, "validation"],
    [413, "rejected"],
    [415, "rejected"],
    [429, "rate"],
    [500, "unavailable"],
    [503, "unavailable"],
  ])("handles HTTP %s without false success", async (status, kind) => {
    setup(Number(status));
    await expect(
      submitContact(valid, "en", new AbortController().signal),
    ).rejects.toMatchObject({ kind });
  });
  it("normalizes backend field names", async () => {
    setup(400, { errors: { Email: ["Invalid"] } });
    await expect(
      submitContact(valid, "en", new AbortController().signal),
    ).rejects.toMatchObject({ fields: { email: ["Invalid"] } });
  });
  it("handles Retry-After seconds and dates", async () => {
    setup(429, {}, { "Retry-After": "42" });
    await expect(
      submitContact(valid, "en", new AbortController().signal),
    ).rejects.toMatchObject({ retrySeconds: 42 });
    expect(
      parseRetryAfter(
        "Thu, 15 Oct 2026 10:00:30 GMT",
        Date.parse("2026-10-15T10:00:00Z"),
      ),
    ).toBe(30);
    expect(parseRetryAfter("invalid")).toBeUndefined();
  });
  it("separates network failure from timeout; never retries automatically", async () => {
    setup(201);
    const fetcher = vi.fn().mockRejectedValue(new TypeError("offline"));
    vi.stubGlobal("fetch", fetcher);
    await expect(
      submitContact(valid, "en", new AbortController().signal),
    ).rejects.toMatchObject({ kind: "network" });
    const controller = new AbortController();
    controller.abort();
    await expect(
      submitContact(valid, "en", controller.signal),
    ).rejects.toMatchObject({ kind: "timeout" });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});
