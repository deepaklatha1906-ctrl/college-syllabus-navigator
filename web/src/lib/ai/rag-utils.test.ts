import { describe, expect, it } from "vitest";

import type { RetrievedChunk } from "@/lib/ai/assistant-types";
import { buildContext, cacheKey, citedSources, toVectorLiteral } from "@/lib/ai/rag-utils";

function chunk(overrides: Partial<RetrievedChunk> = {}): RetrievedChunk {
  return {
    id: "chunk-1",
    content: "Stack: representation, operations and applications.",
    unitTitle: "Linear Data Structures",
    unitId: "unit-1",
    courseTitle: "Data Structures",
    courseCode: "CS25C08",
    courseSlug: "cs25c08-data-structures",
    semester: 3,
    departmentSlug: "ai-ds",
    programmeSlug: "btech-ai-ds",
    ...overrides,
  };
}

describe("cacheKey", () => {
  it("is stable and distinguishes inputs", () => {
    expect(cacheKey(["ask", "what is a stack", "v1"])).toBe(cacheKey(["ask", "what is a stack", "v1"]));
    expect(cacheKey(["ask", "what is a stack", "v1"])).not.toBe(cacheKey(["ask", "what is a stack", "v2"]));
  });
});

describe("toVectorLiteral", () => {
  it("formats numbers for the pgvector cast", () => {
    expect(toVectorLiteral([0.5, -1, 2])).toBe("[0.50000000,-1.00000000,2.00000000]");
  });
});

describe("buildContext", () => {
  it("numbers excerpts with course and unit headers", () => {
    const context = buildContext([chunk(), chunk({ id: "chunk-2", unitTitle: null })]);
    expect(context).toContain("[1] CS25C08 Data Structures - Linear Data Structures");
    expect(context).toContain("[2] CS25C08 Data Structures\n");
    expect(context).toContain("Stack: representation");
  });

  it("stops at the character budget", () => {
    const context = buildContext([chunk(), chunk({ id: "chunk-2" })], 80);
    expect(context).toContain("[1]");
    expect(context).not.toContain("[2]");
  });
});

describe("citedSources", () => {
  it("returns the chunks the answer cited", () => {
    const chunks = [chunk({ id: "a" }), chunk({ id: "b" }), chunk({ id: "c" })];
    expect(citedSources("Stacks are LIFO [2].", chunks).map((item) => item.id)).toEqual(["b"]);
  });

  it("falls back to the top 3 when nothing is cited", () => {
    const chunks = [chunk({ id: "a" }), chunk({ id: "b" }), chunk({ id: "c" }), chunk({ id: "d" })];
    expect(citedSources("No citations here.", chunks).map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("ignores out-of-range citation numbers", () => {
    const chunks = [chunk({ id: "a" })];
    expect(citedSources("Only [9] exists.", chunks).map((item) => item.id)).toEqual(["a"]);
  });
});
