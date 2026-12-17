/**
 * Pure mark-calculator logic (no React, no database) - unit tested.
 *
 * Given a course's mark scheme it builds an input plan (what the student can
 * fill in), converts scores into course marks and computes what is needed in
 * the end-semester exam to reach a target total.
 *
 * Conventions found in real schemes (see the ingestion tests):
 * - relative: continuous-assessment sub-components sum to 100%.
 * - absolute: they sum to the CA weight itself (e.g. 50% total).
 * - simple:   no sub-components - the student enters the CA total directly.
 */

export type SchemeComponent = {
  name: string;
  weightage: number | null;
  maxMarks: number | null;
  children: SchemeComponent[];
};

export type Scheme = { name: string; components: SchemeComponent[] };

export type CalcLeaf = {
  key: string;
  name: string;
  /** Max raw score the student can enter (the printed weightage). */
  weight: number;
  /** Contribution to the final 100 when the component is fully earned. */
  courseMarks: number;
};

export type CalcPlan = {
  schemeName: string;
  caName: string | null;
  caWeight: number;
  eseName: string | null;
  eseWeight: number;
  convention: "relative" | "absolute" | "simple";
  leaves: CalcLeaf[];
};

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(Math.max(value, min), max);
}

export function buildCalcPlan(scheme: Scheme): CalcPlan {
  const ca = scheme.components.find((component) => /continuous/i.test(component.name)) ?? null;
  const ese = scheme.components.find((component) => /end semester/i.test(component.name)) ?? null;
  const caWeight = ca?.weightage ?? 0;
  const eseWeight = ese?.weightage ?? 0;

  const children = (ca?.children ?? []).filter((child) => (child.weightage ?? 0) > 0);
  const childSum = children.reduce((sum, child) => sum + (child.weightage ?? 0), 0);

  if (!ca || children.length === 0 || childSum === 0) {
    return {
      schemeName: scheme.name,
      caName: ca?.name ?? null,
      caWeight,
      eseName: ese?.name ?? null,
      eseWeight,
      convention: "simple",
      leaves: [],
    };
  }

  const absolute = Math.abs(childSum - caWeight) < 0.5;
  const scale = absolute ? 1 : caWeight / childSum;
  return {
    schemeName: scheme.name,
    caName: ca.name,
    caWeight,
    eseName: ese?.name ?? null,
    eseWeight,
    convention: absolute ? "absolute" : "relative",
    leaves: children.map((child, index) => ({
      key: `leaf-${index}`,
      name: child.name,
      weight: child.weightage ?? 0,
      courseMarks: (child.weightage ?? 0) * scale,
    })),
  };
}

/** Continuous-assessment marks earned from the entered scores. */
export function caEarned(plan: CalcPlan, scores: Record<string, number>): number {
  if (plan.leaves.length === 0) {
    return clamp(scores.ca ?? 0, 0, plan.caWeight);
  }
  const total = plan.leaves.reduce((sum, leaf) => {
    const entered = clamp(scores[leaf.key] ?? 0, 0, leaf.weight);
    return sum + entered * (leaf.courseMarks / leaf.weight);
  }, 0);
  return Math.min(total, plan.caWeight);
}

export type CalcOutcome = {
  caEarned: number;
  currentTotal: number;
  /** Best possible total if the end-semester exam is scored full. */
  maxTotal: number;
  target: number;
  neededEse: number;
  neededEsePercent: number | null;
  status: "reached" | "possible" | "impossible" | "no-ese";
};

export function calculateOutcome(
  plan: CalcPlan,
  scores: Record<string, number>,
  target: number,
): CalcOutcome {
  const earned = caEarned(plan, scores);
  const wanted = clamp(target, 0, 100);
  const maxTotal = earned + plan.eseWeight;

  if (plan.eseWeight <= 0) {
    return {
      caEarned: earned,
      currentTotal: earned,
      maxTotal: earned,
      target: wanted,
      neededEse: 0,
      neededEsePercent: null,
      status: earned >= wanted ? "reached" : "no-ese",
    };
  }

  const needed = wanted - earned;
  const status = needed <= 0 ? "reached" : needed > plan.eseWeight ? "impossible" : "possible";
  return {
    caEarned: earned,
    currentTotal: earned,
    maxTotal,
    target: wanted,
    neededEse: Math.max(0, needed),
    neededEsePercent: (Math.max(0, needed) / plan.eseWeight) * 100,
    status,
  };
}
