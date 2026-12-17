import { z } from "zod";

import { clearCachedAnswer } from "@/lib/ai/assistant";
import { aiErrorResponse, guardRateLimit } from "@/lib/ai/http";

const clearSchema = z.object({ cacheKey: z.string().regex(/^[a-f0-9]{64}$/) });

/** POST /api/ai/clear - delete one stored AI output from the cache. */
export async function POST(request: Request): Promise<Response> {
  const limited = await guardRateLimit(request, "ai-clear", 30);
  if (limited) return limited;

  const parsed = clearSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    const deleted = await clearCachedAnswer(parsed.data.cacheKey);
    return Response.json({ deleted });
  } catch (error) {
    return aiErrorResponse(error);
  }
}
