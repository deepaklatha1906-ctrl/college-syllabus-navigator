import Link from "next/link";

import { buttonClass, Card, StatusBadge } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Admin" };
export const instant = false;

export default async function AdminHome() {
  await requireAdmin();

  const versions = await prisma.syllabusVersion.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      regulation: { include: { programme: { include: { department: true } } } },
      ingestionJobs: { orderBy: { createdAt: "desc" }, take: 1 },
      _count: { select: { courses: true } },
    },
  });

  const published = versions.filter((version) => version.status === "PUBLISHED");

  // Group by department so each department's regulations stay separate.
  const grouped = new Map<
    string,
    { name: string; shortName: string | null; versions: typeof versions }
  >();
  for (const version of versions) {
    const department = version.regulation.programme.department;
    const entry = grouped.get(department.id) ?? {
      name: department.name,
      shortName: department.shortName,
      versions: [],
    };
    entry.versions.push(version);
    grouped.set(department.id, entry);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Syllabus versions</h1>
          <p className="mt-1 text-sm text-zinc-500">
            Upload, review and publish syllabus documents. Only the published version is shown to students.
          </p>
        </div>
        <Link href="/admin/upload" className={buttonClass("primary")}>
          Upload syllabus PDF
        </Link>
      </div>

      {published.length > 0 ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          <span className="font-medium">Active:</span>{" "}
          {published.map((version) => `${version.regulation.programme.name} - ${version.label}`).join(" | ")}
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          No published syllabus yet. Students will see an empty catalogue until a version is published.
        </div>
      )}

      {versions.length === 0 ? (
        <Card className="p-10 text-center text-sm text-zinc-500">
          Nothing uploaded yet.{" "}
          <Link href="/admin/upload" className="font-medium text-emerald-700 underline">
            Upload the first syllabus PDF
          </Link>
          .
        </Card>
      ) : (
        <div className="space-y-6">
          {[...grouped.entries()].map(([departmentId, group]) => (
            <section key={departmentId}>
              <h2 className="mb-2 flex items-center gap-2 text-lg font-semibold tracking-tight text-zinc-900">
                {group.name}
                {group.shortName ? (
                  <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600">
                    {group.shortName}
                  </span>
                ) : null}
                <span className="text-sm font-normal text-zinc-500">
                  {group.versions.length} version{group.versions.length === 1 ? "" : "s"}
                </span>
              </h2>
              <Card>
                <ul className="divide-y divide-zinc-100">
                  {group.versions.map((version) => {
                    const job = version.ingestionJobs[0];
                    return (
                      <li key={version.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-4">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-zinc-900">{version.label}</span>
                            <StatusBadge status={version.status} />
                            {job ? <StatusBadge status={job.status} /> : null}
                          </div>
                          <p className="mt-1 text-xs text-zinc-500">
                            {version.regulation.programme.name} · {version.regulation.name} ·{" "}
                            {version._count.courses} published courses · updated{" "}
                            {version.updatedAt.toLocaleDateString()}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {job?.status === "SUCCEEDED" ? (
                            <Link
                              href={`/admin/versions/${version.id}/review`}
                              className={buttonClass("secondary")}
                            >
                              Review
                            </Link>
                          ) : null}
                          <Link href={`/admin/versions/${version.id}`} className={buttonClass("secondary")}>
                            Open
                          </Link>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
