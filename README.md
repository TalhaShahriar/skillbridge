# SkillBridge

**SkillBridge** is a full-stack web application built for university students and fresh graduates to see which technical and data skills employers ask for—and how their own skills compare.

> **CSE479 Web Programming Group Project** · Tech & Data Jobs Only · English UI & Assistant

---

## Key Features

### Public (Guest)
- **Market Dashboard (`/dashboard`)**: Interactive Recharts visualizations (Top 15 In-Demand Skills, Jobs by Role, Work Mode & Experience Level splits, Top Skills by Category) with **Market Tabs (`All Markets` | `Bangladesh (BD)` | `Global` | `Compare BD vs Global`)**, role filtering, and explicit per-market dataset attribution.
- **Job Browser (`/jobs`, `/jobs/[id]`)**: Shareable URL-synced search (title, company, description, or skill) with filters for **Market (`Bangladesh (BD)` / `Global`)**, role, work mode, and experience level, plus market badges and source labels.

### Student (Google Sign-In via Supabase Auth)
- **Profile & Skills (`/profile`)**: Manage target role, experience level, education entries, interests, and skills (with `Beginner` / `Intermediate` / `Advanced` levels) using alias-aware autocomplete.
- **Privacy-First CV Auto-Fill (`/profile`)**: Upload a PDF or DOCX (≤ 2 MB). Emails, phone numbers (including Bangladeshi `+880`/`01X` formats), personal URLs, and addresses are stripped before sending text to Gemini. Nothing is stored—files and text are discarded after you review and confirm.
- **Skill Gap Analysis (`/skill-gap`)**: Weighted readiness percentage (`0–100%`), green matched skills, and missing skills sorted by importance (`Core`, `Important`, `Nice-to-have`) with job demand percentages.
- **Job Recommendations (`/recommendations`)**: Jobs ranked by weighted skill overlap against your profile and target role, with **All Markets / Bangladesh (BD) / Global** filtering.
- **SkillBridge Assistant (`/assistant`)**: Natural-English chat backed by Gemini JSON actions (add/remove skills, set target role, search jobs, view skill gap/recommendations) with strict Zod validation, rate limits, and confirmation tokens for destructive actions.

### Admin (`/admin`)
- **Overview (`/admin`)**: User, student, blocked, job, and 24h assistant call counts.
- **Users (`/admin/users`)**: Search, block/unblock (with confirmation), and promote/demote roles (with self-protection and last-admin guards).
- **Jobs (`/admin/jobs`)**: Override job role classifications (`roleOverridden = true`) and re-tag all jobs.
- **Roles & Weights (`/admin/roles`)**: Edit `Core (3)` / `Important (2)` / `Nice-to-have (1)` skill weights per role.
- **Import (`/admin/import`)**: Upload CSVs (≤ 4 MB) or import the 60-job sample dataset; large datasets use the streaming CLI.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, TypeScript, `src/` directory)
- **UI**: Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Recharts, Lucide Icons, Sonner
- **Database & ORM**: Supabase Postgres + Prisma 6 (`DATABASE_URL` pooled runtime, `DIRECT_URL` direct/session migrations)
- **Auth**: Supabase Auth with Google OAuth (`@supabase/ssr`)
- **AI**: Google Gemini (`@google/genai`, JSON output mode only; no ML training, embeddings, or Python)
- **Validation & Testing**: Zod, Vitest (`tests/*.test.ts`)
- **Deployment**: Vercel

---

## Architecture & Scoring Logic

