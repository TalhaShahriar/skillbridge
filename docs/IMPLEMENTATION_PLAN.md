# SkillBridge — Audit Findings & Implementation Plan

_Round 1 audit: 2026-11-30 @ `89df523` · Round 2 (final) audit: 2026-12-01 @ `7710cdd`. Full findings are in [AUDIT_REPORT.md](AUDIT_REPORT.md)._

> **Where things stand (2026-12-01)**
> - **Round 1** (below): 29 of 33 items done. Two are partial: P0-4, followed up as N-6, and P0-8, followed up as N-1. Two were deferred on purpose: P2-2 and P2-13.
> - **Round 2** (the [last section](#round-2--final-audit-2026-12-01)): 22 new items (N-0 … N-21). **N-0: `npm run build` currently fails locally.** Settle that first.
> - Lint, typecheck and tests are clean (111 tests).

| Round 1 item | Status | | Round 1 item | Status |
|---|---|---|---|---|
| P0-1 Select labels | ✅ | | P1-1 CV apply keeps edits | ✅ |
| P0-2 `nulls: "last"` | ✅ | | P1-2 Role saves on change | ✅ (see N-9) |
| P0-3 CV redaction | ✅ | | P1-3 Skill search reset | ✅ |
| P0-4 Retag keeps CSV skills | ⚠️ code done, data not backfilled → **N-6** | | P1-4 Honest assistant replies | ✅ (search: see N-10) |
| P0-5 Cache `expire: 0` | ✅ | | P1-5 Market in flows | ✅ |
| P0-6 Static JSON imports | ✅ | | P1-6 Recommendations edge cases | ✅ |
| P0-7 "Other" blocked | ✅ | | P1-7 Jobs filter sync | ✅ |
| P0-8 Source labels | ⚠️ Jobs page left → **N-1** | | P1-8 Auth / nav flow | ✅ |
| P2-1, 3–12, 14–16 | ✅ | | P1-9 Seed-overwrite note | ✅ |
| P2-2 Token replay | ⏸ deferred | | P2-13 `"use cache"` | ⏸ deferred |

---

# Round 1 — 2026-11-30 (kept for reference)

## 0. Baseline

| Check | Result |
|---|---|
| `npm run lint` | ✅ clean |
| `npx tsc --noEmit` | ✅ clean |
| `npm test` | ✅ 14 files / 101 tests pass (one Vite config warning, see P2-12) |
| `npm run build` | ⚠️ not run during audit (needs env/DB); run it before submission |

The architecture follows CLAUDE.md well: thin route handlers, services in `src/server/services/*`, Zod everywhere, Gemini output validated and authorised before execution, and destructive assistant actions behind a signed confirm token.

The problems are in **UI correctness**, **data-source honesty**, **state sync between pages**, and a few **import and deploy** edge cases.

Priority legend: **P0** = visible bug or rule violation, fix before demo · **P1** = sync, flow or UX inconsistency · **P2** = robustness, security hardening, cleanup.

---

## P0 — Fix first

### P0-1. Every `<Select>` shows the raw value (role **cuid IDs**, `BEGINNER`, `ONSITE`) instead of the label
Base UI's `Select.Value` renders the label only when `items` is passed to `Select.Root` (see `node_modules/@base-ui/react/select/root/SelectRoot.d.ts:102`). No call site passes `items`, so a selected role shows something like `cm3x9…`.

**Affected:** [profile-client.tsx](../src/components/profile/profile-client.tsx) (target role, experience, skill level ×2), [skill-gap-client.tsx](../src/components/analysis/skill-gap-client.tsx) (×2), [jobs-browser-client.tsx](../src/components/jobs/jobs-browser-client.tsx) (×4), [role-filter.tsx](../src/components/dashboard/role-filter.tsx), [admin-jobs-client.tsx](../src/components/admin/admin-jobs-client.tsx), [admin-roles-client.tsx](../src/components/admin/admin-roles-client.tsx) (×3), [admin-import-client.tsx](../src/components/admin/admin-import-client.tsx).

**Fix:** for each Select, build `const items = roles.map(r => ({ value: r.id, label: r.name }))` (plus any "none"/"all" option) and pass `<Select items={items} …>`. Put the enum label maps (`SKILL_LEVEL_LABELS`, `WORK_MODE_LABELS`, `EXPERIENCE_LABELS`) in `src/lib/format.ts` so every page uses the same wording.
**Verify:** open each page, pick an option, and confirm the trigger shows the human label.

### P0-2. Jobs with no `postedAt` sort to the **top** of the jobs list and recommendations
Postgres sorts `DESC` with `NULLS FIRST`. The code uses `orderBy: [{ postedAt: "desc" }, …]` in [jobs.ts](../src/server/services/jobs.ts) (`listJobs`) and [analysis.ts](../src/server/services/analysis.ts) (`recommendJobs`). In `recommendJobs` this also decides which 1000 candidates are scored, so undated jobs push out recent ones.

**Fix:** `orderBy: [{ postedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }]` in both places.

### P0-3. CV PII redaction deletes whole lines that mention "Blockchain", "blocking", etc.
In [cv.ts](../src/server/services/cv.ts), `ADDRESS_TOKENS_RE` contains `block\s*[a-z0-9-]+`, which matches `blockchain`. A matching line is replaced entirely with `[address]`, so a line like `Skills: Java, Blockchain, React` loses every skill on it before it reaches Gemini. `street`, `ave`, `sector` and the Dhaka area names also replace whole lines (for example "Worked in Gulshan office using React").

**Fix:**
- Make tokens require a number: `block\s*[-#]?\s*[a-z]?\d+`, `road\s*#?\s*\d+`, and similar.
- Redact only lines that also look like an address (a token plus a digit or comma pattern), or replace only the matched span instead of the whole line.
- Add tests to `tests/cv.test.ts`: "Blockchain, Solidity" survives; "House 12, Road 5, Dhanmondi" is redacted.

### P0-4. "Retag all jobs" silently drops skills that came from a CSV `skills` column
`importJobs` merges `csvSkillIds` with the description matches. `retagAllJobs` in [jobImport.ts](../src/server/services/jobImport.ts) only re-extracts from title and description, then runs `deleteMany` on every JobSkill. After a retag, the dashboard skill counts change and BD datasets with skill columns lose links.

**Fix (recommended):** add `rawSkills String?` to `Job` (migration), store the CSV skills cell on import, and have retag use `union(normalize(rawSkills), extract(title+description))`. Extract one shared `computeJobSkillIds(job, matcher)` helper used by both paths, and add a test that retag keeps CSV-only skills.

### P0-5. Admin changes don't show on the dashboard right away
[cache/dashboard.ts](../src/server/cache/dashboard.ts) calls `revalidateTag("dashboard", "max")`. With the `"max"` profile, the next request still gets **stale** data while it revalidates in the background. An admin imports jobs, opens the dashboard, and sees the old numbers.

**Fix:** use `revalidateTag("dashboard", { expire: 0 })` in route handlers, which expires the entry immediately.

### P0-6. Admin import route reads seed files with `fs` at runtime and will likely 500 on Vercel
[api/admin/import/route.ts](../src/app/api/admin/import/route.ts) calls `fs.readFileSync("data/seed/sample-jobs.json")` and reads `import-config.json` the same way. Next's file tracing does not include files read through dynamic `process.cwd()` paths.

**Fix:** use static JSON imports (`resolveJsonModule` is already on), for example `import sampleJobs from "@/../data/seed/sample-jobs.json"`, or add `outputFileTracingIncludes: { "/api/admin/import": ["./data/seed/**"] }` in `next.config.ts`. Check on a Vercel preview.

### P0-7. The "Other" role can be picked as a target role on Profile, but Skill Gap hides it
Skill Gap filters out `slug === "other"`. The Profile select in [profile-client.tsx](../src/components/profile/profile-client.tsx) does not, so a student can choose "Other" and then see readiness `0% (0/0)`.

**Fix:** filter "Other" out of the Profile select. In `updateProfile` ([profile.ts](../src/server/services/profile.ts)), reject a target role whose slug is `other` with a 400. That covers the assistant `set_target_role` path too.

### P0-8. Data-source labels are inconsistent and can be misleading (CLAUDE.md rule: always show the real source)
- [format.ts](../src/lib/format.ts) labels the **fictional** sample jobs `Source: {DATASET_NAME} · sample`, which credits invented data to the real dataset. `manual-bd` and admin uploads (`kaggle:upload`) also fall back to `DATASET_NAME`.
- The [dashboard banner](../src/app/dashboard/page.tsx) hardcodes "bdjobs.com 2025–2026" and "Tech Jobs 2026", but the counts include `sample`, `manual-bd` and uploaded jobs.
- The [layout footer](../src/app/layout.tsx) shows a single `DATASET_NAME`, while the app now has two markets and several sources.
- Dashboard totals and charts count the fictional sample jobs.

**Fix:**
1. Create one `SOURCE_REGISTRY` in `src/lib/format.ts`: `{ [source]: { label, url?, market, fictional: boolean } }` with an "Uploaded CSV (admin)" fallback.
2. Have `getDashboardData` return `sources: { source, label, count, fictional }[]` (it already runs `groupBy source`), and render the banner from that list instead of hardcoded text.
3. Exclude `fictional` sources from dashboard aggregates, or show a clear "includes N sample (fictional) postings" note. Pick one approach as a team.
4. Change the footer to a generic "Data: public job-posting datasets — see Dashboard for sources (not live market data)".

---

## P1 — Sync, flow, and UX consistency

### P1-1. Applying a CV wipes unsaved Profile edits
`ProfileClient` is keyed by `syncKey` in [profile/page.tsx](../src/app/profile/page.tsx). CV apply calls `router.refresh()`, the key changes, the component remounts, and unsaved education, interests or target-role edits are lost. `/api/me/cv/apply` already returns `{ profile, skills }`.
**Fix:** have `onApplied(result)` update local state from the response and drop the `router.refresh()`. Also add a "You have unsaved changes" indicator by comparing against the initial state, and disable "Autofill from CV" while the form has unsaved changes, or prompt to save first.

### P1-2. The target role saves two different ways
On Skill Gap the role saves immediately. On Profile it saves only when "Save profile" is clicked, together with education. Users change it on Profile, leave, and it is lost.
**Fix:** save the target role on change on Profile too (`PUT /api/profile { targetRoleId }` plus a toast), and keep "Save profile" for education, experience and interests.

### P1-3. The skill search dropdown keeps stale results after the query is cleared
The effect in `profile-client.tsx` returns early when the query is empty without clearing `searchResults`.
**Fix:** call `setSearchResults([])` in the empty branch. Also show "No skills found" when a search returns nothing, and toast when the add response has `added: []` or `unrecognized` entries.

### P1-4. Assistant replies can claim success that didn't happen
`reply` is written by Gemini **before** the action runs. If `add_skills` returns `unrecognized`, `remove_skills` returns `removedCount: 0`, or `set_target_role` is rejected, the bubble can still say "Done! Added Kubernetes".
**Fix:** in `executeValidatedAction` ([run.ts](../src/server/services/assistant/run.ts)), build the reply on the server for mutating actions from the result, for example "Added 2 skills (React, Docker). Not recognised: Kubernets." Keep Gemini's text only for `answer` and `unsupported`.

### P1-5. Market (BD/Global) is missing from some flows
- The assistant `search_jobs` has no `market` argument (`actions.ts`, system prompt), so "show remote BD backend jobs" ignores BD.
- Skill Gap "demand %" (`demandForRole`) is computed across **all** markets, while the dashboard shows BD and Global separately. Nothing on the page says which.
**Fix:** add `market?: "BD" | "GLOBAL"` to `SearchJobsArgsSchema` and the prompt, and pass it to `listJobs`. Label the Skill Gap demand as "share of {role} postings across all markets", or add a market toggle that reuses `?market=` the way Recommendations does.

### P1-6. Recommendations edge cases
- Jobs with **zero** extracted skills are scored 0% and can fill the list. Filter out `job.skills.length === 0`, and consider hiding 0% matches by default.
- When a market has no results, the empty state hides the market tabs, so the user can't switch BD ↔ Global directly. Render the tabs in both states.
- With no target role, results span all roles and every weight is 1. Show a banner such as "Set a target role for weighted matches" that links to Skill Gap.

### P1-7. Jobs browser filters get out of sync
- `queryInput` is set from `initialFilters.q` only once, so back/forward or an assistant link to `/jobs?q=…` leaves the search box stale. Re-sync it when `searchParams.get("q")` changes.
- [jobs/page.tsx](../src/app/jobs/page.tsx) parses all params with one `safeParse`, so one bad param (for example `page=abc`) silently drops **every** filter. Parse each field on its own, or use `.catch(undefined)` on each field.

### P1-8. Auth and navigation flow
- `/login` does not redirect users who are already signed in. Redirect to `next` or `/profile`.
- The `next` param drops the query string in [proxy.ts](../src/proxy.ts) (`pathname` only). Use `pathname + search`.
- `next` validation (`startsWith("/") && !startsWith("//")`) still accepts `/\evil.com`. Move it into one shared helper `safeNextPath()` that also rejects `\`, and use it in the proxy, callback and sign-in button.
- A blocked user whose Supabase session is still active sees "Sign in" in the navbar. Show a "Blocked — sign out" state instead.
- The navbar has no active-link state (add `aria-current="page"` and styling) and no mobile menu. With 7–8 links it wraps badly at phone width. Add a simple dropdown or sheet below the `sm` breakpoint.

### P1-9. Seed overwrites the admin's role-skill weight edits
`prisma/seed.ts` upserts `RoleSkill.weight`, so re-seeding reverts changes made in the Admin → Roles UI. CLAUDE.md says roles are managed via seed files.
**Fix (pick one as a team):** (a) show a note in Admin → Roles: "Changes are overwritten on re-seed; edit `data/seed/roles.json` for permanent changes", or (b) have the seed use `update: {}` for existing RoleSkill rows. (a) is simpler and matches CLAUDE.md.

---

## P2 — Robustness, security, cleanup

| # | Issue | Location | Fix |
|---|---|---|---|
| 1 | Confirm-token secret falls back to the hardcoded `"skillbridge-dev-confirm-secret"` when env vars are missing, including in production | `assistant/run.ts` `getConfirmSecret` | Throw if `NODE_ENV==="production"` and no `ASSISTANT_SECRET`. Mark `ASSISTANT_SECRET` as required in `src/lib/env.ts` |
| 2 | Confirm token can be replayed for its 5-min TTL | `run.ts` | Optional: add a `jti` and reject a reuse already in `AssistantLog`. Low risk because the actions are idempotent |
| 3 | `resolveCurrentUser` runs a User **upsert (DB write) on every request** (navbar + page + API) | `src/server/auth.ts` | `findUnique` by `authId` first; write only when the user is new or email/name/avatar changed |
| 4 | Upsert by `authId` → P2002 (500) when a Supabase user is recreated with the same email | `auth.ts` | Catch P2002, then relink by email (update `authId`) |
| 5 | Last-admin guard counts **blocked** admins, and an admin can block the only other active admin | `services/admin.ts` | Count `role: ADMIN, blocked: false`. Block "block/demote the last active admin" |
| 6 | CSV parse errors (`CsvError`) return a 500 instead of a 400 | `api/admin/import/route.ts` | Wrap `parse()` and rethrow as `AdminServiceError(…, 400)` with the line number |
| 7 | Import silently caps rows (`limit: 1000`, `perRoleCap` ≈112/role); the summary doesn't add up (`read ≠ imported + skipped`) | `jobImport.ts`, `admin-import-client.tsx` | Add `skippedCapped` and `truncated` to `ImportSummary` and show them in the admin UI |
| 8 | Duplicate `externalId`s within one file are counted twice in `imported` | `importJobs` | Dedupe `accepted` by `externalId` before chunking |
| 9 | JobSkill `deleteMany` + `createMany` aren't in a transaction (a failure leaves jobs with no skills) | import + retag | Wrap each chunk in `db.$transaction([...])` |
| 10 | Retag and import run as one long request and may hit Vercel's default timeout | `api/admin/jobs/retag`, `api/admin/import` | `export const maxDuration = 60` (CV parse already does this) |
| 11 | `AssistantLog.input` stores raw user text, which may contain emails or phone numbers | `run.ts` `logAssistantCall` | Run `redactPII()` before storing |
| 12 | Vitest warning: ESM config loaded as CJS | `vitest.config.ts` | Rename to `vitest.config.mts` |
| 13 | `unstable_cache` is legacy under `cacheComponents: true` (Next 16) | `cache/dashboard.ts` | Optional: migrate to `"use cache"` + `cacheTag("dashboard")`. Not required for the deadline |
| 14 | `C#` / `.NET` skip strict ambiguity checks (`isSymbolSkill`) even though CLAUDE.md lists them as ambiguous | `skillMatcher.ts` | Behaviour is reasonable. Add tests so it's a deliberate choice (`"C# developer"` ✓, `"grade C#"` edge case) |
| 15 | Job search uses `ILIKE` on `description`, which is unindexed | `jobs.ts` | Fine at the current scale. If it gets slow, add a `pg_trgm` GIN index in a migration |
| 16 | Skill matcher cache is per serverless instance and never invalidated | `skillCache.ts` | Document it: after a re-seed, redeploy or wait for a cold start |

---

## Suggested execution order (4 people, about 2 days)

| Workstream | Owner | Items |
|---|---|---|
| **A. UI correctness** | Frontend 1 | P0-1, P0-7 (UI half), P1-3, P1-6, P1-7, P1-8 (navbar/mobile) |
| **B. Data & import** | Backend 1 | P0-2, P0-4 (migration), P0-6, P2-6…P2-10, P1-9 |
| **C. Data honesty & dashboard** | Backend 2 | P0-5, P0-8, P1-5 (demand label) |
| **D. Profile/CV/assistant flow** | Frontend 2 | P0-3, P1-1, P1-2, P1-4, P1-5 (assistant market), P2-1, P2-11 |

Remaining P2 items (3, 4, 5, 12) are small and can go to whoever finishes first.

**Order:** P0 → P1 → P2. P0-4 needs a Prisma migration (`npm run db:migrate`), so do it early and tell the team before anyone else changes the schema.

## New / updated tests

- `tests/cv.test.ts`: the Blockchain/area-name cases are not redacted; real address lines are.
- `tests/jobImport.test.ts`: retag keeps CSV-column skills; duplicate externalIds are counted once; the summary includes `skippedCapped`.
- `tests/profile.test.ts`: setting the "Other" role as the target is rejected.
- `tests/admin.test.ts`: blocked admins are excluded from the last-admin count.
- `tests/assistant.test.ts`: the server-built reply reflects `unrecognized` and `removedCount: 0`; `search_jobs` passes `market`; production without a secret throws.
- `tests/jobs.test.ts`: an invalid single query param keeps the other filters.

## Definition of done (per PR)

1. `npm run lint && npx tsc --noEmit && npm test` pass.
2. `npm run build` passes.
3. Manual check:
   - Every Select shows labels.
   - A dashboard import shows new counts on the first reload.
   - CV apply keeps unsaved edits.
   - The assistant reports unrecognized skills honestly.
   - Sample jobs never show the real dataset name.
4. Do a Vercel preview deploy and test admin "Import sample jobs" (P0-6).

---

# Round 2 — Final audit (2026-12-01)

Baseline at `7710cdd`: `npm run lint` ✅ · `npx tsc --noEmit` ✅ · `npm test` ✅ 14 files / 111 tests · `npm run build` ❌ (N-0).
Evidence and failure scenarios for each item are in [AUDIT_REPORT.md §3](AUDIT_REPORT.md#3-new-findings). This section covers **how to fix** each one.

## P0 — before the demo

### N-0. Make `npm run build` pass
1. Clone the repo to a path **without spaces** (for example `I:\sb`), then run `npm ci && npm run build`. Push a branch and check the Vercel preview build as well.
2. If both pass, the failure is the Windows path with a space. Build from the space-free path locally and leave the code alone.
3. If either fails, switch Tailwind to the documented PostCSS setup:
   - `npm i -D @tailwindcss/postcss` and remove `@tailwindcss/turbopack`. This swaps one dev dependency for another; the reason is that the current loader crashes the build.
   - Add `postcss.config.mjs`: `export default { plugins: { "@tailwindcss/postcss": {} } };`
   - Delete the `turbopack.rules` block from `next.config.ts`.
   - Check `npm run dev` and `npm run build`, and confirm the styles still load.

### N-1. Honest source line on `/jobs`
- In `listJobs` ([jobs.ts](../src/server/services/jobs.ts)), add a `db.job.groupBy({ by: ["source"], where, _count: { id: true } })` to the existing `Promise.all`. Return `sources: { label, count, fictional }[]` built with `getSourceMeta()`, and drop `datasetName`.
- In [jobs-browser-client.tsx](../src/components/jobs/jobs-browser-client.tsx), replace `Source: {datasetName} · …` with `"{total} postings from {n} sources"` plus a "(includes N fictional sample)" note when needed. Each card already shows its own source label.
- Remove `getDatasetName()` if nothing else uses it (`getJobWithMatchForUser` returns it but no caller reads it).
- **Test:** `tests/jobs.test.ts`: `listJobs` returns per-source counts, and the sample source is flagged fictional.

### N-2. Skill search must find exact and short names
- Create `src/server/services/catalog.ts` with `searchSkills(q)` (this also fixes N-16):
  1. `exact` = skills whose `name` equals `q` (case-insensitive), or that have an alias equal to `q.toLowerCase()`.
  2. `prefix` = name `startsWith` q.
  3. `contains` = the current query.
  4. Merge in that order, dedupe by id, and take 10.
- Have `/api/skills` call `searchSkills`, and move the `/api/roles` query into `listRoles()` in the same file.
- **Test:** with the seed skills, `searchSkills("r")[0].name === "R"` and `searchSkills("go")[0].name === "Go"`.

## P1 — flow, sync, consistency

### N-3. CV autofill on long CVs
- In `CvGeminiExtractionSchema` ([cv.ts](../src/server/services/cv.ts)), make the fields lenient: `z.string().trim().transform(s => s.slice(0, MAX))` instead of `.max(MAX)`, add `.catch(null)` on `experienceLevel`, and drop invalid array items instead of failing the whole response.
- In `buildCvProposal`, cap the output: `education.slice(0, 10)`, `interests.slice(0, 20)`, `recognized.slice(0, 50)`.
- If anything was dropped, show a "Showing the first N items" note in the dialog.
- **Test:** a 28-character `year` keeps the education row (truncated); 25 interests become 20.

### N-4. Don't downgrade skill levels from the Assistant
- Make `addSkills(userId, items, { keepExistingLevel?: boolean })`. When it's true, use `update: {}` for rows that already exist.
- In `run.ts` `add_skills`, pass `keepExistingLevel: true` when Gemini didn't give a `level`. Pass `level` only when it's explicit.
- Change the reply to list "Already in your profile: React" separately from "Added".
- **Test:** an existing ADVANCED React stays ADVANCED after `add_skills` with no level.

### N-5. Same data base as the dashboard
- Add `source: { notIn: FICTIONAL_SOURCES }` to both queries in `demandForRole`.
- In `recommendJobs`, exclude fictional sources too, or keep them but rank them after real jobs. **Team decision.** Recommended: exclude, to match the dashboard.
- **Test:** `demandForRole` ignores `source: "sample"` jobs (mock `db`).

### N-6. Backfill `rawSkills` before anyone presses Retag
- Re-run the CLI imports, which upsert and fill `rawSkills`: `npm run import:jobs -- --bd-2026`, `-- --bd-2025`, `-- --global-2026` (and `-- --sample` if used).
- Add a line to the README "Data import" section saying Retag is safe only after a re-import that ran on migration `20261130043125` or later.
- Optional: show a warning in Admin → Jobs when `count(rawSkills IS NULL AND source <> 'sample') > 0`.

### N-7. Server-side admin search
- In `admin-jobs-client.tsx` and `admin-users-client.tsx`, debounce the search box (300 ms) and fetch `/api/admin/jobs?q=` or `/api/admin/users?q=` to replace the rows. Keep `initialJobs` as the empty-query state.
- Show "Showing the newest 100. Search to find older jobs."

### N-8. One set of enum labels
- Use `WORK_MODE_LABELS` and `EXPERIENCE_LABELS` from `src/lib/format.ts` everywhere:
  - In `dashboard.ts`, replace `formatEnumLabel(g.workMode)` and `formatEnumLabel(g.level)` with the maps.
  - In `jobs-browser-client.tsx`, build the option lists and card labels from the maps. Keep hiding `UNKNOWN` on cards.
  - In `assistant-chat-client.tsx`, use `WORK_MODE_LABELS[job.workMode]`.
- Pick one wording as a team (for example "On-site", "Entry", "Senior", "Not specified") and edit only `format.ts`.

### N-9. Stop re-sending the target role from "Save profile"
- In `profile-client.tsx` `handleSaveProfile`, remove `targetRoleId` from the request body. The role is already saved on change.

### N-10. Assistant job search links and replies
- In `run.ts` `search_jobs`, return `data.browseHref = "/jobs?" + URLSearchParams({ q, roleId, market, workMode })` (drop empty values). Use it for the "Browse all jobs" link.
- If `args.role` was given but didn't match, build the reply on the server: `Role "X" not recognized — showing all roles.`
- **Test:** an unknown role gives a server-built reply, and `browseHref` includes `market=BD`.

## P2 — after submission (or whoever finishes first)

| # | Fix (one line) |
|---|---|
| N-11 | Validate the import `source` against `^[a-z0-9:_-]{1,40}$`, and reject `SOURCE_REGISTRY` keys (or force their registry `market`) |
| N-12 | Change the `getSourceMeta` fallback label to `Imported CSV (${source})`, or add `kaggle:jobs` to the registry |
| N-13 | BD-2025: set `postedAt: null` instead of the deadline in `scripts/import-jobs.ts` and the `"Job Title"` mapping in `detectCsvColumnMapping` |
| N-14 | Skip `logAssistantCall` for rate-limit rejections, or count only `status != "rejected"` in the limiter |
| N-15 | Dashboard: ignore a `roleId` that isn't in `roles` before calling `getCachedDashboardData` |
| N-16 | Covered by N-2 (`services/catalog.ts`) |
| N-17 | `/api/jobs`: use `parseJobsQueryResilient` |
| N-18 | Assistant confirm: set `confirmHandled` only after a successful response. In `runAssistant`, catch `ProfileServiceError`/`AdminServiceError`, log the call, and return `rejected` with the message |
| N-19 | Landing page: take the stats from `getCachedDashboardData().totals` instead of the hardcoded "1,000" and "9" |
| N-20 | `prepareJobRow`: keep `sourceUrl` only if it parses with the `http:`/`https:` protocol |
| N-21 | Count `perRole` after dedupe. Optionally wrap the last-admin guard and update in `db.$transaction` |

## Workstreams (4 people, about 1 day)

| Workstream | Owner | Items |
|---|---|---|
| **A. Build & deploy** | whoever owns Vercel | N-0 (first!), then N-6 re-import on the deployed DB |
| **B. Data honesty & catalog** | Backend | N-1, N-2/N-16, N-5, N-19 |
| **C. Profile / CV / Assistant** | Frontend 2 | N-3, N-4, N-9, N-10, N-18 |
| **D. Admin & consistency** | Frontend 1 | N-7, N-8, N-11, N-12, N-15, N-17 |

Order: N-0 → P0 → P1 → P2. None of the Round 2 items needs a schema migration.

## Definition of done (Round 2)

1. `npm run lint && npx tsc --noEmit && npm test` pass, including the new tests listed above.
2. `npm run build` passes locally **and** on a Vercel preview.
3. Manual checks:
   - `/jobs` shows the source breakdown, not `DATASET_NAME`.
   - Profile → typing "R" offers **R** first.
   - The Assistant line "I know React" keeps your React level.
   - Uploading a long CV and clicking "Save selected" succeeds.
   - Admin → Jobs search finds a job older than the newest 100.
   - Work-mode and level labels read the same on Dashboard, Jobs and Assistant.
   - Admin → Retag all leaves the dashboard top-skills counts unchanged (after the N-6 re-import).
