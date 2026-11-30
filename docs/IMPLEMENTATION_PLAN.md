# SkillBridge — Audit Findings & Implementation Plan

_Audit date: 2026-11-30 · Branch: `main` @ `89df523`_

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
