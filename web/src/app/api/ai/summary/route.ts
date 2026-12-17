import { z } from "zod";

import { summarizeUnit } from "@/lib/ai/assistant";
import { aiErrorResponse, guardRateLimit } from "@/lib/ai/http";

const summarySchema = z.object({
  unitId: z.string().min(1).max(64),
  refresh: z.boolean().optional(),
});

/** POST /api/ai/summary - summarize one published unit. */
export async function POST(request: Request): Promise<Response> {
  const limited = await guardRateLimit(request, "ai-summary", 8);
  if (limited) return limited;

  const parsed = summarySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Choose a unit first." }, { status: 400 });
  }

  try {
    return Response.json(
      await summarizeUnit(parsed.data.unitId, { refresh: parsed.data.refresh }),
    );
  } catch (error) {
    return aiErrorResponse(error);
  }
}
