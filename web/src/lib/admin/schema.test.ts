import { describe, expect, it } from "vitest";

import { parseIssues, parseNormalizedSyllabus } from "@/lib/admin/schema";

const base = {
  document: { file_name: "x.pdf", page_count: 10, parser_version: "0.1.0" },
  programme: {},
  semesters: [],
  courses: [],
  issues: [],
};

describe("parseNormalizedSyllabus", () => {
  it("accepts a minimal document with defaults", () => {
    const doc = parseNormalizedSyllabus(base);
    expect(doc).not.toBeNull();
    expect(doc!.courses).toEqual([]);
    expect(doc!.semesters).toEqual([]);
  });

  it("keeps unknown keys - review edits must not drop parsed data", () => {
    const doc = parseNormalizedSyllabus({ ...base, customSection: { a: 1 } });
    expect((doc as Record<string, unknown>).customSection).toEqual({ a: 1 });
  });

  it("fills course defaults", () => {
    const doc = parseNormalizedSyllabus({ ...base, courses: [{ code: null, title: "Intro" }] });
    const course = doc!.courses[0];
    expect(course.credits).toEqual({ lecture: 0, tutorial: 0, practical: 0, credits: 0 });
    expect(course.units).toEqual([]);
    expect(course.has_detail).toBe(false);
  });

  it("rejects values that are not normalized documents", () => {
    expect(parseNormalizedSyllabus(null)).toBeNull();
    expect(parseNormalizedSyllabus({})).toBeNull();
    expect(parseNormalizedSyllabus({ document: { file_name: 1 } })).toBeNull();
  });
});

describe("parseIssues", () => {
  it("keeps valid entries and drops invalid ones", () => {
    const issues = parseIssues([
      { severity: "warning", code: "X", message: "m" },
      { nope: true },
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0].code).toBe("X");
  });

  it("returns an empty list for garbage", () => {
    expect(parseIssues("not an array")).toEqual([]);
    expect(parseIssues(null)).toEqual([]);
  });
});
