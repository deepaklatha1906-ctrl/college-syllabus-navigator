import { describe, expect, it } from "vitest";

import { splitLines, patchCourse, type CourseEdit } from "@/lib/admin/review-edit";
import type { NormalizedCourse } from "@/lib/admin/schema";

function makeCourse(): NormalizedCourse {
  return {
    code: "MA25C01",
    title: "Applied Calculus",
    semester: 1,
    credits: { lecture: 3, tutorial: 1, practical: 0, credits: 4 },
    has_detail: true,
    language: "en",
    objectives: ["Old objective"],
    units: [
      {
        ordinal: 1,
        title: "Differential Calculus",
        content: "Limits and derivatives.",
        language: "en",
        activities: [{ kind: "ACTIVITY", description: "Visualise functions", marks: 5 }],
        topics: [{ title: "Limits", content: "Definition", activities: [] }],
      },
    ],
    activities: [{ kind: "MANDATED_ACTIVITY", description: "Quiz", marks: 10 }],
    mark_schemes: [
      {
        name: "Theory",
        components: [
          { name: "Continuous Assessment", weightage: 40, children: [{ name: "Quiz", weightage: 10, children: [] }] },
          { name: "End Semester Examinations", weightage: 60, children: [] },
        ],
      },
    ],
    resources: [{ kind: "BOOK", title: "A book" }],
    outcomes: [
      { code: "CO1", description: "Explain things", mappings: [{ outcome_type: "PO", outcome_code: "PO1", weight: 3 }] },
    ],
  };
}

function makeEdit(): CourseEdit {
  return {
    code: " MA25C01 ",
    title: "Calculus",
    lecture: 3,
    tutorial: 1,
    practical: 0,
    credits: 4,
    objectives: ["Objective one", "  ", "Objective two "],
    units: [
      {
        title: "Unit one",
        content: "  ",
        language: "ta",
        activities: [{ kind: "PRACTICAL", description: "  Do a lab  " }],
        topics: [{ title: "New topic", content: "Topic content" }],
      },
      { title: "", content: "More", language: "xx", activities: [], topics: [] },
    ],
    marks: [
      { name: "Internal", weightage: 50 },
      { name: "", weightage: null },
    ],
    activities: [{ kind: "ACTIVITY", description: "Extra activity" }],
  };
}

describe("patchCourse", () => {
  it("applies header, objectives and units", () => {
    const course = makeCourse();
    patchCourse(course, makeEdit());

    expect(course.code).toBe("MA25C01");
    expect(course.title).toBe("Calculus");
    expect(course.objectives).toEqual(["Objective one", "Objective two"]);
    expect(course.units).toHaveLength(2);
    expect(course.units[0].title).toBe("Unit one");
    expect(course.units[0].content).toBeNull();
    expect(course.units[0].language).toBe("ta");
    // Fallbacks for empty fields.
    expect(course.units[1].title).toBe("Unit 2");
    expect(course.units[1].language).toBe("en");
    expect(course.units[1].ordinal).toBe(2);
  });

  it("edits activities, including practicals, and keeps parsed marks", () => {
    const course = makeCourse();
    patchCourse(course, makeEdit());
    expect(course.units[0].activities[0]).toMatchObject({
      kind: "PRACTICAL",
      description: "Do a lab",
      marks: 5, // preserved from the parsed document
    });
    expect(course.activities[0]).toMatchObject({ kind: "ACTIVITY", description: "Extra activity", marks: 10 });
  });

  it("edits topics and preserves their activities", () => {
    const course = makeCourse();
    patchCourse(course, makeEdit());
    expect(course.units[0].topics[0]).toMatchObject({ title: "New topic", content: "Topic content" });
  });

  it("updates top-level mark components in order", () => {
    const course = makeCourse();
    patchCourse(course, makeEdit());
    const [ca, ese] = course.mark_schemes[0].components;
    expect(ca.name).toBe("Internal");
    expect(ca.weightage).toBe(50);
    // Empty name keeps the old one, null weightage keeps the old weightage.
    expect(ese.name).toBe("End Semester Examinations");
    expect(ese.weightage).toBe(60);
    // Children are untouched.
    expect(ca.children?.[0]).toMatchObject({ name: "Quiz", weightage: 10 });
  });

  it("leaves unedited data untouched", () => {
    const course = makeCourse();
    patchCourse(course, makeEdit());
    expect(course.resources).toEqual([{ kind: "BOOK", title: "A book" }]);
    expect(course.outcomes?.[0].code).toBe("CO1");
    expect(course.semester).toBe(1);
  });

  it("rejects unknown activity kinds", () => {
    const course = makeCourse();
    const edit = makeEdit();
    edit.units[0].activities = [{ kind: "HACKED", description: "x" }];
    patchCourse(course, edit);
    expect(course.units[0].activities[0].kind).toBe("OTHER");
  });
});

describe("splitLines", () => {
  it("splits, trims and drops empty lines", () => {
    expect(splitLines("a\n\n b \nc")).toEqual(["a", "b", "c"]);
    expect(splitLines("")).toEqual([]);
  });
});
