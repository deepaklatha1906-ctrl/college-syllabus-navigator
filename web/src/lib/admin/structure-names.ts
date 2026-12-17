/**
 * Pure naming helpers for detected syllabus structure (unit tested).
 */

const DEGREE_PREFIX =
  /^(B\.?\s?Tech\.?|M\.?\s?Tech\.?|B\.?\s?E\.?|M\.?\s?E\.?|B\.?\s?Sc\.?|M\.?\s?Sc\.?|B\.?\s?Arch\.?|M\.?\s?Arch\.?|MBA|MCA|BCA|BBA)[.,\s]*/i;
const STOP_WORDS = new Set(["of", "and", "for", "the", "in", "&", "to"]);

export type DetectedProgrammeInfo = {
  department?: string | null;
  programme?: string | null;
  regulationYear?: number | null;
};

function cleanName(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/** Department name from the PDF, or derived from the programme name. */
export function deriveDepartmentName(info: DetectedProgrammeInfo): string {
  if (info.department?.trim()) return cleanName(info.department);
  if (info.programme?.trim()) {
    const stripped = cleanName(info.programme).replace(DEGREE_PREFIX, "").trim();
    if (stripped) return stripped;
  }
  return "General";
}

/** "Computer Science and Engineering" -> "CSE" (used only when creating a department). */
export function deriveShortName(name: string): string {
  const initials = name
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, ""))
    .filter((word) => word && !STOP_WORDS.has(word.toLowerCase()))
    .map((word) => word[0].toUpperCase())
    .join("");
  return initials.length >= 2 ? initials : name.slice(0, 3).toUpperCase();
}

/** "B.Tech., AI and DS" -> "B.Tech" */
export function deriveDegree(programme: string): string | null {
  const match = cleanName(programme).match(DEGREE_PREFIX);
  return match ? match[0].replace(/[.,\s]+$/, "").trim() : null;
}

/** "B.Tech., AI & DS" -> "b tech ai ds" - identity matching ignores punctuation. */
export function normalizeIdentity(value: string): string {
  return cleanName(value)
    .toLowerCase()
    .replace(/[.,()&:;]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export { cleanName };
