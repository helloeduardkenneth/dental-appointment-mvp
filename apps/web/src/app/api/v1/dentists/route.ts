import { listActiveDentists } from "@dental/db";
import { handleRouteError, okResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const dentists = await listActiveDentists();
    return okResponse(dentists, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
