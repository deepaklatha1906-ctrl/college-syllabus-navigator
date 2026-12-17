import Link from "next/link";

import { SearchForm } from "@/components/public/site-chrome";
import { getDepartments } from "@/lib/syllabus";

export default async function HomePage() {
  const departments = await getDepartments();

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-12 sm:py-16">
      <section className="max-w-2xl">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-700">
          College Syllabus Navigator
        </p>
        <h1 className="mt-3 text-4xl font-semibold tracking-tight text-zinc-900 sm:text-5xl">
          Know exactly what to study.
        </h1>
        <p className="mt-4 text-lg leading-8 text-zinc-600">
          Subjects, units, topics, marks schemes, activities and notes - searchable, with AI study help
          grounded in your official syllabus.
        </p>
        <div className="mt-6 max-w-xl">
          <SearchForm />
        </div>
      </section>

      <section className="mt-14">
        <h2 className="text-lg font-semibold tracking-tight text-zinc-900">Departments</h2>
        {departments.length === 0 ? (
          <p className="mt-3 text-sm text-zinc-500">
            No departments configured yet. Run the database seed (<code>npm run db:seed</code>).
          </p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {departments.map((department) => (
              <li key={department.id}>
                <Link
                  href={`/${department.slug}`}
                  className="group block h-full rounded-xl border border-zinc-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-emerald-700">
                    {department.shortName ?? "Department"}
                  </p>
                  <h3 className="mt-1 text-lg font-semibold text-zinc-900 group-hover:text-emerald-800">
                    {department.name}
                  </h3>
                  <p className="mt-1 text-sm text-zinc-500">
                    {department.programmeCount} programme{department.programmeCount === 1 ? "" : "s"}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
