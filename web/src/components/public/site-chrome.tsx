import Link from "next/link";

/** Shared search form (header, home hero and search page). */
export function SearchForm({
  defaultQuery = "",
  autoFocus = false,
  compact = false,
}: {
  defaultQuery?: string;
  autoFocus?: boolean;
  compact?: boolean;
}) {
  return (
    <form action="/search" method="get" role="search" className="flex w-full items-center gap-2">
      <label htmlFor={compact ? "header-search" : "page-search"} className="sr-only">
        Search the syllabus
      </label>
      <input
        id={compact ? "header-search" : "page-search"}
        name="q"
        type="search"
        defaultValue={defaultQuery}
        autoFocus={autoFocus}
        placeholder="Search subjects, units, topics…"
        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
      />
      <button
        type="submit"
        className="shrink-0 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
      >
        Search
      </button>
    </form>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-zinc-200 bg-white/90 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
        <Link href="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight text-zinc-900">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-600 text-xs font-bold text-white">
            SN
          </span>
          <span className="hidden sm:inline">Syllabus Navigator</span>
        </Link>
        <div className="ml-auto w-full max-w-sm">
          <SearchForm compact />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-zinc-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-zinc-500">
        <p>College Syllabus Navigator - built for students.</p>
        <p>
          <Link href="/admin" className="hover:text-zinc-800">
            Admin
          </Link>
        </p>
      </div>
    </footer>
  );
}
