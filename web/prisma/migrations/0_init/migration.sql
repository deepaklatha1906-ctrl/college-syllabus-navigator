-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- Extensions required by the app: pgvector for RAG embeddings, pg_trgm for fuzzy search.
-- (Not managed by Prisma; see README for the Supabase setup.)
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- CreateEnum
CREATE TYPE "VersionStatus" AS ENUM ('DRAFT', 'IN_REVIEW', 'PUBLISHED', 'ARCHIVED', 'FAILED');

-- CreateEnum
CREATE TYPE "IngestionStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "CourseType" AS ENUM ('THEORY', 'LABORATORY', 'LAB_INTEGRATED_THEORY', 'PROJECT_WORK', 'INTERNSHIP_PROJECT', 'CAPSTONE', 'OPEN_ELECTIVE', 'SKILL_DEVELOPMENT', 'SELF_LEARNING', 'HONOURS_ELECTIVE', 'MINOR_ELECTIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "CourseCategory" AS ENUM ('BASIC_SCIENCE', 'HUMANITIES', 'ENGINEERING_SCIENCE_GENERAL', 'ENGINEERING_SCIENCE_PROGRAMME_CORE', 'ENGINEERING_SCIENCE_PROGRAMME_ELECTIVE', 'ENGINEERING_SCIENCE_EMERGING_TECH', 'SKILL_DEVELOPMENT', 'PROJECT', 'OTHER');

-- CreateEnum
CREATE TYPE "UnitKind" AS ENUM ('TOPIC', 'LAB', 'PROJECT', 'OTHER');

-- CreateEnum
CREATE TYPE "ResourceKind" AS ENUM ('BOOK', 'LINK', 'OTHER');

-- CreateEnum
CREATE TYPE "ActivityKind" AS ENUM ('ACTIVITY', 'SUGGESTED_ACTIVITY', 'PRACTICAL', 'MANDATED_ACTIVITY', 'OTHER');

-- CreateEnum
CREATE TYPE "OutcomeType" AS ENUM ('PO', 'PSO');

-- CreateEnum
CREATE TYPE "AdminRole" AS ENUM ('ADMIN', 'SUPERADMIN');

