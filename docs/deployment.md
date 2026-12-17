# Deployment

Recommended topology (all free tiers work for a pilot):

| Piece | Platform | Notes |
|---|---|---|
| Next.js app + admin | **Vercel** | Serverless; needs the Supabase + ingestion env vars |
| PostgreSQL + pgvector + Auth | **Supabase** | Free tier is enough for one college |
| PDF ingestion + AI models | **Render** (or any Python host) | FastAPI; single instance |

```
Browser -> Vercel (Next.js)  ->  Supabase Postgres (data + auth)
                          \->  Render (FastAPI: PDF parsing, embeddings, OpenRouter chat)
```

## 1. Supabase

1. Create a project at supabase.com.
2. SQL Editor - enable the extensions the schema needs:
   ```sql
   create extension if not exists vector;
   create extension if not exists pg_trgm;
   ```
3. **Connection string**: use the **Session pooler** URI (Connect button ->
   Session pooler). The direct `db.<ref>.supabase.co` host resolves to IPv6
   only and fails on many networks with `P1001`/`ENOTFOUND`. The pooler username
   is `postgres.<project-ref>`.
4. From `web/` with `DATABASE_URL` set:
   ```bash
   npm run db:migrate   # applies prisma/migrations
   npm run db:seed      # department, programme, regulation, semesters, sample courses
   ```
5. **Admin auth**: Authentication -> Users -> create an admin user. Then make
   it an admin (either set `ADMIN_EMAIL` before seeding, or run):
   ```sql
   insert into "AdminUser" (id, email, role) values ('<auth-user-id>', '<email>', 'SUPERADMIN');
   ```

## 2. Render - FastAPI service (`ingestion/`)

- New Web Service, root directory `ingestion`.
- Build: `pip install -r requirements.txt` (add `sentence-transformers` if the
  instance can host it - see memory note below).
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/health`
- Environment:
  ```
  SERVICE_TOKEN=<long random string>          # must match Vercel's INGESTION_SERVICE_TOKEN
  OPENROUTER_API_KEY=...
  OPENROUTER_MODEL=...                        # a free model
  OPENROUTER_FALLBACK_MODEL=...               # a second free model
  EMBEDDING_PROVIDER=sentence-transformers    # "hashed" only for offline dev
  EMBEDDING_MODEL=sentence-transformers/all-MiniLM-L6-v2
  ```

> **Memory note**: torch + MiniLM typically needs ~1 GB RAM. If the instance is
> smaller, either keep the service on a slightly larger plan or precompute
> embeddings elsewhere - but the same embedder must be used for indexing and
> querying, so never mix `hashed` and `sentence-transformers` in one database.

## 3. Vercel - Next.js app (`web/`)

- Import the repository, **root directory `web`**.
- Build command: default `npm run build` (runs `prisma generate` via postinstall).
- Environment variables:
  ```
  DATABASE_URL=postgresql://postgres.<ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres?sslmode=require
  NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
  NEXT_PUBLIC_SUPABASE_ANON_KEY=...
  INGESTION_SERVICE_URL=https://<render-service>.onrender.com
  INGESTION_SERVICE_TOKEN=<same as SERVICE_TOKEN>
  ```
  Do **not** set `ADMIN_DEV_BYPASS` in production - it is ignored outside
  development, but leaving it unset is cleaner.
- Note: Vercel's filesystem is ephemeral, so uploaded source PDFs are not kept
  there (`SYLLABUS_STORAGE_DIR`). The parsed JSON lives in Postgres, so nothing
  is lost; use Supabase Storage if you need to keep the original PDFs.

## 4. After deploying

1. `GET https://<web>/api/health` -> `{"status":"ok","service":"web"}`
2. `GET https://<ingestion>/health` -> `{"status":"ok",...}`
3. Sign in at `/admin`, upload the syllabus PDF, review, mark in review, publish.
   Publishing also builds the AI index (check the chunk count on the version page).
4. Open the student pages and ask the AI assistant a question.

## Security checklist

- [ ] Rotate the Supabase database password and OpenRouter key if they were ever shared in chat.
- [ ] `SERVICE_TOKEN` set on both services (the ingestion API rejects calls without it).
- [ ] `ADMIN_DEV_BYPASS` unset in production (and it only works in development builds).
- [ ] Admin users explicitly listed in `AdminUser` - being signed in is not enough.
- [ ] HTTPS everywhere (platform default) and no secrets in the repo (`.env*` is gitignored).
- [ ] Supabase: keep the service role key server-side only.
- [ ] Accepted risk: `GHSA-7589-6fvf-x4pw` (ReDoS) affects the Prisma **CLI** dependency `effect`
  at build time only - the "fix" downgrades Prisma a major version, so it is documented instead.
- [ ] Follow-up: add a nonce-based CSP via the proxy (see Next.js "Content Security Policy" guide);
  the app currently ships the baseline headers in `next.config.ts`.

## Operations

- **Re-ingest after a syllabus update**: upload the new PDF in `/admin` - it becomes a new
  `SyllabusVersion`; the previous version is archived on publish.
- **Embedding model change**: rebuild the AI index for the published version
  (version page -> "Rebuild AI index") - old vectors are deleted first.
- **Backups**: Supabase daily backups (free tier keeps a short window).
- **Logs**: Vercel and Render dashboards; the app logs AI failures with context.
