import "server-only";

import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

import type { RetrievedChunk } from "./assistant-types";
import { buildContext, cacheKey, citedSources, contentHash, toVectorLiteral } from "./rag-utils";
import { AiServiceError, chat, embedTexts } from "./service";

/**
 * AI study assistant: retrieval-augmented answers, unit summaries and study
 * plans. Answers are grounded in ContentChunk rows of PUBLISHED syllabus
 * versions and cached in AiAnswerCache keyed by content fingerprint.
 */

const TOP_K = 8;

export type { RetrievedChunk } from "./assistant-types";

export type AskAnswer = {
  answer: string;
  sources: RetrievedChunk[];
  cached: boolean;
  model: string | null;
  cacheKey: string;
};

export type GenerateOptions = { refresh?: boolean };

/** Drop a stored answer so the next request regenerates it. */
export async function clearCachedAnswer(cacheKey: string): Promise<number> {
  if (!/^[a-f0-9]{64}$/.test(cacheKey)) {
    throw new AiServiceError("Invalid cache key", "Nothing to delete.");
  }
  const result = await prisma.aiAnswerCache.deleteMany({ where: { cacheKey } });
  return result.count;
}

const ANSWER_SYSTEM_PROMPT = `You are a study assistant for college students, grounded in their official syllabus.
Rules:
- Answer ONLY from the syllabus excerpts provided below.
- If the excerpts do not contain the answer, say clearly that you could not find it in the syllabus, and suggest a better search term or which course/topic to check.
- Cite excerpts like [1] or [2] next to the statements that use them.
- Be concise, friendly and structured (short paragraphs or bullets).
- Never invent course codes, marks, credits or rules.`;

/** Identifies the current published content so cached answers expire on publish. */
async function publishedVersionFingerprint(): Promise<string> {
  const versions = await prisma.syllabusVersion.findMany({
    where: { status: "PUBLISHED" },
    select: { id: true },
    orderBy: { id: "asc" },
  });
  return versions.map((version) => version.id).join(",");
}

async function readCache(key: string) {
  const cached = await prisma.aiAnswerCache.findUnique({ where: { cacheKey: key } });
  if (!cached) return null;
  await prisma.aiAnswerCache.update({
    where: { id: cached.id },
    data: { hitCount: { increment: 1 }, lastUsedAt: new Date() },
  });
  return cached;
}

async function writeCache(
  key: string,
  question: string,
  answer: string,
  model: string,
  citations?: unknown,
) {
  await prisma.aiAnswerCache.upsert({
    where: { cacheKey: key },
    update: { answer, model, citations: citations as Prisma.InputJsonValue, lastUsedAt: new Date() },
    create: {
      cacheKey: key,
      question,
      answer,
      model,
      citations: citations as Prisma.InputJsonValue,
    },
  });
}

/** Top-k chunks by cosine distance (uses the HNSW index). */
export async function retrieveChunks(embedding: number[], limit = TOP_K): Promise<RetrievedChunk[]> {
  const vector = toVectorLiteral(embedding);
  return prisma.$queryRaw<RetrievedChunk[]>`
    SELECT c.id,
           c.content,
           u.title AS "unitTitle",
           u.id AS "unitId",
           co.title AS "courseTitle",
           co.code AS "courseCode",
           co.slug AS "courseSlug",
           s.number AS "semester",
           d.slug AS "departmentSlug",
           p.slug AS "programmeSlug"
    FROM "ContentChunk" c
    JOIN "Course" co ON co.id = c."courseId"
    JOIN "SyllabusVersion" v ON v.id = co."syllabusVersionId" AND v.status = 'PUBLISHED'
    JOIN "Semester" s ON s.id = co."semesterId"
    JOIN "Regulation" r ON r.id = s."regulationId"
    JOIN "Programme" p ON p.id = r."programmeId"
    JOIN "Department" d ON d.id = p."departmentId"
    LEFT JOIN "Unit" u ON u.id = c."unitId"
    WHERE c.embedding IS NOT NULL
    ORDER BY c.embedding <=> ${vector}::vector
    LIMIT ${limit}
  `;
}

export async function answerQuestion(
  question: string,
  options: GenerateOptions = {},
): Promise<AskAnswer> {
  const normalized = question.trim();
  const fingerprint = await publishedVersionFingerprint();
  const key = cacheKey(["ask", normalized.toLowerCase(), fingerprint]);
  if (options.refresh) {
    await prisma.aiAnswerCache.deleteMany({ where: { cacheKey: key } });
  }

  const cached = await readCache(key);
  if (cached) {
    return {
      answer: cached.answer,
      sources: (cached.citations as unknown as RetrievedChunk[]) ?? [],
      cached: true,
      model: cached.model,
      cacheKey: key,
    };
  }

  const { embeddings } = await embedTexts([normalized]);
  const chunks = await retrieveChunks(embeddings[0]);
  if (chunks.length === 0) {
    return {
      answer:
        "I could not find anything about that in the published syllabus. Try a different wording, a course code, or browse the semester pages.",
      sources: [],
      cached: false,
      model: null,
      cacheKey: key,
    };
  }

  const context = buildContext(chunks);
  const result = await chat(
    [
      { role: "system", content: ANSWER_SYSTEM_PROMPT },
      { role: "user", content: `Question: ${normalized}\n\nSyllabus excerpts:\n${context}` },
    ],
    { temperature: 0.1, maxTokens: 900 },
  );

  const sources = citedSources(result.content, chunks);
  await writeCache(key, normalized, result.content, result.model, sources);
  return { answer: result.content, sources, cached: false, model: result.model, cacheKey: key };
}

