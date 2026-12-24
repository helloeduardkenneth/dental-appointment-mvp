import { z } from "zod";
import { getAppointmentByIdForUser } from "@dental/db";
import { requireAuth } from "@/lib/auth";
import { errorResponse, handleRouteError, okResponse } from "@/lib/http";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!UuidSchema.safeParse(id).success) {
      return errorResponse("NOT_FOUND", "Appointment not found.", { status: 404 });
    }

    const appointment = await getAppointmentByIdForUser({
      appointmentId: id,
      userId: auth.user.id,
      role: auth.user.role,
      dentistProfileId: auth.user.dentistProfileId,
    });

    if (!appointment) {
      return errorResponse("NOT_FOUND", "Appointment not found.", { status: 404 });
    }

    return okResponse(appointment, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
