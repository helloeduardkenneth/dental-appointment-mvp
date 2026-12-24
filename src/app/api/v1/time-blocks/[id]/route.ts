import { z } from "zod";
import { UpdateTimeBlockRequestSchema } from "@dental/contracts";
import { deleteTimeBlock, updateTimeBlockTransactional } from "@dental/db";
import { assertSameOrigin, requireRole } from "@/lib/auth";
import {
  errorResponse,
  handleRouteError,
  noContentResponse,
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
      return errorResponse("NOT_FOUND", "Time block not found.", { status: 404 });
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = UpdateTimeBlockRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const result = await updateTimeBlockTransactional({
      timeBlockId: id,
      dentistProfileId: auth.user.dentistProfileId,
      startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : undefined,
      endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : undefined,
      type: parsed.data.type,
      reason: parsed.data.reason,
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

export async function DELETE(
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
      return errorResponse("NOT_FOUND", "Time block not found.", { status: 404 });
    }

    const deleted = await deleteTimeBlock({
      timeBlockId: id,
      dentistProfileId: auth.user.dentistProfileId,
    });

    if (!deleted) {
      return errorResponse("NOT_FOUND", "Time block not found.", { status: 404 });
    }

    return noContentResponse();
  } catch (err) {
    return handleRouteError(err);
  }
}
