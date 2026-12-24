import {
  CreateAppointmentRequestSchema,
  ListAppointmentsQuerySchema,
} from "@dental/contracts";
import {
  createAppointmentTransactional,
  listAppointmentsForUser,
} from "@dental/db";
import { assertSameOrigin, requireAuth } from "@/lib/auth";
import {
  errorResponse,
  getClinicTimezone,
  handleRouteError,
  okResponse,
  parseJsonBody,
  zodErrorResponse,
} from "@/lib/http";
import { bookingRateLimiter } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    const url = new URL(request.url);
    const parsed = ListAppointmentsQuerySchema.safeParse({
      date: url.searchParams.get("date") ?? undefined,
      from: url.searchParams.get("from") ?? undefined,
      to: url.searchParams.get("to") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const appointments = await listAppointmentsForUser({
      userId: auth.user.id,
      role: auth.user.role,
      dentistProfileId: auth.user.dentistProfileId,
      date: parsed.data.date,
      from: parsed.data.from ? new Date(parsed.data.from) : undefined,
      to: parsed.data.to ? new Date(parsed.data.to) : undefined,
      status: parsed.data.status,
      clinicTimezone: getClinicTimezone(),
    });

    return okResponse(appointments, 200);
  } catch (err) {
    return handleRouteError(err);
  }
}

export async function POST(request: Request) {
  try {
    const csrfError = assertSameOrigin(request);
    if (csrfError) return csrfError;

    const auth = await requireAuth();
    if (!auth.ok) return auth.response;

    if (auth.user.role !== "PATIENT") {
      return errorResponse(
        "FORBIDDEN",
        "Only patient accounts can self-book appointments.",
        { status: 403 }
      );
    }

    const limit = bookingRateLimiter.check(`book:${auth.user.id}`);
    if (!limit.allowed) {
      return errorResponse(
        "RATE_LIMITED",
        "Too many booking attempts. Please wait a moment and try again.",
        { status: 429 }
      );
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = CreateAppointmentRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const rawIdempotencyKey = request.headers.get("idempotency-key")?.trim();
    const idempotencyKey =
      rawIdempotencyKey && rawIdempotencyKey.length <= 128
        ? rawIdempotencyKey
        : undefined;

    const result = await createAppointmentTransactional({
      patientId: auth.user.id,
      dentistId: parsed.data.dentistId,
      serviceId: parsed.data.serviceId,
      startsAt: new Date(parsed.data.startsAt),
      notes: parsed.data.notes,
      idempotencyKey,
      nowUtc: new Date(),
    });

    if (!result.ok) {
      return errorResponse(result.code, result.message, {
        details: result.details,
      });
    }

    return okResponse(result.data, result.created ? 201 : 200);
  } catch (err) {
    return handleRouteError(err);
  }
}
