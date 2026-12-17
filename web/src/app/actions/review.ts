"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { publishVersion } from "@/lib/admin/publish";
import { patchCourse, splitLines, type CourseEdit, type UnitEdit } from "@/lib/admin/review-edit";
import { parseNormalizedSyllabus, type NormalizedSyllabus } from "@/lib/admin/schema";
import { reindexVersion } from "@/lib/ai/reindex";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

/* ------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* ------------------------------------------------------------------------- */

async function loadEditable(versionId: string) {
  const version = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    include: { ingestionJobs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status !== "DRAFT" && version.status !== "IN_REVIEW") {
    throw new Error("This version is no longer editable (it was published or discarded)");
  }
  const job = version.ingestionJobs[0];
  const doc = job?.normalizedJson ? parseNormalizedSyllabus(job.normalizedJson) : null;
  if (!job || !doc) throw new Error("No parsed syllabus is available for this version");
  return { version, job, doc };
}

async function saveDocument(versionId: string, jobId: string, doc: NormalizedSyllabus) {
  await prisma.ingestionJob.update({
    where: { id: jobId },
    data: { normalizedJson: doc as unknown as Prisma.InputJsonValue },
  });
  revalidatePath(`/admin/versions/${versionId}/review`);
  revalidatePath(`/admin/versions/${versionId}`);
}

function reviewUrl(versionId: string, courseIndex: number | null, saved = false): string {
  const params = new URLSearchParams();
  if (courseIndex != null) params.set("course", String(courseIndex));
  if (saved) params.set("saved", "1");
  const query = params.toString();
  return `/admin/versions/${versionId}/review${query ? `?${query}` : ""}`;
}

function intField(value: FormDataEntryValue | null, fallback = 0, max = 999): number {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(Math.max(parsed, 0), max);
}

function nullableFloat(value: FormDataEntryValue | null | undefined): number | null {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number.parseFloat(text);
  return Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0), 100) : null;
}

function pairs(kinds: FormDataEntryValue[], descriptions: FormDataEntryValue[]) {
  const length = Math.min(kinds.length, descriptions.length);
  return Array.from({ length }, (_, index) => ({
    kind: String(kinds[index]),
    description: String(descriptions[index]),
  }));
}

function courseAt(doc: NormalizedSyllabus, index: number) {
  const course = doc.courses[index];
  if (!course) throw new Error("Subject not found in the parsed document");
  return course;
}

/** Read the big edit form into a typed edit object. */
function readCourseEdit(formData: FormData): CourseEdit {
  const unitTitles = formData.getAll("unitTitle").map(String);
  const unitContents = formData.getAll("unitContent").map(String);
  const unitLanguages = formData.getAll("unitLanguage").map(String);

  const units: UnitEdit[] = unitTitles.map((title, index) => ({
    title,
    content: unitContents[index] ?? "",
    language: unitLanguages[index] ?? "en",
    activities: pairs(
      formData.getAll(`activityKind-${index}`),
      formData.getAll(`activityDescription-${index}`),
    ),
    topics: pairs(formData.getAll(`topicTitle-${index}`), formData.getAll(`topicContent-${index}`)).map(
      (pair) => ({ title: pair.kind, content: pair.description }),
    ),
  }));

  const markNames = formData.getAll("markName").map(String);
  const markWeights = formData.getAll("markWeightage");

  return {
    code: String(formData.get("code") ?? ""),
    title: String(formData.get("title") ?? ""),
    lecture: intField(formData.get("lecture"), 0, 99),
    tutorial: intField(formData.get("tutorial"), 0, 99),
    practical: intField(formData.get("practical"), 0, 99),
    credits: intField(formData.get("credits"), 0, 999),
    objectives: splitLines(String(formData.get("objectives") ?? "")),
    units,
    marks: markNames.map((name, index) => ({
      name,
      weightage: nullableFloat(markWeights[index]),
    })),
    activities: pairs(
      formData.getAll("courseActivityKind"),
      formData.getAll("courseActivityDescription"),
    ),
  };
}

/* ------------------------------------------------------------------------- */
/* Review editing                                                             */
/* ------------------------------------------------------------------------- */

/** Save all inline edits of one subject (fields, units, topics, activities, marks). */
export async function updateCourse(versionId: string, courseIndex: number, formData: FormData): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  patchCourse(courseAt(doc, courseIndex), readCourseEdit(formData));
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex, true));
}

export async function addUnit(versionId: string, courseIndex: number): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const course = courseAt(doc, courseIndex);
  course.units.push({
    ordinal: course.units.length + 1,
    title: "New unit",
    content: "",
    language: "en",
    topics: [],
    activities: [],
  });
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

export async function removeUnit(versionId: string, courseIndex: number, unitIndex: number): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const course = courseAt(doc, courseIndex);
  course.units = course.units.filter((_, index) => index !== unitIndex);
  course.units.forEach((unit, index) => {
    unit.ordinal = index + 1;
  });
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

export async function addTopic(versionId: string, courseIndex: number, unitIndex: number): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const unit = courseAt(doc, courseIndex).units[unitIndex];
  if (!unit) throw new Error("Unit not found");
  unit.topics.push({ title: "New topic", content: "", activities: [] });
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

