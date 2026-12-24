import type { ApiErrorEnvelope, ApiSuccessEnvelope, ErrorCode } from "@dental/contracts";

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details?: Record<string, unknown>;
  readonly requestId?: string;

  constructor(params: {
    status: number;
    code: ErrorCode;
    message: string;
    details?: Record<string, unknown>;
    requestId?: string;
  }) {
    super(params.message);
    this.name = "ApiClientError";
    this.status = params.status;
    this.code = params.code;
    this.details = params.details;
    this.requestId = params.requestId;
  }
}

export async function apiFetch<T>(
  path: string,
  options?: RequestInit
): Promise<T> {
  const headers = new Headers(options?.headers);
  if (options?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers,
  });

  if (response.status === 204) {
    return undefined as T;
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiClientError({
      status: response.status,
      code: "INTERNAL_ERROR",
      message: "Unexpected response from server. Please try again.",
    });
  }

  if (!response.ok) {
    const errBody = (json as Partial<ApiErrorEnvelope>)?.error;
    throw new ApiClientError({
      status: response.status,
      code: errBody?.code ?? "INTERNAL_ERROR",
      message: errBody?.message ?? "Something went wrong. Please try again.",
      details: errBody?.details,
      requestId: errBody?.requestId,
    });
  }

  return (json as ApiSuccessEnvelope<T>).data;
}
