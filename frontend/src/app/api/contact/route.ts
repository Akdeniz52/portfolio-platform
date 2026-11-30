import { NextRequest, NextResponse } from "next/server";
import {
  contactClientAttribution,
  safeRetryAfter,
} from "@/lib/admin-client-attribution";

export const dynamic = "force-dynamic";

const MAX_BODY_BYTES = 32768;

function reply(body: unknown, status: number, retryAfter?: string) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(retryAfter ? { "Retry-After": retryAfter } : {}),
    },
  });
}

export async function POST(request: NextRequest) {
  const base = process.env.API_INTERNAL_BASE_URL;
  if (!base) return reply({ title: "Service temporarily unavailable." }, 503);

  const contentType = request.headers.get("content-type")?.split(";")[0].trim();
  if (contentType !== "application/json")
    return reply({ title: "Unsupported media type." }, 415);

  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY_BYTES)
    return reply({ title: "Request payload too large." }, 413);

  let body = "";
  const reader = request.body?.getReader();
  if (reader) {
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      size += next.value.length;
      if (size > MAX_BODY_BYTES) {
        await reader.cancel();
        return reply({ title: "Request payload too large." }, 413);
      }
      chunks.push(next.value);
    }
    body = Buffer.concat(chunks).toString("utf8");
  }

  try {
    JSON.parse(body);
  } catch {
    return reply({ title: "Invalid request." }, 400);
  }

  const lang = request.nextUrl.searchParams.get("lang") === "tr" ? "tr" : "en";
  const headers = new Headers({ "Content-Type": "application/json" });
  const gateway = process.env.ADMIN_GATEWAY_KEY;
  if (gateway && gateway.length >= 64 && gateway.trim() === gateway) {
    const attribution = contactClientAttribution(request.headers, process.env);
    if (attribution) {
      headers.set("X-Admin-Gateway", gateway);
      headers.set("X-Contact-Client", attribution);
    }
  }

  try {
    const upstream = await fetch(
      new URL(`/api/contact?lang=${lang}`, base),
      {
        method: "POST",
        headers,
        body,
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(50000),
      },
    );
    const payload = await upstream.json().catch(() => ({}));
    return reply(
      payload,
      upstream.status,
      upstream.status === 429
        ? safeRetryAfter(upstream.headers.get("retry-after"))
        : undefined,
    );
  } catch {
    return reply({ title: "Service temporarily unavailable." }, 503);
  }
}
