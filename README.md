# College Syllabus Navigator

A public website for students of the B.Tech. Artificial Intelligence and Data Science
(AI&DS) programme. It converts the official syllabus PDF into structured, searchable data so
students can see exactly what to study, how marks are calculated, and which notes/activities
belong to each subject, unit and topic - plus AI study help grounded in the syllabus.

Built department-agnostically: other departments can be added later with new data and no code
changes.

**Status: all phases delivered** - from PDF ingestion to the student site, admin publishing and the AI assistant.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router) + TypeScript + Tailwind CSS 4 |
| Backend | Next.js route handlers |
| Ingestion / AI service | Python FastAPI (`ingestion/`) |
| Database | PostgreSQL + pgvector (Supabase free tier or local Docker) |
| ORM | Prisma 7 (`web/prisma`) |
| Admin auth | Supabase Auth |
| AI models | OpenRouter free models only, configured via env vars |

## Repository layout

```
AI-Syllabus/
├── data/                     # source PDFs (admin-provided)
├── docs/                     # architecture, deployment and phase documentation
├── ingestion/                # FastAPI service: PDF parsing, validation, embeddings, chat
│   ├── app/
│   │   ├── config.py         # settings from environment
│   │   └── main.py           # FastAPI app + /health
│   └── requirements.txt
├── web/                      # Next.js app
│   ├── prisma/
│   │   ├── schema.prisma     # full data model
│   │   ├── migrations/       # SQL migrations (source of truth)
│   │   ├── seed.ts           # idempotent seed
│   │   └── seed-data/        # curriculum rows used by the seed
│   └── src/
│       ├── app/              # App Router pages + route handlers
│       └── generated/prisma/ # generated client (not committed)
├── docker-compose.yml        # local PostgreSQL + pgvector
└── README.md
```

## Prerequisites

- Node.js 20+ (tested with 24) and npm
- Python 3.10+ (tested with 3.10)
- PostgreSQL 15+ with the `pgvector` extension, or Docker for the local database

## Quick start - web app + database

```bash
# 1. Local database (skip if using Supabase)
docker compose up -d

# 2. Web app
cd web
npm install
cp .env.example .env        # fill DATABASE_URL (defaults work with docker compose)

# 3. Apply migrations and seed base data
npm run db:generate
npm run db:migrate          # prisma migrate deploy
npm run db:seed            # department/programme/regulation/semesters + Semester I courses

# 4. Run
npm run dev                # http://localhost:3000
```

Using Supabase instead of Docker: create a project, enable the `vector` and `pg_trgm`
extensions (Database -> Extensions), copy the connection string into `DATABASE_URL`, then run
the same migrate/seed commands.

Useful scripts: `npm run db:studio`, `npm run typecheck`, `npm run lint`, `npm run build`.

## Student pages (public)

| Route | Page |
|---|---|
| `/` | Home: search + departments |
| `/{department}` | Programmes and regulations of a department |
| `/{department}/{programme}` | Semester grid (credits, course counts) |
| `/{department}/{programme}/semesters/{n}` | Semester dashboard: subjects, credits, theory/lab type |
| `/{department}/{programme}/courses/{slug}` | Subject page: units, activities, marks scheme, references, CO-PO |
| `/search?q=...` | Global search across courses, units and topics |

Public data is read through `src/lib/syllabus.ts` with `use cache` + the `syllabus`
cache tag; publishing a version calls `updateTag("syllabus")` so students see fresh
content immediately. Only PUBLISHED versions are ever queried.

## Admin side (Supabase Auth)

Admin pages live under `/admin` and are protected twice: the proxy redirects
unauthenticated visitors, and every page/action re-checks the signed-in user
against the `AdminUser` table.

