import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import type { ApiErrorEnvelope, UserDto, UserRole } from "@dental/contracts";
import {
  createSessionRecord,
  findActiveSessionUserByTokenHash,
  revokeSessionByTokenHash,
} from "@dental/db";
import { errorResponse } from "./http";

export const SESSION_COOKIE_NAME = "dental_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = randomBytes(32).toString("base64url");
  return { rawToken, tokenHash: hashSessionToken(rawToken) };
}

export async function createSessionAndAttachCookie(
  userId: string,
  response: NextResponse
): Promise<void> {
  const { rawToken, tokenHash } = generateSessionToken();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await createSessionRecord({
    userId,
    tokenHash,
    expiresAt,
  });

  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: rawToken,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set({
    name: SESSION_COOKIE_NAME,
    value: "",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionContext(): Promise<{
  sessionId: string;
  tokenHash: string;
  user: UserDto;
} | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) {
    return null;
  }

  const tokenHash = hashSessionToken(rawToken);
  const active = await findActiveSessionUserByTokenHash(tokenHash, new Date());
  if (!active) {
    return null;
  }

  return {
    sessionId: active.sessionId,
    tokenHash,
    user: active.user,
  };
}

export async function requireAuth(): Promise<
  | { ok: true; sessionId: string; tokenHash: string; user: UserDto }
  | { ok: false; response: NextResponse<ApiErrorEnvelope> }
> {
  const session = await getSessionContext();
  if (!session) {
    return {
      ok: false,
      response: errorResponse("UNAUTHORIZED", "Authentication is required.", {
        status: 401,
      }),
    };
  }
  return { ok: true, ...session };
}

export async function requireRole(
  role: UserRole
): Promise<
  | { ok: true; sessionId: string; tokenHash: string; user: UserDto }
  | { ok: false; response: NextResponse<ApiErrorEnvelope> }
> {
  const auth = await requireAuth();
  if (!auth.ok) {
    return auth;
  }
  if (auth.user.role !== role) {
    return {
      ok: false,
      response: errorResponse(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        { status: 403 }
      ),
    };
  }
  return auth;
}

export async function revokeCurrentSession(tokenHash: string): Promise<void> {
  await revokeSessionByTokenHash(tokenHash, new Date());
}

/**
 * CSRF protection for mutating endpoints.
 *
 * Hosted deployments forward requests through a provider whose Host header is
 * not the public app origin, so this check does not compare Origin to Host.
 * Sec-Fetch-Site is a forbidden header that browsers set and pages cannot
 * override. same-origin or none is allowed; any other value is rejected.
 * When Sec-Fetch-Site is missing, Origin must be present and not null.
 */
export function assertSameOrigin(
  request: Request
): NextResponse<ApiErrorEnvelope> | null {
  const origin = request.headers.get("origin");
  if (origin === "null") {
    return errorResponse("FORBIDDEN", "Invalid Origin header.", { status: 403 });
  }

  if (origin !== null) {
    try {
      new URL(origin);
    } catch {
      return errorResponse("FORBIDDEN", "Invalid Origin header.", { status: 403 });
    }
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "same-origin" || secFetchSite === "none") {
    return null;
  }
  if (secFetchSite) {
    return errorResponse("FORBIDDEN", "Cross-origin request rejected.", {
      status: 403,
    });
  }

  if (origin === null) {
    return errorResponse(
      "FORBIDDEN",
      "Cross-origin request rejected (missing Origin and no same-origin fallback).",
      { status: 403 }
    );
  }

  return null;
}
