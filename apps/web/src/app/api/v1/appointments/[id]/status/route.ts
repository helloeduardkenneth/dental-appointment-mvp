import { z } from "zod";
import { UpdateAppointmentStatusRequestSchema } from "@dental/contracts";
import { updateAppointmentStatusTransactional } from "@dental/db";
import { assertSameOrigin, requireRole } from "@/lib/auth";
import {
  errorResponse,
  handleRouteError,
  okResponse,
  parseJsonBody,
  zodErrorResponse,
} from "@/lib/http";

export const runtime = "nodejs";

const UuidSchema = z.string().uuid();

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const csrfError = assertSameOrigin(request);
    if (csrfError) return csrfError;

    const auth = await requireRole("DENTIST");
    if (!auth.ok) return auth.response;

    if (!auth.user.dentistProfileId) {
      return errorResponse("FORBIDDEN", "Dentist profile is missing.", {
        status: 403,
      });
    }

    const { id } = await context.params;
    if (!UuidSchema.safeParse(id).success) {
      return errorResponse("NOT_FOUND", "Appointment not found.", { status: 404 });
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = UpdateAppointmentStatusRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const result = await updateAppointmentStatusTransactional({
      appointmentId: id,
      dentistProfileId: auth.user.dentistProfileId,
      actorUserId: auth.user.id,
      nextStatus: parsed.data.status,
      reason: parsed.data.reason,
      expectedVersion: parsed.data.version,
      nowUtc: new Date(),
    });

    if (!result.ok) {
      return errorResponse(result.code, result.message, {
        details: result.details,
      });
    }

    return okResponse(result.data, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
