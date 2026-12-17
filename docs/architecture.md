# Architecture notes

## Why content rows belong to a SyllabusVersion

Every `Course` (and therefore its units, topics, mark schemes, resources, activities) is
attached to one `SyllabusVersion`. Re-ingesting a syllabus creates a new draft version; admin
review edits that draft; publishing archives the previous version and marks the new one
`PUBLISHED`. Students always see the published version, and old versions remain in the
database for history/rollback.

A partial unique index guarantees a single published version per regulation:

```sql
CREATE UNIQUE INDEX "SyllabusVersion_one_published_per_regulation"
  ON "SyllabusVersion" ("regulationId") WHERE "status" = 'PUBLISHED';
```

## Department-agnostic by construction

Nothing in the schema is specific to AI&DS:

- Academic structure is data (`Department -> Programme -> Regulation -> Semester`).
- `Course.courseType` / `Course.category` are enums covering the categories used by the
  curriculum tables (theory, lab, project, open elective, honours, minor, ...).
- `Unit` is a generic section: for a PDF with "Unit I-V" it maps to those headings; for this
  PDF (named topic sections only) it maps to the named sections.
- Parser rules are document-profile driven, not department driven (Phase 2).

## Search

Full-text search uses PostgreSQL `to_tsvector` GIN indexes (see the init migration), with
`pg_trgm` trigram indexes for typo-tolerant matching. Queries must use the same expressions
as the indexes.

## Caching & rate limiting

Public syllabus reads are `"use cache"` functions tagged `syllabus` (`cacheLife("hours")`),
invalidated with `updateTag("syllabus")` when a version is published. AI answers are cached
separately in `AiAnswerCache` (content-fingerprinted). Public AI endpoints are rate limited
per IP using the `RateLimitHit` table so the limit is shared across serverless instances.

## RAG storage

`ContentChunk.embedding` is a `vector(384)` column (all-MiniLM-L6-v2 embeddings produced
locally by the ingestion service - zero cost). It is queried via `$queryRaw` and indexed with
HNSW (cosine distance). Prisma does not model the vector type natively.

## Marks

`MarkScheme` (e.g. "Theory") has `MarkComponent`s that can nest, e.g.
`Continuous Assessment (40%) -> Assignments (20%)`. Components may carry a `weightage`
(percentage) or `maxMarks`, matching the different notations found in the source PDF.

A `MarkComponent` belongs to its scheme via `markSchemeId` *and* to its parent via
`parentId`. Top-level components are those with `parentId = null`; consumers must
filter on that instead of assuming `scheme.components` contains only roots.

## Admin review & publish

`SyllabusVersion` holds a `sourceFile`/`fileHash` and one or more `IngestionJob`s
(the normalized JSON + validation report). Review edits patch the JSON stored on
the job. Publishing runs `publishVersion()` in one transaction: archive the
previous published version, replace this version's rows, write the reviewed
content (batched inserts - a per-row loop exceeded the transaction timeout on a
remote database), then mark the version `PUBLISHED`. Old versions keep their rows.
