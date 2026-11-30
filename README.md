# SkillBridge

SkillBridge is a web application for university students and fresh graduates to explore what technical and data skills employers ask for, compare their current skills against target roles, and find matching jobs.

Built for **CSE479 Web Programming** (tech and data jobs only, English UI).

## What It Does

### Public Pages
- **Market Dashboard (`/dashboard`)**: Charts for top in-demand skills, jobs by role, work mode split, experience level split, and top skills by category. Includes a role filter and market tabs:
  - **All Markets** (combined)
  - **Bangladesh (BD)**
  - **Global**
  - **Compare BD vs Global** (side-by-side top skills and work mode split)
- **Job Browser (`/jobs`, `/jobs/[id]`)**: Search by title, company, description, or skill, with filters for market (`BD` / `Global`), role, work mode, and experience level. Each job shows its market badge, extracted skills, and original source label.

### Student Features (Google Sign-In)
- **Profile & Skills (`/profile`)**: Set target role, experience level, education, interests, and skills (`Beginner`, `Intermediate`, `Advanced`) with alias-aware autocomplete.
- **CV Auto-Fill (`/profile`)**: Upload a PDF or DOCX (max 2 MB) to extract skills and education into a review screen. Emails, phone numbers (including `+880` / `01X`), personal URLs, and addresses are stripped before sending text to Gemini. Files and raw text are not stored.
- **Skill Gap (`/skill-gap`)**: Calculates weighted readiness percentage (`0–100%`), matched skills, and missing skills grouped by priority (`Core`, `Important`, `Nice-to-have`) alongside job demand percentages.
- **Recommendations (`/recommendations`)**: Ranks jobs by weighted skill match for your target role, with `All Markets`, `Bangladesh (BD)`, and `Global` filters.
- **Assistant (`/assistant`)**: Natural-language chat backed by Gemini JSON actions (add/remove skills, update target role, search jobs, check skill gap/recommendations) with Zod validation, rate limiting, and confirmation prompts before destructive actions.

### Admin Panel (`/admin`)
- **Overview (`/admin`)**: User, student, blocked account, job, and 24-hour assistant usage counts.
- **Users (`/admin/users`)**: Search users, block/unblock accounts, and promote/demote roles.
- **Jobs (`/admin/jobs`)**: Override auto-classified job roles and re-tag jobs.
- **Roles & Weights (`/admin/roles`)**: Edit skill importance weights (`1`, `2`, `3`) per role.
- **Import (`/admin/import`)**: Upload CSVs (max 4 MB) with a `Global` or `Bangladesh (BD)` market tag, or load the sample dataset.

## Dataset Sources

SkillBridge separates **Bangladesh (`BD`)** and **Global (`GLOBAL`)** postings using the `Job.market` field (`MarketRegion` enum) so local and international trends do not get mixed up.

### Active Datasets in Database (2025–2026)

