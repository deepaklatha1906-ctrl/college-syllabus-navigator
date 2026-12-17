/**
 * Admin upload endpoint.
 *
 * A route handler (not a Server Action) because syllabus PDFs exceed the
 * default 1 MB Server Action body limit. The HTML form posts here directly.
 *
 * Flow: parse the PDF -> detect department/programme/regulation -> create any
 * missing structure -> store the version + ingestion result -> review screen.
 */

import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { redirect } from "next/navigation";

import { runIngestion } from "@/lib/admin/ingestion";
import { parseNormalizedSyllabus } from "@/lib/admin/schema";
import { resolveSyllabusStructure } from "@/lib/admin/structure";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@/generated/prisma/client";

const MAX_UPLOAD_BYTES = 30 * 1024 * 1024;
const PDF_SIGNATURE = "%PDF-";

function storageDir(): string {
  return process.env.SYLLABUS_STORAGE_DIR ?? path.join(process.cwd(), "storage");
}

function uploadError(message: string): never {
  redirect(`/admin/upload?error=${encodeURIComponent(message)}`);
}

export async function POST(request: Request): Promise<Response> {
  await requireAdmin();

  const form = await request.formData();
  const file = form.get("file");
  const label = String(form.get("label") ?? "").trim();
  const yearField = String(form.get("regulationYear") ?? "").trim();
  const fallbackYear = /^\d{4}$/.test(yearField) ? Number(yearField) : null;

  if (!(file instanceof File) || file.size === 0) uploadError("Choose a PDF file");
  if (file.size > MAX_UPLOAD_BYTES) uploadError("PDF exceeds the 30 MB limit");

  const buffer = Buffer.from(await file.arrayBuffer());
  if (!buffer.subarray(0, 5).toString("latin1").startsWith(PDF_SIGNATURE)) {
    uploadError("The file is not a PDF");
  }

  const fileHash = createHash("sha256").update(buffer).digest("hex");
  const pdfBytes = buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) as ArrayBuffer;

  // 1. Parse first - no database rows are created for a broken PDF.
  const outcome = await runIngestion({ name: file.name, type: "application/pdf", data: pdfBytes });
  if (!outcome.ok) uploadError(outcome.error);

  const doc = parseNormalizedSyllabus(outcome.data);
  if (!doc) uploadError("The ingestion service returned an unexpected document shape");

  // 2. Detect (or create) department, programme and regulation from the PDF.
  const maxSemester = Math.max(
    8,
    ...doc.semesters.map((semester) => semester.number),
    ...doc.courses.map((course) => course.semester ?? 0),
  );
  let structure;
  try {
    structure = await resolveSyllabusStructure(
      {
        department: doc.programme.department,
        programme: doc.programme.programme,
        regulationYear: doc.programme.regulation_year,
      },
      { fallbackYear, maxSemester },
    );
  } catch (error) {
    uploadError(error instanceof Error ? error.message : "Could not resolve the syllabus structure");
  }

  // 3. Store the version and its parsed content.
  const version = await prisma.syllabusVersion.create({
    data: {
      regulationId: structure.regulation.id,
      label: label || `${file.name} (${new Date().toISOString().slice(0, 10)})`,
      status: "DRAFT",
      sourceFile: file.name,
      fileHash,
      notes: [
        structure.department.created ? `created department ${structure.department.name}` : null,
        structure.programme.created ? `created programme ${structure.programme.name}` : null,
        structure.regulation.created ? `created regulation ${structure.regulation.year}` : null,
      ]
        .filter(Boolean)
        .join(", ") || null,
    },
  });

  await prisma.ingestionJob.create({
    data: {
      syllabusVersionId: version.id,
      status: "SUCCEEDED",
      fileName: file.name,
      fileHash,
      parserVersion: doc.document.parser_version,
      normalizedJson: doc as unknown as Prisma.InputJsonValue,
      validationReport: doc.issues as unknown as Prisma.InputJsonValue,
      startedAt: new Date(),
      finishedAt: new Date(),
    },
  });

  // 4. Keep the source PDF for audit when the filesystem allows it
  // (Vercel's filesystem is ephemeral - see docs/deployment.md).
  try {
    const dir = storageDir();
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${version.id}.pdf`), buffer);
  } catch {
    // Non-fatal: the parsed JSON in the database is the source of truth.
  }

  redirect(`/admin/versions/${version.id}/review`);
}