- **Service Isolation**: Business logic lives in plain TypeScript modules under `src/server/services/*` (no Next.js imports) so it is unit-testable.
- **Thin API Routes**: Route handlers in `src/app/api/**` follow `auth check → Zod parse → service call → JSON`.
- **Skill Extraction (`skillMatcher.ts`)**: Case-insensitive, word-boundary matching across 185+ curated skills and 411 aliases, handling special tokens (`C++`, `C#`, `.NET`, `Node.js`, `CI/CD`, `scikit-learn`), longest-match overlap resolution, and strict context rules for ambiguous terms (`R`, `C`, `Go`, `Spring`, `Excel`, etc.).
- **Role Classification (`roleClassifier.ts`)**: Priority-ordered title keyword matching across 10 roles (9 specialized tech/data tracks + `Other` fallback + Admin override).
- **Readiness %**: `sum(weights of required skills the student has) / sum(weights of required skills) × 100`
- **Job Match %**: `sum(weights of job skills the student has) / sum(weights of job skills) × 100` *(using target role `RoleSkill` weights, defaulting to `1`)*.

---

## Project Structure

```text
├── data/
│   ├── raw/                  # Local CSV/JSON datasets (gitignored except .gitkeep)
│   └── seed/                 # Curated skills.json, roles.json, sample-jobs.json, bd-jobs.json, import-config.json
├── prisma/
│   ├── migrations/           # Prisma migrations
│   ├── schema.prisma         # Database schema
│   └── seed.ts               # Idempotent seed script
├── scripts/
│   ├── import-jobs.ts        # Streaming CSV / JSON job importer CLI
│   └── run-assistant-evals.ts# 30-prompt Gemini assistant evaluation runner
├── src/
│   ├── app/                  # App Router pages & API route handlers
│   ├── components/           # UI components (shadcn/ui, dashboard charts, profile, admin, assistant)
│   ├── lib/                  # Env validation, formatting, Supabase browser/server clients
│   ├── proxy.ts              # Next.js 16 proxy for session refresh & route protection
│   └── server/               # db singleton, auth guards, Zod schemas, cache, pure services
└── tests/                    # Vitest unit test suites & assistant-prompts.md
```

---

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your values:
   - `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `DATABASE_URL` (pooled, port `6543` with `?pgbouncer=true`) and `DIRECT_URL` (direct/session, port `5432`)
   - `GEMINI_API_KEY`, `GEMINI_MODEL` (e.g. `gemini-3.5-flash-lite`), `ASSISTANT_SECRET`
   - `FIRST_ADMIN_EMAIL` (your Google email for automatic initial Admin promotion)
   - `DATASET_NAME`, `DATASET_URL`

3. **Run migrations and seed curated skills & roles**:
   ```bash
   npx prisma migrate dev --name init
   npm run db:seed
   ```

4. **Import job postings** (2025–2026 BD & Global datasets, or sample fallback):
   - **Bangladesh 2026 (`bdjobs.com` CSE/IT)**:
     ```bash
     npm run import:jobs -- --bd-2026
     ```
   - **Bangladesh 2025 (`bdjobs.com`, filtered to tech/IT)**:
     ```bash
     npm run import:jobs -- --bd-2025
     ```
   - **Global 2026 Tech/ML/SWE**:
     ```bash
     npm run import:jobs -- --global-2026
     ```
   - **Manual Bangladesh postings**:
     Add entries to `data/seed/bd-jobs.json` and run:
     ```bash
     npm run import:jobs -- --bd
     ```
   - **Custom CSV or sample fallback**:
     ```bash
     npm run import:jobs -- --file data/raw/jobs.csv --source "kaggle:<dataset-name>" --market GLOBAL --limit 1000
     npm run import:jobs -- --sample
     ```

5. **Start the dev server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npx tsc --noEmit` | Run TypeScript typecheck |
| `npm test` | Run Vitest unit tests |
| `npm run db:migrate` | Run `prisma migrate dev` |
| `npm run db:deploy` | Run `prisma migrate deploy` |
| `npm run db:seed` | Seed skills, aliases, roles, and role weights |
| `npm run import:jobs` | Run job import CLI (`--bd-2026`, `--bd-2025`, `--global-2026`, `--file`, `--sample`, `--bd`, `--retag`) |

---

## Data Transparency

SkillBridge separates **Bangladesh (`BD`)** and **Global (`GLOBAL`)** datasets (`Job.market`) and never presents global or sample datasets as live Bangladesh market data. Every dashboard view and job listing explicitly displays its market, dataset source, and posting count.
