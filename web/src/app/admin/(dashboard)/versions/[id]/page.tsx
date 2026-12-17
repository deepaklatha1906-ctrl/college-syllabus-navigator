import Link from "next/link";
import { notFound } from "next/navigation";

import { discardVersion, markInReview, publishVersionAction, createEditableCopy } from "@/app/actions/review";
import { rebuildAiIndex } from "@/app/actions/ai";
import { buttonClass, Card, Notice, SeverityBadge, StatusBadge } from "@/components/admin/ui";
import { parseIssues } from "@/lib/admin/schema";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export const metadata = { title: "Syllabus version" };
export const instant = false;

export default async function VersionPage({ params, searchParams }: PageProps<"/admin/versions/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const { error, published } = await searchParams;
  const errorMessage = Array.isArray(error) ? error[0] : error;
  const wasPublished = (Array.isArray(published) ? published[0] : published) === "1";

  const version = await prisma.syllabusVersion.findUnique({
    where: { id },
    include: {
      regulation: { include: { programme: { include: { department: true } } } },
      ingestionJobs: { orderBy: { createdAt: "desc" } },
      _count: { select: { courses: true } },
    },
  });
  if (!version) notFound();

  const job = version.ingestionJobs[0];
  const issues = parseIssues(job?.validationReport);
  const counts = {
    error: issues.filter((issue) => issue.severity === "error").length,
    warning: issues.filter((issue) => issue.severity === "warning").length,
    info: issues.filter((issue) => issue.severity === "info").length,
  };
  const activeVersion = await prisma.syllabusVersion.findFirst({
    where: { regulationId: version.regulationId, status: "PUBLISHED" },
  });
  const chunkCount = await prisma.contentChunk.count({
    where: { course: { syllabusVersionId: version.id } },
  });
  const editable = version.status === "DRAFT" || version.status === "IN_REVIEW";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-zinc-500 hover:text-zinc-800">
            ← All versions
          </Link>
          <h1 className="mt-1 flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight text-zinc-900">
            {version.label} <StatusBadge status={version.status} />
          </h1>
          <p className="mt-1 text-sm text-zinc-500">
            {version.regulation.programme.department.name} · {version.regulation.programme.name} ·
            Regulations {version.regulation.year}
          </p>
        </div>
        {job?.status === "SUCCEEDED" ? (
          <Link href={`/admin/versions/${version.id}/review`} className={buttonClass("primary")}>
            Open review screen
          </Link>
        ) : null}
      </div>

      {wasPublished ? <Notice tone="success">Version published. It is now the active syllabus.</Notice> : null}
      {errorMessage ? <Notice tone="error">{errorMessage}</Notice> : null}
      {activeVersion && activeVersion.id !== version.id ? (
        <Notice>
          Active version for this regulation: <span className="font-medium">{activeVersion.label}</span>.
          Publishing this version archives it.
        </Notice>
      ) : null}
      {activeVersion?.id === version.id ? (
        <Notice tone="success">This version is the active syllabus shown to students.</Notice>
      ) : null}

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Document</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Source file</dt>
              <dd className="truncate font-medium text-zinc-800">{version.sourceFile ?? "—"}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">SHA-256</dt>
              <dd className="font-mono text-xs text-zinc-600">{version.fileHash?.slice(0, 16) ?? "—"}…</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Created</dt>
              <dd className="text-zinc-800">{version.createdAt.toLocaleString()}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-zinc-500">Published content</dt>
              <dd className="text-zinc-800">{version._count.courses} courses</dd>
            </div>
          </dl>
        </Card>

        <Card className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Ingestion job</h2>
          {job ? (
            <div className="mt-3 space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <StatusBadge status={job.status} />
                <span className="text-xs text-zinc-500">parser {job.parserVersion ?? "?"}</span>
              </div>
              {job.errorMessage ? <p className="text-red-700">{job.errorMessage}</p> : null}
              <div className="flex flex-wrap gap-2 pt-1">
                <span className="text-xs text-zinc-500">Issues:</span>
                <SeverityBadge severity="error" /> <span className="text-xs">{counts.error}</span>
                <SeverityBadge severity="warning" /> <span className="text-xs">{counts.warning}</span>
                <SeverityBadge severity="info" /> <span className="text-xs">{counts.info}</span>
              </div>
              <p className="text-xs text-zinc-500">
                Started {job.startedAt?.toLocaleString() ?? "—"}
                {job.finishedAt ? ` · finished ${job.finishedAt.toLocaleString()}` : ""}
              </p>
            </div>
          ) : (
            <p className="mt-3 text-sm text-zinc-500">No ingestion ran for this version.</p>
          )}
        </Card>
      </div>

      {editable ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Workflow</h2>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            {version.status === "DRAFT" && job?.status === "SUCCEEDED" ? (
              <form action={markInReview.bind(null, version.id)}>
                <button type="submit" className={buttonClass("secondary")}>
                  Mark in review
                </button>
              </form>
            ) : null}
            {version.status === "IN_REVIEW" ? (
              <form action={publishVersionAction.bind(null, version.id)} className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-zinc-600">
                  <input type="checkbox" name="confirm" required className="h-4 w-4 rounded border-zinc-300" />
                  I reviewed the parsed content
                </label>
                <button type="submit" className={buttonClass("primary")}>
                  Publish version
                </button>
              </form>
            ) : null}
            {version.status !== "DRAFT" || !job?.status || job.status === "FAILED" ? (
              <form action={discardVersion.bind(null, version.id)} className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-sm text-zinc-600">
                  <input type="checkbox" name="confirm" required className="h-4 w-4 rounded border-zinc-300" />
                  Discard this version
                </label>
                <button type="submit" className={buttonClass("danger")}>
                  Discard
                </button>
              </form>
            ) : null}
          </div>
          {version.status === "DRAFT" ? (
            <p className="mt-3 text-xs text-zinc-500">
              Mark in review after checking the parsed content on the review screen. Publishing is only
              possible from review.
            </p>
          ) : (
            <p className="mt-3 text-xs text-zinc-500">
              Publishing writes the reviewed content to the database and archives the previous published
              version. This can take a minute for the full syllabus.
            </p>
          )}
        </Card>
      ) : null}

      {version.status === "PUBLISHED" && job?.status === "SUCCEEDED" ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Edit this published syllabus</h2>
          <p className="mt-2 text-sm text-zinc-600">
            Creates a draft copy of this version&apos;s reviewed content. The live syllabus stays online
            untouched until you publish the copy.
          </p>
          <form action={createEditableCopy.bind(null, version.id)} className="mt-3">
            <button type="submit" className={buttonClass("primary")}>
              Create editable copy
            </button>
          </form>
        </Card>
      ) : null}

      <Card className="p-5">
        <h2 className="text-sm font-semibold text-zinc-900">AI assistant index</h2>
        <p className="mt-2 text-sm text-zinc-600">
          {chunkCount} content chunk{chunkCount === 1 ? "" : "s"} embedded
          {chunkCount === 0 ? " - rebuild to enable the AI assistant for this version" : ""}.
        </p>
        {version.status === "PUBLISHED" ? (
          <form action={rebuildAiIndex.bind(null, version.id)} className="mt-3">
            <button type="submit" className={buttonClass("secondary")}>
              Rebuild AI index
            </button>
          </form>
        ) : (
          <p className="mt-2 text-xs text-zinc-500">
            The index is built automatically when the version is published.
          </p>
        )}
      </Card>

      {job?.status === "SUCCEEDED" && issues.length > 0 ? (
        <Card className="p-5">
          <h2 className="text-sm font-semibold text-zinc-900">Validation issues</h2>
          <ul className="mt-3 space-y-2 text-sm">
            {issues.slice(0, 30).map((issue, index) => (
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
          {issues.length > 30 ? (
            <p className="mt-2 text-xs text-zinc-500">…and {issues.length - 30} more on the review screen.</p>
          ) : null}
        </Card>
      ) : null}
    </div>
  );
}
