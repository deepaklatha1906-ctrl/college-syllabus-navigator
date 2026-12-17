import "server-only";

import { prisma } from "@/lib/prisma";

import { slugify } from "./slug";
import {
  cleanName,
  deriveDegree,
  deriveDepartmentName,
  deriveShortName,
  normalizeIdentity,
  type DetectedProgrammeInfo,
} from "./structure-names";

/**
 * Resolve the academic structure detected in an uploaded PDF.
 *
 * Existing rows are reused by identity (department name, programme name,
 * regulation year) and anything new is created - so a second department (or a
 * new regulation year of an existing programme) is stored separately without
 * touching other data. Slugs are globally unique and deduplicated.
 */

export type ResolvedStructure = {
  department: { id: string; name: string; slug: string; created: boolean };
  programme: { id: string; name: string; slug: string; created: boolean };
  regulation: { id: string; year: number; name: string; slug: string; created: boolean };
};

export type { DetectedProgrammeInfo } from "./structure-names";

type Db = Pick<typeof prisma, "department" | "programme" | "regulation" | "semester">;

async function uniqueSlug(
  db: Db,
  kind: "department" | "programme" | "regulation",
  base: string,
): Promise<string> {
  const root = base || kind;
  for (let suffix = 1; ; suffix += 1) {
    const candidate = suffix === 1 ? root : `${root}-${suffix}`;
    const exists =
      kind === "department"
        ? await db.department.findUnique({ where: { slug: candidate }, select: { id: true } })
        : kind === "programme"
          ? await db.programme.findUnique({ where: { slug: candidate }, select: { id: true } })
          : await db.regulation.findUnique({ where: { slug: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
}

/**
 * Find-or-create department -> programme -> regulation (and its semesters).
 * `fallbackYear` comes from the upload form when the PDF does not state one.
 */
export async function resolveSyllabusStructure(
  info: DetectedProgrammeInfo,
  options: { fallbackYear?: number | null; maxSemester?: number } = {},
): Promise<ResolvedStructure> {
  const year = info.regulationYear ?? options.fallbackYear ?? null;
  if (!year || year < 1990 || year > 2100) {
    throw new Error("Could not detect the regulation year from the PDF - enter it in the upload form.");
  }

  const departmentName = deriveDepartmentName(info);
  const programmeName = cleanName(info.programme ?? `${departmentName} Programme`);

  return prisma.$transaction(async (tx) => {
    const departmentKey = normalizeIdentity(departmentName);
    const departments = await tx.department.findMany();
    let department = departments.find((row) => normalizeIdentity(row.name) === departmentKey) ?? null;
    const departmentCreated = !department;
    if (!department) {
      department = await tx.department.create({
        data: {
          name: departmentName,
          shortName: deriveShortName(departmentName),
          slug: await uniqueSlug(tx, "department", slugify(departmentName)),
        },
      });
    }

    const programmeKey = normalizeIdentity(programmeName);
    const programmeRows = await tx.programme.findMany({ where: { departmentId: department.id } });
    let programme = programmeRows.find((row) => normalizeIdentity(row.name) === programmeKey) ?? null;
    const programmeCreated = !programme;
    if (!programme) {
      programme = await tx.programme.create({
        data: {
          departmentId: department.id,
          name: programmeName,
          degree: deriveDegree(programmeName),
          slug: await uniqueSlug(tx, "programme", slugify(programmeName)),
        },
      });
    }

    let regulation = await tx.regulation.findFirst({
      where: { programmeId: programme.id, year },
    });
    const regulationCreated = !regulation;
    if (!regulation) {
      regulation = await tx.regulation.create({
        data: {
          programmeId: programme.id,
          year,
          name: `Regulations ${year}`,
          slug: await uniqueSlug(tx, "regulation", slugify(`${programme.slug}-${year}`)),
        },
      });
    }

    // Make sure the standard semesters exist (safe on repeated uploads).
    const semesterCount = Math.max(8, options.maxSemester ?? 8);
    await tx.semester.createMany({
      data: Array.from({ length: semesterCount }, (_, index) => ({
        regulationId: regulation.id,
        number: index + 1,
        name: `Semester ${index + 1}`,
      })),
      skipDuplicates: true,
    });

    return {
      department: { id: department.id, name: department.name, slug: department.slug, created: departmentCreated },
      programme: { id: programme.id, name: programme.name, slug: programme.slug, created: programmeCreated },
      regulation: {
        id: regulation.id,
        year: regulation.year,
        name: regulation.name,
        slug: regulation.slug,
        created: regulationCreated,
      },
    };
  });
}
