/* Seed script: base academic structure + Semester I course rows.
 *
 * Idempotent - safe to run repeatedly (`npm run db:seed`).
 * Detailed course content (units, marks, activities) is added later by the
 * ingestion pipeline and published through the admin review flow.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { CourseCategory, CourseType } from "../src/generated/prisma/enums";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set");
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

const DEPARTMENT = {
  name: "Artificial Intelligence and Data Science",
  shortName: "AI&DS",
  slug: "ai-ds",
};

const PROGRAMME = {
  name: "B.Tech. Artificial Intelligence and Data Science",
  degree: "B.Tech.",
  slug: "btech-ai-ds",
};

const REGULATION = { year: 2025, name: "Regulations 2025", slug: "btech-ai-ds-2025" };

type SeedCourse = {
  code: string | null;
  title: string;
  courseType: string;
  category: string;
  lecture: number;
  tutorial: number;
  practical: number;
  contactPeriods: number;
  credits: number;
};

function slugify(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

async function seedAcademicStructure() {
  const department = await prisma.department.upsert({
    where: { slug: DEPARTMENT.slug },
    update: { name: DEPARTMENT.name, shortName: DEPARTMENT.shortName },
    create: DEPARTMENT,
  });

  const programme = await prisma.programme.upsert({
    where: { slug: PROGRAMME.slug },
    update: { name: PROGRAMME.name, degree: PROGRAMME.degree, departmentId: department.id },
    create: { ...PROGRAMME, departmentId: department.id },
  });

  const regulation = await prisma.regulation.upsert({
    where: { slug: REGULATION.slug },
    update: { year: REGULATION.year, name: REGULATION.name, programmeId: programme.id },
    create: { ...REGULATION, programmeId: programme.id },
  });

  const semesters = [];
  for (let number = 1; number <= 8; number += 1) {
    semesters.push(
      await prisma.semester.upsert({
        where: { regulationId_number: { regulationId: regulation.id, number } },
        update: {},
        create: { regulationId: regulation.id, number, name: `Semester ${number}` },
      }),
    );
  }

  // Baseline version built from the curriculum tables only (no detailed syllabus).
  let baseline = await prisma.syllabusVersion.findFirst({
    where: { regulationId: regulation.id, label: "Curriculum tables (2025)" },
  });
  if (!baseline) {
    baseline = await prisma.syllabusVersion.create({
      data: {
        regulationId: regulation.id,
        label: "Curriculum tables (2025)",
        status: "PUBLISHED",
        notes: "Course lists and credits from the official curriculum tables. Detailed syllabus pages are ingested separately.",
        publishedAt: new Date(),
      },
    });
  }

  return { regulation, semesters, baseline };
}

async function seedSemesterOne(semesterId: string, syllabusVersionId: string) {
  const file = join(process.cwd(), "prisma", "seed-data", "semester-1.json");
  const data = JSON.parse(readFileSync(file, "utf8")) as { courses: SeedCourse[] };
  const usedSlugs = new Set<string>();

  for (const [index, course] of data.courses.entries()) {
    const baseSlug = slugify(`${course.code ?? ""} ${course.title}`) || `course-${index + 1}`;
    let slug = baseSlug;
    let suffix = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${suffix}`;
      suffix += 1;
    }
    usedSlugs.add(slug);

    const existing = await prisma.course.findFirst({
      where: {
        syllabusVersionId,
        semesterId,
        ...(course.code ? { code: course.code } : { code: null, title: course.title }),
      },
    });

    const values = {
      semesterId,
      syllabusVersionId,
      code: course.code,
      title: course.title,
      slug,
      courseType: course.courseType as CourseType,
      category: course.category as CourseCategory,
      credits: course.credits,
      lectureHours: course.lecture,
      tutorialHours: course.tutorial,
      practicalHours: course.practical,
      contactPeriods: course.contactPeriods,
    };

    if (existing) {
      await prisma.course.update({ where: { id: existing.id }, data: values });
    } else {
      await prisma.course.create({ data: values });
    }
  }

  return data.courses.length;
}

async function main() {
  const { semesters, baseline } = await seedAcademicStructure();
  const count = await seedSemesterOne(semesters[0].id, baseline.id);

  // Bootstrap the first admin account (sign-in itself is handled by Supabase Auth).
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  if (adminEmail) {
    await prisma.adminUser.upsert({
      where: { email: adminEmail },
      update: {},
      create: { id: `bootstrap-${adminEmail}`, email: adminEmail, role: "SUPERADMIN" },
    });
  }

  console.log(`Seeded ${DEPARTMENT.shortName} / ${REGULATION.name}: 8 semesters, ${count} Semester I courses.`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
