import { clientIp } from "./rate-limit";
import { checkRateLimitDb } from "./rate-limit-db";
import { AiServiceError } from "./service";

/** Shared HTTP helpers for the AI route handlers. */

export function rateLimitedResponse(retryAfterSeconds?: number): Response {
  return Response.json(
    {
      error: `Too many requests - please wait ${retryAfterSeconds ?? 60} seconds and try again.`,
    },
    {
      status: 429,
      headers: retryAfterSeconds ? { "Retry-After": String(retryAfterSeconds) } : undefined,
    },
  );
}

export async function guardRateLimit(
  request: Request,
  scope: string,
  max: number,
): Promise<Response | null> {
  const result = await checkRateLimitDb(`${scope}:${clientIp(request)}`, max);
  return result.allowed ? null : rateLimitedResponse(result.retryAfterSeconds);
}

export function aiErrorResponse(error: unknown): Response {
  if (error instanceof AiServiceError) {
    return Response.json({ error: error.userMessage }, { status: 503 });
  }
  console.error("AI route error:", error);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}
