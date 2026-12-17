import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs, CourseTypeChip } from "@/components/public/course-meta";
import { AiAssistant } from "@/components/public/ai-assistant";
import { MarkCalculator } from "@/components/public/mark-calculator";
import { MarkSchemeCard } from "@/components/public/mark-scheme";
import { getCourseDetail } from "@/lib/syllabus";

// Dynamic route with request-time params; content is cached by the data layer.
export const instant = false;

export async function generateMetadata({
  params,
}: PageProps<"/[department]/[programme]/courses/[course]">) {
  const { department, programme, course } = await params;
  const detail = await getCourseDetail(department, programme, course);
  if (!detail) return { title: "Course" };
  return {
    title: `${detail.code ? `${detail.code} ` : ""}${detail.title}`,
    description: detail.objectives[0] ?? `${detail.title} - syllabus, units, marks and activities.`,
  };
}

function kindLabel(kind: string): string {
  return kind.replaceAll("_", " ").toLowerCase();
}

export default async function CoursePage({
  params,
}: PageProps<"/[department]/[programme]/courses/[course]">) {
  const { department: departmentSlug, programme: programmeSlug, course: courseSlug } = await params;
  const detail = await getCourseDetail(departmentSlug, programmeSlug, courseSlug);
  if (!detail) notFound();

  const hasContent = detail.hasDetail && detail.units.length > 0;

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: detail.department.shortName ?? detail.department.name, href: `/${departmentSlug}` },
          { label: "Semesters", href: `/${departmentSlug}/${programmeSlug}` },
          {
            label: `Semester ${detail.semester}`,
            href: `/${departmentSlug}/${programmeSlug}/semesters/${detail.semester}`,
          },
          { label: detail.code ?? detail.title },
        ]}
      />

      <header className="mt-3">
        <div className="flex flex-wrap items-center gap-2">
          {detail.code ? (
            <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600">{detail.code}</span>
          ) : null}
          <CourseTypeChip type={detail.courseType} />
          <span className="text-xs text-zinc-500">
            {detail.programme.name} · Semester {detail.semester}
          </span>
        </div>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-zinc-900">{detail.title}</h1>
        <p className="mt-1 text-sm text-zinc-500">
          {detail.regulation.name} · Credits {detail.credits.total} · L-T-P{" "}
          {detail.credits.lecture}-{detail.credits.tutorial}-{detail.credits.practical}
        </p>
      </header>

      {!hasContent ? (
        <div className="mt-8 rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-900">
          <p className="font-medium">Detailed syllabus not published yet</p>
          <p className="mt-1 text-amber-800">
            The course is listed in the curriculum, but its units, marks scheme and activities have not
            been reviewed and published. Check back soon.
          </p>
        </div>
      ) : null}

      <div className="mt-8 grid gap-8 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {detail.objectives.length > 0 ? (
            <section aria-labelledby="objectives">
              <h2 id="objectives" className="text-lg font-semibold tracking-tight text-zinc-900">
                Subject objectives
              </h2>
              <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm leading-6 text-zinc-700">
                {detail.objectives.map((objective, index) => (
                  <li key={index}>{objective}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {detail.units.length > 0 ? (
            <section aria-labelledby="content">
              <h2 id="content" className="text-lg font-semibold tracking-tight text-zinc-900">
                Units &amp; topics
              </h2>
              <div className="mt-3 space-y-3">
                {detail.units.map((unit, index) => (
                  <details
                    key={unit.id}
                    id={`unit-${unit.id}`}
                    className="rounded-xl border border-zinc-200 bg-white shadow-sm"
                    open={index === 0}
                  >
                    <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-5 py-4">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-emerald-50 text-xs font-semibold text-emerald-800">
                        {unit.ordinal}
                      </span>
                      <span className="font-medium text-zinc-900">{unit.title}</span>
                      {unit.language === "ta" ? (
                        <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">Tamil</span>
                      ) : null}
                      <span className="ml-auto text-xs text-zinc-400">
                        {unit.activities.length > 0
                          ? `${unit.activities.length} activit${unit.activities.length === 1 ? "y" : "ies"}`
                          : ""}
                      </span>
                    </summary>
                    <div className="space-y-4 border-t border-zinc-100 px-5 py-4">
                      {unit.content ? (
                        <p className="whitespace-pre-line text-sm leading-6 text-zinc-700">{unit.content}</p>
                      ) : (
                        <p className="text-sm text-zinc-400">No content text for this unit.</p>
                      )}

                      {unit.topics.map((topic) => (
                        <div key={topic.id} className="rounded-lg bg-zinc-50 p-3">
                          <h4 className="text-sm font-medium text-zinc-800">{topic.title}</h4>
                          {topic.content ? (
                            <p className="mt-1 whitespace-pre-line text-sm leading-6 text-zinc-600">
                              {topic.content}
                            </p>
                          ) : null}
                          {topic.activities.length > 0 ? (
                            <ul className="mt-2 space-y-1 text-xs text-zinc-600">
                              {topic.activities.map((activity, activityIndex) => (
                                <li key={activityIndex}>
                                  <span className="font-medium text-emerald-700">{kindLabel(activity.kind)}:</span>{" "}
                                  {activity.description}
                                  {activity.marks != null ? ` (${activity.marks} marks)` : ""}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                        </div>
                      ))}

                      {unit.activities.length > 0 ? (
                        <div>
                          <h4 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                            Activities
                          </h4>
                          <ul className="mt-2 space-y-1.5">
                            {unit.activities.map((activity, activityIndex) => (
                              <li key={activityIndex} className="flex gap-2 text-sm text-zinc-600">
                                <span className="mt-1.5 inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                                <span>
                                  <span className="text-[11px] font-medium uppercase text-emerald-700">
                                    {kindLabel(activity.kind)}
                                  </span>{" "}
                                  {activity.description}
                                  {activity.marks != null ? ` (${activity.marks} marks)` : ""}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      ) : null}
                    </div>
                  </details>
                ))}
              </div>
            </section>
          ) : null}

          {detail.activities.length > 0 ? (
            <section aria-labelledby="course-activities">
              <h2 id="course-activities" className="text-lg font-semibold tracking-tight text-zinc-900">
                Activities & assessment tasks
              </h2>
              <ul className="mt-3 space-y-2">
                {detail.activities.map((activity, index) => (
                  <li key={index} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-700">
                    <span>
                      <span className="mr-2 text-[11px] font-medium uppercase text-emerald-700">
                        {kindLabel(activity.kind)}
                      </span>
                      {activity.description}
                    </span>
                    {activity.marks != null ? (
                      <span className="shrink-0 text-xs font-medium text-zinc-500">{activity.marks} marks</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {detail.outcomes.length > 0 ? (
            <section aria-labelledby="outcomes">
              <h2 id="outcomes" className="text-lg font-semibold tracking-tight text-zinc-900">
                Course outcomes
              </h2>
              <div className="mt-3 overflow-x-auto rounded-xl border border-zinc-200 bg-white shadow-sm">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <thead className="border-b border-zinc-200 bg-zinc-50 text-xs uppercase tracking-wide text-zinc-500">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-medium">CO</th>
                      <th scope="col" className="px-4 py-2 font-medium">Description</th>
                      <th scope="col" className="px-4 py-2 font-medium">PO / PSO</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-100">
                    {detail.outcomes.map((outcome) => (
                      <tr key={outcome.code} className="align-top">
                        <td className="px-4 py-2 font-mono text-xs text-zinc-500">{outcome.code}</td>
                        <td className="px-4 py-2 text-zinc-700">{outcome.description}</td>
                        <td className="px-4 py-2 text-xs text-zinc-500">
                          {outcome.mappings.length === 0
                            ? "—"
                            : outcome.mappings
                                .map((mapping) =>
                                  mapping.weight != null
                                    ? `${mapping.code}(${mapping.weight})`
                                    : mapping.code,
                                )
                                .join(", ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {detail.resources.length > 0 ? (
            <section aria-labelledby="resources">
              <h2 id="resources" className="text-lg font-semibold tracking-tight text-zinc-900">
                References &amp; resources
              </h2>
              <ul className="mt-3 space-y-2 rounded-xl border border-zinc-200 bg-white p-5 text-sm shadow-sm">
                {detail.resources.map((resource, index) => (
                  <li key={index} className="text-zinc-700">
                    <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-zinc-400">
                      {resource.kind}
                    </span>
                    {resource.url ? (
                      <a
                        href={resource.url}
                        target="_blank"
                        rel="noreferrer"
                        className="break-words text-emerald-700 underline decoration-emerald-300 underline-offset-2 hover:text-emerald-900"
                      >
                        {resource.title}
                      </a>
                    ) : (
                      <span className="break-words">{resource.title}</span>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {detail.markSchemes.length > 0 ? <MarkCalculator schemes={detail.markSchemes} /> : null}

          {detail.units.length > 0 ? (
            <AiAssistant
              courseId={detail.id}
              units={detail.units.map((unit) => ({ id: unit.id, title: unit.title }))}
            />
          ) : null}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-zinc-900">Credits</h2>
            <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
              {[
                ["L", detail.credits.lecture],
                ["T", detail.credits.tutorial],
                ["P", detail.credits.practical],
                ["C", detail.credits.total],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-zinc-50 py-2">
                  <dt className="text-[11px] font-medium uppercase text-zinc-500">{label}</dt>
                  <dd className="text-lg font-semibold text-zinc-900">{value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {detail.markSchemes.map((scheme, index) => (
            <MarkSchemeCard key={index} scheme={scheme} />
          ))}

          <Link
            href={`/${departmentSlug}/${programmeSlug}/semesters/${detail.semester}`}
            className="block rounded-xl border border-zinc-200 bg-white px-5 py-3 text-sm font-medium text-zinc-700 shadow-sm transition hover:border-emerald-300 hover:text-emerald-800"
          >
            ← All Semester {detail.semester} subjects
          </Link>
        </aside>
      </div>
    </main>
  );
}
