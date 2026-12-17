import "server-only";

import { cacheLife, cacheTag } from "next/cache";

import { prisma } from "@/lib/prisma";

/**
 * Public syllabus data access.
 *
 * Every function is cached with `use cache` and tagged `syllabus`, so pages are
 * fast and a publish (admin action) can invalidate everything with
 * `updateTag("syllabus")`. Only PUBLISHED versions are ever read here.
 *
 * Prisma values (Decimal, Date) are mapped to plain JSON before leaving a
 * cached function - cached results must be serializable.
 */

export const SYLLABUS_CACHE_TAG = "syllabus";
const CACHE_LIFE = "hours" as const;

/* ------------------------------------------------------------------------- */
/* Types                                                                      */
/* ------------------------------------------------------------------------- */

export type DepartmentView = {
  id: string;
  name: string;
  shortName: string | null;
  slug: string;
  programmeCount: number;
};

export type ProgrammeView = {
  name: string;
  slug: string;
};

export type RegulationView = {
  year: number;
  name: string;
  slug: string;
};

export type SemesterSummary = {
  number: number;
  name: string | null;
  courseCount: number;
  credits: number;
};

export type CourseListItem = {
  id: string;
  code: string | null;
  title: string;
  slug: string;
  courseType: string;
  category: string;
  credits: number;
  lecture: number;
  tutorial: number;
  practical: number;
  hasDetail: boolean;
  unitCount: number;
};

export type ActivityView = { kind: string; description: string; marks: number | null };
export type TopicView = {
  id: string;
  title: string;
  content: string | null;
  activities: ActivityView[];
};
export type UnitView = {
  id: string;
  ordinal: number;
  title: string;
  content: string | null;
  language: string;
  activities: ActivityView[];
  topics: TopicView[];
};
export type MarkComponentView = {
  name: string;
  weightage: number | null;
  maxMarks: number | null;
  children: MarkComponentView[];
};
export type MarkSchemeView = { name: string; components: MarkComponentView[] };
export type ResourceView = { kind: string; title: string; url: string | null };
export type OutcomeView = {
  code: string;
  description: string;
  mappings: { type: string; code: string; weight: number | null }[];
};

export type CourseDetailView = {
  id: string;
  code: string | null;
  title: string;
  slug: string;
  courseType: string;
  category: string;
  credits: { lecture: number; tutorial: number; practical: number; total: number };
  objectives: string[];
  hasDetail: boolean;
  units: UnitView[];
  activities: ActivityView[];
  markSchemes: MarkSchemeView[];
  resources: ResourceView[];
  outcomes: OutcomeView[];
  semester: number;
  programme: ProgrammeView;
  regulation: RegulationView;
  department: { name: string; shortName: string | null; slug: string };
};

export type ProgrammeOverview = {
  department: { name: string; shortName: string | null; slug: string };
  programme: ProgrammeView;
  regulation: RegulationView;
  semesters: SemesterSummary[];
  totalCredits: number;
};

export type SemesterDashboard = ProgrammeOverview & {
  semester: SemesterSummary;
  courses: CourseListItem[];
};

/* ------------------------------------------------------------------------- */
/* Mappers                                                                    */
/* ------------------------------------------------------------------------- */

function toNumber(value: unknown): number {
  return value == null ? 0 : Number(value);
}

function mapActivity(activity: { kind: string; description: string; marks: unknown }): ActivityView {
  return {
    kind: activity.kind,
    description: activity.description,
    marks: activity.marks == null ? null : toNumber(activity.marks),
  };
}

function mapComponent(component: {
  name: string;
  weightage: unknown;
  maxMarks: unknown;
  children?: { name: string; weightage: unknown; maxMarks: unknown; children?: unknown[] }[];
}): MarkComponentView {
  return {
    name: component.name,
    weightage: component.weightage == null ? null : toNumber(component.weightage),
    maxMarks: component.maxMarks == null ? null : toNumber(component.maxMarks),
    children: (component.children ?? []).map((child) =>
      mapComponent(child as Parameters<typeof mapComponent>[0]),
    ),
  };
}

/* ------------------------------------------------------------------------- */
/* Queries                                                                    */
/* ------------------------------------------------------------------------- */

