import { buttonClass, Card, Field, inputClass, Notice } from "@/components/admin/ui";
import { requireAdmin } from "@/lib/auth";

export const metadata = { title: "Upload syllabus" };

export default async function UploadPage({ searchParams }: PageProps<"/admin/upload">) {
  await requireAdmin();
  const { error } = await searchParams;
  const message = Array.isArray(error) ? error[0] : error;
  const ingestionConfigured = Boolean(process.env.INGESTION_SERVICE_URL);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-900">Upload syllabus PDF</h1>
        <p className="mt-1 text-sm text-zinc-500">
          The PDF is parsed by the ingestion service and stored as a draft. Nothing is visible to students
          until you review and publish it.
        </p>
      </div>

      {message ? <Notice tone="error">{message}</Notice> : null}
      {!ingestionConfigured ? (
        <Notice>
          <code>INGESTION_SERVICE_URL</code> is not configured. Start the Python service (
          <code>uvicorn app.main:app --port 8000</code>) and set it in <code>web/.env</code>.
        </Notice>
      ) : null}

      <Card className="p-6">
        <div className="mb-4 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          The department, programme and regulation year are read from the PDF automatically. If they are
          new they are created and kept separate from the existing ones; if they already exist the syllabus
          is filed under them.
        </div>
        <form action="/api/admin/upload" method="post" encType="multipart/form-data" className="space-y-4">
          <Field label="Label (optional)" hint="Shown in the admin list, e.g. 'AI&DS syllabus - Dec 2026'.">
            <input name="label" type="text" maxLength={200} className={inputClass} />
          </Field>
          <Field
            label="Regulation year (optional)"
            hint="Only needed when the PDF does not state its regulation year."
          >
            <input name="regulationYear" type="number" min={1990} max={2100} placeholder="e.g. 2025" className={inputClass} />
          </Field>
          <Field label="Syllabus PDF" hint="Max 30 MB. Only PDF files are accepted.">
            <input
              name="file"
              type="file"
              accept="application/pdf,.pdf"
              required
              className="block w-full text-sm text-zinc-600 file:mr-3 file:rounded-lg file:border-0 file:bg-emerald-50 file:px-4 file:py-2 file:text-sm file:font-medium file:text-emerald-800 hover:file:bg-emerald-100"
            />
          </Field>
          <button type="submit" className={buttonClass("primary")} disabled={!ingestionConfigured}>
            Upload, detect and parse
          </button>
        </form>
      </Card>
    </div>
  );
}
