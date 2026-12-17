/** Shared AI types (imported by both the server modules and the pure helpers). */

export type RetrievedChunk = {
  id: string;
  content: string;
  unitTitle: string | null;
  unitId: string | null;
  courseTitle: string;
  courseCode: string | null;
  courseSlug: string;
  semester: number;
  departmentSlug: string;
  programmeSlug: string;
};
