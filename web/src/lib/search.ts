import "server-only";

import { prisma } from "@/lib/prisma";

/**
 * Global search across courses, units and topics of PUBLISHED syllabus
 * versions. Uses the full-text GIN indexes plus an ILIKE fallback (covered by
 * the trigram indexes) so partial words and Tamil text still match.
 */

export type SearchHit = {
  kind: "course" | "unit" | "topic";
  id: string;
  title: string;
  snippet: string | null;
  rank: number;
  courseCode: string | null;
  courseTitle: string;
  courseSlug: string;
  semester: number;
  departmentSlug: string;
  programmeSlug: string;
};

type CourseRow = {
  id: string;
  title: string;
  courseSlug: string;
  code: string | null;
  semester: number;
  departmentSlug: string;
  programmeSlug: string;
  rank: number;
};

type ContentRow = {
  id: string;
  title: string;
  content: string | null;
  courseSlug: string;
  code: string | null;
  courseTitle: string;
  semester: number;
  departmentSlug: string;
  programmeSlug: string;
  rank: number;
};

const MIN_QUERY_LENGTH = 2;

export function makeSnippet(content: string | null, query: string, max = 200): string | null {
  if (!content) return null;
  const normalized = content.replace(/\s+/g, " ").trim();
  const index = normalized.toLowerCase().indexOf(query.toLowerCase());
  if (index === -1) {
    return normalized.length > max ? `${normalized.slice(0, max)}…` : normalized;
  }
  const start = Math.max(0, index - 60);
  const end = Math.min(normalized.length, index + query.length + 120);
  return `${start > 0 ? "…" : ""}${normalized.slice(start, end)}${end < normalized.length ? "…" : ""}`;
}

export async function searchSyllabus(query: string, limit = 10): Promise<SearchHit[]> {
  const trimmed = query.trim();
  if (trimmed.length < MIN_QUERY_LENGTH) return [];
  const pattern = `%${trimmed}%`;

  const [courses, units, topics] = await Promise.all([
    prisma.$queryRaw<CourseRow[]>`
      SELECT c.id, c.title, c.slug AS "courseSlug", c.code,
             s.number AS "semester",
             d.slug AS "departmentSlug", p.slug AS "programmeSlug",
             ts_rank(to_tsvector('english', coalesce(c.title, '') || ' ' || coalesce(c.code, '')),
                     websearch_to_tsquery('english', ${trimmed})) AS rank
      FROM "Course" c
      JOIN "SyllabusVersion" v ON v.id = c."syllabusVersionId" AND v.status = 'PUBLISHED'
      JOIN "Semester" s ON s.id = c."semesterId"
      JOIN "Regulation" r ON r.id = s."regulationId"
      JOIN "Programme" p ON p.id = r."programmeId"
      JOIN "Department" d ON d.id = p."departmentId"
      WHERE to_tsvector('english', coalesce(c.title, '') || ' ' || coalesce(c.code, ''))
            @@ websearch_to_tsquery('english', ${trimmed})
         OR c.title ILIKE ${pattern}
      ORDER BY rank DESC, c.title ASC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<ContentRow[]>`
      SELECT u.id, u.title, u.content,
             c.slug AS "courseSlug", c.code, c.title AS "courseTitle",
             s.number AS "semester",
             d.slug AS "departmentSlug", p.slug AS "programmeSlug",
             ts_rank(to_tsvector('english', coalesce(u.title, '') || ' ' || coalesce(u.content, '')),
                     websearch_to_tsquery('english', ${trimmed})) AS rank
      FROM "Unit" u
      JOIN "Course" c ON c.id = u."courseId"
      JOIN "SyllabusVersion" v ON v.id = c."syllabusVersionId" AND v.status = 'PUBLISHED'
      JOIN "Semester" s ON s.id = c."semesterId"
      JOIN "Regulation" r ON r.id = s."regulationId"
      JOIN "Programme" p ON p.id = r."programmeId"
      JOIN "Department" d ON d.id = p."departmentId"
      WHERE to_tsvector('english', coalesce(u.title, '') || ' ' || coalesce(u.content, ''))
            @@ websearch_to_tsquery('english', ${trimmed})
         OR u.title ILIKE ${pattern}
      ORDER BY rank DESC
      LIMIT ${limit}
    `,
    prisma.$queryRaw<ContentRow[]>`
      SELECT t.id, t.title, t.content,
             c.slug AS "courseSlug", c.code, c.title AS "courseTitle",
             s.number AS "semester",
             d.slug AS "departmentSlug", p.slug AS "programmeSlug",
             ts_rank(to_tsvector('english', coalesce(t.title, '') || ' ' || coalesce(t.content, '')),
                     websearch_to_tsquery('english', ${trimmed})) AS rank
      FROM "Topic" t
      JOIN "Unit" u ON u.id = t."unitId"
      JOIN "Course" c ON c.id = u."courseId"
      JOIN "SyllabusVersion" v ON v.id = c."syllabusVersionId" AND v.status = 'PUBLISHED'
      JOIN "Semester" s ON s.id = c."semesterId"
      JOIN "Regulation" r ON r.id = s."regulationId"
      JOIN "Programme" p ON p.id = r."programmeId"
      JOIN "Department" d ON d.id = p."departmentId"
      WHERE to_tsvector('english', coalesce(t.title, '') || ' ' || coalesce(t.content, ''))
            @@ websearch_to_tsquery('english', ${trimmed})
         OR t.title ILIKE ${pattern}
      ORDER BY rank DESC
      LIMIT ${limit}
    `,
  ]);

  const hits: SearchHit[] = [
    ...courses.map((row) => ({
      kind: "course" as const,
      id: row.id,
      title: row.code ? `${row.code} · ${row.title}` : row.title,
      snippet: null,
      rank: row.rank,
      courseCode: row.code,
      courseTitle: row.title,
      courseSlug: row.courseSlug,
      semester: row.semester,
      departmentSlug: row.departmentSlug,
      programmeSlug: row.programmeSlug,
    })),
    ...units.map((row) => ({
      kind: "unit" as const,
      id: row.id,
      title: row.title,
      snippet: makeSnippet(row.content, trimmed),
      rank: row.rank,
      courseCode: row.code,
      courseTitle: row.courseTitle,
      courseSlug: row.courseSlug,
      semester: row.semester,
      departmentSlug: row.departmentSlug,
      programmeSlug: row.programmeSlug,
    })),
    ...topics.map((row) => ({
      kind: "topic" as const,
      id: row.id,
      title: row.title,
      snippet: makeSnippet(row.content, trimmed),
      rank: row.rank,
      courseCode: row.code,
      courseTitle: row.courseTitle,
      courseSlug: row.courseSlug,
      semester: row.semester,
      departmentSlug: row.departmentSlug,
      programmeSlug: row.programmeSlug,
    })),
  ];

  return hits.sort((a, b) => b.rank - a.rank).slice(0, limit * 2);
}
