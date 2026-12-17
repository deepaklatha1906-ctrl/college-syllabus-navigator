import "server-only";

export type IngestionOutcome = { ok: true; data: unknown } | { ok: false; error: string };

/**
 * Send a PDF to the FastAPI ingestion service and return the normalized JSON.
 * The service URL/token are server-side environment variables.
 */
export async function runIngestion(file: {
  name: string;
  type: string;
  data: ArrayBuffer;
}): Promise<IngestionOutcome> {
  const baseUrl = process.env.INGESTION_SERVICE_URL;
  if (!baseUrl) {
    return { ok: false, error: "INGESTION_SERVICE_URL is not configured" };
  }

  const form = new FormData();
  form.append("file", new Blob([file.data], { type: file.type }), file.name);

  const headers: Record<string, string> = {};
  if (process.env.INGESTION_SERVICE_TOKEN) {
    headers["X-Service-Token"] = process.env.INGESTION_SERVICE_TOKEN;
  }

  try {
    const response = await fetch(`${baseUrl.replace(/\/+$/, "")}/ingest`, {
      method: "POST",
      body: form,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(180_000),
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      return { ok: false, error: `Ingestion service returned ${response.status}: ${text.slice(0, 300)}` };
    }
    return { ok: true, data: await response.json() };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, error: `Could not reach the ingestion service: ${message}` };
  }
}
