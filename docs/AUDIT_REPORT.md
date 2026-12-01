# SkillBridge — Final Audit Report

_Audit date: 2026-12-01 · Branch: `main` @ `7710cdd` · Previous audit: 2026-11-30 @ `89df523` (see [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md))_

Scope: the whole codebase (`src/`, `prisma/`, `scripts/`, `tests/`, `data/seed/`), checked for bugs, system and architecture rules, functionality, inconsistencies, user flow, and state synchronisation. The audit also re-checks every item from the previous plan.

---

## 1. Summary

| Area | Verdict |
|---|---|
| Lint / types / tests | ✅ Clean. 14 files, 111 tests pass (101 at the last audit) |
| Production build | ❌ **Fails locally** with a Turbopack internal error in the CSS loader (N-0) |
| Previous plan (8 P0, 9 P1, 16 P2) | ✅ 29 done · ⚠️ 2 partial (P0-4, P0-8) · ⏸ 2 deferred by choice (P2-2, P2-13) |
| CLAUDE.md architecture rules | ✅ Followed, with one small exception (N-16) |
| Gemini safety (JSON only, Zod, authorise, confirm, log, rate limit) | ✅ Followed |
| Data-source honesty | ⚠️ One visible violation left (N-1) |
| New findings | **3 P0 (one is the build) · 8 P1 · 11 P2** |

The P0 and P1 fixes from the last round are in and covered by tests. Select labels, null-date sorting, CV redaction, cache expiry, the Vercel-safe import, unsaved-edit protection, honest assistant replies, and the auth redirects all work as planned.

What's left is mostly **consistency**: one leftover data-source label, a skill search that can't find short skill names, CV edge cases, and a few places where pages disagree on labels or on which data they count.

---

## 2. Status of the previous plan

| Item | Status | Evidence / note |
|---|---|---|
| P0-1 Select labels | ✅ | `items` passed on every Select; shared label maps in `src/lib/format.ts` |
| P0-2 Null `postedAt` sorting | ✅ | `nulls: "last"` in `jobs.ts` and `analysis.ts` |
| P0-3 CV redaction too broad | ✅ | Number-anchored tokens; Blockchain and Dhanmondi tests in `tests/cv.test.ts` |
| P0-4 Retag drops CSV skills | ⚠️ Partial | Code fixed (`rawSkills` + `computeJobSkillIds`), but **existing rows were never backfilled**. See N-6 |
| P0-5 Stale dashboard after admin changes | ✅ | `revalidateTag("dashboard", { expire: 0 })` |
| P0-6 `fs` reads in the import route | ✅ | Static JSON imports |
| P0-7 "Other" as target role | ✅ | Filtered in the UI and rejected in `updateProfile` |
| P0-8 Data-source labels | ⚠️ Partial | Registry, dashboard banner and footer are fixed. **The Jobs page still credits every posting to `DATASET_NAME`**. See N-1 |
| P1-1 CV apply wipes edits | ✅ | Local state updated from the response; autofill is disabled while there are unsaved changes |
| P1-2 Target role saves two ways | ✅ | Saves on change (but see N-9) |
| P1-3 Stale skill search results | ✅ | Results cleared on empty input; "No skills found" shown |
| P1-4 Assistant claims false success | ✅ | Server builds the reply for mutating actions |
| P1-5 Market missing | ✅ | `search_jobs.market`; demand labelled "(all markets)" |
| P1-6 Recommendations edge cases | ✅ | Zero-skill jobs excluded; tabs in both states; banner when no target role |
| P1-7 Jobs filter sync | ✅ | `q` re-syncs from the URL; resilient param parsing |
| P1-8 Auth / nav flow | ✅ | `/login` redirect, `safeNextPath`, query kept, blocked state, active link, mobile menu |
| P1-9 Seed overwrites weights | ✅ | Option (a): note in Admin → Roles |
| P2-1, 3–12, 14 | ✅ | All done |
| P2-2 Confirm-token replay | ⏸ Deferred | Low risk: actions are idempotent |
| P2-13 `unstable_cache` → `"use cache"` | ⏸ Deferred | Works; not needed for submission |
| P2-15, P2-16 | ✅ | Documentation-only items |

---

## 3. New findings

