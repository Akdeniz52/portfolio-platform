import "server-only";
import { cookies, headers as requestHeaders } from "next/headers";
import { clientAttribution } from "./admin-client-attribution";
import { redirect } from "next/navigation";
import type { Locale } from "./i18n";

export class AdminError extends Error {
  constructor(public status: number) {
    super("Administrator request failed");
  }
}
export function adminOrigin() {
  const origin = process.env.ADMIN_APP_ORIGIN;
  if (!origin) throw new Error("ADMIN_APP_ORIGIN is required");
  const url = new URL(origin);
  if (
    url.origin !== origin ||
    (url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(url.hostname)
      ))
  )
    throw new Error("ADMIN_APP_ORIGIN must be HTTPS or local loopback HTTP");
  return origin;
}
export function sessionCookie() {
  const secure = adminOrigin().startsWith("https:");
  return {
    name: secure ? "__Host-portfolio-admin" : "portfolio-admin-dev",
    options: { httpOnly: true, secure, sameSite: "strict" as const, path: "/" },
  };
}
export async function sessionToken() {
  return (await cookies()).get(sessionCookie().name)?.value;
}
export async function adminFetch(
  path: string,
  init: RequestInit = {},
  token?: string,
) {
  const base = process.env.API_INTERNAL_BASE_URL;
  if (!base) throw new AdminError(503);
  const headers = new Headers({ "Content-Type": "application/json" });
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (path === "session" && init.method === "POST") {
    const gateway = process.env.ADMIN_GATEWAY_KEY;
    if (!gateway || gateway.length < 64) throw new AdminError(503);
    headers.set("X-Admin-Gateway", gateway);
    const attribution = clientAttribution(await requestHeaders(), process.env);
    if (attribution) headers.set("X-Admin-Client", attribution);
  }
  try {
    return await fetch(new URL(`/api/admin/${path}`, base), {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(45000),
      redirect: "error",
    });
  } catch {
    throw new AdminError(503);
  }
}
export async function requireAdmin(locale: Locale) {
  const token = await sessionToken();
  if (!token) redirect(`/${locale}/admin/login`);
  const response = await adminFetch("session", {}, token);
  if (response.status === 401 || response.status === 403)
    redirect(`/${locale}/admin/login?expired=1`);
  if (!response.ok) throw new AdminError(response.status);
  return token;
}
export async function adminData<T>(path: string, locale: Locale): Promise<T> {
  const token = await requireAdmin(locale);
  const response = await adminFetch(path, {}, token);
  if (!response.ok) throw new AdminError(response.status);
  return response.json() as Promise<T>;
}
