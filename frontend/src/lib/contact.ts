import { z } from "zod";
import type { Dictionary, Locale } from "./i18n";
import type { ContactRequest } from "./models";

function noControls(value: string, multiline = false) {
  return [...value].every((char) => {
    const code = char.charCodeAt(0);
    return (
      !(code < 32 || (code >= 127 && code <= 159)) ||
      (multiline && "\n\r\t".includes(char))
    );
  });
}
export function contactSchema(t: Dictionary) {
  return z.object({
    name: z
      .string()
      .trim()
      .min(2, t.nameError)
      .max(100, t.nameError)
      .refine((v) => noControls(v), t.controlsError),
    email: z
      .string()
      .trim()
      .min(3, t.emailError)
      .max(254, t.emailError)
      .email(t.emailError)
      .refine((v) => noControls(v), t.controlsError),
    subject: z
      .string()
      .trim()
      .min(3, t.subjectError)
      .max(200, t.subjectError)
      .refine((v) => noControls(v), t.controlsError),
    message: z
      .string()
      .trim()
      .min(10, t.messageError)
      .max(5000, t.messageError)
      .refine((v) => noControls(v, true), t.controlsError),
    website: z.string(),
  });
}
export class ContactError extends Error {
  constructor(
    public kind:
      | "validation"
      | "rate"
      | "unavailable"
      | "network"
      | "timeout"
      | "rejected",
    public fields: Record<string, string[]> = {},
    public retrySeconds?: number,
  ) {
    super(kind);
  }
}
export function parseRetryAfter(
  value: string | null,
  now = Date.now(),
): number | undefined {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value)
    ? Number(value)
    : Math.ceil((Date.parse(value) - now) / 1000);
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds, 86400)
    : undefined;
}
export async function submitContact(
  data: ContactRequest,
  locale: Locale,
  signal: AbortSignal,
) {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (!base) throw new ContactError("unavailable");
  let response: Response;
  try {
    response = await fetch(
      `${base.replace(/\/$/, "")}/api/contact?lang=${locale}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        signal,
        credentials: "omit",
        cache: "no-store",
      },
    );
  } catch {
    throw new ContactError(signal.aborted ? "timeout" : "network");
  }
  if (response.status === 201) return;
  if (response.status === 400) {
    const problem: unknown = await response.json().catch(() => null);
    const fields: Record<string, string[]> = {};
    if (
      problem &&
      typeof problem === "object" &&
      "errors" in problem &&
      problem.errors &&
      typeof problem.errors === "object"
    ) {
      for (const [key, values] of Object.entries(problem.errors)) {
        if (
          Array.isArray(values) &&
          values.every((value) => typeof value === "string")
        )
          fields[key.toLowerCase()] = values;
      }
    }
    throw new ContactError("validation", fields);
  }
  if (response.status === 429)
    throw new ContactError(
      "rate",
      {},
      parseRetryAfter(response.headers.get("Retry-After")),
    );
  if (response.status >= 500) throw new ContactError("unavailable");
  throw new ContactError("rejected");
}
