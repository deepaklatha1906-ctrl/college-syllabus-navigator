import "server-only";

/** Client for the FastAPI AI helpers (/embed and /chat). */

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export class AiServiceError extends Error {
  readonly userMessage: string;

  constructor(message: string, userMessage: string) {
    super(message);
    this.name = "AiServiceError";
    this.userMessage = userMessage;
  }
}

function baseUrl(): string {
  const url = process.env.INGESTION_SERVICE_URL;
  if (!url) {
    throw new AiServiceError(
      "INGESTION_SERVICE_URL is not configured",
      "The AI assistant is not configured yet.",
    );
  }
  return url.replace(/\/+$/, "");
}

function serviceHeaders(): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (process.env.INGESTION_SERVICE_TOKEN) {
    headers["X-Service-Token"] = process.env.INGESTION_SERVICE_TOKEN;
  }
  return headers;
}

async function postJson<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method: "POST",
      headers: serviceHeaders(),
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    throw new AiServiceError(
      `AI service unreachable: ${String(error)}`,
      "The AI assistant is temporarily unavailable. Please try again in a minute.",
    );
  }

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new AiServiceError(
      `AI service returned ${response.status}: ${detail.slice(0, 300)}`,
      response.status === 503
        ? "The AI assistant is temporarily unavailable. Please try again in a minute."
        : "The AI assistant could not process this request.",
    );
  }
  return (await response.json()) as T;
}

export type EmbedResponse = { model: string; dimension: number; embeddings: number[][] };

export async function embedTexts(texts: string[]): Promise<EmbedResponse> {
  return postJson<EmbedResponse>("/embed", { texts }, 120_000);
}

export type ChatResponse = { content: string; model: string; fallbackUsed: boolean };

export async function chat(
  messages: ChatMessage[],
  options: { temperature?: number; maxTokens?: number } = {},
): Promise<ChatResponse> {
  return postJson<ChatResponse>(
    "/chat",
    {
      messages,
      temperature: options.temperature ?? 0.2,
      max_tokens: options.maxTokens ?? 1200,
    },
    90_000,
  );
}
