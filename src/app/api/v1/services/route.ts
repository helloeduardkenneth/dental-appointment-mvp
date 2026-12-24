import { listActiveServices } from "@dental/db";
import { handleRouteError, okResponse } from "@/lib/http";

export const runtime = "nodejs";

export async function GET() {
  try {
    const services = await listActiveServices();
    return okResponse(services, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
