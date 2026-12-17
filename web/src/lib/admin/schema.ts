/**
 * Zod schema for the normalized syllabus JSON produced by the ingestion
 * service and edited in the admin review screen.
 *
 * Unknown keys are preserved (passthrough) because the review UI only edits a
 * subset of the document and must not silently drop parsed data.
 */

import { z } from "zod";

export const issueSchema = z
  .object({
    severity: z.enum(["error", "warning", "info"]),
    code: z.string(),
    message: z.string(),
    location: z.string().nullable().optional(),
  })
  .passthrough();

export const creditInfoSchema = z
  .object({
    lecture: z.number().int().min(0).default(0),
    tutorial: z.number().int().min(0).default(0),
    practical: z.number().int().min(0).default(0),
    credits: z.number().min(0).default(0),
  })
  .passthrough();

export const curriculumCourseSchema = z
  .object({
    code: z.string().nullable(),
    title: z.string(),
    course_type: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    lecture: z.number().int().min(0).default(0),
    tutorial: z.number().int().min(0).default(0),
    practical: z.number().int().min(0).default(0),
    contact_periods: z.number().int().min(0).nullable().optional(),
    credits: z.number().min(0).nullable().optional(),
    semester: z.number().int(),
  })
  .passthrough();
export const activitySchema = z
  .object({
    kind: z.string().default("OTHER"),
    description: z.string(),
    marks: z.number().nullable().optional(),
    unit_title: z.string().nullable().optional(),
  })
  .passthrough();

export const topicSchema = z
  .object({
    title: z.string(),
    content: z.string().nullable().optional(),
    activities: z.array(activitySchema).default([]),
  })
  .passthrough();

export const unitSchema = z
  .object({
    ordinal: z.number().int().default(0),
    title: z.string(),
    content: z.string().nullable().optional(),
    language: z.string().default("en"),
    topics: z.array(topicSchema).default([]),
    activities: z.array(activitySchema).default([]),
  })
  .passthrough();

export type MarkComponentJson = {
  name: string;
  weightage?: number | null;
  max_marks?: number | null;
  children: MarkComponentJson[];
  [key: string]: unknown;
};

export const markComponentSchema: z.ZodType<MarkComponentJson> = z.lazy(() =>
  z
    .object({
      name: z.string(),
      weightage: z.number().nullable().optional(),
      max_marks: z.number().nullable().optional(),
      children: z.array(markComponentSchema).default([]),
    })
    .passthrough(),
);

export const markSchemeSchema = z
  .object({
    name: z.string(),
    components: z.array(markComponentSchema).default([]),
  })
  .passthrough();

export const resourceSchema = z
  .object({
    kind: z.string().default("OTHER"),
    title: z.string(),
    url: z.string().nullable().optional(),
  })
  .passthrough();

export const outcomeMappingSchema = z
  .object({
    outcome_type: z.string(),
    outcome_code: z.string(),
    weight: z.number().int().nullable().optional(),
  })
  .passthrough();

export const courseOutcomeSchema = z
  .object({
    code: z.string(),
    description: z.string(),
    mappings: z.array(outcomeMappingSchema).default([]),
  })
  .passthrough();

export const courseSchema = z
  .object({
    code: z.string().nullable(),
    title: z.string(),
    semester: z.number().int().nullable().optional(),
    course_type: z.string().nullable().optional(),
    category: z.string().nullable().optional(),
    credits: creditInfoSchema.default({ lecture: 0, tutorial: 0, practical: 0, credits: 0 }),
    has_detail: z.boolean().default(false),
    language: z.string().default("en"),
    objectives: z.array(z.string()).default([]),
    units: z.array(unitSchema).default([]),
    activities: z.array(activitySchema).default([]),
    mark_schemes: z.array(markSchemeSchema).default([]),
    resources: z.array(resourceSchema).default([]),
    outcomes: z.array(courseOutcomeSchema).default([]),
    page_start: z.number().int().nullable().optional(),
    page_end: z.number().int().nullable().optional(),
  })
  .passthrough();

export const semesterSchema = z
  .object({
    number: z.number().int(),
    courses: z.array(curriculumCourseSchema).default([]),
  })
  .passthrough();

export const normalizedSyllabusSchema = z
  .object({
    document: z
      .object({
        file_name: z.string(),
        page_count: z.number().int(),
        parser_version: z.string(),
      })
      .passthrough(),
    programme: z
      .object({
        university: z.string().nullable().optional(),
        department: z.string().nullable().optional(),
        programme: z.string().nullable().optional(),
        regulation_year: z.number().int().nullable().optional(),
      })
      .passthrough(),
    semesters: z.array(semesterSchema).default([]),
    courses: z.array(courseSchema).default([]),
    issues: z.array(issueSchema).default([]),
  })
  .passthrough();

export type NormalizedSyllabus = z.infer<typeof normalizedSyllabusSchema>;
export type NormalizedCourse = z.infer<typeof courseSchema>;
export type NormalizedIssue = z.infer<typeof issueSchema>;

/** Parse defensively; returns null when the payload is not a normalized syllabus. */
export function parseNormalizedSyllabus(value: unknown): NormalizedSyllabus | null {
  const result = normalizedSyllabusSchema.safeParse(value);
  return result.success ? result.data : null;
}

export function parseIssues(value: unknown): NormalizedIssue[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const result = issueSchema.safeParse(entry);
    return result.success ? [result.data] : [];
  });
}
