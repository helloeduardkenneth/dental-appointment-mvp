import { z } from "zod";
import { RescheduleAppointmentRequestSchema } from "@dental/contracts";
import { rescheduleAppointmentTransactional } from "@dental/db";
import { assertSameOrigin, requireAuth } from "@/lib/auth";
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

    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!UuidSchema.safeParse(id).success) {
      return errorResponse("NOT_FOUND", "Appointment not found.", { status: 404 });
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = RescheduleAppointmentRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const result = await rescheduleAppointmentTransactional({
      appointmentId: id,
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      actorDentistProfileId: auth.user.dentistProfileId,
      newStartsAt: new Date(parsed.data.startsAt),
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