export async function getDepartments(): Promise<DepartmentView[]> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const rows = await prisma.department.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { programmes: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    shortName: row.shortName,
    slug: row.slug,
    programmeCount: row._count.programmes,
  }));
}

export async function getDepartment(slug: string): Promise<DepartmentView | null> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const row = await prisma.department.findUnique({
    where: { slug },
    include: { _count: { select: { programmes: true } } },
  });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    shortName: row.shortName,
    slug: row.slug,
    programmeCount: row._count.programmes,
  };
}

export type ProgrammeWithRegulations = ProgrammeView & {
  id: string;
  degree: string | null;
  regulations: (RegulationView & { hasPublishedSyllabus: boolean })[];
};

export async function getProgrammes(departmentSlug: string): Promise<ProgrammeWithRegulations[]> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const rows = await prisma.programme.findMany({
    where: { department: { slug: departmentSlug } },
    orderBy: { name: "asc" },
    include: {
      regulations: {
        orderBy: { year: "desc" },
        include: { versions: { where: { status: "PUBLISHED" }, select: { id: true } } },
      },
    },
  });
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    slug: row.slug,
    degree: row.degree,
    regulations: row.regulations.map((regulation) => ({
      year: regulation.year,
      name: regulation.name,
      slug: regulation.slug,
      hasPublishedSyllabus: regulation.versions.length > 0,
    })),
  }));
}

async function findActiveVersion(departmentSlug: string, programmeSlug: string) {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  return prisma.syllabusVersion.findFirst({
    where: {
      status: "PUBLISHED",
      regulation: { programme: { slug: programmeSlug, department: { slug: departmentSlug } } },
    },
    orderBy: [{ regulation: { year: "desc" } }, { publishedAt: "desc" }],
    include: {
      regulation: { include: { programme: { include: { department: true } } } },
    },
  });
}

function toRegulationView(regulation: { year: number; name: string; slug: string }): RegulationView {
  return { year: regulation.year, name: regulation.name, slug: regulation.slug };
}

async function semesterSummaries(regulationId: string, syllabusVersionId: string): Promise<SemesterSummary[]> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const semesters = await prisma.semester.findMany({
    where: { regulationId },
    orderBy: { number: "asc" },
  });
  const grouped = await prisma.course.groupBy({
    by: ["semesterId"],
    where: { syllabusVersionId },
    _count: { _all: true },
    _sum: { credits: true },
  });
  const bySemester = new Map(grouped.map((group) => [group.semesterId, group]));
  return semesters.map((semester) => {
    const group = bySemester.get(semester.id);
    return {
      number: semester.number,
      name: semester.name,
      courseCount: group?._count._all ?? 0,
      credits: toNumber(group?._sum.credits),
    };
  });
}

export async function getProgrammeOverview(
  departmentSlug: string,
  programmeSlug: string,
): Promise<ProgrammeOverview | null> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const version = await findActiveVersion(departmentSlug, programmeSlug);
  if (!version) return null;

  const { regulation } = version;
  const summaries = await semesterSummaries(regulation.id, version.id);
  return {
    department: {
      name: regulation.programme.department.name,
      shortName: regulation.programme.department.shortName,
      slug: regulation.programme.department.slug,
    },
    programme: { name: regulation.programme.name, slug: regulation.programme.slug },
    regulation: toRegulationView(regulation),
    semesters: summaries,
    totalCredits: summaries.reduce((sum, semester) => sum + semester.credits, 0),
  };
}

