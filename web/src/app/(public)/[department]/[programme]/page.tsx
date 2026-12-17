import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumbs, EmptySyllabus } from "@/components/public/course-meta";
import { getProgrammeOverview, getProgrammes } from "@/lib/syllabus";

// Dynamic route with request-time params; content is cached by the data layer.
export const instant = false;

export default async function ProgrammePage({ params }: PageProps<"/[department]/[programme]">) {
  const { department: departmentSlug, programme: programmeSlug } = await params;
  const overview = await getProgrammeOverview(departmentSlug, programmeSlug);

  if (!overview) {
    // Distinguish a wrong URL from a programme whose syllabus is not published yet.
    const programmes = await getProgrammes(departmentSlug);
    if (!programmes.some((programme) => programme.slug === programmeSlug)) notFound();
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
          { label: overview.department.shortName ?? overview.department.name, href: `/${departmentSlug}` },
          { label: overview.programme.name },
        ]}
      />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight text-zinc-900">{overview.programme.name}</h1>
          <p className="mt-1 text-sm text-zinc-500">
            {overview.regulation.name} · {overview.totalCredits} credits across {overview.semesters.length} semesters
          </p>
        </div>
        <Link
          href={`/${departmentSlug}`}
          className="text-sm text-zinc-500 hover:text-zinc-800"
        >
          ← Back to {overview.department.shortName ?? overview.department.name}
        </Link>
      </div>

      <h2 className="mt-10 text-lg font-semibold tracking-tight text-zinc-900">Semesters</h2>
      <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {overview.semesters.map((semester) => (
          <li key={semester.number}>
            <Link
              href={`/${departmentSlug}/${programmeSlug}/semesters/${semester.number}`}
              className="group block h-full rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
            >
              <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                Semester {semester.number}
              </p>
              <p className="mt-2 text-2xl font-semibold text-zinc-900">{semester.credits}</p>
              <p className="text-xs text-zinc-500">credits · {semester.courseCount} courses</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
