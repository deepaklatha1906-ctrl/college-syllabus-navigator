import "server-only";

import { randomUUID } from "node:crypto";

import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";

import { chunkText } from "./chunker";
import { embedTexts } from "./service";

/**
 * Build the RAG index for a published version: chunk every unit/topic, embed
 * the chunks through the FastAPI service and store them in pgvector.
 *
 * The embedding model name is stored in chunk metadata. If you change models,
 * rebuild the index for every published version (vectors from different
 * models must not be mixed).
 */

const EMBED_BATCH = 32;

type ChunkRecord = {
  courseId: string;
  unitId: string | null;
  topicId: string | null;
  content: string;
  metadata: Record<string, unknown>;
};

export async function reindexVersion(versionId: string): Promise<{ chunks: number }> {
  const version = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    select: { id: true, status: true },
  });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status !== "PUBLISHED") throw new Error("Only the published version can be indexed");

  await prisma.contentChunk.deleteMany({ where: { course: { syllabusVersionId: versionId } } });

  const courses = await prisma.course.findMany({
    where: { syllabusVersionId: versionId },
    include: {
      units: {
        orderBy: { ordinal: "asc" },
        include: { topics: { orderBy: { ordinal: "asc" } } },
      },
    },
  });

  const records: ChunkRecord[] = [];
  for (const course of courses) {
    for (const unit of course.units) {
      for (const piece of chunkText(unit.content ?? "")) {
        records.push({
          courseId: course.id,
          unitId: unit.id,
          topicId: null,
          content: piece,
          metadata: { courseCode: course.code, courseTitle: course.title, unitTitle: unit.title },
        });
      }
      for (const topic of unit.topics) {
        for (const piece of chunkText(`${topic.title}. ${topic.content ?? ""}`)) {
          records.push({
            courseId: course.id,
            unitId: unit.id,
            topicId: topic.id,
            content: piece,
            metadata: {
              courseCode: course.code,
              courseTitle: course.title,
              unitTitle: unit.title,
              topicTitle: topic.title,
            },
          });
        }
      }
    }
  }
  if (records.length === 0) return { chunks: 0 };

  let inserted = 0;
  for (let start = 0; start < records.length; start += EMBED_BATCH) {
    const batch = records.slice(start, start + EMBED_BATCH);
    const { embeddings, model } = await embedTexts(batch.map((record) => record.content));

    const rows = batch.map((record, index) => {
      const vector = `[${embeddings[index].map((value) => Number(value).toFixed(8)).join(",")}]`;
      return Prisma.sql`(
        ${randomUUID()}, ${record.courseId}, ${record.unitId}, ${record.topicId},
        ${record.content}, ${Math.ceil(record.content.length / 4)},
        ${JSON.stringify({ ...record.metadata, embeddingModel: model })}::jsonb,
        ${vector}::vector, now()
      )`;
    });

    await prisma.$executeRaw`
      INSERT INTO "ContentChunk"
        ("id", "courseId", "unitId", "topicId", "content", "tokenCount", "metadata", "embedding", "createdAt")
      VALUES ${Prisma.join(rows)}
    `;
    inserted += batch.length;
  }
  return { chunks: inserted };
}
