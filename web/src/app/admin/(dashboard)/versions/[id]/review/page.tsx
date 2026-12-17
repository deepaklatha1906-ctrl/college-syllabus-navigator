import Link from "next/link";
import { notFound } from "next/navigation";

import { markInReview } from "@/app/actions/review";
import { CourseEditor } from "@/components/admin/course-editor";
import { buttonClass, Card, Notice, SeverityBadge, StatusBadge } from "@/components/admin/ui";
import { parseIssues, parseNormalizedSyllabus } from "@/lib/admin/schema";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Review syllabus" };
export const instant = false;

export default async function ReviewPage({ params, searchParams }: PageProps<"/admin/versions/[id]/review">) {
  await requireAdmin();
  const { id } = await params;
  const { semester: semesterParam, course: courseParam, saved } = await searchParams;
  const semesterFilter =
    semesterParam && Number.isInteger(Number(semesterParam)) ? Number(semesterParam) : null;
  const openedCourse =
    courseParam && Number.isInteger(Number(courseParam)) ? Number(courseParam) : null;
  const wasSaved = (Array.isArray(saved) ? saved[0] : saved) === "1";

  const version = await prisma.syllabusVersion.findUnique({
    where: { id },
    include: {
      regulation: { include: { programme: true } },
      ingestionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
    },
  });
  if (!version) notFound();

  const job = version.ingestionJobs[0];
  const doc = job?.normalizedJson ? parseNormalizedSyllabus(job.normalizedJson) : null;
  if (!doc) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Review</h1>
        <Notice tone="error">
          No parsed syllabus for this version. Upload a PDF first, or check the ingestion job status.
        </Notice>
        <Link href={`/admin/versions/${version.id}`} className={buttonClass("secondary")}>
          Back to version
        </Link>
      </div>
    );
  }

  const issues = parseIssues(job?.validationReport);
  const counts = {
    error: issues.filter((issue) => issue.severity === "error").length,
    warning: issues.filter((issue) => issue.severity === "warning").length,
    info: issues.filter((issue) => issue.severity === "info").length,
  };
  const tableCourseCount = doc.semesters.reduce((sum, semester) => sum + semester.courses.length, 0);
  const unitCount = doc.courses.reduce((sum, course) => sum + course.units.length, 0);
  const editable = version.status === "DRAFT" || version.status === "IN_REVIEW";

  // Filtered list keeps each course's original index - the edit actions address
  // courses by their position in the full document.
  const indexedCourses = doc.courses
    .map((course, index) => ({ course, index }))
    .filter(({ course }) => semesterFilter == null || course.semester === semesterFilter);
  const semesterCounts = new Map<number | null, number>();
  for (const course of doc.courses) {
    const key = course.semester ?? null;
    semesterCounts.set(key, (semesterCounts.get(key) ?? 0) + 1);
  }
  const baseUrl = `/admin/versions/${version.id}/review`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={`/admin/versions/${version.id}`} className="text-sm text-zinc-500 hover:text-zinc-800">
            ← Version details
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight text-zinc-900">
            Review: {version.label} <StatusBadge status={version.status} />
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {version.regulation.programme.name} · Regulations {version.regulation.year} ·{" "}
            {doc.document.page_count} pages · parser {doc.document.parser_version}
          </p>
        </div>
        {version.status === "DRAFT" ? (
          <form action={markInReview.bind(null, version.id)}>
            <button type="submit" className={buttonClass("primary")}>
              Finish review → mark in review
            </button>
          </form>
        ) : null}
      </div>

      {!editable ? (
        <Notice>This version is {version.status.toLowerCase()} and can no longer be edited.</Notice>
      ) : null}
      {wasSaved ? <Notice tone="success">Subject saved.</Notice> : null}

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Semesters", value: doc.semesters.length },
          { label: "Curriculum courses", value: tableCourseCount },
          { label: "Detailed course pages", value: doc.courses.length },
          { label: "Units parsed", value: unitCount },
        ].map((stat) => (
          <Card key={stat.label} className="px-4 py-3">
            <p className="text-xs text-zinc-500">{stat.label}</p>
            <p className="text-2xl font-semibold text-zinc-900">{stat.value}</p>
          </Card>
        ))}
      </div>

      <details className="rounded-xl border border-zinc-200 bg-white shadow-sm" open={counts.error > 0}>
        <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-zinc-900">
          Validation issues
          <span className="ml-2 font-normal text-zinc-500">
            {counts.error} errors · {counts.warning} warnings · {counts.info} info
          </span>
        </summary>
        <div className="max-h-96 overflow-y-auto border-t border-zinc-100 px-4 py-3">
          {issues.length === 0 ? (
            <p className="text-sm text-zinc-500">No issues reported.</p>
          ) : (
            <ul className="space-y-2 text-sm">
              {issues.map((issue, index) => (
                <li key={index} className="flex gap-3">
                  <SeverityBadge severity={issue.severity} />
                  <div>
                    <p className="text-zinc-800">{issue.message}</p>
                    <p className="text-xs text-zinc-500">
                      {issue.code}
                      {issue.location ? ` · ${issue.location}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </details>

      <section>
        <h2 className="mb-2 text-lg font-semibold tracking-tight text-zinc-900">
          Curriculum tables ({tableCourseCount} courses)
        </h2>
        <div className="grid gap-3 md:grid-cols-2">
          {doc.semesters.map((semester) => (
            <details key={semester.number} className="rounded-xl border border-zinc-200 bg-white shadow-sm">
              <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-zinc-900">
                Semester {semester.number}
                <span className="ml-2 font-normal text-zinc-500">{semester.courses.length} courses</span>
              </summary>
              <ul className="divide-y divide-zinc-100 border-t border-zinc-100 text-sm">
                {semester.courses.map((course, index) => (
                  <li key={index} className="flex items-center justify-between gap-3 px-4 py-2">
                    <span className="min-w-0">
                      <span className="font-mono text-xs text-zinc-500">{course.code ?? "—"}</span>{" "}
                      <span className="text-zinc-800">{course.title}</span>
                    </span>
                    <span className="shrink-0 text-xs text-zinc-500">
                      {course.credits != null ? `${course.credits} cr` : "no credits"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ))}
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-lg font-semibold tracking-tight text-zinc-900">
          Subject pages ({doc.courses.length})
        </h2>
        {editable ? (
          <p className="mb-3 text-sm text-zinc-500">
            Edit fields inline, then save each course. Units can be removed or added individually.
          </p>
        ) : null}
        <nav aria-label="Filter by semester" className="mb-3 flex flex-wrap gap-2">
          <Link
            href={baseUrl}
            aria-current={semesterFilter == null ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-xs font-medium ${
              semesterFilter == null
                ? "bg-emerald-600 text-white"
                : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
            }`}
          >
            All ({doc.courses.length})
          </Link>
          {[...semesterCounts.entries()]
            .filter(([semester]) => semester != null)
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([semester, count]) => (
              <Link
                key={semester}
                href={`${baseUrl}?semester=${semester}`}
                aria-current={semesterFilter === semester ? "page" : undefined}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  semesterFilter === semester
                    ? "bg-emerald-600 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
                }`}
              >
                Semester {semester} ({count})
              </Link>
            ))}
        </nav>
        <div className="space-y-3">
          {indexedCourses.map(({ course, index }) => (
            <CourseEditor
              key={`${course.code ?? course.title}-${index}`}
              versionId={version.id}
              index={index}
              course={course}
              readOnly={!editable}
              defaultOpen={index === openedCourse}
            />
          ))}
        </div>
        {indexedCourses.length === 0 ? (
          <p className="rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
            No detailed course pages for this filter.
          </p>
        ) : null}
      </section>
    </div>
  );
}
