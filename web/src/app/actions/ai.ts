"use server";

import { revalidatePath } from "next/cache";

import { reindexVersion } from "@/lib/ai/reindex";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/** Rebuild the RAG index (chunks + embeddings) for the published version. */
export async function rebuildAiIndex(versionId: string): Promise<void> {
  await requireAdmin();
  const version = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    select: { status: true },
  });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status !== "PUBLISHED") throw new Error("Only the published version can be indexed");
  await reindexVersion(versionId);
  revalidatePath(`/admin/versions/${versionId}`);
}
