/**
 * Text chunking for RAG.
 *
 * Splits long syllabus content on sentence boundaries into overlapping chunks
 * so an answer can quote a complete thought from either side of a boundary.
 * Pure functions only - unit tested.
 */

const SENTENCE_SPLIT = /(?<=[.!?;:])\s+/;

export function chunkText(text: string, maxChars = 900, overlapChars = 120): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxChars) return [normalized];

  // Sentence list; a single sentence longer than maxChars is hard-split.
  const sentences: string[] = [];
  for (const piece of normalized.split(SENTENCE_SPLIT)) {
    const trimmed = piece.trim();
    if (!trimmed) continue;
    if (trimmed.length > maxChars) {
      for (let index = 0; index < trimmed.length; index += maxChars) {
        sentences.push(trimmed.slice(index, index + maxChars));
      }
    } else {
      sentences.push(trimmed);
    }
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < sentences.length) {
    let end = start;
    let length = 0;
    // Always take at least one sentence, then as many as fit.
    while (end < sentences.length && (end === start || length + sentences[end].length + 1 <= maxChars)) {
      length += sentences[end].length + 1;
      end += 1;
    }
    chunks.push(sentences.slice(start, end).join(" "));
    if (end >= sentences.length) break;

    // Step back for the overlap, but always move forward.
    let next = end;
    let tail = 0;
    while (next > start + 1 && tail < overlapChars) {
      next -= 1;
      tail += sentences[next].length + 1;
    }
    start = next;
  }
  return chunks;
}