Priority legend (same as before): **P0** = visible bug or rule violation, fix before the demo · **P1** = flow, sync or consistency problem · **P2** = robustness, hardening, cleanup.

### P0

#### N-0. `npm run build` fails (Turbopack CSS loader)
`next build` (Next 16.4.6, Turbopack) panics while processing `src/app/globals.css`:

```
TurbopackInternalError: [project]/src/app/globals.css.css [app-client] (css)
Caused by: creating new process — node process exited before we could connect to it with exit code: 0
… WebpackLoadersProcessedAsset::process → evaluate_webpack_loader
```

The error is reproducible, both in and out of the sandbox. The failing step is the custom `turbopack.rules["*.css"]` loader (`@tailwindcss/turbopack`) in [next.config.ts](../next.config.ts): its Node worker exits before Turbopack can connect. There is no `postcss.config.*`. Two likely causes:
1. **The project path contains a space** (`I:\WEB APP\…`). Spawning Windows worker processes from such paths is a known source of this error.
2. **A non-standard Tailwind v4 setup.** The documented Next.js setup is `@tailwindcss/postcss` plus `postcss.config.mjs`, not a Turbopack loader rule.

**To tell them apart:** copy or clone the repo to a path without spaces (for example `I:\sb`) and build again. Also trigger a Vercel preview build (Linux, no spaces). If both pass, the problem is local only. Otherwise, switch to the PostCSS setup. The CLAUDE.md definition of done requires a green `npm run build`, so this blocks submission until the result is known.

