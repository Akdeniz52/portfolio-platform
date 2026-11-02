export class AdminRequestError extends Error {
  constructor(
    public status: number,
    public fields: Record<string, string[]> = {},
    public signedOut = false,
  ) {
    super("Admin request failed");
  }
}
export async function adminRequest(
  path: string,
  method = "GET",
  data?: unknown,
) {
  try {
    const response = await fetch(`/api/admin/${path}`, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      headers:
        method === "GET"
          ? {}
          : { "Content-Type": "application/json", "X-Admin-Request": "1" },
      ...(method === "GET" ? {} : { body: JSON.stringify(data ?? {}) }),
      signal: AbortSignal.timeout(50000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new AdminRequestError(response.status, body.errors, body.signedOut);
    return body;
  } catch (error) {
    if (error instanceof AdminRequestError) throw error;
    throw new AdminRequestError(503);
  }
}