-- CreateTable
CREATE TABLE "Department" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "shortName" TEXT,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Department_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Programme" (
    "id" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "degree" TEXT,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Programme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Regulation" (
    "id" TEXT NOT NULL,
    "programmeId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Regulation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Semester" (
    "id" TEXT NOT NULL,
    "regulationId" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Semester_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SyllabusVersion" (
    "id" TEXT NOT NULL,
    "regulationId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" "VersionStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceFile" TEXT,
    "fileHash" TEXT,
    "pageCount" INTEGER,
    "notes" TEXT,
    "publishedAt" TIMESTAMP(3),
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SyllabusVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IngestionJob" (
    "id" TEXT NOT NULL,
    "syllabusVersionId" TEXT NOT NULL,
    "status" "IngestionStatus" NOT NULL DEFAULT 'QUEUED',
    "fileName" TEXT NOT NULL,
    "fileHash" TEXT,
    "parserVersion" TEXT,
    "normalizedJson" JSONB,
    "validationReport" JSONB,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IngestionJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Course" (
    "id" TEXT NOT NULL,
    "semesterId" TEXT NOT NULL,
    "syllabusVersionId" TEXT NOT NULL,
    "code" TEXT,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "courseType" "CourseType" NOT NULL DEFAULT 'OTHER',
    "category" "CourseCategory" NOT NULL DEFAULT 'OTHER',
    "credits" DECIMAL(4,1) NOT NULL DEFAULT 0,
    "lectureHours" INTEGER NOT NULL DEFAULT 0,
    "tutorialHours" INTEGER NOT NULL DEFAULT 0,
    "practicalHours" INTEGER NOT NULL DEFAULT 0,
    "contactPeriods" INTEGER NOT NULL DEFAULT 0,
    "hasDetail" BOOLEAN NOT NULL DEFAULT false,
    "objectives" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Course_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Unit" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "content" TEXT,
    "language" TEXT NOT NULL DEFAULT 'en',
    "kind" "UnitKind" NOT NULL DEFAULT 'TOPIC',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Unit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Topic" (
    "id" TEXT NOT NULL,
    "unitId" TEXT NOT NULL,
    "ordinal" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "content" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Topic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarkScheme" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarkScheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarkComponent" (
    "id" TEXT NOT NULL,
    "markSchemeId" TEXT NOT NULL,
    "parentId" TEXT,
    "name" TEXT NOT NULL,
    "maxMarks" DECIMAL(6,2),
    "weightage" DECIMAL(5,2),
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "MarkComponent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Resource" (
    "id" TEXT NOT NULL,
    "courseId" TEXT,
    "unitId" TEXT,
    "topicId" TEXT,
    "kind" "ResourceKind" NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT,
    "authors" TEXT,
    "edition" TEXT,
    "note" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Resource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL,
    "courseId" TEXT,
    "unitId" TEXT,
    "topicId" TEXT,
    "kind" "ActivityKind" NOT NULL DEFAULT 'ACTIVITY',
    "title" TEXT,
    "description" TEXT NOT NULL,
    "marks" DECIMAL(6,2),
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CourseOutcome" (
    "id" TEXT NOT NULL,
    "courseId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "CourseOutcome_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OutcomeMapping" (
    "id" TEXT NOT NULL,
    "courseOutcomeId" TEXT NOT NULL,
    "outcomeType" "OutcomeType" NOT NULL,
    "outcomeCode" TEXT NOT NULL,
    "weight" INTEGER,

    CONSTRAINT "OutcomeMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ContentChunk" (
    "id" TEXT NOT NULL,
    "courseId" TEXT,
    "unitId" TEXT,
    "topicId" TEXT,
    "content" TEXT NOT NULL,
    "tokenCount" INTEGER,
    "metadata" JSONB,
    "embedding" vector(384),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ContentChunk_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AiAnswerCache" (
    "id" TEXT NOT NULL,
    "cacheKey" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "citations" JSONB,
    "model" TEXT NOT NULL,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3),

    CONSTRAINT "AiAnswerCache_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminUser" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "AdminRole" NOT NULL DEFAULT 'ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Department_slug_key" ON "Department"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Programme_slug_key" ON "Programme"("slug");

-- CreateIndex
CREATE INDEX "Programme_departmentId_idx" ON "Programme"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Regulation_slug_key" ON "Regulation"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Regulation_programmeId_year_key" ON "Regulation"("programmeId", "year");

-- CreateIndex
CREATE UNIQUE INDEX "Semester_regulationId_number_key" ON "Semester"("regulationId", "number");

-- CreateIndex
CREATE INDEX "SyllabusVersion_regulationId_status_idx" ON "SyllabusVersion"("regulationId", "status");

-- CreateIndex
CREATE INDEX "IngestionJob_syllabusVersionId_idx" ON "IngestionJob"("syllabusVersionId");

-- CreateIndex
CREATE INDEX "IngestionJob_status_idx" ON "IngestionJob"("status");

-- CreateIndex
CREATE INDEX "Course_slug_idx" ON "Course"("slug");

-- CreateIndex
CREATE INDEX "Course_semesterId_idx" ON "Course"("semesterId");

-- CreateIndex
CREATE UNIQUE INDEX "Course_syllabusVersionId_semesterId_code_key" ON "Course"("syllabusVersionId", "semesterId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "Course_syllabusVersionId_slug_key" ON "Course"("syllabusVersionId", "slug");

-- CreateIndex
CREATE INDEX "Unit_courseId_idx" ON "Unit"("courseId");

-- CreateIndex
CREATE UNIQUE INDEX "Unit_courseId_ordinal_key" ON "Unit"("courseId", "ordinal");

-- CreateIndex
CREATE INDEX "Topic_unitId_idx" ON "Topic"("unitId");

-- CreateIndex
CREATE UNIQUE INDEX "Topic_unitId_ordinal_key" ON "Topic"("unitId", "ordinal");

-- CreateIndex
CREATE UNIQUE INDEX "MarkScheme_courseId_name_key" ON "MarkScheme"("courseId", "name");

-- CreateIndex
CREATE INDEX "MarkComponent_markSchemeId_idx" ON "MarkComponent"("markSchemeId");

-- CreateIndex
CREATE INDEX "MarkComponent_parentId_idx" ON "MarkComponent"("parentId");

-- CreateIndex
CREATE INDEX "Resource_courseId_idx" ON "Resource"("courseId");

-- CreateIndex
CREATE INDEX "Resource_unitId_idx" ON "Resource"("unitId");

-- CreateIndex
CREATE INDEX "Resource_topicId_idx" ON "Resource"("topicId");

-- CreateIndex
CREATE INDEX "Activity_courseId_idx" ON "Activity"("courseId");

-- CreateIndex
CREATE INDEX "Activity_unitId_idx" ON "Activity"("unitId");

-- CreateIndex
CREATE INDEX "Activity_topicId_idx" ON "Activity"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "CourseOutcome_courseId_code_key" ON "CourseOutcome"("courseId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "OutcomeMapping_courseOutcomeId_outcomeType_outcomeCode_key" ON "OutcomeMapping"("courseOutcomeId", "outcomeType", "outcomeCode");

-- CreateIndex
CREATE INDEX "ContentChunk_courseId_idx" ON "ContentChunk"("courseId");

-- CreateIndex
CREATE INDEX "ContentChunk_unitId_idx" ON "ContentChunk"("unitId");

-- CreateIndex
CREATE INDEX "ContentChunk_topicId_idx" ON "ContentChunk"("topicId");

-- CreateIndex
CREATE UNIQUE INDEX "AiAnswerCache_cacheKey_key" ON "AiAnswerCache"("cacheKey");

-- CreateIndex
CREATE UNIQUE INDEX "AdminUser_email_key" ON "AdminUser"("email");

-- AddForeignKey
ALTER TABLE "Programme" ADD CONSTRAINT "Programme_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Regulation" ADD CONSTRAINT "Regulation_programmeId_fkey" FOREIGN KEY ("programmeId") REFERENCES "Programme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Semester" ADD CONSTRAINT "Semester_regulationId_fkey" FOREIGN KEY ("regulationId") REFERENCES "Regulation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SyllabusVersion" ADD CONSTRAINT "SyllabusVersion_regulationId_fkey" FOREIGN KEY ("regulationId") REFERENCES "Regulation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IngestionJob" ADD CONSTRAINT "IngestionJob_syllabusVersionId_fkey" FOREIGN KEY ("syllabusVersionId") REFERENCES "SyllabusVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_semesterId_fkey" FOREIGN KEY ("semesterId") REFERENCES "Semester"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Course" ADD CONSTRAINT "Course_syllabusVersionId_fkey" FOREIGN KEY ("syllabusVersionId") REFERENCES "SyllabusVersion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Unit" ADD CONSTRAINT "Unit_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Topic" ADD CONSTRAINT "Topic_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarkScheme" ADD CONSTRAINT "MarkScheme_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarkComponent" ADD CONSTRAINT "MarkComponent_markSchemeId_fkey" FOREIGN KEY ("markSchemeId") REFERENCES "MarkScheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarkComponent" ADD CONSTRAINT "MarkComponent_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "MarkComponent"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CourseOutcome" ADD CONSTRAINT "CourseOutcome_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OutcomeMapping" ADD CONSTRAINT "OutcomeMapping_courseOutcomeId_fkey" FOREIGN KEY ("courseOutcomeId") REFERENCES "CourseOutcome"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentChunk" ADD CONSTRAINT "ContentChunk_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentChunk" ADD CONSTRAINT "ContentChunk_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "Unit"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ContentChunk" ADD CONSTRAINT "ContentChunk_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ---------------------------------------------------------------------------
-- Custom SQL not expressible in the Prisma schema.
-- These objects are intentionally not represented in schema.prisma; the
-- migrations directory is the source of truth for them.
-- ---------------------------------------------------------------------------

-- Vector similarity index for RAG retrieval (cosine distance).
CREATE INDEX "ContentChunk_embedding_hnsw_idx" ON "ContentChunk" USING hnsw ("embedding" vector_cosine_ops);

-- Full-text search indexes. Search queries MUST use the same expressions.
CREATE INDEX "Course_fts_idx" ON "Course" USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("code", '')));
CREATE INDEX "Unit_fts_idx" ON "Unit" USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("content", '')));
CREATE INDEX "Topic_fts_idx" ON "Topic" USING GIN (to_tsvector('english', coalesce("title", '') || ' ' || coalesce("content", '')));

-- Trigram indexes for fuzzy / typo-tolerant matching.
CREATE INDEX "Course_title_trgm_idx" ON "Course" USING GIN ("title" gin_trgm_ops);
CREATE INDEX "Unit_title_trgm_idx" ON "Unit" USING GIN ("title" gin_trgm_ops);

-- At most one PUBLISHED syllabus version per regulation.
CREATE UNIQUE INDEX "SyllabusVersion_one_published_per_regulation" ON "SyllabusVersion" ("regulationId") WHERE "status" = 'PUBLISHED';

-- Resources and activities must belong to exactly one owner.
ALTER TABLE "Resource" ADD CONSTRAINT "Resource_exactly_one_parent" CHECK (num_nonnulls("courseId", "unitId", "topicId") = 1);
ALTER TABLE "Activity" ADD CONSTRAINT "Activity_exactly_one_parent" CHECK (num_nonnulls("courseId", "unitId", "topicId") = 1);
