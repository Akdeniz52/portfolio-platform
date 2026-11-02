import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
export function safeUrl(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\"))
    return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:"
      ? url.href
      : undefined;
  } catch {
    return undefined;
  }
}

// Mirror the API's public-channel boundary; never turn arbitrary social records into contact links.
export function publicSocialUrl(
  platform: string,
  value: string,
): string | undefined {
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port ||
      url.search ||
      url.hash
    )
      return undefined;
    const path = url.pathname.replace(/\/$/, "");
    const kind = platform.trim().toLowerCase();
    if (
      kind === "linkedin" &&
      ["linkedin.com", "www.linkedin.com"].includes(url.hostname) &&
      /^\/in\/[a-zA-Z0-9_-]+$/.test(path)
    )
      return url.href;
    if (
      kind === "github" &&
      ["github.com", "www.github.com"].includes(url.hostname) &&
      /^\/[a-zA-Z0-9_-]+$/.test(path)
    )
      return url.href;
  } catch {
    /* Malformed public links are omitted. */
  }
  return undefined;
}
