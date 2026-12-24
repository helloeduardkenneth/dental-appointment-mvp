import {
  CreateTimeBlockRequestSchema,
  ListTimeBlocksQuerySchema,
} from "@dental/contracts";
import {
  createTimeBlockTransactional,
  listTimeBlocksForDentist,
} from "@dental/db";
import { assertSameOrigin, requireRole } from "@/lib/auth";
import {
  errorResponse,
  getClinicTimezone,
  handleRouteError,
  okResponse,
  parseJsonBody,
  zodErrorResponse,
} from "@/lib/http";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const auth = await requireRole("DENTIST");
    if (!auth.ok) return auth.response;

    if (!auth.user.dentistProfileId) {
      return errorResponse("FORBIDDEN", "Dentist profile is missing.", {
        status: 403,
      });
    }

    const url = new URL(request.url);
    const parsed = ListTimeBlocksQuerySchema.safeParse({
      date: url.searchParams.get("date") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
    });
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const blocks = await listTimeBlocksForDentist({
      dentistProfileId: auth.user.dentistProfileId,
      date: parsed.data.date,
      from: parsed.data.from ? new Date(parsed.data.from) : undefined,
      to: parsed.data.to ? new Date(parsed.data.to) : undefined,
      clinicTimezone: getClinicTimezone(),
    });

    return okResponse(blocks, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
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

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = CreateTimeBlockRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const result = await createTimeBlockTransactional({
      dentistProfileId: auth.user.dentistProfileId,
      createdById: auth.user.id,
      startsAt: new Date(parsed.data.startsAt),
      endsAt: new Date(parsed.data.endsAt),
      type: parsed.data.type,
      reason: parsed.data.reason,
    });

    if (!result.ok) {
      return errorResponse(result.code, result.message, {
        details: result.details,
      });
    }

    return okResponse(result.data, 201);
  } catch (err) {
    return handleRouteError(err);
  }
}
