import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";

export function refreshPublicContent() {
  // Immediate expiry is required for unpublishing; SWR would expose a stale draft.
  revalidateTag("portfolio", { expire: 0 });
  revalidatePath("/en", "layout");
  revalidatePath("/tr", "layout");
}
