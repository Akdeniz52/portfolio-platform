// Pure request policy helpers: no session values or configuration are exported to client code.
export const ADMIN_RESOURCES = [
  "projects",
  "project-categories",
  "experiences",
  "education",
  "skills",
  "skill-categories",
  "profile",
  "social-links",
  "contact-messages",
  "settings",
  "dashboard",
] as const;
export type AdminResource = (typeof ADMIN_RESOURCES)[number];
export function allowedAdminPath(parts: string[]) {
  return (
    parts.length >= 1 &&
    parts.length <= 2 &&
    ADMIN_RESOURCES.includes(parts[0] as AdminResource) &&
    (parts.length === 1 ||
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        parts[1],
      ))
  );
}
export function trustedMutation(headers: Headers, expectedOrigin: string) {
  return (
    headers.get("origin") === expectedOrigin &&
    headers.get("x-admin-request") === "1" &&
    [null, "same-origin", "none"].includes(headers.get("sec-fetch-site")) &&
    headers.get("content-type")?.split(";")[0].trim() === "application/json"
  );
}
export function safeAdminReturn(locale: "en" | "tr") {
  return `/${locale}/admin`;
}
