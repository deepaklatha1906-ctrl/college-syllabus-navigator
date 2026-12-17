import "server-only";

import type { ActivityKind, ResourceKind } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";

import { mapCourseCategory, mapCourseType } from "./mapping";
import { parseNormalizedSyllabus, type NormalizedCourse } from "./schema";
import { SlugRegistry, slugify } from "./slug";

export type PublishResult = {
  courses: number;
  units: number;
  resources: number;
};

const ACTIVITY_KINDS: Record<string, ActivityKind> = {
  ACTIVITY: "ACTIVITY",
  SUGGESTED_ACTIVITY: "SUGGESTED_ACTIVITY",
  PRACTICAL: "PRACTICAL",
  MANDATED_ACTIVITY: "MANDATED_ACTIVITY",
  OTHER: "OTHER",
};

const RESOURCE_KINDS: Record<string, ResourceKind> = {
  BOOK: "BOOK",
  LINK: "LINK",
  OTHER: "OTHER",
};

type TableRow = {
  code: string | null;
  title: string;
  course_type?: string | null;
  category?: string | null;
  lecture: number;
  tutorial: number;
  practical: number;
  contact_periods?: number | null;
  credits?: number | null;
};

/** A curriculum row merged with its detailed course page (when one exists). */
type CoursePlan = {
  semesterNumber: number;
  code: string | null;
  title: string;
  row?: TableRow;
  detail?: NormalizedCourse;
};

function inferSemester(
  course: NormalizedCourse,
  semesters: { number: number; courses: { code: string | null }[] }[],
): number | null {
  if (course.semester != null) return course.semester;
  if (!course.code) return null;
  for (const semester of semesters) {
    if (semester.courses.some((row) => row.code === course.code)) return semester.number;
  }
  return null;
}

/**
 * Write a reviewed normalized syllabus into the database as the published
 * content of `versionId`.
 *
 * Runs in one transaction and is batched (createMany / createManyAndReturn):
 * a per-row loop over a remote database exceeded the transaction timeout.
 *
 * The previous published version of the regulation is archived, this version's
 * content is replaced (so re-publishing after edits is safe), and finally the
 * version is marked PUBLISHED. Old versions keep their rows for history.
 */
