import { describe, expect, it } from "vitest";

import {
  buildCalcPlan,
  caEarned,
  calculateOutcome,
  clamp,
  type Scheme,
} from "@/lib/marks-calculator";

const simpleScheme: Scheme = {
  name: "Theory",
  components: [
    { name: "Continuous Assessment", weightage: 40, maxMarks: null, children: [] },
    { name: "End Semester Examinations", weightage: 60, maxMarks: null, children: [] },
  ],
};

const relativeScheme: Scheme = {
  name: "Theory",
  components: [
    {
      name: "Continuous Assessment",
      weightage: 40,
      maxMarks: null,
      children: [
        { name: "Assignments", weightage: 20, maxMarks: null, children: [] },
        { name: "Quiz", weightage: 30, maxMarks: null, children: [] },
        { name: "Internal Examinations", weightage: 50, maxMarks: null, children: [] },
      ],
    },
    { name: "End Semester Examinations", weightage: 60, maxMarks: null, children: [] },
  ],
};

const absoluteScheme: Scheme = {
  name: "Theory",
  components: [
    {
      name: "Continuous Assessment",
      weightage: 50,
      maxMarks: null,
      children: [
        { name: "Activities", weightage: 10, maxMarks: null, children: [] },
        { name: "Internal Theory", weightage: 30, maxMarks: null, children: [] },
        { name: "Internal Lab", weightage: 10, maxMarks: null, children: [] },
      ],
    },
    { name: "End Semester Theory Examination", weightage: 50, maxMarks: null, children: [] },
  ],
};

const caOnlyScheme: Scheme = {
  name: "Theory",
  components: [{ name: "Continuous Assessment", weightage: 100, maxMarks: null, children: [] }],
};

describe("clamp", () => {
  it("bounds values and rejects NaN", () => {
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(99, 0, 10)).toBe(10);
    expect(clamp(Number.NaN, 0, 10)).toBe(0);
  });
});

describe("buildCalcPlan", () => {
  it("falls back to a single CA input when there are no sub-components", () => {
    const plan = buildCalcPlan(simpleScheme);
    expect(plan.convention).toBe("simple");
    expect(plan.leaves).toEqual([]);
    expect(plan.caWeight).toBe(40);
    expect(plan.eseWeight).toBe(60);
  });

  it("detects relative sub-components (sum 100)", () => {
    const plan = buildCalcPlan(relativeScheme);
    expect(plan.convention).toBe("relative");
    expect(plan.leaves.map((leaf) => leaf.weight)).toEqual([20, 30, 50]);
    // Full marks in all components equal the CA weight (40).
    expect(plan.leaves.reduce((sum, leaf) => sum + leaf.courseMarks, 0)).toBeCloseTo(40);
  });

  it("detects absolute sub-components (sum equals CA weight)", () => {
    const plan = buildCalcPlan(absoluteScheme);
    expect(plan.convention).toBe("absolute");
    expect(plan.leaves.map((leaf) => leaf.courseMarks)).toEqual([10, 30, 10]);
  });
});

describe("caEarned", () => {
  it("reads the CA total directly in the simple case", () => {
    const plan = buildCalcPlan(simpleScheme);
    expect(caEarned(plan, { ca: 30 })).toBe(30);
    expect(caEarned(plan, { ca: 999 })).toBe(40);
    expect(caEarned(plan, { ca: -5 })).toBe(0);
  });

  it("scales relative components into course marks", () => {
    const plan = buildCalcPlan(relativeScheme);
    // 16/20 assignments -> 6.4 course marks; 30/30 quiz -> 12; 25/50 internals -> 10.
    expect(caEarned(plan, { "leaf-0": 16, "leaf-1": 30, "leaf-2": 25 })).toBeCloseTo(28.4);
  });

  it("keeps absolute components as-is", () => {
    const plan = buildCalcPlan(absoluteScheme);
    expect(caEarned(plan, { "leaf-0": 8, "leaf-1": 20, "leaf-2": 6 })).toBe(34);
  });
});

describe("calculateOutcome", () => {
  it("computes the end-semester marks needed for a target", () => {
    const plan = buildCalcPlan(simpleScheme);
    const outcome = calculateOutcome(plan, { ca: 30 }, 50);
    expect(outcome.status).toBe("possible");
    expect(outcome.neededEse).toBe(20);
    expect(outcome.neededEsePercent).toBeCloseTo((20 / 60) * 100);
    expect(outcome.maxTotal).toBe(90);
  });

  it("reports a reached target", () => {
    const plan = buildCalcPlan(simpleScheme);
    const outcome = calculateOutcome(plan, { ca: 36 }, 30);
    expect(outcome.status).toBe("reached");
    expect(outcome.neededEse).toBe(0);
  });

  it("reports an impossible target", () => {
    const plan = buildCalcPlan(simpleScheme);
    const outcome = calculateOutcome(plan, { ca: 10 }, 80);
    expect(outcome.status).toBe("impossible");
    expect(outcome.maxTotal).toBe(70);
  });

  it("handles 100% CA courses", () => {
    const plan = buildCalcPlan(caOnlyScheme);
    expect(calculateOutcome(plan, { ca: 70 }, 60).status).toBe("reached");
    expect(calculateOutcome(plan, { ca: 50 }, 60).status).toBe("no-ese");
  });
});
