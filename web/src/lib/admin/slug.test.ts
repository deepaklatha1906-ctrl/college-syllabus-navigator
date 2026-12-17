import { describe, expect, it } from "vitest";

import { SlugRegistry, slugify } from "@/lib/admin/slug";

describe("slugify", () => {
  it("normalizes text", () => {
    expect(slugify("MA25C01 Applied Calculus")).toBe("ma25c01-applied-calculus");
    expect(slugify("English Essentials – I")).toBe("english-essentials-i");
    expect(slugify("  L-T-P  ")).toBe("l-t-p");
  });

  it("keeps latin text from mixed Tamil titles", () => {
    expect(slugify("தமிழர் மரபு / Heritage of Tamils")).toBe("heritage-of-tamils");
  });

  it("returns empty for non-latin text", () => {
    expect(slugify("தமிழ்")).toBe("");
    expect(slugify("   ")).toBe("");
  });
});

describe("SlugRegistry", () => {
  it("dedupes within its scope", () => {
    const registry = new SlugRegistry();
    expect(registry.take("Applied Calculus", "course-1")).toBe("applied-calculus");
    expect(registry.take("Applied Calculus", "course-2")).toBe("applied-calculus-2");
    expect(registry.take("Applied Calculus", "course-3")).toBe("applied-calculus-3");
  });

  it("uses the fallback for empty slugs", () => {
    const registry = new SlugRegistry();
    expect(registry.take("தமிழ்", "course-7")).toBe("course-7");
    expect(registry.take("", "course-7")).toBe("course-7-2");
  });
});
