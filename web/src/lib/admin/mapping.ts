/**
 * Mapping from the curriculum document's free-text course type/category
 * ("T", "LIT", "ES (PC)", "BS"...) to the app enums.
 *
 * Unknown values fall back to OTHER instead of failing: departments use
 * different abbreviations, and the admin review screen can correct them.
 */

import type { CourseCategory, CourseType } from "@/generated/prisma/enums";

const COURSE_TYPE_MAP: Record<string, CourseType> = {
  T: "THEORY",
  L: "LABORATORY",
  LIT: "LAB_INTEGRATED_THEORY",
  PW: "PROJECT_WORK",
  IPW: "INTERNSHIP_PROJECT",
  CDP: "CAPSTONE",
  OE: "OPEN_ELECTIVE",
};

export function mapCourseType(raw: string | null | undefined): CourseType {
  if (!raw) return "OTHER";
  const key = raw.trim().toUpperCase();
  if (COURSE_TYPE_MAP[key]) return COURSE_TYPE_MAP[key];
  if (key.includes("ELECTIVE")) return "OPEN_ELECTIVE";
  if (key.startsWith("L")) return "LABORATORY";
  return "OTHER";
}

const CATEGORY_MAP: Record<string, CourseCategory> = {
  BS: "BASIC_SCIENCE",
  HUM: "HUMANITIES",
  SD: "SKILL_DEVELOPMENT",
  PW: "PROJECT",
};

export function mapCourseCategory(raw: string | null | undefined): CourseCategory {
  if (!raw) return "OTHER";
  const key = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (key.startsWith("ES")) {
    if (key.includes("PC")) return "ENGINEERING_SCIENCE_PROGRAMME_CORE";
    if (key.includes("PE")) return "ENGINEERING_SCIENCE_PROGRAMME_ELECTIVE";
    if (key.includes("ET")) return "ENGINEERING_SCIENCE_EMERGING_TECH";
    return "ENGINEERING_SCIENCE_GENERAL";
  }
  return CATEGORY_MAP[key] ?? "OTHER";
}
