import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs } from "@/components/public/course-meta";
import { getDepartment, getProgrammes } from "@/lib/syllabus";

// Dynamic route with request-time params; content is cached by the data layer.
export const instant = false;

export default async function DepartmentPage({ params }: PageProps<"/[department]">) {
  const { department: departmentSlug } = await params;
  const department = await getDepartment(departmentSlug);
  if (!department) notFound();

  const programmes = await getProgrammes(departmentSlug);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: department.shortName ?? department.name }]} />
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-900">{department.name}</h1>
      <p className="mt-1 text-sm text-zinc-500">
        Choose a programme to browse its semesters and courses.
      </p>

      {programmes.length === 0 ? (
        <p className="mt-8 rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          No programmes configured for this department yet.
        </p>
      ) : (
        <ul className="mt-8 space-y-4">
          {programmes.map((programme) => (
            <li key={programme.id} className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-zinc-900">{programme.name}</h2>
                  {programme.degree ? <p className="text-sm text-zinc-500">{programme.degree}</p> : null}
                </div>
                <Link
                  href={`/${departmentSlug}/${programme.slug}`}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700"
                >
                  Browse semesters
                </Link>
              </div>
              <ul className="mt-4 flex flex-wrap gap-2">
                {programme.regulations.length === 0 ? (
                  <li className="text-sm text-zinc-500">No regulations configured yet.</li>
                ) : (
                  programme.regulations.map((regulation) => (
                    <li
                      key={regulation.slug}
                      className="flex items-center gap-2 rounded-full border border-zinc-200 px-3 py-1 text-xs text-zinc-700"
                    >
                      {regulation.name}
                      <span
                        className={
                          regulation.hasPublishedSyllabus
                            ? "rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800 ring-1 ring-inset ring-emerald-300"
                            : "rounded-full bg-zinc-100 px-2 py-0.5 font-medium text-zinc-600 ring-1 ring-inset ring-zinc-300"
                        }
                      >
                        {regulation.hasPublishedSyllabus ? "published" : "coming soon"}
                      </span>
                    </li>
                  ))
                )}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
