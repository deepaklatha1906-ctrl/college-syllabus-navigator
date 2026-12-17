import { describe, expect, it } from "vitest";

import { mapCourseCategory, mapCourseType } from "@/lib/admin/mapping";

describe("mapCourseType", () => {
  it("maps known abbreviations", () => {
    expect(mapCourseType("T")).toBe("THEORY");
    expect(mapCourseType("LIT")).toBe("LAB_INTEGRATED_THEORY");
    expect(mapCourseType("L")).toBe("LABORATORY");
    expect(mapCourseType("PW")).toBe("PROJECT_WORK");
    expect(mapCourseType("IPW")).toBe("INTERNSHIP_PROJECT");
    expect(mapCourseType("CDP")).toBe("CAPSTONE");
    expect(mapCourseType("OE")).toBe("OPEN_ELECTIVE");
  });

  it("handles case/space and unknown values", () => {
    expect(mapCourseType(" lit ")).toBe("LAB_INTEGRATED_THEORY");
    expect(mapCourseType("Honours Elective")).toBe("OPEN_ELECTIVE");
    expect(mapCourseType(null)).toBe("OTHER");
    expect(mapCourseType(undefined)).toBe("OTHER");
    expect(mapCourseType("??")).toBe("OTHER");
  });
});

describe("mapCourseCategory", () => {
  it("maps known categories", () => {
    expect(mapCourseCategory("BS")).toBe("BASIC_SCIENCE");
    expect(mapCourseCategory("HUM")).toBe("HUMANITIES");
    expect(mapCourseCategory("SD")).toBe("SKILL_DEVELOPMENT");
    expect(mapCourseCategory("PW")).toBe("PROJECT");
  });

  it("maps the ES variants", () => {
    expect(mapCourseCategory("ES (G)")).toBe("ENGINEERING_SCIENCE_GENERAL");
    expect(mapCourseCategory("ES (PC)")).toBe("ENGINEERING_SCIENCE_PROGRAMME_CORE");
    expect(mapCourseCategory("ES (PE)")).toBe("ENGINEERING_SCIENCE_PROGRAMME_ELECTIVE");
    expect(mapCourseCategory("ES (ET)")).toBe("ENGINEERING_SCIENCE_EMERGING_TECH");
    expect(mapCourseCategory("ES (PC)-DIC")).toBe("ENGINEERING_SCIENCE_PROGRAMME_CORE");
    expect(mapCourseCategory("ES")).toBe("ENGINEERING_SCIENCE_GENERAL");
  });

  it("falls back to OTHER", () => {
    expect(mapCourseCategory(null)).toBe("OTHER");
    expect(mapCourseCategory("???")).toBe("OTHER");
  });
});
