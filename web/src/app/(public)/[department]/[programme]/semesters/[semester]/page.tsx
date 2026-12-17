import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs, CourseTypeChip, EmptySyllabus } from "@/components/public/course-meta";
import { getSemesterDashboard } from "@/lib/syllabus";

// Dynamic route with request-time params; content is cached by the data layer.
export const instant = false;

export default async function SemesterPage({
  params,
}: PageProps<"/[department]/[programme]/semesters/[semester]">) {
  const { department: departmentSlug, programme: programmeSlug, semester: semesterParam } = await params;
  const semesterNumber = Number.parseInt(semesterParam, 10);
  if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 8) notFound();

  const dashboard = await getSemesterDashboard(departmentSlug, programmeSlug, semesterNumber);
  if (!dashboard) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 py-10">
        <EmptySyllabus departmentSlug={departmentSlug} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: dashboard.department.shortName ?? dashboard.department.name, href: `/${departmentSlug}` },
          { label: "Semesters", href: `/${departmentSlug}/${programmeSlug}` },
          { label: `Semester ${semesterNumber}` },
        ]}
      />

      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">Semester {semesterNumber}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {dashboard.programme.name} · {dashboard.semester.courseCount} courses ·{" "}
            {dashboard.semester.credits} credits
          </p>
        </div>
      </div>

      <nav aria-label="Semester" className="-mx-4 mt-6 overflow-x-auto px-4">
        <ul className="flex min-w-max gap-2">
          {dashboard.semesters.map((semester) => {
            const active = semester.number === semesterNumber;
            return (
              <li key={semester.number}>
                <Link
                  href={`/${departmentSlug}/${programmeSlug}/semesters/${semester.number}`}
                  aria-current={active ? "page" : undefined}
                  className={`block rounded-full px-4 py-1.5 text-sm font-medium transition ${
                    active
                      ? "bg-emerald-600 text-white shadow-sm"
                      : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
                  }`}
                >
                  Sem {semester.number}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <h2 className="mt-8 text-lg font-semibold tracking-tight text-zinc-900">Subjects</h2>
      {dashboard.courses.length === 0 ? (
        <p className="mt-3 rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          No subjects listed for this semester yet.
        </p>
      ) : (
        <ul className="mt-4 grid gap-4 md:grid-cols-2">
          {dashboard.courses.map((course) => (
            <li key={course.id}>
              <Link
                href={`/${departmentSlug}/${programmeSlug}/courses/${course.slug}`}
                className="group flex h-full flex-col rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {course.code ? (
                    <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600">
                      {course.code}
                    </span>
                  ) : null}
                  <CourseTypeChip type={course.courseType} />
                  <span className="ml-auto text-xs font-medium text-zinc-500">{course.credits} cr</span>
                </div>
                <h3 className="mt-2 font-semibold text-zinc-900 group-hover:text-emerald-800">{course.title}</h3>
                <p className="mt-1 text-xs text-zinc-500">
                  L-T-P {course.lecture}-{course.tutorial}-{course.practical}
                  {course.hasDetail
                    ? ` · ${course.unitCount} unit${course.unitCount === 1 ? "" : "s"}`
                    : " · details coming soon"}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