1. Supabase Dashboard -> Project Settings -> API: copy the URL and anon key into
   `web/.env` (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`).
2. Supabase Dashboard -> Authentication -> Users: create an admin user (email + password).
3. Make that user an admin in the database (either set `ADMIN_EMAIL` before
   `npm run db:seed`, or run
   `insert into "AdminUser" (id, email, role) values ('<auth-user-id>', '<email>', 'SUPERADMIN');`).
4. Start the ingestion service (below), then open `/admin/upload`.

For local UI work without Supabase you can set `ADMIN_DEV_BYPASS=true` - it is
only honoured when `NODE_ENV=development`, never in a production build.

## Quick start - ingestion service

```bash
cd ingestion
python -m venv .venv
.venv\Scripts\activate          # Windows (source .venv/bin/activate on macOS/Linux)
pip install -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload   # http://localhost:8000/docs

# Parse the syllabus PDF into normalized JSON
python -m app.cli --pdf "..\data\B.Tech. AI and DS.pdf" --out out\normalized.json

# Optional: enable the OpenRouter free-model fallback for ambiguous sections
python -m app.cli --pdf "..\data\B.Tech. AI and DS.pdf" --out out\normalized.json --llm

# Tests (unit + full-PDF integration)
python -m pytest tests
```

The parser is deterministic-first: bold-heading segmentation, labelled field
extraction and table parsing. The LLM is only called for sections that are clearly
present but unparsable, with strict JSON validation and a per-document call budget.

## Data model (summary)

```
Department -> Programme -> Regulation (year) -> Semester -> Course
Course -> Unit -> Topic
Course -> MarkScheme -> MarkComponent (parent/child, weightage or max marks)
Course/Unit/Topic -> Resource (books, links) and Activity (activities, practicals)
Course -> CourseOutcome -> OutcomeMapping (CO-PO/PSO)
Regulation -> SyllabusVersion (DRAFT -> IN_REVIEW -> PUBLISHED -> ARCHIVED)
SyllabusVersion -> IngestionJob (parsed JSON + validation report)
Course/Unit/Topic -> ContentChunk (text + pgvector embedding for RAG)
```

The PDF parsed so far has no explicit "Unit" headings - named topic sections are mapped to
`Unit` rows, so documents that *do* have Unit I-V map onto the same tables unchanged.

Only one `SyllabusVersion` per regulation can be `PUBLISHED` at a time (enforced by a partial
unique index). Public pages always read the published version; admins review drafts first.

## Phase plan

| Phase | Scope | Status |
|---|---|---|
| 0 | Inspect PDF, confirm data model | done |
| 1 | Scaffold, DB schema, migrations, seed | done |
| 2 | Ingestion pipeline + validation + JSON output | done |
| 3 | Admin upload / review / publish flow | done |
| 4 | Student UI (dashboard, subject page, search) | done |
| 5 | Mark calculator | done |
| 6 | AI assistant (RAG, summaries, study plan, caching) | done |
| 7 | Testing, performance, security, deployment, docs | in review |

## Testing

```bash
# Web: unit tests (marks calculator, chunking, RAG helpers, mapping, slugs, schema)
cd web && npm test && npm run typecheck && npm run lint

# Ingestion: parser, marks, references, outcomes, LLM fallback, AI API + full-PDF integration
cd ingestion && python -m pytest tests && python -m ruff check app tests
```

GitHub Actions runs both suites on every push (`.github/workflows/ci.yml`).

## Deployment

See [docs/deployment.md](docs/deployment.md) for the Vercel + Supabase + Render setup,
environment variables, the IPv6/pooler gotcha and the security checklist.

## AI assistant

- **Models only from configuration**: `OPENROUTER_MODEL` + `OPENROUTER_FALLBACK_MODEL` (free models), `EMBEDDING_PROVIDER`/`EMBEDDING_MODEL`. The API key stays in the FastAPI service; the browser only talks to `/api/ai/*`.
- **Grounded answers**: questions are embedded, the top-k chunks are retrieved from pgvector (HNSW, PUBLISHED versions only), and the model is instructed to answer solely from those excerpts and to say so when the answer is missing. Sources are cited.
- **Zero-cost embeddings**: local sentence-transformers (`all-MiniLM-L6-v2`, 384 dims). `EMBEDDING_PROVIDER=hashed` is a deterministic offline fallback for development - never mix providers in one index.
- **Caching**: answers, unit summaries and study plans are stored in `AiAnswerCache`, keyed by a content fingerprint, so repeated questions are free and re-publishing invalidates them.
- **Rate limiting**: per IP, stored in Postgres (`RateLimitHit`) so limits hold across serverless instances.
- **Graceful failure**: if the primary free model fails, the fallback model is tried; if both fail the UI shows a friendly message instead of an error dump.

## Security notes

- Never commit `.env` files or API keys; `.env.example` files document the required variables.
- `OPENROUTER_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY` and `DATABASE_URL` are server-side only.
- Admin routes are protected twice (proxy redirect + `AdminUser` check); `ADMIN_DEV_BYPASS` only works in development builds.
- Nothing is public before an admin reviews and publishes a syllabus version.
- Baseline security headers are set in `next.config.ts`; a nonce-based CSP is a documented follow-up.
- Known accepted advisory: a ReDoS in the Prisma CLI's `effect` dependency (build-time only) - see docs/deployment.md.
