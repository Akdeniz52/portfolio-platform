import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import {
  adminFetch,
  adminOrigin,
  sessionCookie,
  sessionToken,
} from "@/lib/admin-server";
import { allowedAdminPath, trustedMutation } from "@/lib/admin-security";
import { refreshPublicContent } from "@/lib/admin-revalidation";
import { safeRetryAfter } from "@/lib/admin-client-attribution";

export const dynamic = "force-dynamic";
const privateHeaders = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
};
const reply = (body: unknown, status = 200, retryAfter?: string) =>
  NextResponse.json(body, {
    status,
    headers: {
      ...privateHeaders,
      ...(retryAfter && { "Retry-After": retryAfter }),
    },
  });
type Context = { params: Promise<{ path: string[] }> };
async function handle(request: NextRequest, context: Context) {
  const parts = (await context.params).path;
  const route = parts.join("/");
  const method = request.method;
  const mutation = method !== "GET";
  try {
    if (mutation && !trustedMutation(request.headers, adminOrigin()))
      return reply({ error: "csrf" }, 403);
    const isSession = route === "session";
    const isRefresh = route === "refresh";
    if (!(isSession || isRefresh || allowedAdminPath(parts)))
      return reply({ error: "not-found" }, 404);
    if (
      (isSession && !["POST", "GET", "DELETE"].includes(method)) ||
      (isRefresh && method !== "POST")
    )
      return reply({ error: "method" }, 405);
    if (Number(request.headers.get("content-length") ?? 0) > 262144)
      return reply({ error: "too-large" }, 413);
    let body: string | undefined;
    if (mutation) {
      const reader = request.body?.getReader();
      if (reader) {
        const chunks: Uint8Array[] = [];
        let size = 0;
        while (true) {
          const next = await reader.read();
          if (next.done) break;
          size += next.value.length;
          if (size > 262144) {
            await reader.cancel();
            return reply({ error: "too-large" }, 413);
          }
          chunks.push(next.value);
        }
        body = Buffer.concat(chunks).toString("utf8");
        try {
          JSON.parse(body);
        } catch {
          return reply({ error: "invalid-request" }, 400);
        }
      }
    }
    const token = await sessionToken();
    if (isSession && method === "DELETE") {
      const revoked = token
        ? await adminFetch("session", { method: "DELETE" }, token)
        : null;
      const cookie = sessionCookie();
      (await cookies()).set(cookie.name, "", { ...cookie.options, maxAge: 0 });
      const confirmed =
        !revoked || revoked.ok || [401, 403].includes(revoked.status);
      return reply(
        { signedOut: true, revoked: confirmed },
        confirmed ? 200 : 503,
      );
    }
    if (!(isSession && method === "POST")) {
      if (!token) return reply({ error: "unauthenticated" }, 401);
      const verified = await adminFetch("session", {}, token);
      if (!verified.ok)
        return reply(
          { error: verified.status === 403 ? "forbidden" : "session-expired" },
          verified.status,
        );
    }
    if (isRefresh) {
      refreshPublicContent();
      return reply({ refreshed: true });
    }
    const query = new URLSearchParams();
    for (const key of ["page", "pageSize", "isRead", "version", "lang"]) {
      const value = request.nextUrl.searchParams.get(key);
      if (value !== null) query.set(key, value);
    }
    const suffix = query.size ? `?${query}` : "";
    // Session has no forwarded query parameters; login JSON is never returned to the browser.
    const response = await adminFetch(
      route + (isSession ? "" : suffix),
      { method, ...(body ? { body } : {}) },
      token,
    );
    if (!response.ok) {
      if (isSession)
        return reply(
          {
            error:
              response.status === 401
                ? "credentials"
                : response.status === 429
                  ? "rate-limit"
                  : "unavailable",
          },
          response.status,
          response.status === 429
            ? safeRetryAfter(response.headers.get("retry-after"))
            : undefined,
        );
      const detail = await response.json().catch(() => ({}));
      return reply(
        {
          error: "request-failed",
          errors: detail.errors ?? {},
          title: detail.title,
        },
        response.status,
      );
    }
    if (isSession && method === "POST") {
      const grant = (await response.json()) as {
        token: string;
        expiresAt: string;
      };
      if (
        !/^[A-Fa-f0-9]{64}$/.test(grant.token) ||
        !Number.isFinite(Date.parse(grant.expiresAt))
      )
        throw new Error("Invalid session grant");
      const cookie = sessionCookie();
      (await cookies()).set(cookie.name, grant.token, {
        ...cookie.options,
        expires: new Date(grant.expiresAt),
      });
      return reply({ signedIn: true });
    }
    const data = response.status === 204 ? null : await response.json();
    if (mutation && parts[0] !== "contact-messages") {
      try {
        refreshPublicContent();
      } catch {
        return reply({ saved: true, refreshed: false, data }, 200);
      }
    }
    return reply(
      mutation ? { saved: true, refreshed: true, data } : data,
      response.status === 201 ? 201 : 200,
    );
  } catch {
    if (route === "session" && method === "DELETE") {
      const cookie = sessionCookie();
      (await cookies()).set(cookie.name, "", { ...cookie.options, maxAge: 0 });
      return reply({ signedOut: true, revoked: false }, 503);
    }
    return reply({ error: "unavailable" }, 503);
  }
}
export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
