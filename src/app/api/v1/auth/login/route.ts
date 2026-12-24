import { createHash, timingSafeEqual } from "node:crypto";
import { LoginRequestSchema } from "@dental/contracts";
import {
  DEMO_PATIENT_EMAIL,
  ensureDemoPatientUser,
  findUserCredentialsByEmail,
} from "@dental/db";
import { assertSameOrigin, createSessionAndAttachCookie } from "@/lib/auth";
import {
  errorResponse,
  handleRouteError,
  okResponse,
  parseJsonBody,
  zodErrorResponse,
} from "@/lib/http";
import { dummyVerifyPassword, verifyPassword } from "@/lib/password";
import {
  authRateLimiter,
  getClientIp,
  loginAccountRateLimiter,
} from "@/lib/rate-limit";

export const runtime = "nodejs";

const STAFF_LOGIN_EMAIL = "dr.santos@dentalmvp.local";

function accessSecretMatches(
  password: string,
  secretName: "BRIGHTSHINE_STAFF_ACCESS" | "BRIGHTSHINE_DEMO_PATIENT_ACCESS"
): boolean {
  const secret = process.env[secretName]?.trim() ?? "";
  if (secret === "") {
    return false;
  }
  const given = createHash("sha256").update(password).digest();
  const expected = createHash("sha256").update(secret).digest();
  return timingSafeEqual(given, expected);
}

export async function POST(request: Request) {
  try {
    const csrfError = assertSameOrigin(request);
    if (csrfError) return csrfError;

    const ip = getClientIp(request);
    const ipLimit = authRateLimiter.check(`login:ip:${ip}`);
    if (!ipLimit.allowed) {
      return errorResponse(
        "RATE_LIMITED",
        "Too many login attempts. Please try again later.",
        { status: 429 }
      );
    }

    const parsedBody = await parseJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;

    const parsed = LoginRequestSchema.safeParse(parsedBody.body);
    if (!parsed.success) {
      return zodErrorResponse(parsed.error);
    }

    const normalizedEmail = parsed.data.email.trim().toLowerCase();
    // M-2: only CHECK the account limiter here; it is incremented on failed
    // password attempts only, so an attacker cannot lock a victim out with
    // successful (or unrelated) logins. Cleared on successful login.
    const accountKey = `login:acct:${normalizedEmail}`;
    const accountLimit = loginAccountRateLimiter.peek(accountKey);
    if (!accountLimit.allowed) {
      return errorResponse(
        "RATE_LIMITED",
        "Too many login attempts for this account. Please try again later.",
        { status: 429 }
      );
    }

    if (normalizedEmail === DEMO_PATIENT_EMAIL) {
      await ensureDemoPatientUser();
    }

    const record = await findUserCredentialsByEmail(normalizedEmail);
    if (!record || !record.isActive) {
      await dummyVerifyPassword(parsed.data.password);
      loginAccountRateLimiter.recordFailure(accountKey);
      return errorResponse("UNAUTHORIZED", "Invalid email or password.", {
        status: 401,
      });
    }

    const valid =
      (normalizedEmail === STAFF_LOGIN_EMAIL &&
        record.user.role === "DENTIST" &&
        accessSecretMatches(parsed.data.password, "BRIGHTSHINE_STAFF_ACCESS")) ||
      (normalizedEmail === DEMO_PATIENT_EMAIL &&
        record.user.role === "PATIENT" &&
        accessSecretMatches(parsed.data.password, "BRIGHTSHINE_DEMO_PATIENT_ACCESS")) ||
      (await verifyPassword(parsed.data.password, record.passwordHash));
    if (!valid) {
      loginAccountRateLimiter.recordFailure(accountKey);
      return errorResponse("UNAUTHORIZED", "Invalid email or password.", {
        status: 401,
      });
    }

    loginAccountRateLimiter.resetKey(accountKey);

    const response = okResponse({ user: record.user }, 200);
    await createSessionAndAttachCookie(record.user.id, response);
    return response;
  } catch (err) {
    return handleRouteError(err);
  }
}
