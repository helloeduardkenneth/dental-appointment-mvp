import { requireAuth } from "@/lib/auth";
import { handleRouteError, okResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    return okResponse({ user: auth.user }, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
