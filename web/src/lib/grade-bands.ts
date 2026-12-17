/**
 * Grade bands used by the mark calculator.
 *
 * These are institution defaults (Anna University 10-point letter grades on a
 * 0-100 total) and are DATA, not code: adjust them here if your regulation's
 * thresholds differ. The calculator also accepts any custom target total.
 */
export const GRADE_BANDS = [
  { grade: "S", min: 90 },
  { grade: "A+", min: 80 },
  { grade: "A", min: 70 },
  { grade: "B+", min: 60 },
  { grade: "B", min: 50 },
  { grade: "C", min: 45 },
] as const;

export const PASS_TOTAL = 45;
