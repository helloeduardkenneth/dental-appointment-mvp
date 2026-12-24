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

function getConfiguredAppHost(): string | null {
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL;
  if (!configuredAppUrl) return null;
  try {
    return new URL(configuredAppUrl).host;
  } catch {
    return null;
  }
}

function hostMatchesApp(candidateHost: string, request: Request): boolean {
  const requestHost = request.headers.get("host");
  const configuredHost = getConfiguredAppHost();
  return (
    (requestHost !== null && candidateHost === requestHost) ||
    (configuredHost !== null && candidateHost === configuredHost)
  );
}

/**
 * CSRF protection for mutating endpoints.
 *
 * 1. If an `Origin` header is present, its host must match the request `Host`
 *    header (or the configured NEXT_PUBLIC_APP_URL host); otherwise 403.
 *    `Origin: null` (sandboxed frames, some redirects) is rejected.
 * 2. If `Origin` is absent (M-3), the request is allowed ONLY if:
 *    - `Sec-Fetch-Site` is "same-origin" or "none", OR
 *    - `Referer` is present and its host matches `Host` / NEXT_PUBLIC_APP_URL.
 *    Otherwise the request is rejected with 403 FORBIDDEN (fail closed).
 */
export function assertSameOrigin(
  request: Request
): NextResponse<ApiErrorEnvelope> | null {
  const origin = request.headers.get("origin");

  if (origin !== null) {
    let originHost: string;
    try {
      originHost = new URL(origin).host;
    } catch {
      return errorResponse("FORBIDDEN", "Invalid Origin header.", { status: 403 });
    }
    if (!hostMatchesApp(originHost, request)) {
      return errorResponse("FORBIDDEN", "Cross-origin request rejected.", {
        status: 403,
      });
    }
    return null;
  }

  const secFetchSite = request.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (secFetchSite === "same-origin" || secFetchSite === "none") {
    return null;
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      const refererHost = new URL(referer).host;
      if (refererHost && hostMatchesApp(refererHost, request)) {
        return null;
      }
    } catch {
      // fall through to rejection
    }
  }

  return errorResponse(
    "FORBIDDEN",
    "Cross-origin request rejected (missing Origin and no same-origin fallback).",
    { status: 403 }
  );
}
