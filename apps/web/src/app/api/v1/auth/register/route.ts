import { RegisterRequestSchema } from "@dental/contracts";
import { createPatientUser } from "@dental/db";
import { assertSameOrigin, createSessionAndAttachCookie } from "@/lib/auth";
import {
  errorResponse,
  handleRouteError,
  okResponse,
  parseJsonBody,
  zodErrorResponse,
} from "@/lib/http";
import { hashPassword } from "@/lib/password";
import { authRateLimiter, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const csrfError = assertSameOrigin(request);
    if (csrfError) return csrfError;

    const ip = getClientIp(request);
    const limit = authRateLimiter.check(`register:${ip}`);
    if (!limit.allowed) {
      return errorResponse("RATE_LIMITED", "Too many registration attempts. Please try again later.", {
        status: 429,
      });
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = RegisterRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = await createPatientUser({
      name: parsed.data.name,
      email: parsed.data.email,
      passwordHash,
      phone: parsed.data.phone,
    });

    const response = okResponse({ user }, 201);
    await createSessionAndAttachCookie(user.id, response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