#### N-1. The Jobs page still labels all postings as `DATASET_NAME` (CLAUDE.md data-source rule)
[jobs-browser-client.tsx:284](../src/components/jobs/jobs-browser-client.tsx#L284) renders `Source: {datasetName} · {total} postings in this dataset`. `datasetName` comes from `DATASET_NAME` ([jobs.ts:23](../src/server/services/jobs.ts#L23)). `total` covers every source: fictional `sample`, `manual-bd`, admin uploads, BD and Global. With no filter, a guest sees invented sample jobs credited to the real dataset. The P0-8 fix covered the dashboard but not this page.

**Failure:** the sample import is loaded, so `/jobs` shows "Source: \<real dataset\> · 1,060 postings in this dataset", and 60 of those postings are fictional.

#### N-2. Skill search can't find short skill names such as "R"
[api/skills/route.ts:12-34](../src/app/api/skills/route.ts#L12-L34) does a `contains` match, sorts A→Z and returns 10 rows. Checked against `data/seed/skills.json`: the query `r` matches **106** skills and the top 10 run from `.NET` to `BigQuery`, so **R never appears**. `c` and `go` work only because those letters happen to sort early. This affects Profile → Add skill and Admin → Roles → Add skill.

**Failure:** a student types "R" to add the R language, gets ten unrelated skills, and has no way to add R from the UI.

### P1

#### N-3. CV autofill fails on long CVs
- The Gemini extraction schema ([cv.ts:18-44](../src/server/services/cv.ts#L18-L44)) has **no array caps**, and the dialog pre-selects everything ([cv-autofill-dialog.tsx:133-158](../src/components/profile/cv-autofill-dialog.tsx#L133-L158)). `CvApplySchema` allows at most 10 education rows, 20 interests and 50 skills ([schemas.ts:419-432](../src/server/schemas.ts#L419-L432)), so "Save selected" returns **400 "Validation failed"**.
- Per-field limits are strict: `year` ≤ 20 chars and `degree` ≤ 120. One over-long value, such as `"September 2019 – August 2023"` (28 chars), fails the whole Gemini response. The flow then **silently falls back** to keyword matching, and all education and interests are lost.

#### N-4. Assistant `add_skills` downgrades existing skill levels
[run.ts:198-204](../src/server/services/assistant/run.ts#L198-L204) defaults `level` to `BEGINNER`, and `addSkills` upserts with `update: { level }` ([profile.ts:226-228](../src/server/services/profile.ts#L226-L228)).
**Failure:** a student with React at Advanced types "I know React and Docker", and React drops to Beginner without any message.

#### N-5. Demand % and recommendations include fictional sample jobs
The dashboard excludes `FICTIONAL_SOURCES`. `demandForRole` ([analysis.ts:121-131](../src/server/services/analysis.ts#L121-L131)) and `recommendJobs` ([analysis.ts:245-252](../src/server/services/analysis.ts#L245-L252)) do not. As a result, the Skill Gap "X% of postings" figure uses a different base from the dashboard, and invented jobs can top the recommendations.

#### N-6. The `rawSkills` migration has no backfill, so Retag still drops CSV skills for existing data
Migration `20261130043125_add_job_raw_skills` only adds the column. Every job imported before it has `rawSkills = NULL`. Pressing **Admin → Retag all** recomputes skills from title and description only, which is the P0-4 data loss again for current production data (mainly `bdjobs-2026`, whose description *is* the skills column).

#### N-7. Admin search only covers the newest 100 jobs and users
`listAdminJobs` and `listAdminUsers` take 100 rows ([admin.ts:93-115](../src/server/services/admin.ts#L93-L115), [admin.ts:163-188](../src/server/services/admin.ts#L163-L188)). The search box filters that array in the browser ([admin-jobs-client.tsx:47-55](../src/components/admin/admin-jobs-client.tsx#L47-L55), [admin-users-client.tsx:46](../src/components/admin/admin-users-client.tsx#L46)). The server already supports `GET /api/admin/jobs?q=` and `/api/admin/users?q=`, but nothing calls them. With about 1,000 or more jobs, an admin can't find most of them to override a role.

#### N-8. Enum labels differ between pages
| Value | Dashboard (`formatEnumLabel`) | Jobs browser (local map) | `format.ts` | Assistant results |
|---|---|---|---|---|
| `ONSITE` | Onsite | On-site | On-site | ONSITE |
| `UNKNOWN` | Unknown | Unspecified | Not specified | UNKNOWN |
| `ENTRY` | Entry | Entry / Junior | Entry | — |
| `SENIOR` | Senior | Senior / Lead | Senior | — |

Sources: [dashboard.ts:79-81](../src/server/services/dashboard.ts#L79-L81), [jobs-browser-client.tsx:45-81](../src/components/jobs/jobs-browser-client.tsx#L45-L81), [assistant-chat-client.tsx:194](../src/components/assistant/assistant-chat-client.tsx#L194).

#### N-9. "Save profile" still sends `targetRoleId`
The role now saves on change, but [profile-client.tsx:186](../src/components/profile/profile-client.tsx#L186) sends the local `targetRoleId` again on save. If the role was changed in another tab, for example through the Assistant or Skill Gap, saving education on a stale Profile tab **reverts the target role**.

#### N-10. Assistant job search links and replies don't match the actual filters
- "Browse all jobs" links to bare `/jobs` ([assistant-chat-client.tsx:200](../src/components/assistant/assistant-chat-client.tsx#L200)). The query, role, market and work mode are lost.
- When Gemini names a role that doesn't resolve, `roleId` silently becomes `undefined` ([run.ts:276-294](../src/server/services/assistant/run.ts#L276-L294)). The results then cover all roles, while Gemini's reply still says "Here are Backend jobs…". This is the same kind of false claim P1-4 fixed for mutating actions.

### P2

| # | Issue | Location | Fix |
|---|---|---|---|
| N-11 | The free-text import "Source label" accepts reserved keys. Typing `sample` marks real data as fictional and hides it from the dashboard. Typing `bdjobs-2026` merges an upload into a curated dataset, possibly under the wrong market | [admin/import/route.ts:45-52](../src/app/api/admin/import/route.ts#L45-L52) | Validate `^[a-z0-9:_-]{1,40}$`. Reject `SOURCE_REGISTRY` keys, or force their registry market |
| N-12 | The CLI default source `kaggle:jobs` displays as "Uploaded CSV (kaggle:jobs)" | [import-jobs.ts:267](../scripts/import-jobs.ts#L267), `getSourceMeta` | Rename the fallback label to "Imported CSV (…)" or add the key to the registry |
| N-13 | BD-2025 import maps the application **Deadline** to `postedAt`, so "most recent" sorting uses deadlines | [import-jobs.ts:219](../scripts/import-jobs.ts#L219), [jobImport.ts:68](../src/server/services/jobImport.ts#L68) | Leave `postedAt` null for that dataset, or document it. It isn't displayed anywhere |
| N-14 | Rate-limited requests are logged as `AssistantLog` rows, so retrying while limited extends the lockout and inflates "Assistant calls (24h)" | [run.ts:371-376](../src/server/services/assistant/run.ts#L371-L376) | Don't log rate-limit rejections, or count only non-`rejected` rows |
| N-15 | Dashboard `roleId` isn't validated: an unknown id creates a cache entry per arbitrary string, and the header reads "All roles" over empty charts | [dashboard/page.tsx:42-53](../src/app/dashboard/page.tsx#L42-L53) | Ignore a `roleId` that isn't in the roles list |
| N-16 | `/api/roles` and `/api/skills` query Prisma directly, against the thin-handler rule | `src/app/api/{roles,skills}/route.ts` | Move into a `services/catalog.ts` (together with the N-2 ranking) |
| N-17 | `/api/jobs` rejects the whole request on one bad param, while the `/jobs` page parses leniently | [api/jobs/route.ts:9](../src/app/api/jobs/route.ts#L9) | Use `parseJobsQueryResilient` |
| N-18 | The assistant confirm bubble is marked "confirmed" before the request finishes, so after a 400 (e.g. "last active administrator") there's no retry. Service errors thrown in `executeValidatedAction` are never written to `AssistantLog` | [assistant-chat-client.tsx:273-280](../src/components/assistant/assistant-chat-client.tsx#L273-L280), [run.ts:428](../src/server/services/assistant/run.ts#L428) | Mark it confirmed only on success. Catch `ProfileServiceError`/`AdminServiceError` in `runAssistant`, then log the call and return `rejected` |
| N-19 | The landing page hardcodes "1,000 Indexed postings" and "9 Career tracks", which will drift from real counts | [page.tsx:91-100](../src/app/page.tsx#L91-L100) | Read the counts from `getCachedDashboardData()` totals |
| N-20 | `sourceUrl` from a CSV is rendered as `href` without a scheme check. React 19 blocks `javascript:`, so the risk is low | [jobs/[id]/page.tsx:71-75](../src/app/jobs/[id]/page.tsx#L71-L75) | Keep only `http(s)` URLs at import |
| N-21 | Import `perRole` counts duplicates before dedupe, and the last-admin guard isn't transactional (two admins blocking each other at the same moment can both succeed) | [jobImport.ts:419-428](../src/server/services/jobImport.ts#L419-L428), [admin.ts:124-146](../src/server/services/admin.ts#L124-L146) | Count after dedupe. Optionally wrap the guard in `$transaction` |

---

## 4. Rule compliance (CLAUDE.md)

| Rule | Status |
|---|---|
| Services in `src/server/services/*` have no Next imports | ✅ (only `cache/dashboard.ts` imports `next/cache`, and it sits outside `services/`) |
| Thin route handlers (auth → zod → service → JSON) | ✅ except `/api/roles` and `/api/skills` (N-16) |
| All DB access through `src/server/db.ts` | ✅ |
| Blocked users treated as signed out | ✅ API returns 401/403; pages redirect to `/blocked`; navbar shows a sign-out state |
| Gemini returns JSON only; Zod, authorise, then execute; never touches the DB | ✅ |
| Skills normalised via `SkillAlias`; unknown skills never created | ✅ |
| Rate limits and `AssistantLog` | ✅ (N-14 is a counting detail) |
| No CV storage; PII stripped; review before save | ✅ (the log input is redacted too) |
| Always show the data source; never claim live market data | ⚠️ N-1, N-19 |
| Scoring formulas (readiness %, job match %) | ✅ Match the spec; unit-tested in `tests/analysis.test.ts` |

---

## 5. Recommended next steps

1. **Before the demo (about 2–3 h):** N-0 (confirm the build on Vercel or on a path without spaces), N-1, N-2, N-4, N-9, and run the N-6 re-import.
2. **If time allows:** N-3, N-5, N-7, N-8, N-10.
3. **After submission:** the P2 table.

Fix steps, owners and tests are in [IMPLEMENTATION_PLAN.md § Round 2](IMPLEMENTATION_PLAN.md#round-2--final-audit-2026-12-01).
