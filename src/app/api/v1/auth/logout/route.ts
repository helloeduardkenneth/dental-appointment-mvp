import {
  assertSameOrigin,
  clearSessionCookie,
  requireAuth,
  revokeCurrentSession,
} from "@/lib/auth";
import { handleRouteError, noContentResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const csrfError = assertSameOrigin(request);
    if (csrfError) return csrfError;

    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    await revokeCurrentSession(auth.tokenHash);
    const response = noContentResponse();
    clearSessionCookie(response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
