import { z } from "zod";

import { createStudyPlan } from "@/lib/ai/assistant";
import { aiErrorResponse, guardRateLimit } from "@/lib/ai/http";

const planSchema = z.object({
  courseId: z.string().min(1).max(64),
  days: z.number().int().min(1).max(30),
  hoursPerDay: z.number().min(0.5).max(12),
  refresh: z.boolean().optional(),
});

/** POST /api/ai/study-plan - day-by-day plan for a published course. */
export async function POST(request: Request): Promise<Response> {
  const limited = await guardRateLimit(request, "ai-plan", 4);
  if (limited) return limited;

  const parsed = planSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "Choose 1-30 days and 0.5-12 hours per day." },
      { status: 400 },
    );
  }

  try {
    return Response.json(
      await createStudyPlan(parsed.data.courseId, parsed.data.days, parsed.data.hoursPerDay, {
        refresh: parsed.data.refresh,
      }),
    );
  } catch (error) {
    return aiErrorResponse(error);
  }
}
