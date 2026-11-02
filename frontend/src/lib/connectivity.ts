import "server-only";

export async function checkConnectivity() {
  const baseUrl = process.env.API_INTERNAL_BASE_URL;
  if (!baseUrl) return { api: false, database: false };

  async function probe(path: string, expected: string) {
    try {
      const response = await fetch(new URL(path, baseUrl), {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      return response.ok && (await response.json()).status === expected;
    } catch {
      return false;
    }
  }

  const [api, database] = await Promise.all([
    probe("/health", "healthy"),
    probe("/health/ready", "ready"),
  ]);
  return { api, database };
}
