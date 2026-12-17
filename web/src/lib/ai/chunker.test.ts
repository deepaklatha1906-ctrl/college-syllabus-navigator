import { describe, expect, it } from "vitest";

import { chunkText } from "@/lib/ai/chunker";

const sentence = "Data structures organize information efficiently for algorithms. ";

describe("chunkText", () => {
  it("returns nothing for empty input", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   \n\t ")).toEqual([]);
  });

  it("keeps short text as one chunk", () => {
    const text = "Stacks are LIFO. Queues are FIFO.";
    expect(chunkText(text)).toEqual([text]);
  });

  it("normalizes whitespace", () => {
    expect(chunkText("a   b\n\nc")).toEqual(["a b c"]);
  });

  it("splits long text into overlapping chunks", () => {
    const text = sentence.repeat(40); // ~2560 chars
    const chunks = chunkText(text, 900, 120);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(900);
    }
    // Coverage: the first and last sentences survive.
    expect(chunks[0]).toContain("Data structures organize");
    expect(chunks[chunks.length - 1]).toContain("Data structures organize");
    // Consecutive chunks overlap.
    const firstWords = chunks[0].split(" ").slice(-5).join(" ");
    expect(chunks[1]).toContain(firstWords);
  });

  it("hard-splits a single oversized sentence", () => {
    const text = "word ".repeat(1000).trim(); // one 'sentence', ~5000 chars
    const chunks = chunkText(text, 900, 100);
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.length).toBeLessThanOrEqual(900);
    }
  });

  it("always makes progress (no empty or duplicated chunks)", () => {
    const text = Array.from(
      { length: 10 },
      (_, index) => `Sentence number ${index} explains a different concept. `,
    ).join("");
    const chunks = chunkText(text, 300, 80);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length > 0)).toBe(true);
    expect(new Set(chunks).size).toBe(chunks.length);
  });
});
