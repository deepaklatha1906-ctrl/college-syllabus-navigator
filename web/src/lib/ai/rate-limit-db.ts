import "server-only";

import { prisma } from "@/lib/prisma";

import type { RateLimitResult } from "./rate-limit";

/**
 * Shared rate limiter backed by Postgres (RateLimitHit), so the limit holds
 * across serverless instances where in-memory state is not shared.
 */
export async function checkRateLimitDb(
  key: string,
  max = 12,
  windowMs = 60_000,
): Promise<RateLimitResult> {
  const since = new Date(Date.now() - windowMs);

  // Keep the table small: drop this key's expired hits.
  await prisma.rateLimitHit.deleteMany({ where: { key, createdAt: { lt: since } } });

  const recent = await prisma.rateLimitHit.findMany({
    where: { key, createdAt: { gte: since } },
    orderBy: { createdAt: "asc" },
    select: { createdAt: true },
    take: max,
  });

  if (recent.length >= max) {
    const oldest = recent[0].createdAt.getTime();
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil((windowMs - (Date.now() - oldest)) / 1000),
    };
  }

  await prisma.rateLimitHit.create({ data: { key } });
  return { allowed: true };
}
