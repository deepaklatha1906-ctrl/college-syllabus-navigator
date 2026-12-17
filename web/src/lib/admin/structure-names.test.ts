import { describe, expect, it } from "vitest";

import { deriveDegree, deriveDepartmentName, deriveShortName, normalizeIdentity } from "@/lib/admin/structure-names";

describe("deriveDepartmentName", () => {
  it("uses an explicit department name when the PDF has one", () => {
    expect(
      deriveDepartmentName({ department: "Computer Science and Engineering", programme: "B.Tech. CSE" }),
    ).toBe("Computer Science and Engineering");
  });

  it("derives the department from the programme name", () => {
    expect(
      deriveDepartmentName({ programme: "B.Tech., Artificial Intelligence and Data Science" }),
    ).toBe("Artificial Intelligence and Data Science");
    expect(deriveDepartmentName({ programme: "B.Tech. Information Technology" })).toBe(
      "Information Technology",
    );
  });

  it("falls back to General", () => {
    expect(deriveDepartmentName({})).toBe("General");
  });
});

describe("deriveShortName", () => {
  it("builds initials, skipping filler words", () => {
    expect(deriveShortName("Computer Science and Engineering")).toBe("CSE");
    expect(deriveShortName("Artificial Intelligence and Data Science")).toBe("AIDS");
  });

  it("falls back for single-word names", () => {
    expect(deriveShortName("Physics")).toBe("PHY");
  });
});

describe("normalizeIdentity", () => {
  it("ignores punctuation, case and spacing", () => {
    expect(normalizeIdentity("B.Tech., Artificial Intelligence and Data Science")).toBe(
      normalizeIdentity("b.tech. artificial intelligence and data science"),
    );
    expect(normalizeIdentity("  AI & DS  ")).toBe("ai ds");
  });
});

describe("deriveDegree", () => {
  it("extracts the degree prefix", () => {
    expect(deriveDegree("B.Tech., Artificial Intelligence and Data Science")).toBe("B.Tech");
    expect(deriveDegree("M.E. Structural Engineering")).toBe("M.E");
    expect(deriveDegree("Applied Mathematics")).toBeNull();
  });
});
