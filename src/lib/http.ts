import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import type { ZodError } from "zod";
import {
  ERROR_HTTP_STATUS,
  type ApiErrorEnvelope,
  type ApiSuccessEnvelope,
  type ErrorCode,
} from "@dental/contracts";
import { CLINIC_TIMEZONE } from "@dental/domain";
import { isPgExclusionViolation, isPrismaUniqueViolation } from "@dental/db";

export function getClinicTimezone(): string {
  return process.env.CLINIC_TIMEZONE || CLINIC_TIMEZONE;
}

export function okResponse<T>(
  data: T,
  status: number = 200,
  requestId: string = randomUUID()
): NextResponse<ApiSuccessEnvelope<T>> {
  return NextResponse.json(
    {
      data,
      meta: {
        requestId,
        clinicTimezone: getClinicTimezone(),
      },
    },
    { status }
  );
}

export function noContentResponse(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function errorResponse(
  code: ErrorCode,
  message: string,
  options?: {
    status?: number;
    details?: Record<string, unknown>;
    requestId?: string;
  }
): NextResponse<ApiErrorEnvelope> {
  const status = options?.status ?? ERROR_HTTP_STATUS[code];
  const requestId = options?.requestId ?? randomUUID();

  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.details ? { details: options.details } : {}),
        requestId,
      },
    },
    { status }
  );
}

export function zodErrorResponse(
  error: ZodError,
  requestId: string = randomUUID()
): NextResponse<ApiErrorEnvelope> {
  const flattened = error.flatten();
  return errorResponse("VALIDATION_ERROR", "Request validation failed.", {
    status: 400,
    details: {
      fieldErrors: flattened.fieldErrors,
      formErrors: flattened.formErrors,
    },
    requestId,
  });
}

export async function parseJsonBody(
  request: Request
): Promise<{ ok: true; body: unknown } | { ok: false; response: NextResponse<ApiErrorEnvelope> }> {
  try {
    const body = await request.json();
    return { ok: true, body };
  } catch {
    return {
      ok: false,
      response: errorResponse("VALIDATION_ERROR", "Request body must be valid JSON.", {
        status: 400,
      }),
    };
  }
}

export function handleRouteError(
  err: unknown,
  requestId: string = randomUUID()
): NextResponse<ApiErrorEnvelope> {
  if (isPgExclusionViolation(err)) {
    return errorResponse(
      "SLOT_CONFLICT",
      "This time slot is no longer available.",
      {
        status: 409,
        details: { conflictType: "APPOINTMENT" },
        requestId,
      }
    );
  }

  if (isPrismaUniqueViolation(err, "email")) {
    return errorResponse(
      "DUPLICATE_EMAIL",
      "An account with this email address already exists.",
      { status: 409, requestId }
    );
  }

  console.error(`[API Error ${requestId}]`, err);
  return errorResponse(
    "INTERNAL_ERROR",
    "An unexpected internal error occurred.",
    { status: 500, requestId }
  );
}
