import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

type Environment = Record<string, string | undefined>;
export function normalizeClientIp(value: string | null): string | undefined {
  if (!value || value !== value.trim() || /[%\[\],\s]/.test(value)) return;
  const version = isIP(value);
  if (version === 4) return value;
  if (version !== 6) return;
  const canonical = new URL(`http://[${value}]/`).hostname.slice(1, -1);
  const mapped = /^::ffff:([a-f0-9]+):([a-f0-9]+)$/.exec(canonical);
  if (!mapped) return canonical;
  const parts = mapped.slice(1).map((v) => parseInt(v, 16));
  return [parts[0] >> 8, parts[0] & 255, parts[1] >> 8, parts[1] & 255].join(
    ".",
  );
}

export function clientAttribution(
  headers: Headers,
  env: Environment,
): string | undefined {
  const secret = env.ADMIN_GATEWAY_KEY;
  if (!secret || secret.length < 64 || secret.trim() !== secret)
    throw new Error("Invalid admin gateway configuration");
  const mode = env.ADMIN_CLIENT_INGRESS ?? "unknown";
  if (mode === "unknown") return;
  if (mode !== "vercel" && mode !== "rehearsal")
    throw new Error("Invalid client ingress configuration");
  if (
    mode === "vercel" &&
    (env.VERCEL !== "1" || env.VERCEL_ENV !== "production")
  )
    throw new Error("Vercel production ingress required");
  const ip = normalizeClientIp(headers.get("x-forwarded-for"));
  if (!ip) return; // Missing/ambiguous identity keeps the backend's bounded unknown quota.
  if (mode === "rehearsal") {
    if (
      env.ADMIN_APP_ORIGIN !== "https://portfolio.example.invalid:55443" ||
      env.VERCEL === "1"
    )
      throw new Error("Isolated rehearsal ingress required");
    const supplied = headers.get("x-portfolio-rehearsal-identity") ?? "";
    const expected = createHmac("sha256", secret)
      .update("portfolio:rehearsal-ingress:v1\0" + ip)
      .digest("hex");
    if (
      !/^[a-f0-9]{64}$/.test(supplied) ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
    )
      return;
  }
  return (
    "v1:" +
    createHmac("sha256", secret)
      .update("portfolio:admin-login:client:v1\0" + ip)
      .digest("hex")
  );
}

export function contactClientAttribution(
  headers: Headers,
  env: Environment,
): string | undefined {
  const secret = env.ADMIN_GATEWAY_KEY;
  if (!secret || secret.length < 64 || secret.trim() !== secret) return;
  const mode = env.ADMIN_CLIENT_INGRESS ?? "unknown";
  if (mode !== "vercel") return;
  if (env.VERCEL !== "1" || env.VERCEL_ENV !== "production") return;
  const ip = normalizeClientIp(headers.get("x-forwarded-for"));
  if (!ip) return;
  return (
    "v1:" +
    createHmac("sha256", secret)
      .update("portfolio:contact:client:v1\0" + ip)
      .digest("hex")
  );
}

export function safeRetryAfter(value: string | null): string | undefined {
  return value && /^(?:[1-9]|[1-5][0-9]|60)$/.test(value) ? value : undefined;
}