export type UnitSummary = { summary: string; unitTitle: string; cached: boolean; cacheKey: string };

export async function summarizeUnit(
  unitId: string,
  options: GenerateOptions = {},
): Promise<UnitSummary> {
  const unit = await prisma.unit.findFirst({
    where: { id: unitId, course: { syllabusVersion: { status: "PUBLISHED" } } },
    include: { course: true, topics: { orderBy: { ordinal: "asc" } } },
  });
  if (!unit) {
    throw new AiServiceError("Unit not found or not published", "That unit is not available.");
  }

  const content = [
    unit.title,
    unit.content ?? "",
    ...unit.topics.map((topic) => `${topic.title}: ${topic.content ?? ""}`),
  ]
    .join("\n")
    .trim();
  if (!content) {
    throw new AiServiceError("Unit has no content", "This unit has no text to summarize yet.");
  }

  const key = cacheKey(["summary", unit.id, contentHash(content)]);
  if (options.refresh) {
    await prisma.aiAnswerCache.deleteMany({ where: { cacheKey: key } });
  }
  const cached = await readCache(key);
  if (cached) {
    const payload = cached.citations as unknown as { unitTitle?: string } | null;
    return {
      summary: cached.answer,
      unitTitle: payload?.unitTitle ?? unit.title,
      cached: true,
      cacheKey: key,
    };
  }

  const result = await chat(
    [
      {
        role: "system",
        content:
          "You summarize syllabus units for students. Reply with: 5 concise bullet points, 5 key terms, and 2 exam-style questions. Use only the provided content and stay close to its wording.",
      },
      {
        role: "user",
        content: `Course: ${unit.course.code ?? ""} ${unit.course.title}\nUnit: ${unit.title}\n\n${content.slice(0, 12000)}`,
      },
    ],
    { temperature: 0.2, maxTokens: 900 },
  );

  await writeCache(key, `Summary of ${unit.title}`, result.content, result.model, { unitTitle: unit.title });
  return { summary: result.content, unitTitle: unit.title, cached: false, cacheKey: key };
}

export type StudyPlan = { plan: string; courseTitle: string; cached: boolean; cacheKey: string };

export async function createStudyPlan(
  courseId: string,
  days: number,
  hoursPerDay: number,
  options: GenerateOptions = {},
): Promise<StudyPlan> {
  const course = await prisma.course.findFirst({
    where: { id: courseId, syllabusVersion: { status: "PUBLISHED" } },
    include: { units: { orderBy: { ordinal: "asc" } } },
  });
  if (!course) {
    throw new AiServiceError("Course not found or not published", "That course is not available.");
  }
  if (course.units.length === 0) {
    throw new AiServiceError("Course has no units", "This course has no published units to plan yet.");
  }

  const outline = course.units
    .map(
      (unit) =>
        `Unit ${unit.ordinal}: ${unit.title} - ${(unit.content ?? "").replace(/\s+/g, " ").slice(0, 400)}`,
    )
    .join("\n");

  const key = cacheKey(["plan", course.id, days, hoursPerDay, contentHash(outline)]);
  if (options.refresh) {
    await prisma.aiAnswerCache.deleteMany({ where: { cacheKey: key } });
  }
  const cached = await readCache(key);
  if (cached) {
    const payload = cached.citations as unknown as { courseTitle?: string } | null;
    return {
      plan: cached.answer,
      courseTitle: payload?.courseTitle ?? course.title,
      cached: true,
      cacheKey: key,
    };
  }

  const totalHours = days * hoursPerDay;
  const result = await chat(
    [
      {
        role: "system",
        content:
          "You are a study planner for engineering students. Build a realistic day-by-day plan from the syllabus outline. For each day list the units to study, a time split, practice tasks and a short revision slot. End with exam strategy tips. Only use the units provided.",
      },
      {
        role: "user",
        content: `Course: ${course.code ?? ""} ${course.title}\nAvailable: ${days} days, ${hoursPerDay} hours per day (~${totalHours} hours total).\n\nSyllabus outline:\n${outline.slice(0, 10000)}`,
      },
    ],
    { temperature: 0.3, maxTokens: 1400 },
  );

  await writeCache(key, `Study plan for ${course.title} (${days} days)`, result.content, result.model, {
    courseTitle: course.title,
  });
  return { plan: result.content, courseTitle: course.title, cached: false, cacheKey: key };
}
