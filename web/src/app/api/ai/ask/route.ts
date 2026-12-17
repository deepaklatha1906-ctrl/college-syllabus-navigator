import { z } from "zod";

import { answerQuestion } from "@/lib/ai/assistant";
import { aiErrorResponse, guardRateLimit } from "@/lib/ai/http";

const askSchema = z.object({
  question: z.string().trim().min(3).max(500),
  // Regenerate: drop the cached answer for this question first.
  refresh: z.boolean().optional(),
});

/** POST /api/ai/ask - grounded answer over the published syllabus. */
export async function POST(request: Request): Promise<Response> {
  const limited = await guardRateLimit(request, "ai-ask", 12);
  if (limited) return limited;

  const parsed = askSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Ask a question between 3 and 500 characters." }, { status: 400 });
  }

  try {
    return Response.json(
      await answerQuestion(parsed.data.question, { refresh: parsed.data.refresh }),
    );
  } catch (error) {
    return aiErrorResponse(error);
  }
}