| Market | Source ID | Dataset & Origin | Notes & Imported Count |
| --- | --- | --- | --- |
| `BD` | `bdjobs-2026` | [Bangladesh-CSE-IT-Job-Market-Analysis](https://github.com/Ahnaf-Shahadat-Taseen/Bangladesh-CSE-IT-Job-Market-Analysis) (`bd_cse_job_market_last3months.csv`, sourced from `bdjobs.com` public API, Sept 2026) | Uses structured `skills`, `experience`, `workplace`, and `salary` fields (no full description column). **132** tech/data postings imported (out of 337). |
| `BD` | `bdjobs-2025` | [Job Circular Dataset for CSE Roles](https://www.kaggle.com/datasets/avishek14/job-circular-dataset-for-cse-roles) by `avishek14` (`job_dataset.csv`, scraped from `bdjobs.com`) | Tech/CSE circulars with `Job Description` / requirements. **82** tech/data postings imported (non-tech rows filtered out). |
| `BD` | `manual-bd` | Curated Bangladesh postings (`data/seed/bd-jobs.json`) | Optional manual seed file. |
| `GLOBAL` | `global-tech-2026` | [Tech Jobs Dataset 2026](https://huggingface.co/datasets/Sundaydream/tech-jobs-dataset-2026) (`Sundaydream/tech-jobs-dataset-2026`, `jobs.json`) | 1,020 global tech/ML/SWE postings with `workplace_type` and `employment_type` (academic/research use). **953** tech/data postings imported. |
| `GLOBAL` | `sample` | Fictional sample postings (`data/seed/sample-jobs.json`) | 60 jobs (fallback/testing only). |

### Additional Raw Datasets Supported (`data/raw/`)

- [LinkedIn Job Postings (2023–2024)](https://www.kaggle.com/datasets/arshkon/linkedin-job-postings) (`arshkon/linkedin-job-postings`, `postings.csv`) — 124k+ real LinkedIn postings; previously used as the initial 1,000-row baseline before switching to 2025–2026 data.
- [LinkedIn Software Engineering Jobs](https://www.kaggle.com/datasets/asaniczka/software-engineer-job-postings-linkedin) (9,380 rows) & [Data Analyst Job Postings](https://www.kaggle.com/datasets/asaniczka/data-analyst-job-postings) (12,894 rows) by `asaniczka` — identical 11-column schema (`job_title` .. `job_summary`, `job_skills`). Note: `job_skills` in `asaniczka` datasets is LLM-extracted, so SkillBridge runs its own word-boundary `skillMatcher` on the text.

Non-tech postings are skipped during import unless they match a specialized tech/data role or contain at least 3 recognized tech skills.

## Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript, `src/`)
- **UI**: Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Recharts, Lucide Icons, Sonner
- **Database**: Supabase Postgres with Prisma 6 (`DATABASE_URL` pooled runtime, `DIRECT_URL` direct migrations)
- **Auth**: Supabase Auth with Google OAuth (`@supabase/ssr`)
- **AI**: Google Gemini (`@google/genai`, strict JSON output)
- **Validation & Tests**: Zod, Vitest (`tests/*.test.ts`)

## How It Works

- **Service Layer**: Business logic lives in plain TypeScript modules in `src/server/services/*` without Next.js imports, keeping it testable with Vitest.
- **API Routes**: Route handlers in `src/app/api/**` check auth, parse input with Zod, call a service, and return JSON.
- **Skill Extraction (`src/server/services/skillMatcher.ts`)**: Word-boundary matching over curated skills and aliases in `data/seed/skills.json`, with handling for tokens like `C++`, `C#`, `.NET`, `Node.js`, `CI/CD`, and `scikit-learn`, plus context rules for short/ambiguous names (`R`, `C`, `Go`, `Spring`, `Excel`).
- **Role Classification (`src/server/services/roleClassifier.ts`)**: Title keyword matching across 9 tech/data roles plus an `Other` fallback (overridable by admins).
- **Scoring (`src/server/services/analysis.ts`)**:
  - `Readiness % = sum(weights of required role skills user has) / sum(weights of all required role skills) * 100`
  - `Job Match % = sum(weights of job skills user has) / sum(weights of all job skills) * 100` (using the target role's skill weights, defaulting to `1`)

## Project Structure

```text
data/
  raw/                  # Raw CSV/JSON datasets (gitignored)
  seed/                 # skills.json, roles.json, sample-jobs.json, bd-jobs.json, import-config.json
prisma/
  migrations/           # Prisma migrations
  schema.prisma         # Database schema
  seed.ts               # Seeds skills, aliases, roles, and role weights
scripts/
  import-jobs.ts        # CLI importer for BD, Global, CSV, and sample datasets
  run-assistant-evals.ts# Assistant evaluation script
src/
  app/                  # Next.js App Router pages and API routes
  components/           # UI components
  lib/                  # Env config, formatting helpers, Supabase clients
  proxy.ts              # Session refresh and route protection
  server/               # Prisma client, auth helpers, Zod schemas, cache, services
tests/                  # Vitest unit tests
```

## Local Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` from `.env.example` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `DATABASE_URL` (pooled, port `6543` with `?pgbouncer=true`) and `DIRECT_URL` (direct, port `5432`)
   - `GEMINI_API_KEY`, `GEMINI_MODEL`, `ASSISTANT_SECRET`
   - `FIRST_ADMIN_EMAIL` (auto-promoted to Admin on first login)
   - `DATASET_NAME`, `DATASET_URL`

3. Run migrations and seed skills/roles:
   ```bash
   npx prisma migrate deploy
   npm run db:seed
   ```

4. Import job datasets (requires raw files in `data/raw/` or use `--sample`):
   ```bash
   npm run import:jobs -- --bd-2026
   npm run import:jobs -- --bd-2025
   npm run import:jobs -- --global-2026
   ```
   Other options:
   ```bash
   npm run import:jobs -- --bd
   npm run import:jobs -- --sample
   npm run import:jobs -- --file data/raw/jobs.csv --source "kaggle:name" --market GLOBAL --limit 1000
   ```

5. Start the dev server:
   ```bash
   npm run dev
   ```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Next.js dev server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Run TypeScript typecheck |
| `npm test` | Run Vitest unit tests |
| `npm run db:migrate` | Create/apply Prisma dev migration |
| `npm run db:deploy` | Apply pending migrations |
| `npm run db:seed` | Seed skills, aliases, roles, and weights |
| `npm run import:jobs` | Import or re-tag jobs (`--bd-2026`, `--bd-2025`, `--global-2026`, `--bd`, `--sample`, `--file`, `--retag`) |