export async function removeTopic(
  versionId: string,
  courseIndex: number,
  unitIndex: number,
  topicIndex: number,
): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const unit = courseAt(doc, courseIndex).units[unitIndex];
  if (!unit) throw new Error("Unit not found");
  unit.topics = unit.topics.filter((_, index) => index !== topicIndex);
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

/** Add an activity to a unit (unitIndex) or to the subject itself (null). */
export async function addActivity(
  versionId: string,
  courseIndex: number,
  unitIndex: number | null,
): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const course = courseAt(doc, courseIndex);
  const activity = { kind: "ACTIVITY" as const, description: "New activity", marks: null };
  if (unitIndex == null) {
    course.activities.push(activity);
  } else {
    const unit = course.units[unitIndex];
    if (!unit) throw new Error("Unit not found");
    unit.activities.push(activity);
  }
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

export async function removeActivity(
  versionId: string,
  courseIndex: number,
  unitIndex: number | null,
  activityIndex: number,
): Promise<void> {
  await requireAdmin();
  const { job, doc } = await loadEditable(versionId);
  const course = courseAt(doc, courseIndex);
  if (unitIndex == null) {
    course.activities = course.activities.filter((_, index) => index !== activityIndex);
  } else {
    const unit = course.units[unitIndex];
    if (!unit) throw new Error("Unit not found");
    unit.activities = unit.activities.filter((_, index) => index !== activityIndex);
  }
  await saveDocument(versionId, job.id, doc);
  redirect(reviewUrl(versionId, courseIndex));
}

/* ------------------------------------------------------------------------- */
/* Version lifecycle                                                          */
/* ------------------------------------------------------------------------- */

/**
 * PUBLISHED -> new DRAFT with a copy of the parsed content.
 *
 * The published version stays live while the copy is edited; publishing the
 * copy later archives the original. Manual review edits are preserved because
 * the copy is made from the stored normalized JSON, not from the PDF.
 */
export async function createEditableCopy(versionId: string): Promise<void> {
  await requireAdmin();
  const source = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    include: { ingestionJobs: { orderBy: { createdAt: "desc" }, where: { status: "SUCCEEDED" }, take: 1 } },
  });
  if (!source) throw new Error("Syllabus version not found");
  const job = source.ingestionJobs[0];
  if (!job?.normalizedJson) throw new Error("This version has no parsed content to copy");

  const copy = await prisma.syllabusVersion.create({
    data: {
      regulationId: source.regulationId,
      label: `${source.label} (editable copy)`,
      status: "DRAFT",
      sourceFile: source.sourceFile,
      fileHash: source.fileHash,
      notes: `Editable copy of ${source.status.toLowerCase()} version ${source.id}`,
    },
  });
  await prisma.ingestionJob.create({
    data: {
      syllabusVersionId: copy.id,
      status: "SUCCEEDED",
      fileName: job.fileName,
      fileHash: job.fileHash,
      parserVersion: job.parserVersion,
      normalizedJson: job.normalizedJson as Prisma.InputJsonValue,
      validationReport: (job.validationReport ?? undefined) as Prisma.InputJsonValue | undefined,
      startedAt: new Date(),
      finishedAt: new Date(),
    },
  });

  revalidatePath("/admin");
  redirect(`/admin/versions/${copy.id}/review?copied=1`);
}

/** Admin approval step: DRAFT -> IN_REVIEW. */
export async function markInReview(versionId: string): Promise<void> {
  await requireAdmin();
  const version = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    include: { ingestionJobs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status !== "DRAFT") throw new Error("Only drafts can be marked in review");
  if (version.ingestionJobs[0]?.status !== "SUCCEEDED") {
    throw new Error("The ingestion job must succeed before review");
  }
  await prisma.syllabusVersion.update({ where: { id: versionId }, data: { status: "IN_REVIEW" } });
  revalidatePath(`/admin/versions/${versionId}`);
  revalidatePath("/admin");
}

/** IN_REVIEW -> PUBLISHED: writes the reviewed content to the database. */
export async function publishVersionAction(versionId: string, formData: FormData): Promise<void> {
  await requireAdmin();
  if (formData.get("confirm") !== "on") {
    throw new Error("Tick the review confirmation before publishing");
  }
  await publishVersion(versionId);
  // Build the RAG index for the AI assistant (best effort - the admin can
  // rebuild it from the version page if the AI service was unavailable).
  try {
    await reindexVersion(versionId);
  } catch (error) {
    console.error("AI index rebuild failed:", error);
  }
  // Public pages are cached with the "syllabus" tag - refresh them immediately.
  updateTag("syllabus");
  revalidatePath("/admin");
  revalidatePath(`/admin/versions/${versionId}`);
  redirect(`/admin/versions/${versionId}?published=1`);
}

/** Delete a draft/review version and its ingestion data. */
export async function discardVersion(versionId: string, formData: FormData): Promise<void> {
  await requireAdmin();
  if (formData.get("confirm") !== "on") {
    throw new Error("Tick the discard confirmation first");
  }
  const version = await prisma.syllabusVersion.findUnique({ where: { id: versionId } });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status === "PUBLISHED") throw new Error("Published versions cannot be discarded");
  await prisma.syllabusVersion.delete({ where: { id: versionId } });
  revalidatePath("/admin");
  redirect("/admin");
}