export async function getSemesterDashboard(
  departmentSlug: string,
  programmeSlug: string,
  semesterNumber: number,
): Promise<SemesterDashboard | null> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const version = await findActiveVersion(departmentSlug, programmeSlug);
  if (!version) return null;
  const { regulation } = version;

  const semester = await prisma.semester.findUnique({
    where: { regulationId_number: { regulationId: regulation.id, number: semesterNumber } },
  });
  if (!semester) return null;

  const [summaries, courses] = await Promise.all([
    semesterSummaries(regulation.id, version.id),
    prisma.course.findMany({
      where: { syllabusVersionId: version.id, semesterId: semester.id },
      orderBy: [{ code: "asc" }, { title: "asc" }],
      include: { _count: { select: { units: true } } },
    }),
  ]);
  const summary = summaries.find((item) => item.number === semesterNumber) ?? {
    number: semesterNumber,
    name: semester.name,
    courseCount: 0,
    credits: 0,
  };

  return {
    department: {
      name: regulation.programme.department.name,
      shortName: regulation.programme.department.shortName,
      slug: regulation.programme.department.slug,
    },
    programme: { name: regulation.programme.name, slug: regulation.programme.slug },
    regulation: toRegulationView(regulation),
    semesters: summaries,
    totalCredits: summaries.reduce((sum, item) => sum + item.credits, 0),
    semester: summary,
    courses: courses.map((course) => ({
      id: course.id,
      code: course.code,
      title: course.title,
      slug: course.slug,
      courseType: course.courseType,
      category: course.category,
      credits: toNumber(course.credits),
      lecture: course.lectureHours,
      tutorial: course.tutorialHours,
      practical: course.practicalHours,
      hasDetail: course.hasDetail,
      unitCount: course._count.units,
    })),
  };
}

export async function getCourseDetail(
  departmentSlug: string,
  programmeSlug: string,
  courseSlug: string,
): Promise<CourseDetailView | null> {
  "use cache";
  cacheLife(CACHE_LIFE);
  cacheTag(SYLLABUS_CACHE_TAG);

  const course = await prisma.course.findFirst({
    where: {
      slug: courseSlug,
      syllabusVersion: {
        status: "PUBLISHED",
        regulation: { programme: { slug: programmeSlug, department: { slug: departmentSlug } } },
      },
    },
    include: {
      semester: {
        include: {
          regulation: { include: { programme: { include: { department: true } } } },
        },
      },
      units: {
        orderBy: { ordinal: "asc" },
        include: {
          activities: { orderBy: { position: "asc" } },
          topics: {
            orderBy: { ordinal: "asc" },
            include: { activities: { orderBy: { position: "asc" } } },
          },
        },
      },
      markSchemes: {
        include: {
          components: {
            where: { parentId: null },
            orderBy: { position: "asc" },
            include: {
              children: {
                orderBy: { position: "asc" },
                include: { children: { orderBy: { position: "asc" } } },
              },
            },
          },
        },
      },
      resources: { orderBy: { position: "asc" } },
      outcomes: { orderBy: { position: "asc" }, include: { mappings: true } },
      activities: { orderBy: { position: "asc" } },
    },
  });
  if (!course) return null;

  const { regulation } = course.semester;
  return {
    id: course.id,
    code: course.code,
    title: course.title,
    slug: course.slug,
    courseType: course.courseType,
    category: course.category,
    credits: {
      lecture: course.lectureHours,
      tutorial: course.tutorialHours,
      practical: course.practicalHours,
      total: toNumber(course.credits),
    },
    objectives: (course.objectives ?? "").split("\n").filter(Boolean),
    hasDetail: course.hasDetail,
    units: course.units.map((unit) => ({
      id: unit.id,
      ordinal: unit.ordinal,
      title: unit.title,
      content: unit.content,
      language: unit.language,
      activities: unit.activities.map(mapActivity),
      topics: unit.topics.map((topic) => ({
        id: topic.id,
        title: topic.title,
        content: topic.content,
        activities: topic.activities.map(mapActivity),
      })),
    })),
    activities: course.activities.map(mapActivity),
    markSchemes: course.markSchemes.map((scheme) => ({
      name: scheme.name,
      components: scheme.components.map(mapComponent),
    })),
    resources: course.resources.map((resource) => ({
      kind: resource.kind,
      title: resource.title,
      url: resource.url,
    })),
    outcomes: course.outcomes.map((outcome) => ({
      code: outcome.code,
      description: outcome.description,
      mappings: outcome.mappings.map((mapping) => ({
        type: mapping.outcomeType,
        code: mapping.outcomeCode,
        weight: mapping.weight,
      })),
    })),
    semester: course.semester.number,
    programme: { name: regulation.programme.name, slug: regulation.programme.slug },
    regulation: toRegulationView(regulation),
    department: {
      name: regulation.programme.department.name,
      shortName: regulation.programme.department.shortName,
      slug: regulation.programme.department.slug,
    },
  };
}
