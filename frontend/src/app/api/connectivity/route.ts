import { checkConnectivity } from "@/lib/connectivity";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await checkConnectivity();
  return Response.json(status, {
    status: status.api && status.database ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
