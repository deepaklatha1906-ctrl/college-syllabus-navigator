import Link from "next/link";

/** Human labels + colours for the Prisma CourseType enum values. */
const COURSE_TYPE_META: Record<string, { label: string; className: string }> = {
  THEORY: { label: "Theory", className: "bg-sky-50 text-sky-800 ring-sky-300" },
  LABORATORY: { label: "Lab", className: "bg-violet-50 text-violet-800 ring-violet-300" },
  LAB_INTEGRATED_THEORY: { label: "Theory + Lab", className: "bg-indigo-50 text-indigo-800 ring-indigo-300" },
  PROJECT_WORK: { label: "Project", className: "bg-amber-50 text-amber-800 ring-amber-300" },
  INTERNSHIP_PROJECT: { label: "Internship", className: "bg-amber-50 text-amber-800 ring-amber-300" },
  CAPSTONE: { label: "Capstone", className: "bg-amber-50 text-amber-800 ring-amber-300" },
  OPEN_ELECTIVE: { label: "Open elective", className: "bg-teal-50 text-teal-800 ring-teal-300" },
  SKILL_DEVELOPMENT: { label: "Skill", className: "bg-lime-50 text-lime-800 ring-lime-300" },
  SELF_LEARNING: { label: "Self learning", className: "bg-lime-50 text-lime-800 ring-lime-300" },
  HONOURS_ELECTIVE: { label: "Honours elective", className: "bg-teal-50 text-teal-800 ring-teal-300" },
  MINOR_ELECTIVE: { label: "Minor elective", className: "bg-teal-50 text-teal-800 ring-teal-300" },
};

export function CourseTypeChip({ type }: { type: string }) {
  const meta = COURSE_TYPE_META[type] ?? { label: "Course", className: "bg-zinc-100 text-zinc-700 ring-zinc-300" };
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${meta.className}`}>
      {meta.label}
    </span>
  );
}

export function EmptySyllabus({ departmentSlug }: { departmentSlug?: string }) {
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 px-6 py-10 text-center">
      <h2 className="text-lg font-semibold text-amber-900">Syllabus not published yet</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-amber-800">
        The syllabus for this programme is being prepared. Check back soon - published content appears here
        automatically.
      </p>
      <Link
        href={departmentSlug ? `/${departmentSlug}` : "/"}
        className="mt-4 inline-block rounded-lg bg-white px-4 py-2 text-sm font-medium text-amber-900 ring-1 ring-inset ring-amber-300 hover:bg-amber-100"
      >
        Back to the department
      </Link>
    </div>
  );
}

export function Breadcrumbs({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 text-xs text-zinc-500">
      {items.map((item, index) => (
        <span key={index} className="flex items-center gap-1">
          {index > 0 ? <span aria-hidden>/</span> : null}
          {item.href ? (
            <Link href={item.href} className="hover:text-zinc-800">
              {item.label}
            </Link>
          ) : (
            <span className="text-zinc-700">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