export async function publishVersion(versionId: string): Promise<PublishResult> {
  const version = await prisma.syllabusVersion.findUnique({
    where: { id: versionId },
    include: { ingestionJobs: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!version) throw new Error("Syllabus version not found");
  if (version.status !== "IN_REVIEW") throw new Error("Only versions in review can be published");

  const job = version.ingestionJobs[0];
  if (!job?.normalizedJson) throw new Error("No successful ingestion result to publish");
  const doc = parseNormalizedSyllabus(job.normalizedJson);
  if (!doc) throw new Error("Stored ingestion result is not a valid normalized syllabus");

  return prisma.$transaction(
    async (tx) => {
      const result: PublishResult = { courses: 0, units: 0, resources: 0 };

      // 1. Archive the currently published version (partial unique index allows one).
      await tx.syllabusVersion.updateMany({
        where: { regulationId: version.regulationId, status: "PUBLISHED", id: { not: versionId } },
        data: { status: "ARCHIVED", archivedAt: new Date() },
      });

      // 2. Replace this version's content (idempotent re-publish).
      await tx.course.deleteMany({ where: { syllabusVersionId: versionId } });

      const dbSemesters = await tx.semester.findMany({ where: { regulationId: version.regulationId } });
      const semesterByNumber = new Map(dbSemesters.map((semester) => [semester.number, semester]));
      if (semesterByNumber.size === 0) throw new Error("No semesters exist for this regulation");

      // 3. Build a unified course plan: curriculum rows + detail pages merged.
      const plans: CoursePlan[] = [];
      const planByKey = new Map<string, CoursePlan>();
      for (const semester of doc.semesters) {
        for (const row of semester.courses) {
          const key = row.code ? `${semester.number}:${row.code}` : null;
          // Defensive: the table can list the same code twice.
          if (key && planByKey.has(key)) continue;
          const plan: CoursePlan = {
            semesterNumber: semester.number,
            code: row.code,
            title: row.title,
            row,
          };
          plans.push(plan);
          if (key) planByKey.set(key, plan);
        }
      }
      for (const detail of doc.courses) {
        const semesterNumber = inferSemester(detail, doc.semesters);
        if (semesterNumber == null) {
          throw new Error(`Course ${detail.code ?? detail.title} has no semester - fix it in review first`);
        }
        if (!semesterByNumber.has(semesterNumber)) {
          throw new Error(`Semester ${semesterNumber} does not exist for this regulation`);
        }
        const existing = detail.code ? planByKey.get(`${semesterNumber}:${detail.code}`) : undefined;
        if (existing) {
          existing.detail = detail;
        } else {
          const plan: CoursePlan = { semesterNumber, code: detail.code, title: detail.title, detail };
          plans.push(plan);
          if (detail.code) planByKey.set(`${semesterNumber}:${detail.code}`, plan);
        }
      }

      // 4. Create every course in one query.
      const courseSlugs = new SlugRegistry();
      const courseData = plans.map((plan, index) => {
        const semester = semesterByNumber.get(plan.semesterNumber);
        if (!semester) throw new Error(`Semester ${plan.semesterNumber} does not exist for this regulation`);
        const row = plan.row;
        const page = plan.detail?.credits;
        const lecture = page?.lecture || row?.lecture || 0;
        const tutorial = page?.tutorial || row?.tutorial || 0;
        const practical = page?.practical || row?.practical || 0;
        return {
          semesterId: semester.id,
          syllabusVersionId: versionId,
          code: plan.code,
          title: row?.title ?? plan.title,
          slug: courseSlugs.take(`${plan.code ?? ""} ${plan.title}`, `course-${index + 1}`),
          courseType: mapCourseType(row?.course_type ?? plan.detail?.course_type),
          category: mapCourseCategory(row?.category ?? plan.detail?.category),
          credits: row?.credits ?? page?.credits ?? 0,
          lectureHours: lecture,
          tutorialHours: tutorial,
          practicalHours: practical,
          contactPeriods: row?.contact_periods ?? lecture + tutorial + practical,
          hasDetail: Boolean(plan.detail),
          objectives: plan.detail?.objectives.join("\n") || null,
        };
      });
      const createdCourses = await tx.course.createManyAndReturn({
        data: courseData,
        select: { id: true, slug: true },
      });
      result.courses = createdCourses.length;
      const courseIdBySlug = new Map(createdCourses.map((course) => [course.slug, course.id]));
      const courseIds = courseData.map((data) => courseIdBySlug.get(data.slug)!);

      // 5. All units of all detailed courses in one query.
      type UnitPlan = { courseId: string; unitIndex: number; unit: NormalizedCourse["units"][number]; slug: string };
      const unitPlans: UnitPlan[] = [];
      const unitSlugRegistries = plans.map(() => new SlugRegistry());
      plans.forEach((plan, planIndex) => {
        if (!plan.detail) return;
        plan.detail.units.forEach((unit, unitIndex) => {
          unitPlans.push({
            courseId: courseIds[planIndex],
            unitIndex,
            unit,
            slug: unitSlugRegistries[planIndex].take(unit.title, `unit-${unitIndex + 1}`),
          });
        });
      });
      const createdUnits = unitPlans.length
        ? await tx.unit.createManyAndReturn({
            data: unitPlans.map((plan) => ({
              courseId: plan.courseId,
              ordinal: plan.unitIndex + 1,
              title: plan.unit.title || `Unit ${plan.unitIndex + 1}`,
              slug: plan.slug,
              content: plan.unit.content ?? null,
              language: plan.unit.language || "en",
              kind: "TOPIC" as const,
            })),
            select: { id: true, courseId: true, slug: true },
          })
        : [];
      result.units = createdUnits.length;
      const unitIdByKey = new Map(createdUnits.map((unit) => [`${unit.courseId}:${unit.slug}`, unit.id]));

      // 6. Unit activities.
      const unitActivities = unitPlans.flatMap((plan) =>
        plan.unit.activities.map((activity, position) => ({
          unitId: unitIdByKey.get(`${plan.courseId}:${plan.slug}`)!,
          kind: ACTIVITY_KINDS[activity.kind] ?? ("OTHER" as const),
          description: activity.description,
          marks: activity.marks ?? null,
          position,
        })),
      );
      if (unitActivities.length) await tx.activity.createMany({ data: unitActivities });

      // 7. Course-level (mandated) activities.
      const courseActivities = plans.flatMap((plan, planIndex) =>
        (plan.detail?.activities ?? []).map((activity, position) => ({
          courseId: courseIds[planIndex],
          kind: ACTIVITY_KINDS[activity.kind] ?? ("OTHER" as const),
          description: activity.description,
          marks: activity.marks ?? null,
          position,
        })),
      );
      if (courseActivities.length) await tx.activity.createMany({ data: courseActivities });

      // 8. Mark schemes, then components level by level (parent ids needed).
      const schemePlans: { courseId: string; name: string; scheme: NormalizedCourse["mark_schemes"][number] }[] = [];
      plans.forEach((plan, planIndex) => {
        if (!plan.detail) return;
        const usedNames = new Map<string, number>();
        for (const scheme of plan.detail.mark_schemes) {
          const base = scheme.name || "Theory";
          const seen = usedNames.get(base) ?? 0;
          usedNames.set(base, seen + 1);
          schemePlans.push({
            courseId: courseIds[planIndex],
            name: seen === 0 ? base : `${base} (${seen + 1})`,
            scheme,
          });
        }
      });
      if (schemePlans.length) {
        const createdSchemes = await tx.markScheme.createManyAndReturn({
          data: schemePlans.map((plan) => ({ courseId: plan.courseId, name: plan.name })),
          select: { id: true, courseId: true, name: true },
        });
        const schemeIdByKey = new Map(createdSchemes.map((scheme) => [`${scheme.courseId}:${scheme.name}`, scheme.id]));

        let level = schemePlans.flatMap((plan) =>
          plan.scheme.components.map((component, position) => ({
            markSchemeId: schemeIdByKey.get(`${plan.courseId}:${plan.name}`)!,
            parentId: null as string | null,
            component,
            position,
          })),
        );
        while (level.length) {
          const created = await tx.markComponent.createManyAndReturn({
            data: level.map((item) => ({
              markSchemeId: item.markSchemeId,
              parentId: item.parentId,
              name: item.component.name.slice(0, 300),
              weightage: item.component.weightage ?? null,
              maxMarks: item.component.max_marks ?? null,
              position: item.position,
            })),
            select: { id: true, markSchemeId: true, parentId: true, position: true },
          });
          const idByKey = new Map(
            created.map((component) => [
              `${component.markSchemeId}:${component.parentId ?? "root"}:${component.position}`,
              component.id,
            ]),
          );
          level = level.flatMap((item) =>
            item.component.children.map((child, position) => ({
              markSchemeId: item.markSchemeId,
              parentId: idByKey.get(`${item.markSchemeId}:${item.parentId ?? "root"}:${item.position}`)!,
              component: child,
              position,
            })),
          );
        }
      }

      // 9. Resources.
      const resources = plans.flatMap((plan, planIndex) =>
        (plan.detail?.resources ?? []).map((resource, position) => ({
          courseId: courseIds[planIndex],
          kind: RESOURCE_KINDS[resource.kind] ?? ("OTHER" as const),
          title: resource.title.slice(0, 1000),
          url: resource.url ?? null,
          position,
        })),
      );
      if (resources.length) await tx.resource.createMany({ data: resources });
      result.resources = resources.length;

      // 10. Course outcomes and their PO/PSO mappings.
      // The parsed JSON can contain the same CO twice (repeated tables, merged
      // bilingual pages), which would violate (courseId, code) - merge them.
      type OutcomePlan = { courseId: string; outcome: NormalizedCourse["outcomes"][number]; position: number };
      const outcomePlans: OutcomePlan[] = [];
      const outcomeIndexByKey = new Map<string, number>();
      for (const [planIndex, plan] of plans.entries()) {
        for (const outcome of plan.detail?.outcomes ?? []) {
          const courseId = courseIds[planIndex];
          const key = `${courseId}:${outcome.code}`;
          const existingIndex = outcomeIndexByKey.get(key);
          if (existingIndex == null) {
            outcomeIndexByKey.set(key, outcomePlans.length);
            outcomePlans.push({
              courseId,
              outcome: { ...outcome, mappings: [...outcome.mappings] },
              position: outcomePlans.length,
            });
          } else {
            const existing = outcomePlans[existingIndex];
            if ((outcome.description?.length ?? 0) > (existing.outcome.description?.length ?? 0)) {
              existing.outcome.description = outcome.description;
            }
            const mappingKeys = new Set(
              existing.outcome.mappings.map((mapping) => `${mapping.outcome_type}:${mapping.outcome_code}`),
            );
            for (const mapping of outcome.mappings) {
              const mappingKey = `${mapping.outcome_type}:${mapping.outcome_code}`;
              if (!mappingKeys.has(mappingKey)) {
                existing.outcome.mappings.push(mapping);
                mappingKeys.add(mappingKey);
              }
            }
          }
        }
      }
      if (outcomePlans.length) {
        const createdOutcomes = await tx.courseOutcome.createManyAndReturn({
          data: outcomePlans.map((plan) => ({
            courseId: plan.courseId,
            code: plan.outcome.code,
            description: plan.outcome.description,
            position: plan.position,
          })),
          select: { id: true, courseId: true, code: true },
        });
        const outcomeIdByKey = new Map(
          createdOutcomes.map((outcome) => [`${outcome.courseId}:${outcome.code}`, outcome.id]),
        );
        const mappingKeys = new Set<string>();
        const mappings = outcomePlans
          .flatMap((plan) =>
            plan.outcome.mappings
              .filter((mapping) => mapping.outcome_type === "PO" || mapping.outcome_type === "PSO")
              .map((mapping) => ({
                courseOutcomeId: outcomeIdByKey.get(`${plan.courseId}:${plan.outcome.code}`)!,
                outcomeType: mapping.outcome_type as "PO" | "PSO",
                outcomeCode: mapping.outcome_code,
                weight: mapping.weight ?? null,
              })),
          )
          .filter((mapping) => {
            const key = `${mapping.courseOutcomeId}:${mapping.outcomeType}:${mapping.outcomeCode}`;
            if (mappingKeys.has(key)) return false;
            mappingKeys.add(key);
            return true;
          });
        if (mappings.length) await tx.outcomeMapping.createMany({ data: mappings });
      }

      // 11. Topics (rare in this document) - kept simple, one at a time.
      for (const plan of unitPlans) {
        const unitId = unitIdByKey.get(`${plan.courseId}:${plan.slug}`)!;
        for (const [topicIndex, topic] of plan.unit.topics.entries()) {
          const createdTopic = await tx.topic.create({
            data: {
              unitId,
              ordinal: topicIndex + 1,
              title: topic.title || `Topic ${topicIndex + 1}`,
              slug: slugify(topic.title) || `topic-${topicIndex + 1}`,
              content: topic.content ?? null,
            },
          });
          if (topic.activities.length) {
            await tx.activity.createMany({
              data: topic.activities.map((activity, position) => ({
                topicId: createdTopic.id,
                kind: ACTIVITY_KINDS[activity.kind] ?? ("OTHER" as const),
                description: activity.description,
                marks: activity.marks ?? null,
                position,
              })),
            });
          }
        }
      }

      // 12. Publish.
      await tx.syllabusVersion.update({
        where: { id: versionId },
        data: { status: "PUBLISHED", publishedAt: new Date(), archivedAt: null },
      });

      return result;
    },
    { timeout: 180_000, maxWait: 10_000 },
  );
}
