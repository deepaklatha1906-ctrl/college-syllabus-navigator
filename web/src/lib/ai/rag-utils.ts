/**
 * Pure RAG helpers - no database, no server-only imports, unit tested.
 */

import { createHash } from "node:crypto";

import type { RetrievedChunk } from "./assistant-types";

export function cacheKey(parts: (string | number)[]): string {
  return createHash("sha256").update(parts.join("|")).digest("hex");
}

export function contentHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function toVectorLiteral(embedding: number[]): string {
  return `[${embedding.map((value) => Number(value).toFixed(8)).join(",")}]`;
}

/** Numbered excerpts, bounded by maxChars (the first excerpt always fits). */
export function buildContext(chunks: RetrievedChunk[], maxChars = 6000): string {
  let context = "";
  let index = 1;
  for (const chunk of chunks) {
    const header = `[${index}] ${chunk.courseCode ?? ""} ${chunk.courseTitle}${
      chunk.unitTitle ? ` - ${chunk.unitTitle}` : ""
    }`.trim();
    const entry = `${header}\n${chunk.content}\n\n`;
    if (index > 1 && context.length + entry.length > maxChars) break;
    context += entry;
    index += 1;
  }
  return context.trim();
}

/** Sources the model actually cited ([1], [2]...), or the top 3 as a fallback. */
export function citedSources(answer: string, chunks: RetrievedChunk[]): RetrievedChunk[] {
  const indices = new Set([...answer.matchAll(/\[(\d+)\]/g)].map((match) => Number(match[1]) - 1));
  const cited = chunks.filter((_, index) => indices.has(index));
  return cited.length > 0 ? cited : chunks.slice(0, 3);
}
