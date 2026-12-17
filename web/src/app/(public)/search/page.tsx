import Link from "next/link";

import { Breadcrumbs } from "@/components/public/course-meta";
import { SearchForm } from "@/components/public/site-chrome";
import { searchSyllabus } from "@/lib/search";

export const metadata = { title: "Search" };
// Results depend on the query string - render per request.
export const instant = false;

const KIND_LABEL: Record<string, string> = {
  course: "Subject",
  unit: "Unit",
  topic: "Topic",
};

export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  const results = query.length >= 2 ? await searchSyllabus(query) : [];

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-10">
      <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Search" }]} />
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-zinc-900">Search the syllabus</h1>
      <div className="mt-5">
        <SearchForm defaultQuery={query} autoFocus />
      </div>

      {query.length > 0 && query.length < 2 ? (
        <p className="mt-6 text-sm text-zinc-500">Type at least two characters to search.</p>
      ) : null}

      {query.length >= 2 ? (
        <section className="mt-8" aria-live="polite">
          <h2 className="text-sm font-medium text-zinc-500">
            {results.length} result{results.length === 1 ? "" : "s"} for{" "}
            <span className="font-semibold text-zinc-800">&ldquo;{query}&rdquo;</span>
          </h2>

          {results.length === 0 ? (
            <div className="mt-4 rounded-xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600">
              <p className="font-medium text-zinc-800">No matches found.</p>
              <p className="mt-1">
                Try a shorter term, a course code (e.g. <code>MA25C01</code>), or a topic word like
                &ldquo;calculus&rdquo;. Only published syllabus content is searchable.
              </p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {results.map((hit) => (
                <li key={`${hit.kind}-${hit.id}`}>
                  <Link
                    href={`/${hit.departmentSlug}/${hit.programmeSlug}/courses/${hit.courseSlug}${
                      hit.kind === "unit" ? `#unit-${hit.id}` : ""
                    }`}
                    className="group block rounded-xl border border-zinc-200 bg-white p-4 shadow-sm transition hover:border-emerald-300 hover:shadow"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 ring-1 ring-inset ring-emerald-300">
                        {KIND_LABEL[hit.kind] ?? hit.kind}
                      </span>
                      <span className="text-xs text-zinc-500">
                        {hit.courseCode ? `${hit.courseCode} · ` : ""}
                        {hit.courseTitle} · Semester {hit.semester}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-medium text-zinc-900 group-hover:text-emerald-800">{hit.title}</h3>
                    {hit.snippet ? (
                      <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{hit.snippet}</p>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {query.length === 0 ? (
        <div className="mt-10 grid gap-3 text-sm text-zinc-500 sm:grid-cols-3">
          <p className="rounded-xl border border-zinc-200 bg-white p-4">
            <span className="block font-medium text-zinc-800">By subject</span>e.g. &ldquo;data structures&rdquo;
          </p>
          <p className="rounded-xl border border-zinc-200 bg-white p-4">
            <span className="block font-medium text-zinc-800">By code</span>e.g. &ldquo;MA25C01&rdquo;
          </p>
          <p className="rounded-xl border border-zinc-200 bg-white p-4">
            <span className="block font-medium text-zinc-800">By topic</span>e.g. &ldquo;normalization&rdquo;
          </p>
        </div>
      ) : null}
    </main>
  );
}
