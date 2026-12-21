# FitnessFlare — Implementation Plan (Phase 2: Check-in, reports, migration)

10 Dec 2026. Companion to the [build plan](build-plan.md), which stays the source of truth for scope and gates, to the [implementation plan for Phases 0 and 1](implementation-plan.md), whose authorization layer, data model, conventions and decisions this builds on, and to the [outline of later phases](later-phases.md), whose Phase 2 section this replaces. This document turns Phase 2 into buildable work.

**Status: approved, then amended for a fresh start.** The owner approved this plan on 10 Dec 2026 with no other word, which accepts every default in [section 11](#11-decisions-for-the-owner). Later that day the owner said the household never got the old instance to work well enough to use, so there is no history to bring over, and chose to start fresh ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). This amendment takes out the history import, the ten sampled dates and the move, keeps the CSV importers, and sets a new gate in [section 10](#10-the-gate). **The owner approved the amendment on 10 Dec 2026:** the app stays on the address it has (decision 15), and the new gate and the trial of the adaptive target are as written (decisions 13 and 14). Nothing else was reopened. T2.0 is done, T2.1, T2.15, T2.24 and T2.26 are dropped, T2.2, the feature spec, is written ([sections 17 to 36](feature-spec.md#17-phase-2-how-this-part-is-read) of the feature spec), and T2.3 and T2.4 are in hand. Phase 1's gate passed on 10 Dec 2026.

## Contents

- [1. What Phase 2 is](#1-what-phase-2-is)
- [2. What was checked, and what it changed](#2-what-was-checked-and-what-it-changed)
- [3. Conflicts with the build plan and the outline](#3-conflicts-with-the-build-plan-and-the-outline)
- [4. Jobs](#4-jobs)
- [5. Data model](#5-data-model)
- [6. Check-in](#6-check-in)
- [7. Trends, tables and export](#7-trends-tables-and-export)
- [8. Importing](#8-importing)
- [9. The adaptive target](#9-the-adaptive-target)
- [10. The gate](#10-the-gate)
- [11. Decisions for the owner](#11-decisions-for-the-owner)
- [12. Task list](#12-task-list)
- [What was read](#what-was-read)

## 1. What Phase 2 is

From the build plan's scope table and phase table, and the outline:

| Feature | What it means here |
| --- | --- |
| Measurements | Weight history on the table Phase 1 made; tape measurements, body composition, steps; categories a member makes up; body fat estimated by two published methods |
| Vitals | Readings taken several times a day: resting heart rate, blood pressure, blood glucose, oxygen saturation, temperature |
| Fasting | Start and end a fast against a target length; history |
| Mood | A mood, an energy level, tags and a note, several times a day |
| Mindfulness | Sessions by length, typed in or timed in the app |
| Sleep | Sessions by bedtime and wake time, several a day; stages where an import brings them |
| Progress photos | Front, side and back for a day, kept private, compared across days |
| Reports | Called Trends here: charts over a range, each also as a table, with a comparison against the range before; a CSV download per table; an export of the whole profile |
| CSV importers | Diary and check-ins, each a job that ends in a review and writes nothing before it |
| Adaptive target | Energy expenditure worked out from logged food and the weight trend, and a measured resting energy, now that weight history exists |
| Jobs | The first background work: a queue, a dead-letter queue and a daily sweep |

**Gate (amended and approved 10 Dec 2026):** the build plan's gate was that history from the household's existing instance is loaded, and daily totals match the old instance on ten sampled dates. There is no such history ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)), so that gate cannot be met as written. In its place: one member checks in for a week on a phone, reads the week back in Trends, brings a file in and takes their data out, with no workaround. [Section 10](#10-the-gate) says it in full. The build plan's table also lists a one-time importer from the existing instance; it is not built.

**Not in Phase 2**, though the reference product's check-in page lists them: oral care and symptoms (Phase 5, with the health modules), anything synced from a wearable (Phase 4, and Apple Health after Phase 7), exercise reports (Phase 3), medication reports (Phase 5). A missing one is not a bug in Phase 2.

## 2. What was checked, and what it changed

Checked on 10 Dec 2026 against the live Cloudflare docs, npm, the household's Recipeflare repository as it stands, and this repository's code. What the outline recorded on 30 Nov 2026 was checked again where it could be.

| Fact | Source | Effect on this plan |
| --- | --- | --- |
| Queues: a message is at most 128 KB; a consumer invocation gets 15 minutes of wall time and 30 seconds of CPU by default, up to 5 minutes with `limits.cpu_ms`; up to 100 retries; a delay of up to 24 hours; `sendBatch` takes 100 messages or 256 KB. Queues are on the Free plan too, with messages kept 24 hours | [Queues limits](https://developers.cloudflare.com/queues/platform/limits/) | A message carries a job's ID and a cursor, never rows. A stage does a bounded piece of work and sends the next message ([§4](#4-jobs)) |
| Cron Triggers are `triggers.crons` in the Wrangler file, run on UTC, and can be set per environment. On Paid, a trigger at an interval of an hour or more gets 15 minutes of CPU. A local run is a request to `/cdn-cgi/local/scheduled` | [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) | One daily trigger for the sweeps. Whether an environment inherits the top-level `triggers` is not stated, so T2.3 repeats it under `env.staging`, as every binding is |
| Recipeflare's import jobs: one queue and its dead-letter queue, consumed by the same Worker; a message is `{ jobId, stage }` and a message for a stage the job has left is dropped; a handler answers with the next stage or the finished result; errors are retryable or permanent; the dead-letter consumer marks the job failed. Its tests drive the consumer with `createMessageBatch` and `getQueueResult` from `cloudflare:test`. Its deploy script creates a queue the Worker only consumes | `apps/worker/src/imports/runner.ts`, `wrangler.jsonc`, `scripts/deploy.mjs` and `test/imports.test.ts` in that repository | [§4](#4-jobs) is that pattern, with one change: a job here belongs to a member and runs inside that member's scope |
| The Images binding is an `images` block in the Wrangler file. It takes up to 20 MB of image bytes, `.info()` is free, and a transformation is billed once a month per source image and set of parameters: 5,000 a month included, then $0.50 per 1,000. `wrangler dev` and the Vitest integration use an offline version that resizes and converts | [Images binding](https://developers.cloudflare.com/images/transform-images/bindings/), [Images pricing](https://developers.cloudflare.com/images/pricing/) | Two sizes per photo, made once and stored, so a photo costs two transformations ever ([§6.6](#66-progress-photos)). The binding is optional in code, as in Recipeflare |
| **Confirmed by T2.7, 10 Dec 2026: the binding takes an iPhone's HEIC.** The limits page (updated 17 Nov 2026) lists HEIC among the input formats, and a 2025 changelog entry says Images ingests HEIC and serves it as JPEG among others. T2.7 then tried it: a HEIC taken on an iPhone 13 Pro running iOS 17.6 (a tiled HEIC with a gain map, the public MIT-licensed sample of the `apple-hdr-heic` project), sent through this project's own copy maker to the real Images binding from the household's account (a local Worker with the binding remote), came back as a 1,512 by 850 display copy and a 400 by 224 thumbnail, both JPEG, and `.info()` named it `image/heic`. **The binding keeps EXIF in its output**: the copy it made held the camera's make, model, maker note and XMP, so this project strips every metadata segment from each copy itself ([§6.6](#66-progress-photos)). A JPEG whose EXIF says to turn it a quarter came back turned, from the real service and from the offline one. The binding's types offer no `metadata` option | [Limits and formats](https://developers.cloudflare.com/images/get-started/limits/), [HEIC support](https://developers.cloudflare.com/changelog/post/heic-support/), [Metadata](https://developers.cloudflare.com/images/optimization/features/) | The phone sends HEIC as it is (feature spec §28: the types taken are JPEG, PNG and HEIC). The offline version the tests use (sharp) cannot read HEIC, so a HEIC on `pnpm dev` is stored and shown as sent. The owner's check of a photo taken on the household's own iPhone is T2.19's |
| The Workers Vitest integration keeps storage per test file, cannot fake SQLite's clock, and offers the offline Images version | [Known issues](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/) | Job tests pass the time in, as the rest of the Worker's tests do |
| `energyTarget()` already takes `bodyFatPercent` and has the Katch-McArdle and Cunningham formulas waiting for it; `KCAL_PER_KG` is 7,700; `weight_entries` has range reads, a change and a delete by ID | `packages/schema/src/energy.ts`, `apps/worker/src/routes/profile.ts` | Body fat needs no new formula for resting energy. Weight history is a screen and a range read, not a new table |
| The scope reaches one R2 object per row, of a length known before it is written (`putObject` through a `FixedLengthStream`) | `apps/worker/src/data/core/scope.ts` | An export's length is not known before it is written. T2.17 adds one helper that writes through R2's multipart upload, with the same key rule |
| The policy table has three kinds and an index kind; every profile table is private; the callers of `openProfile(`, `systemScope(` and `adminScope(` are listed in `scripts/check-data-access.mjs` | `apps/worker/src/data/core/policy.ts`, that script | Every Phase 2 table is private. Jobs add one named caller of `openProfile(`, which the owner sees in T2.3's pull request |
| Chart libraries on npm today: `recharts` 3.11.3 (MIT, ten dependencies, a React component per chart part); `d3-scale` 4.0.3 and `d3-shape` 3.2.1 (ISC; arithmetic only, no drawing); `uplot` 1.6.32 (MIT, canvas); `@observablehq/plot` 0.6.19 (ISC, draws outside React) | npm registry | [§7.3](#73-charts) and decision 4 |
| `fflate` 0.8.4 (MIT, no dependencies) writes a zip as a stream | npm registry | The whole-profile export ([§7.5](#75-the-whole-profile-export)) |
| The reference product's public pages describe three generic CSV importers and a whole-account CSV export. They do not say what the export holds, and describe no way to import its own export | Its data import and sharing pages, read 10 Dec 2026 | It mattered to the history import, which is dropped ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). The importers of [§8](#8-importing) read this app's own format or a mapping the member makes, and do not depend on it |

**Not verified, and who checks:** R2 multipart upload in the local simulator was confirmed by T2.17 (12 Dec 2026): the Workers Vitest integration takes `createMultipartUpload()`, parts and `complete()`, and the export's tests write a 12 MiB object in two parts through it. R2's rules were read the same day: every part but the last at least 5 MiB and all the same size, at most 10,000 parts, an upload left unfinished aborted after seven days. HEIC through the Images binding was confirmed by T2.7 (the table above).

## 3. Conflicts with the build plan and the outline

None reopens a decision. Each is a fact found while planning, with the reading this plan takes so that the owner can object. Conflicts 1, 2 and 8 are left as they were written on 10 Dec 2026 and no longer apply: conflict 11, found after the plan was approved, replaces them.

1. **"One-time importer from the existing SparkyFitness database."** Reading that database means writing code against its table and column names, which this project's licensing rule forbids opening. **Reading:** the history comes through that product's own documented exports, which each member downloads from their own account ([conflict 10](implementation-plan.md#conflicts-with-the-build-plan) of the first plan, and its question 10). [Section 8.4](#84-no-history-import) goes one step further: this repository never names a column of that export either. Decision 1.
2. **Nobody opens another member's profile** (the owner's decision of 1 Dec 2026). So nobody, the owner included, can import another member's history for them. **Reading:** each member exports their own data from the old instance and imports it into their own profile here. The gate's ten dates are checked on the owner's own profile. Decision 3.
3. **The outline gives Phase 2's tables family policies and calls `import_jobs` a system table.** Family sharing is gone, and the outline already says to read those as private. **Reading:** every Phase 2 table is private, the job table included: a job is its member's, read by them through their own scope, and run by a consumer that opens that member's profile ([§4.2](#42-whose-a-job-is)). That is tighter than a system table, which code holding a system scope could read across members.
4. **"Sleep with stages."** A stage needs a device. The household's only wearable is the Apple Watch, and Apple Health waits until after Phase 7. **Reading:** a member types a bedtime and a wake time. A sleep session can hold stages, and they arrive only where an import brings them. Trends draws stages when a night has them.
5. **Vitals.** The reference product's public pages describe no vitals screen, only readings synced from devices. **Reading:** this project designs its own: a short list of readings a member types ([§6.2](#62-vitals)).
6. **"Reports."** The reference product's reports are a desktop page of many charts, and `PRODUCT.md` says this app must not become a wall of charts and tiles. **Reading:** Trends is designed for a phone: one range, one section at a time, each chart with its table ([§7](#7-trends-tables-and-export)). It matches what can be read, not how it is laid out.
7. **"Workflows for multi-step imports."** Settled by [conflict 5](implementation-plan.md#conflicts-with-the-build-plan) of the first plan: its default is Recipeflare's queue stages. **Reading:** taken. Nothing found while planning needs more: the longest job is a large import, which is a few hundred short stages.
8. **The gate and where it runs.** The owner ran Phase 1's gate on staging. Phase 2's gate ends in the move, which is production taking the old address, so the history has to be in production's database. **Reading:** the import is rehearsed on staging, and the gate is recorded when production holds the history. Decision 2.
9. **The Phase 1 gate's "without touching the old instance".** If the household has logged here since, some days exist in both places. **Reading:** an import skips a day that already has entries here unless the member says otherwise ([§8.3](#83-review)).
10. **"Nightly export to R2"** stays in Phase 7 ([conflict 6](implementation-plan.md#conflicts-with-the-build-plan) of the first plan). The export here is a member's own, asked for by them.
11. **There is no history to import** (the owner, 10 Dec 2026, after approving this plan). The household never got the old instance to work well enough to use, which is why this app is being built. So the build plan's gate for Phase 2 cannot be met: the old instance holds no daily totals worth matching. The owner chose to start fresh. **Reading:** the one-time importer is not built, and nothing is brought from the old instance (the old §8.4, T2.1 and T2.15 go). The ten sampled dates go, and so does the move onto the old instance's address, which was planned as the end of that gate (T2.24 and T2.26 go). The CSV importers stay as [§8](#8-importing) describes them, because a member may still have a file from somewhere else, and this app's own export has to be readable back. Conflict 9's rule stays for any import: a day that already has entries here is skipped unless the member says otherwise. The adaptive target is tried on invented histories instead of an imported one ([§9](#9-the-adaptive-target)). The gate becomes one about this app's own use ([§10](#10-the-gate)), which the owner approved on 10 Dec 2026 with decisions 13 to 15.

## 4. Jobs

The first work that runs outside a request. The rule from [§4.9 of the first plan](implementation-plan.md#49-jobs) holds: a job has no way to reach a table that a route could not.

### 4.1 The mechanism

- **One queue**, `fitnessflare-jobs`, and its dead-letter queue, each with a staging twin, consumed by this same Worker. The Worker's default export gains `queue` and `scheduled` beside `fetch`.
- **A job is a row** in `jobs` ([§5](#5-data-model)): its kind, its status (`queued`, `running`, `review`, `done`, `failed`, `cancelled`), the stage it is at, its input, what it has gathered so far, its result, and how many times its stage has been tried.
- **A message is a pointer**: `{ jobId, memberId, stage, cursor }`. It carries no rows and nothing a member typed. A message for a stage the job has left is a second delivery, and is dropped.
- **A stage does a bounded piece of work**: at most one D1 batch of writes, well inside 30 seconds of CPU. It ends by moving the job on and sending the next message, with a cursor when the same stage has more to do. The job's row and the stage's own writes go in one batch, so a stage that is delivered twice writes once.
- **Failures are of two kinds**, as in Recipeflare: one that may pass later (retried by the queue, three times), and one that never will, which fails the job at once with a code the app can explain. A message that runs out of retries goes to the dead-letter queue, whose consumer marks the job failed. Nothing is lost silently.
- **A stage that waits for a person** (`review`) sends no message. The member's answer, through a route, sends the next.
- **`src/jobs/`** holds the runner and one file per kind. A handler is given its job, its scope and a `tools` object, and nothing it could not be handed in a test.

### 4.2 Whose a job is

- `jobs` is a **private** table: `{ owner: "member_id" }`. A member lists and reads their own jobs through their own scope, by the same routes guard as everything else. No job is read across members by anyone.
- The consumer builds an **actor for the job**: the member the message names, with a new way of having proved it, `job`, carrying the job's ID. It checks through a system scope that the member is still active, opens that member's profile with `openProfile()`, and loads the job through that scope. A job ID that is not that member's finds nothing, and the message is dropped. From there the handler uses the same repositories a route would.
- Only this Worker can put a message on the queue: it has no other producer and no public address. The member ID in a message is therefore the Worker's own word, written when a route that held that member's scope made the job.
- `pnpm check:data` gains one line: `openProfile(` is allowed in `src/jobs/runner.ts`. Nothing else in `src/jobs/` may call it, and no handler sees an actor.
- A job never runs with a read-only credential's rights widened: a route refuses to make a job for a read-only actor (`readOnlyReads` already does), so a job's actor is always `full`.

### 4.3 The daily sweep

One Cron Trigger, once a day, at an hour chosen so that it is night in the household's part of the world (the hour is in the Wrangler file; it identifies nobody). It does what Phases 0 and 1 left for "when cron exists":

| Sweep | How |
| --- | --- |
| Pending assets older than a day | Member by member: the sweep lists active members through a system scope, opens each one's profile as a job actor, and removes that member's stale rows through their scope |
| R2 objects with no row | The same walk, with a new scope helper that lists the profile's own keys under a table. Objects under the ID of a member who no longer exists are removed by one function in `data/core/system.ts` |
| Idempotency keys older than a day | A system table: one delete through a system scope |
| Jobs stuck in `running` for more than an hour | Marked failed, through their member's scope |
| Finished import files and exports older than seven days | Their assets removed, through their member's scope |
| Photo assets older than a day that no photo shows (T2.7) | Removed with their objects, through their member's scope |

The sweep is the first code that walks every member. It holds no profile data in a variable between members, and its test has two members and checks that each one's rows are touched only inside that member's scope.

### 4.4 Kinds in Phase 2

| Kind | Stages | Ends in |
| --- | --- | --- |
| `import_csv` (diary, check-ins) | `read`, `match`, `review` (waits), `write` (many), `done` | Rows in the member's profile, each naming the job |
| `import_undo` | `remove` (many), `done` | Every row a named import wrote, gone |
| `export` | `write` (one per file), `pack`, `done` | A zip the member downloads for seven days |

### 4.5 As built (T2.3, 10 Dec 2026)

- **The queues and the trigger** are in `wrangler.jsonc` for production and, repeated, for staging: `fitnessflare-jobs` (binding `JOBS`, batches of 4, three retries) and `fitnessflare-jobs-dlq`, with `-staging-` in staging's names; the cron is `0 10 * * *` (UTC), the small hours across the United States. `scripts/deploy.mjs` makes any queue the environment names that does not exist yet. The deploy token needs **Queues** Edit (`docs/operations.md`).
- **`src/jobs/`**: `runner.ts` (the message, the job actor, `asJobMember()`, `runJob()`, `giveUpJob()`, `handleJobBatch()`), `handlers.ts` (the kinds' handlers, none yet: a job of a kind with no handler fails as `unsupported`), `queue.ts` (`runnerTools()`, and `queueJob()` for the routes that make jobs from T2.14) and `sweep.ts`. The Worker's default export has `queue` and `scheduled` beside `fetch`.
- **The job actor** is `JobActor` in `runner.ts`: the member, `method: "job"`, the job's ID (null for the sweep) and `limit: "full"`. It is not a `SignInMethod`, since no request is ever made with it. `asJobMember()` is the one place in `src/jobs/` that checks the member is active (`activeMember()`, through a system scope) and calls `openProfile()`; the runner and the sweep both go through it.
- **A handler** is `(job, { scope, input, data, cursor, lastAttempt, tools }) => StageAnswer`, and answers `stage.next(stage, { cursor, data, writes })`, `stage.review(result, data)` or `stage.done(result, writes)`. `writes` are `Write`s made by the scope's helpers; the runner puts them in one batch with the job's row.
- **A stage delivered twice writes once** through a new scope helper, `updateOrFail()`: an update that, when the row has moved past the version read, sets its owner column to NULL, which NOT NULL refuses, so the whole batch fails and `write()` throws `RowMoved` (the trick `remember()` already used). The runner claims a stage with a versioned update (`claimJob()`), and ends it with `endStage()`, an `updateOrFail()` in the stage's batch. A member cancelling a job while a stage runs moves the row, so that stage writes nothing.
- **`work`** is `{ cursor, steps, data }`: the runner keeps the cursor and a count of stages (at most 10,000; a stage that asks for itself with the same cursor fails the job as `looping`), and `data` is the handler's. `attempts` counts the tries of the current stage and goes back to 0 when the job moves on.
- **Error codes** a job can end with: `unsupported`, `retries_exhausted` (the dead-letter queue), `not_queued` (the next message could not be sent), `looping`, `stuck` (the sweep), and a handler's own through `PermanentJobError`.
- **The sweep** (`sweepMember()` per member, `runSweep()` for the install) uses `sweepAssets()`, `failStuckJobs()` and `cancelStaleReviews()` (a job waiting seven days for review is cancelled, §8.3) through the member's scope, a new scope helper `listObjects(table)` that lists only the profile's own keys, and two functions in `data/core/system.ts`: `forgetOldIdempotencyKeys()` and `removeObjectsOfFormerMembers()`. A `SystemScope` now holds the bucket too, reached only by those functions. It walks active members only, as the plan says; a disabled member's leftovers wait until they are active again or gone. The asset kinds `import`, `import_work` and `export` are swept after seven days (`TEMPORARY_ASSET_KINDS`); they join `ASSET_KINDS` with T2.14 and T2.17.
- **`pnpm check:data`** allows `openProfile(` in `src/jobs/runner.ts` and `systemScope(` in `runner.ts` and `sweep.ts`, and gains a rule: only `src/jobs/` names the `JOBS` binding, so every message is the Worker's own word. `systemBucket` joins the names held to `data/core/`.
- **`scope.remove()`** takes further conditions, as `rows()` does: `deleteJob()` removes a job only once it has finished.

API as built:

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/jobs` | The member's latest 50 jobs, newest first (`LIMITS.jobsListed`). A job shows its kind, status, stage, result, error, attempts and times; never its input or work |
| `GET /profiles/:profileId/jobs/:id` | One job |
| `POST /profiles/:profileId/jobs/:id/cancel` | Cancels a job that has not finished; cancelled again answers it again; one that is done or failed answers 409 `job_finished` with the job |

## 5. Data model

This project's own tables, designed from what the app must do, with the conventions of [§6 of the first plan](implementation-plan.md#6-data-model): `id` (UUIDv7 text) and `created_at` on every table; "versioned" adds `version` and `updated_at`; a day is a `local_date` the client chose; values are stored unrounded in one unit each. **Every table here is private** (`{ owner: "member_id" }`), and each ships with its policy entry and its matrix case.

| Table | Columns | Notes |
| --- | --- | --- |
| `jobs` | `member_id`, `kind`, `status`, `stage`, `input` (JSON), `work` (JSON: what the stages have gathered, counts, the cursor), `result` (JSON), `error_code`, `error_message`, `attempts`, `finished_at`; index on (`member_id`, `created_at`); versioned | [§4](#4-jobs). `input`, `work` and `result` stay small: rows being imported live in R2, never in the job |
| `measurement_categories` | `member_id`, `name`, `unit` (a label the member types, may be empty), `value_type` (`number`, `text`), `per_day` (`one`, `many`), `sort`, `archived`; versioned | A member's own categories, at most 30. The unit and the type are set when one is made and not changed, as with custom nutrients |
| `measurements` | `member_id`, `local_date`, `local_time` (nullable), `kind` (a built-in key, or `custom:<category id>`), `value` (real, nullable), `value2` (real, nullable: the second number of a pair), `text` (nullable), `method` (nullable: how an estimate was made), `note`, `once_key` (nullable), `import_job_id` (nullable); index on (`member_id`, `kind`, `local_date`); unique on (`member_id`, `local_date`, `once_key`); versioned | Every dated reading but weight. For a kind taken once a day, `once_key` is the kind, so saving again on a day replaces that day's value, as weight does. For a kind taken several times a day it is null, and SQLite's unique index lets any number of nulls stand |
| `fasts` | `member_id`, `local_date` (the day it started), `started_at`, `ended_at` (nullable), `target_hours` (nullable), `note`, `import_job_id`; unique on `member_id` where `ended_at` is null; versioned | One fast open at a time |
| `mood_entries` | `member_id`, `local_date`, `local_time`, `mood` (1 to 5, nullable), `energy` (1 to 5, nullable), `tags` (JSON list), `note`, `import_job_id`; index on (`member_id`, `local_date`); versioned | At least one of mood, energy, tags or note |
| `mindful_sessions` | `member_id`, `local_date`, `local_time`, `minutes`, `kind` (`meditation`, `breathing`, `other`), `note`, `import_job_id`; index on (`member_id`, `local_date`); versioned | |
| `sleep_sessions` | `member_id`, `local_date` (the day it ended), `started_at`, `ended_at`, `asleep_minutes` (nullable), `awake_minutes`, `light_minutes`, `deep_minutes`, `rem_minutes` (each nullable), `stages` (JSON, nullable: at most 500 spans of `{ stage, startedAt, minutes }`), `note`, `import_job_id`; index on (`member_id`, `local_date`); versioned | A night belongs to the day the member woke. The summary columns let Trends sum in SQL; the spans are drawn only on a night's own screen |
| `progress_photos` | `member_id`, `local_date`, `pose` (`front`, `side`, `back`), `asset_id`, `display_asset_id` (nullable), `thumb_asset_id` (nullable); unique on (`member_id`, `local_date`, `pose`); versioned | The three assets are rows of `assets`, each its own R2 object under the scope's key rule |

Changes to tables that exist:

- **`import_job_id`** (nullable text, no foreign key) is added to `diary_entries`, `weight_entries`, `water_entries` and `foods`: which import wrote a row, so an import can be undone. Adding a nullable column rebuilds nothing.
- **`assets.kind`** gains `import` (an uploaded file), `import_work` (its rows as the stages left them) and `export`. `photo` exists.
- **`member_settings.settings`** (JSON) gains what Check-in shows on Today and in what order, the fasting target a new fast starts with, and the length and temperature and glucose units. `calculation_settings.settings` gains `expenditure` (`formula`, `adaptive`) and `useMeasuredResting`.
- **`weight_entries`** is unchanged. Phase 2's weight history is built on it, as the owner decided on 2 Dec 2026.

Rules the tables depend on:

- **Measurement kinds** are one list in the shared package (`measurements.ts`), each with its stored unit, its range, how it is shown and whether it is taken once a day. Built in, once a day: neck, waist, hips, chest, upper arm, thigh (centimetres); body fat, body water (percent); muscle mass, bone mass (kilograms); resting energy (kilocalories, a measured figure); steps. Built in, several a day ([§6.2](#62-vitals)): resting heart rate, blood pressure (a pair), blood glucose, oxygen saturation, body temperature. The list is validated in the shared schema, not with `CHECK`, because it will grow.
- **Height stays on the profile**, dated, as T1.7 built it. It is not a measurement kind.
- **Nothing here is a snapshot of anything else**, so nothing needs the diary's copying rule. A deleted category leaves its readings stored and unread, as a deleted custom nutrient does.
- **Sizes** join `LIMITS`: categories (30), readings of one kind on one day (50), mood entries a day (50), tags on an entry (10), sleep sessions a day (10), stage spans (500), an import file (25 MB), rows in one import (200,000).
- **Migrations merge one at a time**, as before. T2.3, T2.5, T2.6, T2.7 and T2.14 each add one.

**As built (T2.4, 10 Dec 2026): the shared package.** No table, route or migration; the rest of this section is still to build.

- `measurements.ts` holds the kinds as planned, with keys in camelCase as the nutrient keys are (`restingEnergy`, `bloodPressure`, `upperArm`; this section's `resting_energy` is `restingEnergy`). Each kind has its stored unit, a range in that unit from the feature spec's §18.7 (a guard against a typo, never shown as a judgement; both ends included, except body fat and body water, which are more than 0 and under 100; blood pressure's diastolic has its own), whether it is a whole number, whether it is a pair, and whether it is taken once a day. `onceKey()` gives a reading's `once_key`; `checkReading()` and `checkCustomReading()` say what is wrong with a reading's values, for T2.5's routes; `BodyFatMethod` is `hodgdonBeckett` or `deurenberg`, the values of a reading's `method`.
- `units.ts` gains temperature (`c`, `f`, stored in Celsius) and blood glucose (`mgdl`, `mmoll`, stored in mg/dL, 18.0156 mg/dL to the mmol/L, from glucose's molar mass of 180.156 g/mol worked from the IUPAC standard atomic weights; the feature spec's 18.016 is the same figure to three places), each with its own converter, since neither is a factor of a base unit, and `formatReading()`. The member's choice of these units is added to `Settings` by the task that first shows a vital (T2.5 or T2.18), since changing that schema changes what a stored settings row must hold.
- `bodyfat.ts`: `hodgdonBeckett()` (the reports' density equations in centimetres, then Siri's), `deurenberg()` (the adults' formula), `bodyMassIndex()`, and `estimateBodyFat()`, which names what is missing, refuses under 18 and gives no answer outside the body fat kind's range.
- `checkin.ts` holds the small vocabularies the transfer format and T2.6 share: the mood scale, tags, mindfulness kinds, sleep stages and their spans, and the feature spec's limits on a sleep session, a fast and its target.
- `csv.ts`: `CsvReader`, fed text a chunk at a time (`push()`, `end()`), `readCsv()` and `readCsvChunks()`; `csvCell()`, `csvRecord()` and `writeCsv()`. Decoding bytes is the caller's (`TextDecoderStream`). Lenient on CRLF, LF or CR, a missing last line break, a byte order mark, a bare quote inside an unquoted cell and empty lines (skipped); it refuses text after a closing quote, an open quote at the end, and a cell or record past `LIMITS.csvCellLength` and `LIMITS.csvRecordCells`. `guardText()` puts an apostrophe before text a spreadsheet would run as a formula, and `unguardText()` takes it off; it round-trips any text.
- `transfer.ts`: the nine files, each a list of columns (`TRANSFER_COLUMNS`) and a row schema (`TRANSFER_ROWS`), with `matchHeader()` (by name, case and space ignored, in any order), `readRow()` (issues by column), `writeRow()` and `transferLines()`. `transferColumnNames()` lists every one of this app's names, for the importers' automatic matching (§8.2). A nutrient's column is its key and unit, `energy_kcal`, `saturated_fat_g`, `vitamin_b12_ug`; the diary's are what the entry comes to and the foods' are per basis, energy required in both. A diary row names its food in `foods` by `food_id`, a reference within one export, never a stored ID. Text cells are guarded; numbers are written in full; a night's stages, a mood's tags and a food's portions are JSON in their cells. A member's own nutrients are not in the format yet; the export (T2.17) decides how they travel.
- `LIMITS` gains the caps of the list above, the feature spec's tag list and tag length, a custom unit label (12) and custom text (200), and the CSV reader's two. A fast's target (1 to 168 hours), a fast's length (30 days) and a mindfulness session (1 to 1,440 minutes) are in `checkin.ts`, from the same table.
- The fixtures gain `alexTransfer`, a few invented days of every file, and `alexWaterCsvByHand`, a file written as another program might.

**As built (T2.5, 10 Dec 2026): measurements on the server.** One migration (`measurements`).

- **`measurement_categories`** and **`measurements`** as the table above says, both private (`{ owner: "member_id" }`), with their matrix cases. The repository is `apps/worker/src/data/repos/measurements.ts`; the routes are `src/routes/measurements.ts`.
- **A reading is checked** by the shared package's `checkReading()` or `checkCustomReading()` before anything is written. A refusal is 422 `invalid_reading` with an issue for each problem, its `code` the shared package's word (`valueNeeded`, `pairOrder` and so on) and its path the field. `FieldIssue` gains an optional `code` for this.
- **Once a day**: saving a kind taken once a day on a day that has one replaces it in place and keeps its ID (200, as weight does); several a day adds a reading, at most `LIMITS.readingsPerKindPerDay` (`day_full`). Moving a once-a-day reading to a day that has one is 409 `day_taken`.
- **Undo** sends the deleted reading again with its own ID; a delete removes the row, so the create makes it again.
- **Not logged ahead** (feature spec §18.2): a reading, the sheet's Save and a weight on a day more than one day after the server's UTC date are refused, 422 `day_ahead` (`isAhead()` in `measurements.ts`).
- **A body fat estimate** (a reading with a `method`) is refused, 422 `estimate_not_offered`, unless the profile in force on the day has a birth date and the member is 18 by then. A typed figure is anyone's. Only body fat takes a method. The server stores the estimate the phone worked out with `estimateBodyFat()`; it does not work it out again.
- **Categories**: at most 30, archived ones counted; the unit is a label of at most 12 characters (`LIMITS.customUnitLength`) and a text reading at most 200 (`LIMITS.customTextLength`). An archived category keeps its readings, which can be changed, and takes no new ones (`category_archived`). A deleted category's readings stay stored and are read as none; a new one in it is `unknown_category`, as is another member's category and one never made.
- **The sheet's Save** is one batch with an `Idempotency-Key`: each kind set (once a day only, else `not_once_a_day`) replaces the day's reading with `updateOrFail()` or is made with the ID given, and each ID in `remove` is deleted. A reading changed between the read and the write fails the batch, and the answer is 409 `version_conflict` with the day's readings.
- **`GET /check-in/:date`** is one batch of reads: the day's weight, the latest weight before it, the day's readings, the member's categories, and for each kind taken once a day its latest reading before the day. That last is the first use of `scope.query()`: a window (`row_number()` over each kind) on the profile's own rows, held to the profile by `own()`, with its matrix case in `test/measurements/measurements.test.ts`.
- **Body fat reaches `energyTarget()`**: the day view reads the latest body fat on or before the day in its batch, so Katch-McArdle and Cunningham give a target once one exists, and a day before it is unchanged. The day view's shape is unchanged. The Calculation screen still works its breakdown out with no body fat, and says a figure arrives later, until T2.18 connects Check-in.
- **Weight history** needed no new route: `GET /weight-entries?from&to`, and `PATCH` and `DELETE` on an earlier day's weight, were built in T1.7.
- **Not yet built, for the task that first shows them**: the member's choice of the tape, temperature and glucose units and of which rows and kinds Check-in shows, in `member_settings.settings` (feature spec §18.3 and §29.1). No screen reads them before T2.9's mocks, and adding them changes what a stored settings row must hold and the phone's saved copy, so they go with the first screen that does.

API as built:

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/measurement-categories` | The member's categories, archived ones included, in their order |
| `POST /profiles/:profileId/measurement-categories` | Makes one with the client's ID; at most 30 (`too_many`) |
| `PATCH /profiles/:profileId/measurement-categories/:id` | The name, the order, archived; naming the version read |
| `DELETE /profiles/:profileId/measurement-categories/:id` | Deletes it; its readings stay stored, unread |
| `GET /profiles/:profileId/measurement-categories/:id/readings` | `{ count }`, asked before deleting one |
| `GET /profiles/:profileId/measurements?kind&from&to` | One kind's readings between two days, newest first |
| `POST /profiles/:profileId/measurements` | One reading, with the client's ID: 201 made, 200 replaced (once a day) or sent again |
| `POST /profiles/:profileId/measurements/days/:date` | The measurements sheet's Save, with an `Idempotency-Key`: `{ set, remove }`, all or nothing |
| `PATCH /profiles/:profileId/measurements/:id` | The values (sent whole), the day, the time or the note, naming the version read |
| `DELETE /profiles/:profileId/measurements/:id` | Deletes a reading |
| `GET /profiles/:profileId/check-in/:date` | The day's weight and the one before it, the day's readings, the last reading of each once-a-day kind, the categories |

**As built (T2.6, 10 Dec 2026): fasting, mood, mindfulness and sleep on the server.** One migration (`checkin`).

- **`fasts`**, **`mood_entries`**, **`mindful_sessions`** and **`sleep_sessions`** as the table above says, each private (`{ owner: "member_id" }`), with their matrix cases and cross-member probes. The repositories are `src/data/repos/fasts.ts`, `mood.ts`, `mindfulness.ts` and `sleep.ts`, with what they share in `checkin.ts`; the routes are `src/routes/checkin.ts`. `minutes`, `target_hours` and the sleep summaries are real, so nothing an import brings is rounded before it is stored.
- **The rules are in the shared package** (`checkin.ts`): `fastingOffered()`, `checkFast()`, `checkSleep()`, `isEmptyMood()`, `isLater()` and `couldBeDayOf()`, beside the request and answer schemas, so the importer (T2.14) holds the same ones.
- **One open fast**: a partial unique index on `member_id` where `ended_at` is null. A second start answers 409 `fast_open` with the open fast, also when two starts race (the loser's insert does nothing and the open one is read back), and so does opening an ended fast again while another is open. A past fast, ended, can be added at any time.
- **A fast's times**: it ends after it starts and lasts at most 30 days (`invalid_fast`, issues `endsBeforeStart`, `tooLong`); an open fast that started more than 30 days ago is too long already, since it could never be ended. Its day is the day it started.
- **No fast under 18** (the owner's decision of 10 Dec 2026): every create and change of a fast is refused, 422 `fasting_not_offered`, when the profile in force on the fast's day gives a birth date and the member is not 18 by then. With no birth date the member is not treated as under 18, as `energy.ts`'s rules do (the owner's decision of 10 Dec 2026). A delete is allowed at any age.
- **Times**: a moment (a fast's start or end, a bedtime or a wake time) later than the server's clock, beyond five minutes for a phone's clock (`MOMENT_ALLOWANCE_MINUTES`), is 422 `in_future`. The day the phone names must be one the moment falls on in some zone from UTC−12 to UTC+14 (`wrong_day`): the start's for a fast, the wake time's for a night, so a night is listed on the day it ended. A day more than one past the server's UTC date is `day_ahead`, as in T2.5.
- **Mood**: an entry with no mood, no energy, no tag and a blank note is 422 `empty_entry`, on a create and on a change that would empty it. Tags are words (`MoodTags`: at most 10, none twice, case ignored), kept as a JSON list; nothing checks them against the member's list, so renaming a tag changes no entry. At most 50 a day (`day_full`).
- **Mindfulness**: minutes from 1 to 1,440 and a kind, checked by the shared schema. No cap a day, as the spec names none.
- **Sleep**: a session ends after it starts, within 24 hours; no summary is longer than the session, light, deep and REM together not longer than time asleep, asleep and awake together not longer than the session, and every stage span inside it (`invalid_sleep`, with the field each issue is about). The create takes the summaries and the stages, which only an import brings, so the importer and the API hold the same rules. Changing either time removes the summaries and the stages; a new note or day keeps them. At most 10 sessions ending on a day (`day_full`). Overlapping sessions are not refused.
- **Undo**: each create with a deleted row's ID makes it again, as T2.5's do; the same ID sent again answers 200 with the row as it is.
- **`GET /check-in/:date`** gains, in the same batch: `fasts` (those that started on the day), `openFast` (the open one, whichever day it started on), `mood`, `mindfulness` and `sleep` (those that ended on the day), each the earliest first. No new use of `scope.query()`.
- **Not yet built, for the task that first shows them**, as T2.5 left the units: the member's mood tags, the usual fasting target and the timer's tone in `member_settings.settings` (feature spec §24.1, §26.2, §29.3), for the same reason.

**As built (T2.7, 10 Dec 2026): progress photos on the server.** One migration (`progress_photos`).

- **`progress_photos`** as the table above says, private (`{ owner: "member_id" }`), with two more columns: `width` and `height`, the display copy's size in pixels, null with no copy, for the screen to draw a photo before it arrives. Its foreign keys to `assets`: deleting the photo as sent deletes the photo; deleting a copy sets that column to null, and the photo is shown as sent. A second unique index on `asset_id`: an asset is shown by one photo at most, so removing one photo's images never takes another's. Its matrix case, cross-member probes (reading, its image, making copies, deleting, and placing another member's asset) and route rows are in `test/matrix/`. The repository is `src/data/repos/photos.ts`; the routes are `src/routes/photos.ts`; the copies are made by `src/photos.ts`, which holds no database or bucket code.
- **Placing a photo.** The phone uploads it as an asset of kind `photo` in T0.9's two steps, then `POST /progress-photos` names the asset, the day and the pose. Refused: an asset that is not the member's or not stored (422 `photo_not_sent`, the same for another member's asset as for one that does not exist), one whose first bytes are not JPEG, PNG or HEIC or whose kind is not `photo` (415 `photo_type`), one over 20 MB (413 `photo_too_large`; an asset of kind `photo` over 20 MB is already refused when it is declared, 400, before a byte is sent), one another photo shows (409 `photo_in_use`), a day ahead (422 `day_ahead`). **The largest photo is 20 MB** (`LIMITS.photoBytes`), what the Images binding takes in (feature spec §28 left it to T2.7).
- **Replacing.** A pose that has a photo on the day answers 409 `pose_taken` with that photo, unless the request's `replaces` names it. Then the old photo's row and its images' rows are removed in the same batch as the new row is written, and their objects after the answer. Two requests racing for one pose leave one (the loser's insert does nothing and answers `pose_taken`). Nothing is undone: the screen asks first (feature spec §28).
- **The copies** are made in the same request, once the row is written: a display copy at most 2,048 pixels on its long side and a thumbnail of 400, never enlarged, JPEG at quality 85, turned upright by the binding, then stripped by `stripJpegMetadata()` of every segment but JFIF, the colour profile and Adobe's flag, so no EXIF (the place among it), XMP, IPTC, C2PA or comment is left. Each is an asset of kind `photo`. With no Images binding, or a failure (logged with nothing of the photo), the row keeps null copies and the answer is still 201: the photo is shown as sent. `POST /progress-photos/:id/copies` makes them again where they are missing; a photo deleted or replaced while its copies were made keeps none, and what was stored for it is removed. The binding is `IMAGES` in both configurations, optional in code (`photoCopyMaker(undefined)` makes none). The account needed nothing turned on: the binding answered from it on 10 Dec 2026, so the owner's step for image transformations in §11 is not needed.
- **Serving.** `GET /progress-photos/:id/image?size=display|thumb|original` (display by default) serves that copy, or the photo as sent where it was not made, with the asset headers T0.9 set: `private, no-cache`, an ETag and a 304, `nosniff`, a sandboxing CSP. The photo as sent is kept as uploaded, its EXIF included, and served only to its member. The service worker keeps no `/api` answer and the saved query cache will keep no photo key (T2.19 holds this).
- **Deleting** removes the photo and its images' rows in one batch, and their objects after the answer.
- **`GET /check-in/:date`** gains `photos`: the poses the day has photos for, in pose order (Today's "1 of 3"), and nothing else of a photo, since that answer is kept on the phone.
- **The daily sweep** gains `sweepUnplacedPhotos()`, in each member's own scope: a photo asset older than a day that no photo shows (sent and never placed, or a copy a failure left) is removed with its object. The sweep test's kept asset is now a track, since an unplaced photo is swept.

API as built (T2.7).

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/progress-photos?from&to` | Every photo, or those between two days, both optional: the newest day first, a day's in pose order |
| `POST /profiles/:profileId/progress-photos` | Places an uploaded photo in a pose on a day, with the client's ID, and makes its copies: 201, 200 sent again, 409 `pose_taken` with the pose's photo unless `replaces` names it |
| `GET /profiles/:profileId/progress-photos/:id` | One photo |
| `POST /profiles/:profileId/progress-photos/:id/copies` | Makes its copies where they are missing |
| `GET /profiles/:profileId/progress-photos/:id/image?size` | A copy, or the photo as sent where the copy was not made |
| `DELETE /profiles/:profileId/progress-photos/:id` | Deletes it and its images, for good |

API as built (T2.6). Each list takes `?from&to`, two days, both included, and answers the newest first.

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/fasts?from&to` | The fasts that started between two days |
| `POST /profiles/:profileId/fasts` | Starts one (no `endedAt`) or adds a past one, with the client's ID: 201, 200 sent again, 409 `fast_open` with the open fast |
| `PATCH /profiles/:profileId/fasts/:id` | Ends it, or changes its day, times, target or note, naming the version read |
| `DELETE /profiles/:profileId/fasts/:id` | Deletes a fast |
| `GET /profiles/:profileId/mood-entries?from&to` | Mood entries between two days |
| `POST /profiles/:profileId/mood-entries` | One entry, with the client's ID |
| `PATCH /profiles/:profileId/mood-entries/:id` | What changes, naming the version read |
| `DELETE /profiles/:profileId/mood-entries/:id` | Deletes an entry |
| `GET /profiles/:profileId/mindful-sessions?from&to` | Mindfulness sessions between two days |
| `POST /profiles/:profileId/mindful-sessions` | One session, with the client's ID |
| `PATCH /profiles/:profileId/mindful-sessions/:id` | What changes, naming the version read |
| `DELETE /profiles/:profileId/mindful-sessions/:id` | Deletes a session |
| `GET /profiles/:profileId/sleep-sessions?from&to` | Sleep sessions that ended between two days |
| `POST /profiles/:profileId/sleep-sessions` | One session, with the client's ID, its summaries and stages where an import brings them |
| `PATCH /profiles/:profileId/sleep-sessions/:id` | The day, the times (which remove the summaries and stages) or the note, naming the version read |
| `DELETE /profiles/:profileId/sleep-sessions/:id` | Deletes a session |

The API follows [§6.5 of the first plan](implementation-plan.md#65-the-api-as-planned): every route under `/api/v1/profiles/:profileId/`, declared with `profileRoute(table, access)`, with its row in the matrix's route table and a probe in `cross.test.ts` where it takes an ID. Each task adds its rows to an "API as built" table in this document. The one read that joins the new tables to Today is `GET /check-in/:date`: everything Check-in shows for a day, in one batch of reads. The day view's own shape does not change, so the phone's saved copy of a day stays good.

## 6. Check-in

How each screen behaves is the feature spec's to say (T2.2). This section fixes what the server holds and the rules that are not a matter of drawing.

**As written (T2.2, 10 Dec 2026).** The feature spec's [sections 17 to 36](feature-spec.md#17-phase-2-how-this-part-is-read) say how each screen of this section and of sections 7 to 10 behaves, as this plan stands after its amendment for a fresh start. The owner decided one thing for it on 10 Dec 2026: **fasting is not offered under 18**, and everything else in Check-in is offered to every member. What the spec adds to this plan is listed in its [§36](feature-spec.md#36-what-this-changes-in-the-phase-2-plan), and the tasks named there build it:

- T2.6 and T2.14 refuse a fast on a day the member is under 18, from a rule in the shared package; T2.16 does not use a measured resting energy under 18.
- The check-in routes refuse a day more than one day after the server's UTC date: nothing in Check-in is logged ahead.
- A create accepts again a row that was deleted, with its own ID, so that Undo works as it does for a diary entry.
- The ranges and caps of the spec's §18.7 join `LIMITS` and `measurements.ts` (T2.4), among them a member's own mood tags (30) and one unfinished import a member.
- `member_settings.settings` also holds the member's mood tags, which measurement and vital kinds are on, and whether the timer's tone plays.
- An import skips, kind by kind, a day that already has something of that kind, not only a day with diary entries ([§8.3](#83-review)); a review left seven days is cancelled by the daily sweep ([§4.3](#43-the-daily-sweep)).
- Trends still answers a row a day ([§7.2](#72-how-it-is-read)); weeks and months on a long range are grouped on the phone.
- Today's energy card gains a "Goals" link, which is decision 6's one tap.


### 6.1 Measurements

- A member logs any of the kinds they have turned on, for a day. A once-a-day kind saved again on the same day replaces that day's value and keeps its ID.
- **Weight** is logged here too, on `weight_entries`, and an earlier day's weight can now be changed or removed, with a history. A day's energy target still takes the latest weight on or before it.
- **Body fat** can be typed, or estimated from the member's other figures by one of two published methods, each implemented from its publication and tested against hand-worked cases:
  - the circumference method of Hodgdon and Beckett (1984, the U.S. Navy's), from height, neck and waist, and hips for a woman;
  - the method of Deurenberg, Weststrate and Seidell (1991), from body mass index, age and sex.
  An estimate is saved as a body fat reading with its `method`, so a chart can tell a typed figure from an estimated one. Both are offered to adults only; under 18 the field is typed or left empty. Both need the profile's sex, and say so when it is missing.
- **Resting energy formulas that need body fat** (Katch-McArdle, Cunningham) take the latest body fat on or before the day, and no longer report it missing once one exists.
- **Custom categories** are numbers or text, with a unit the member types as a label. The app converts nothing in a custom category.

### 6.2 Vitals

This project's own short list, since the reference product's pages describe none: resting heart rate (beats a minute), blood pressure (systolic over diastolic, millimetres of mercury), blood glucose (stored in mg/dL, shown in mg/dL or mmol/L), oxygen saturation (percent), body temperature (stored in Celsius, shown in either). Each is a reading with a time, several a day, with a note. The app shows what was typed and its history. It gives no reading a colour, a range or a word like "high": it is a record, not advice. That is a Default the owner can change at the design gate.

**As built (T2.18, 11 Dec 2026): Check-in and measurements on real data.** No table, route or migration. The owner passed the design gate (T2.13) on 11 Dec 2026, so decision 6's first placement stands: Check-in is a card on Today. What was built:

- **Settings.** `Settings.units` gains `tape` (`in`, `cm`), `temperature` (`f`, `c`) and `glucose` (`mgdl`, `mmoll`), and `Settings` gains `checkIn` (`checkInSettings.ts` in the shared package): the eight things' order and which are on, the measurement kinds and vitals the sheets list (a built-in key or `custom:<id>`), the usual fast target (null for No target), the mood tags (the ten of the feature spec's §25 to start) and the timer's tone. Each has a default, the US set and a new member's choices (Weight alone), so a row saved before T2.18 reads as if they had been chosen so, and an older app that sends its settings without them saves the defaults in their place. The fast target, mood tags and tone are stored now so that T2.19 changes no settings schema; nothing shows them yet. `WeightEntry`'s schema moved to `weight.ts`, so that the settings can name measurement kinds without a module importing one that imports it. The saved query cache's version is raised to 3.
- **Today.** The card (`TodayCheckIn`) reads `GET /check-in/:date` and the member's settings, and fails alone. Weight, Measurements and Vitals are connected, with their sheets (`CheckInSheets`): a weight replaces the day's or changes it at the version read; the measurements sheet's Save is one batch with an idempotency key, and a category taken several times a day adds its readings one by one; a vital is a reading with a time; a delete offers Undo in Today's band, which sends the row again with its ID. Check-in for today and the six days before is fetched ahead and kept on the phone, as the day view is. Fasting, mood, mindfulness, sleep and photos are not listed in What to show and draw no row until T2.19 connects them (`CONNECTED_THINGS`).
- **The estimate** is worked on the phone with the shared `estimateBodyFat()` from the profile in force on the day and the latest weight, neck, waist and hips on or before it, and saved with the sheet as a body fat reading with its method.
- **Histories** at `/check-in/weight`, `/check-in/measurements/:kind` (a built-in key or a category's ID) and `/check-in/vitals/:kind`, each with Trends' `LineChart` over the last 90 days in place of the stand-in. A row opens the sheet for its day, or the reading for a vital. "See in Trends" is not drawn until T2.20 connects Trends. A note on a measurement reading has no screen yet: the mock drew none.
- **Under More**, Check-in's What to show (`/more/check-in`, `?view=measurements|vitals`) and Measurement categories (`/more/check-in/categories`). A category made there joins the measurements sheet at once (this task's choice: it is made to be measured). Units shows the three new units.
- **Calculation settings** read the latest body fat on or before the day from the same Check-in answer, so Katch-McArdle and Cunningham give a figure once one exists, and say "Needs a body fat reading" before.
- The local helpers T2.9 left are gone: temperature and glucose convert with the shared package's converters, and the ranges are `MEASUREMENT_KINDS`' own.
- The tab bar, Trends and Goals under More are T2.20's: Trends is not connected yet, so the tab bar is as it was.

**As built (T2.19, 11 Dec 2026): fasting, mood, mindfulness, sleep and photos on real data.** No table, route, migration or settings field: T2.6 and T2.7 built the server, and T2.18 stored the usual fast target, the mood tags and the timer's tone. What was built:

- **All eight things are offered.** `CONNECTED_THINGS` lists all eight, so What to show lists them, Fasting opens to the usual target (`/more/check-in?view=fasting`), and the card draws each row from `GET /check-in/:date`. A day's mood row names the latest entry that has a mood; a day whose entries have none says how many entries it has. A fast under way is drawn afresh each minute.
- **Sheets over Today** (`DaySheets.tsx`): starting a fast (now or earlier, against the usual target; a second start is met by the open fast), a past fast for an earlier day, mood with the member's tags, a typed mindfulness session, and sleep. A fast's day is the phone's day it started, a night's the day woken. A new night's times begin as the last session's in the fortnight before, or 23:00 and 07:00. Changing a night's note alone sends neither time, so its stages stay. A delete offers Undo, which sends the row again with its ID.
- **Screens** under `/check-in/`: every fast, and one at `?fast=<id>` (ending it, changing it, deleting it); the mood and mindfulness histories, a row opening its sheet; every sleep, and a night at `?night=<id>`; the timer at `/check-in/mindfulness/timer`; a day's photos at `/check-in/photos?day=<date>`, every day with photos at `/check-in/photos`, and comparing at `/check-in/photos/compare`. A fast and a night are opened on their list's address so that a delete's Undo band stays. **Mood tags** is under More at `/more/check-in/mood-tags`. The lists are read with a connection and not kept on the phone.
- **The timer** (`timer.ts`, `timerDevice.ts`) keeps a running timer in the phone's storage, under the member's ID, and nowhere else. The time gone is worked out from the clock; at the set length it stops itself, also when the app comes back after it; an ended session waits on the screen, kept the same way, until it is saved or discarded. The tone is made with Web Audio, opened by the Start press as iOS requires, and plays only when the app is on screen as the length is reached; the screen is kept awake with the Wake Lock API. Where the browser has neither, the timer says so before it starts. The tone's switch is saved in the member's settings when there is a connection.
- **Photos** are sent in T0.9's two steps (the SHA-256 worked out on the phone, then the bytes with `PUT`, through `upload()` in `src/api/client.ts`: `fetch` cannot report how much it has sent, so this one request uses `XMLHttpRequest` and reads its answer as `api()` does), then placed with `POST /progress-photos`, naming the photo it replaces. A photo over 20 MB is refused before a byte is sent. The pictures are `<img>` elements on the API's own address (`?size=thumb` in the places and lists, `display` opened and compared), which answers `private, no-cache`; the list's key (`photos`) is not kept, the service worker keeps no API answer, and with no connection every photo screen says "Photos need a connection." The day's poses are the only part of a photo in the saved copy, as T2.7 left them.
- The rows of the five histories carry their "Open …" words as hidden text beside what they show, in place of an `aria-label`, so the name holds the visible words (axe's `label-content-name-mismatch`).
- **The owner's checks on an iPhone**: a fast left overnight and ended in the morning; a photo taken on the household's iPhone (HEIC) stored and compared with another day's; and, installed to the home screen, whether the timer's tone plays and the screen stays awake.

### 6.3 Fasting

A member starts a fast now or at an earlier time, against a target in hours (their usual one, or typed), and ends it now or at a time. One fast is open at a time. The app shows the time gone and the time to the target. History lists fasts with their lengths. The target lengths offered and every word about them are this project's own; there are no zones, warnings or alerts in Phase 2.

### 6.4 Mood

An entry is a time, a mood from 1 to 5, an energy level from 1 to 5, tags from a list of this project's own that the member can add to, and a note. Any of them may be left out, but not all. Several a day; a day's mood in Trends is the mean of that day's entries that have one.

### 6.5 Mindfulness and sleep

- **Mindfulness.** A session is a length in minutes, a kind and a note, typed in afterwards or timed by a plain timer in the app that keeps the screen's count going while the phone is awake. Paced breathing with patterns is decision 7.
- **Sleep.** A session is a bedtime and a wake time, with a note. Several a day, so a nap is its own session. Time asleep is the span between them unless an import brought a figure. Stages are drawn where a session has them ([conflict 4](#3-conflicts-with-the-build-plan-and-the-outline)).

### 6.6 Progress photos

- **Three poses for a day**: front, side, back. Each can be added, replaced or removed.
- **Storing.** The photo is uploaded as an asset in the two steps T0.9 built. Then one request makes two more assets from it with the Images binding: a display copy, at most 2,048 pixels on its long side, and a thumbnail of 400, both JPEG with the phone's orientation applied and every other piece of EXIF left out, the place it was taken included. The original is kept as uploaded. With no Images binding (another household's install, or a failure), the photo is shown as uploaded and the row's two extra columns stay empty.
- **Private, always.** A photo is read only through its member's scope, served `private, no-cache`, never kept by the service worker and never in the phone's saved copy of the query cache. It is in no export unless the member ticks it ([§7.5](#75-the-whole-profile-export)).
- **Comparing**: two days side by side for a pose. That is a screen, not a server feature.

## 7. Trends, tables and export

### 7.1 What can be read

One screen with one range: the last 7, 30 or 90 days, the last year, everything, or two dates. Sections, each shown only when the range has something in it:

| Section | Shows |
| --- | --- |
| Energy and macros | Each day's energy against that day's goal; the average; protein, carbs and fat as daily bars against their goals |
| Nutrients | One nutrient the member picks, from those they show, against its goal and direction |
| Water | Each day's total against its goal |
| Weight | Each weight, and a smoothed line through them |
| Measurements and vitals | One kind the member picks, custom categories included; blood pressure as its pair |
| Sleep | Each night's length; stages stacked where a night has them |
| Mood and energy | Each day's mean |
| Fasting | Each fast's length against its target |
| Mindfulness | Minutes a day |

**Comparing** puts the range's averages beside those of the range of the same length just before it. That is the whole of "comparisons" in Phase 2.

### 7.2 How it is read

- A section is one route, a range in and one row a day out: `GET /trends/:section?from=&to=`. Sums and means are worked out in SQL through `scope.query()`, each use with its comment and its own matrix case, as the rule requires.
- **A day's goal over a range** is worked out in the Worker from the dated rows in force across the range, read once, with the same `goalFor()` the day view uses, so a chart's goal line is the goal each day really had.
- A range is at most ten years of days. Nothing is kept in a totals table.
- Trends answers are not saved on the phone in Phase 2: a chart with no connection says it needs one. Check-in for today and the six days before is saved, as Today is, which raises `CACHE_VERSION`.

### 7.3 Charts

**Recommended (decision 4):** this app's own chart components, in `apps/web/src/ui/charts/`, drawn as SVG by React, with `d3-scale` and `d3-shape` for the arithmetic of axes and lines. Five shapes cover the table above: bars against a goal line, a line with points, stacked bars, a pair (blood pressure), and a strip of days.

Why not a chart library: the bar for finish is Apple Health, every colour must come from a token in both themes and pass the contrast test, the macros keep their fixed colours, and each chart needs a touch target, a table and a spoken summary. A general library gets a first chart on screen sooner and then has to be fought on each of those. `recharts` is the fallback if the owner prefers speed.

**The house style**, written into `apps/web/DESIGN.md` by T2.11 and approved at the design gate: one series per chart unless the three macros; the accent for the member's own values and a quiet line for the goal; no gridlines beyond three; the value under a finger shown in a line above the chart, not in a floating box; no animation that delays reading; every chart has "Show as table", which is also what a screen reader is given.

**As built (T2.11, 10 Dec 2026).** The charts are in `apps/web/src/ui/charts/` with `d3-scale` and `d3-shape` (ISC), and the house style is in `apps/web/DESIGN.md` under Charts, for the design gate. Four shapes were needed, not five: bars against a goal (which also draws a fast against its own target), a line with points (with a day's lowest to highest behind a point, and weight's smoothed line), a pair, and stacked bars. No section of the feature spec's §30.2 asked for a strip of days, so none was built. Sleep's stages have three colour tokens of their own (`sleep-deep`, `sleep-rem`, `sleep-awake`; light sleep is the accent), each checked at 3 to 1 on the card in both themes and told apart by pattern and order as well. The screens (`apps/web/src/pages/trends/`) group the server's row a day on the phone, as §30.2 says; their shapes are in its `types.ts`, a row a day for each section, for T2.7 and the task that connects them to agree on. The ten-year cap is a constant there (`MAX_RANGE_DAYS`) until T2.7 puts it in `LIMITS`. The mock is at `/mock/trends` and `/mock/trends/table`.

### 7.4 Tables and CSV

Every section has its table, and every table has "Download CSV". A download is a streamed answer from a route, in this app's own CSV format: one file per kind of thing, a header row of this app's own names, ISO dates, stored units named in the header, full precision. The same format is what the importers read ([§8.1](#81-this-apps-own-format)), and a test exports a profile and imports it into an empty one and compares.

**As built (T2.8, 11 Dec 2026): Trends on the server.** No table and no migration. The shared package's `trends.ts` holds the sections, the queries and the answers; the repository is `src/data/repos/trends.ts`, the routes `src/routes/trends.ts`.

- **A route a section**, `GET /trends/:section?from&to`, each declared with `profileRoute()` on the table it reads, and its CSV download at `GET /trends/:section/csv`. A range is in order and at most ten years of days, `LIMITS.trendRangeDays` (3,653, leap days included; the web app's `MAX_RANGE_DAYS` now reads it); anything else is 400. A day with nothing logged has no row. Values are in their stored units, unrounded. The phone groups days into weeks and months; the server never does.
- **Sums and means in SQL** through `scope.query()`, a `GROUP BY local_date` on the profile's own rows held by `own()`, each with its comment: energy and the three macros from the diary's columns; one nutrient, from its column for the four kept in columns and from the entry's snapshot times its factor for any other (`json_extract`, the key quoted, since a member's own nutrient's key holds a colon), on days where an entry states it; water; the kinds with anything in the range; a kind's mean, lowest, highest and count a day, and whether that day's body fat was estimated; blood pressure's two means; sleep; mood and energy; mindfulness. Their matrix case is one test in `test/trends/trends.test.ts`: another member reads every section and download over the days the others logged and gets nothing.
- **A day's goal over a range** is the day view's own `dayGoal()` (now exported from `repos/diary.ts`, with `GoalInputs`), which calls `goalFor()` and `energyTarget()`, given for each day the rows in force on it: profiles, calculation settings, usual goals, weekly plans and preset versions from on or before the range's last day, the day goals, weights and body fats in the range and the latest of each before it, all read once, in the same batch as the section. A goal for a nutrient is read as Today reads it: energy is the target, the macros their grams, any other its amount; water is the goal's `waterMl`.
- **Weight** gives the weights in the range, `leadIn` (the six days before it, so the smoothed line's first days are a mean of seven days too) and the goal weight of the profile in force on the last day. **Measurements** gives `kinds` (built-in ones in their list's order, then categories in theirs; a deleted category's readings are none), the kind read (`?kind`, or the first) and its rows: `line`, `pair` (blood pressure) or `text` (a text category, its words a day). A kind that is not the member's is 422 `unknown_kind`, a nutrient that is not theirs 422 `unknown_nutrient`. **Sleep** is the total a day woken, time asleep where a session gives it and its length where not, with the stages' minutes where a night has them. **Mood** is the day's means, on days with a mood or an energy. **Fasting** is each ended fast on the day it ended in the member's time zone (the members table's), its length and target in minutes; an open fast is not in it. `GET /trends` gives `first`, the member's first day with a row of any kind, where "All" starts.
- **The downloads** are streamed: the header, then a line a row, read `LIMITS.csvPageRows` (1,000) at a time in (day, ID) order, the diary's in (day, order, ID), each page starting after the last row of the one before, so ten years are never held at once and stay well inside D1's queries a request. Energy and nutrients both save the diary file; each other section saves its own; measurements takes `?kind` to hold one kind. The name is `fitnessflare-<section>-<from>-to-<to>.csv`, sent as an attachment with `no-store` and `nosniff`. A diary row's `food_id` is empty, since a file alone has no foods file to name, and its nutrients are the built-in ones (the format has no column for a member's own, as T2.4 left it). An empty note or a mood entry with no tags is written empty. The test reads each file back through `readCsv()`, `matchHeader()` and `readRow()`, as the importer (T2.14) will, and compares it with what was logged.
- **Checked on generated data**: ten years of a row a day in every section (two readings a day of a vital) answer every section with 3,653 rows, and the diary downloads in four pages.

API as built (T2.8). Every range is `?from&to`, both included.

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/trends` | `{ first }`: the first day with a row of any kind, or null |
| `GET /profiles/:profileId/trends/energy` | Energy, protein, carbs and fat a day, with the day's energy target and macro goals in grams |
| `GET /profiles/:profileId/trends/nutrients?nutrient` | One nutrient a day, built in or the member's own, with the day's goal for it |
| `GET /profiles/:profileId/trends/water` | Water a day with the day's water goal |
| `GET /profiles/:profileId/trends/weight` | The weights, the six days before, the goal weight |
| `GET /profiles/:profileId/trends/measurements?kind` | The kinds with anything in the range, and one kind's days |
| `GET /profiles/:profileId/trends/sleep` | Sleep a day woken, and its stages where a night has them |
| `GET /profiles/:profileId/trends/mood` | The day's means of mood and energy |
| `GET /profiles/:profileId/trends/fasting` | Each ended fast on the day it ended, with its target |
| `GET /profiles/:profileId/trends/mindfulness` | Mindfulness minutes a day |
| `GET /profiles/:profileId/trends/:section/csv` | The section's file in this app's own CSV format, for each of the nine sections (`?kind` for measurements) |

**As built (T2.20, 11 Dec 2026): Trends on real data.** No table, route, migration or settings field. What was built:

- **The tab bar** is decision 6's, as the owner kept it at the design gate: Today, Foods, Log, Trends, More. `SignedInFrame` draws it on every page; a Phase 1 mock screen keeps the bar it was approved with. **Goals** is a row under More, and a Goals screen marks More in the tab bar. Today's energy card has "Goals" on its right (`/goals?from=today`), whose back leads to Today; from More, back leads to More.
- **Trends** at `/trends` (`TrendsPage`) asks each section's route for the range on screen (`src/api/trends.ts`), and with Compare on, for the range of the same length before it. Each section loads and fails alone; a range change keeps the last answers on screen, dimmed, until the new ones come (TanStack Query's `keepPreviousData`); the range before, while it is on its way, adds no comparison line rather than "Nothing logged". "All" starts at `GET /trends`'s `first`. Weight's `leadIn` is read into the smoothed line (`smoothed()` over the six days before and the range), on the chart and in the table.
- **Where Trends is** (`state.ts`): the range, a custom range's days, Compare and each picker's choice are in the address (`?range&from&to&compare&nutrient&measure`), so "Try 90 days" and a history's "See in Trends" are links, and are remembered for the member while the app stays open, so Trends opens on the range last used.
- **The pickers.** Nutrients offers the nutrients the member shows on Today beyond energy and the macros, their own included, or every one of those when they show none. Measurements and vitals offers the kinds the server lists for the range; a kind picked before that is still in the range is asked for by name (`?kind`), and one that is not falls back to the first.
- **A table** at `/trends/:section` with the range's days in its address. "Download CSV" fetches the section's file through `download()` in `src/api/client.ts` (so a refusal is an error on screen, never saved as the file) and saves it as the browser's own download (`saveFile.ts`). A failed download says so under the button.
- **"See in Trends"** on the weight, measurement and vital histories opens Trends on that kind.
- Trends' answers are not kept on the phone: their key (`trend`) is not among `KEPT_KINDS`, and with no connection Trends says it needs one.
- **Checked**: the page tests in `apps/web/src/pages/trends/connected.test.tsx`; the end-to-end run's `e2e/trends.spec.ts` (a member's weights read back, a range change, the table, the CSV downloaded and read) and Trends with two tables in every-screen's axe run, in both themes, in Chromium. **The owner's check on an iPhone**: a CSV downloaded from Safari and from the installed app, and opened from Files.

**Fixed after the gate's week (21 Dec 2026).** A night that gave minutes awake but no light, deep or REM minutes came back from `GET /trends/sleep` with stages, all but awake at zero, so Trends stacked its awake minutes alone: an empty bar, and ticks that all read "0 h". A night now has stages only when it gives light, deep or REM minutes; otherwise Trends draws its total. Sleep's and Fasting's ticks say a part of an hour as its duration, and the foot of a chart says a date once: one mark's under it, and a middle date the same as either end is left out (a range with one fast said "18 Dec" three times). Tests: `test/trends/trends.test.ts` and `apps/web/src/pages/trends/sections.test.ts`.

### 7.5 The whole-profile export

A job ([§4.4](#44-kinds-in-phase-2)): every CSV of §7.4, the member's foods and meals, their goals and settings as JSON, and, if ticked, their photos, written to one zip in R2 through a streamed zip writer and R2's multipart upload. The member downloads it for seven days, then the sweep removes it. It holds only the member's own data: the household's foods are included only where the member made them.

**As built (T2.17, 12 Dec 2026).**

- **The zip** holds, in this order, `diary.csv`, `water.csv`, `weight.csv`, `measurements.csv`, `sleep.csv`, `mood.csv`, `fasts.csv`, `mindfulness.csv` and `foods.csv` (this app's own format, `transfer.ts`, every day there is), `meals.json`, `settings.json`, and, when ticked, `photos/<day>-<pose>.<jpg|png|heic>`, each photo as it was sent (`EXPORT_FILES`, `exportPhotoName()` in the shared package's `exports.ts`). Its name when downloaded is `fitnessflare-export-<day>.zip`, the day in the member's time zone.
- **Only the member's own.** Every read is the scope's `rows()`, which reaches the profile's own rows alone: `foods.csv` and `meals.json` hold what the member made, never a household food or meal of another member's. A diary row names its food in `foods.csv` (`food_id`, the food's stored ID, a reference within the export) only when the member made it; one of another member's is there by the name and amounts the entry kept, as the diary always holds them. A meal's item names its food or meal only when it is the member's own, and keeps its name only while the member can read it (as the meal screen shows it, T1.23). `settings.json` holds the dated profile, settings, goals, presets, weekly plans, calculation settings, the member's own nutrients (so they travel here, not in a CSV column), meal types, measurement categories and water containers, without member IDs or versions.
- **The job**, `export` (`src/jobs/export.ts`): `write`, one stage a file, reads it a page at a time (`LIMITS.csvPageRows` for the CSVs, 500 for foods and meals), deflates it as it goes and keeps it as an asset of kind `export_work`; `pack` streams those, then the photos, into one zip, kept as an asset of kind `export`; `finish` lets the `export_work` files go. A stage delivered twice writes once: its object is written before its row, and a second run's object, with no row, is swept as a stray. A zip past 4 GiB or 65,535 entries fails as `too_large` (there is no ZIP64), and a file gone before packing as `part_gone`.
- **The zip writer** is this project's own, `src/zip.ts` (no R2 code): stored and deflated entries, UTF-8 names, a data descriptor where the CRC is not known before (a photo), written from PKWARE's APPNOTE; `CompressionStream("deflate-raw")` deflates. `fflate` was not needed: each file is deflated in its own stage, so `pack` copies deflated bytes whose sums are already counted, which fflate's streaming zip would count again. Checked with Info-ZIP's `unzip -t` and Python's `zipfile`.
- **The multipart helper** is `Scope.writeObject(table, id)`, answering an `ObjectWriter` (`write()`, `close()` with the length and SHA-256, `abort()`): the key is derived as `putObject()`'s is, the right checked first, and at most one part (8 MiB, `OBJECT_PART_BYTES`) is held. Memory stays flat: rows a page at a time, text deflated in 64 KiB pieces, one part held per object; a profile of 100,000 diary entries is exported in the tests.
- **Kept seven days**: `export` and `export_work` are among the sweep's `TEMPORARY_ASSET_KINDS`; an export whose zip the sweep took shows as `removed`.

API as built:

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/exports` | The member's export, newest (`ExportView`: `making`, `ready` with its size, when it was made and when it is removed, `failed` with the job's code, or `removed`), and how many progress photos they have |
| `POST /profiles/:profileId/exports` | `{ id, photos }`: makes one. One at a time: while one is being made, 409 `export_running`; one ready, failed or removed is deleted first, file and all. Sent again with the same ID, answers it. Read-only: 403 |
| `GET /profiles/:profileId/exports/:exportId` | One export |
| `GET /profiles/:profileId/exports/:exportId/file` | The zip, `application/zip`, as an attachment; 404 once it is gone |
| `DELETE /profiles/:profileId/exports/:exportId` | "Delete now": cancels one being made, removes its files and the export |

**As built (the export connected, the rest of T2.21, 12 Dec 2026).** The export is under More at `/more/export` (`ExportPage`, `exportFromServer.ts`, `src/api/exports.ts`), on the screen the owner approved at T2.13: it asks again every two seconds while one is being made; "Make export" sends an ID made once per press, so a press sent again makes one export; "Download" is a plain link to the file's route, so a large zip is never held in the phone's memory; a read-only sign-in learns it cannot make one from the server's 403; a press that did not go through says so (a line the mock gained, its `press-failed` scene). A removed export's `removesAt` is now worked out from when its job ended, so the screen can say on which day it went. The end-to-end run makes an export through the real job and queue, downloads the zip and deletes it, with axe on each state (`e2e/export.spec.ts`). Downloading it on an iPhone, from Safari and installed, is the owner's check.

## 8. Importing

### 8.1 This app's own format

The importers read one format: the one §7.4 writes. Its column names are this project's own, in plain English (`date`, `meal`, `food`, `brand`, `amount`, `unit`, `energy_kcal`, `protein_g`, and so on), with a nutrient column for each key in the shared nutrient list. A CSV reader and writer are written for it in the shared package (RFC 4180, read as a stream so a 25 MB file never sits whole in memory), with no dependency.

Files in the format: `diary`, `water`, `weight`, `measurements`, `sleep`, `mood`, `fasts`, `mindfulness`, `foods`.

### 8.2 A file that is not in the format

Most are not. After the file is read, the member is shown its columns and maps each to one of this app's, or to nothing:

- A column is matched without asking when its header is one of this app's names, or one of a short list of generic words written for this project (`Date`, `Calories`, `Carbohydrates`). Matching is by name only, never by position or by what the cells hold.
- The member says what the file cannot: the unit a weight column is in, the date format when it is ambiguous, which decimal mark.
- A diary file that has totals for a meal and no foods is imported as one entry per row, named after its meal.
- **A mapping can be saved, with a name, and used again.** The owner or an admin saves one, through the admin scope, and any member can pick it. It is a list of header pairs and those few answers, in `install_settings`, a system table. It holds no data. A member's own mapping for one import lives in that import's job and goes with it.

### 8.3 Review

Nothing is written before the member has seen what will be. Review shows: how many rows of each kind and over which days; a sample; every row that cannot be imported, with why, and a file of them to download; which days already have entries here.

- **A day that already has diary entries here is skipped** by default ([conflict 9](#3-conflicts-with-the-build-plan-and-the-outline)). The member can choose to add to those days anyway.
- **A range** can be set: only days from one date to another, so a file that runs past what the member wants is brought in part.
- **Foods.** An imported diary entry is a snapshot, like any entry, and needs no food. Where the import also has the member's foods, or the member asks, a food is made for each distinct food so that Recent and search find it; an entry is linked to the food it names. Imported foods are **private** by default (decision 5), since members importing the same foods from their own files would otherwise fill the household library with several of everything.
- **Meal types.** A meal name the member does not have is mapped by them to one they do, or made as a new meal type, up to the cap.
- **Writing** is the `write` stage, many times: each message writes a few hundred rows in one batch, with IDs that were made when the file was read, so a stage delivered twice writes once. Every row names its job.
- **Undo.** An import that has finished can be removed whole: every row that names it and has not been changed since. Rows the member has edited are kept and counted.

**As built (T2.12, 11 Dec 2026), mock only.** Importing's screens are drawn from `apps/web/src/pages/data/` at `/mock/import` and the four addresses under it, and the export at `/mock/export`; what each is given is in that folder's `types.ts`, for T2.14 and T2.17 to map a job's `result` to. Two things beyond the feature spec's §31.1 list were drawn: an import being undone is listed as "Undoing" with how far, and a review left seven days shows as Cancelled with that reason. No column of another product is named; the mock files' headers are invented.

**As built (T2.14, 11 Dec 2026): the importers, on the server.** One migration (`imports`): `import_job_id` on `water_entries`, `weight_entries`, `foods` and `diary_entries` (the five Check-in tables had it from T2.5 to T2.6), and an index on (member, `import_job_id`) on all nine. No screen is connected; T2.21 maps these routes to the T2.12 screens.

- **The shared package** (`imports.ts`): matching a header by name (this app's names and a short list of generic words written for this project, per file), the questions a file cannot answer (`dateOrder`, `decimal`, a unit for `energy_kcal`, `weight_kg` or `amount_ml`), `ImportScanner` (a column's first three values and up to 30 different ones, what its dates and numbers say), `mappingView()` and `ownFormatAnswers()`, cells in other people's ways (`readDateCell()`, `readTimeCell()`, `readMomentCell()`, which reads a moment with no zone on the member's clock, `readNumberCell()`), and `planImport()` and `readImported()`, which turn a record into this app's row through the member's mapping and `readRow()`. A diary of meal totals is one serving a row with the meal as its food; a foods file with no IDs numbers its rows. Why a row is refused is a `BadReason` (`date`, `range`, `missing`, `tooLong`, `notNumber`, `under18` for a fast, `estimate` for a body fat estimate with no adult's birth date); `transfer.ts`'s issues gained a `code` for it, and `CsvReader` gained `recordEnd` so a piece of a file ends on its last whole record. `assets.ts` adds the kind `import`, at most 25 MB.
- **The stages** are not quite §4.4's table. `import_csv`: `scan` reads the whole file once as a stream (`TextDecoderStream`, fatal on anything not UTF-8, so nothing is guessed) and keeps what the mapping screen shows in a working file, then waits for the mapping, or goes straight on for a file in this app's own format whose meal names all match; `read` takes the file 512 KiB at a time by byte range (a new `getObject(table, id, range)`), checks each row with the same rules as the routes (the shared package's, and `isAhead()`), gives each its ID and keeps them in a working file; `match` counts, finds the days that already have something and waits for review; `write` writes 250 rows a stage; `finish` counts what was written. `import_undo`: `count`, `remove` (500 rows a stage) and `finish`. A stage's writes, a working file's `assets` row included, go in the batch with its job's row; review answers may now carry writes (`stage.review(result, data, writes)`).
- **Working files** are assets of kind `import_work` in R2 (§4.3's sweep lets them go after seven days); the job keeps counts, the files' IDs and the member's mapping, never rows. A row that cannot be imported is kept with its cells, for the download of bad rows.
- **Writing.** Rows are written with `ON CONFLICT DO NOTHING` on their IDs, so a stage run twice writes once, and a once-a-day value already there (weight, a once-a-day measurement) is left as it is and counted as skipped. A day that has something of the kind, not from this import, is skipped unless the member asked to add to it; the range is applied as it writes. Meal types and measurement categories a file needs are made in the first write stage. An imported diary entry is a snapshot with factor 1; with "make foods" a private food is made for each distinct food and the entry linked to it (`source` `custom`, its ID derived from the job, so the same food is one food however many rows name it). Imported entries sort after a day's own (`sort` = `LIMITS.entriesPerDay` + the line). Two new scope helpers keep to the 100-parameter cap: `insertMany()` chunks a multi-row insert by its column count, and `removeMany()` passes IDs as one JSON parameter.
- **Default, for the owner to see:** an import is not held to the per-day caps a screen keeps (entries, water entries, sleep sessions in a day). A file is history the member already lived; refusing its rows on a full day would lose them.
- **Undo** removes the rows that name the import and are still at version 1, and the foods it made unless the member has since logged one in an entry of their own or starred it; an edited row and a food so used are kept and counted. A food the member put in a meal since is removed as a deleted food is, and the meal shows the item as no longer available. **Try again** carries a failed import on from the stage and cursor it failed at, with the rows and IDs it read, so nothing is written twice; it needs the file still kept. **Cancel** before writing lets the files go; during writing it stops, keeps what was written (which can be undone) and reads as done. One import is open at a time.
- **`cancelStaleReviews()`** now ends a review left seven days with the code `review_expired`, which the list shows as expired. `resumeJob()` sets a job going again at a stage (the mapping, the start, Try again), and `listJobRuns()` lists a member's jobs of some kinds with their input.
- **Saved mappings** are in `install_settings`, a row a mapping (`import_mapping:<id>`, at most 50): header pairs and the answers, no value from any file. An admin or the owner makes them through the admin scope; any member reads them through a system scope, since they hold no member's data (`routes/imports.ts` joins `systemScope(`'s list in `pnpm check:data`).
- **Two `scope.query()`s**, each with its matrix case in `test/imports/imports.test.ts`: `existingKeys()` (the days, and for measurements the kinds, that already have something, less this import's) and `importedCounts()` (the rows an import wrote, and those edited since). The import routes have their probes in `test/matrix/cross.test.ts`.

API as built:

| Route | Does |
| --- | --- |
| `GET /profiles/:profileId/imports` | The member's imports, newest first, each with its status (`reading`, `mapping`, `review`, `importing`, `done`, `failed`, `cancelled`, `undoing`, `undone`), how far a job at work has got, and whether a review expired |
| `POST /profiles/:profileId/imports` | Starts an import of an asset of kind `import` (`id`, `assetId`, `kind`, `fileName`); the same ID again answers the same import; 409 `import_open` with the open one's ID when another is not finished |
| `GET /profiles/:profileId/imports/:id` | The import at its step: the mapping (columns, samples, what is needed, the questions, meal names to match, room for meal types), review (counts, range, sample in stored units, bad rows, days that have something, distinct foods, rows a day), or the job (writing, done, failed, undoing, undone) |
| `POST /profiles/:profileId/imports/:id/mapping` | The member's mapping (`ImportAnswers`); new meal types get their IDs here |
| `POST /profiles/:profileId/imports/:id/start` | Review accepted: `addToExisting`, `from`, `to`, `makeFoods` |
| `POST /profiles/:profileId/imports/:id/cancel` | Cancel before writing, Stop while writing |
| `POST /profiles/:profileId/imports/:id/retry` | Try again after a failure |
| `POST /profiles/:profileId/imports/:id/undo` | Undo, as a job with the client's ID |
| `GET /profiles/:profileId/imports/:id/bad-rows` | The rows not imported, as the file had them, with the line and why; every cell guarded against formulas |
| `GET /import-mappings` | The install's saved mappings, for any member |
| `GET`, `PUT`, `PATCH`, `DELETE /admin/import-mappings/:id` | Saved mappings, for the owner and admins (`GET /admin/import-mappings` lists them) |

**As built (T2.21, 11 Dec 2026): importing on real data.** Import is under More, Your data (`/more/import`), with choosing a file at `/more/import/new` and one import at `/more/import/:id`, which shows the step it is on and is asked about again every two seconds while its job is reading, writing or undoing. Nothing of it is kept on the phone. The pages are `apps/web/src/pages/data/ImportPages.tsx`, the requests `src/api/imports.ts`, the mapping between the two `pages/data/fromServer.ts`.

- **A file** is refused on the phone when it is not CSV, is empty or is over 25 MB, before anything is sent. Its first row is read on the phone, and a header wholly this app's own fills in what it holds. It is sent in the two steps of T0.9 with its progress, then `POST /imports` starts the job, with IDs made once per file. A 409 `import_open` opens the import still open.
- **Mapping.** Every unit question of a kind is given to the screen, and one is asked only while a column is matched to its field and that column's header does not name the field itself, so a column matched by hand is asked about too; only the questions asked are sent. A date question offers the two orders the example can be read in, worded on the phone. A saved mapping fills the columns by header, matched as the server matches them, with its answers, and lists the headers the file lacks; the owner and admins save the columns and answers as they stand (header pairs and answers only), and rename or delete one in its row, asked first.
- **Review** words the sample on the phone from the stored rows, in the member's units (a built-in measurement and a vital as Check-in shows them; a custom category in its own label). "Download these rows" fetches `bad-rows` from the API's own address. A refused body fat estimate is worded (`estimate`), and a job that ends `empty` has words of its own; `stuck`, `looping` and `retries_exhausted` read as "stopped answering".
- **The job**: Stop, Try again, Undo (its ID made once) and the first and last day written as links to Today. **"Import it again"** after an undo starts a new import of the same file, so `GET /imports/:id` now gives the file's ID (`fileId`). The import views are Zod schemas in the shared package (`ImportDetail`), which the worker's tests read every answer through.
- **Not connected here:** the export (§7.5) needed its job, T2.17, and is connected since (see §7.5); the adaptive setting (§9) waited for T2.16's trial and is connected since (see §9). The end-to-end run imports a weight file through the real job and queue, reviews, imports and undoes it, with axe on each step (`e2e/import.spec.ts`).

### 8.4 No history import

Dropped on 10 Dec 2026 ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). This section planned a one-time import of each member's history from the old instance's exports, after a survey of one export (T2.1) and a rehearsal on staging (T2.15). The household has no history there worth bringing, and the owner chose to start fresh, so none of it is built.

What stays true:

- §8.1 to §8.3 are built as written. A member who has a CSV from anywhere maps its columns on screen and reviews it before anything is written.
- **No column of another product's export is named in this repository.** The generic words of §8.2 are this project's own list. A saved mapping lives in the install and is never committed.
- Test files for the importers are invented.

## 9. The adaptive target

This project's own design. The reference product has one; only the idea, that expenditure can be worked out from food and weight, is shared, and it is not that product's idea.

- **The estimate** (`adaptive.ts` in the shared package, one pure function): over the 28 days before the day in question, expenditure is the mean energy logged on the days that count, less the weight trend's daily change times `KCAL_PER_KG`. The weight trend is the slope of a straight line fitted to the weights in the window. A day counts when its logged energy is at least half that day's resting energy, which leaves out days that were plainly not logged in full.
- **Enough to go on** means at least 20 days that count and at least 6 weights spanning at least 14 days. With less, there is no estimate and the formula stands.
- **How much it is trusted.** The figure used is a blend of the formula's expenditure and the estimate, weighted toward the estimate as the window fills, and held within 25% of the formula's figure either way. The breakdown on Today names every step and both numbers.
- **Off unless chosen.** It is a calculation setting, dated like the rest, so turning it on changes today onward. The goal mode, the safety floor and a typed goal apply after it exactly as they do after the formula. **Not offered under 18**, like the goal modes that lose weight.
- **A past day** uses the 28 days before that day, so the figure for a day does not move when later days are logged. It does move if an old weight or entry is changed, since nothing is stored.
- **A measured resting energy** (a reading of the `resting_energy` kind, from a clinic or a scale) is used in place of the formula's when the member has turned that on and has one from the 90 days before the day.
- **Every number above is a Default of this project's own**, named as a constant.
- **It is tried before it steers anyone** (T2.16). There is no imported history to try it on ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)), and a member who starts fresh gets no estimate for about four weeks, since it needs 20 days that count. So it is tried on invented histories, each made from an expenditure that is known, which a real history never tells: a steady weight, a steady loss, a gain, a change of course halfway, a scale that wanders a kilogram either way, days missed and days half logged. For each, week by week, the estimate is set beside the figure the history was made from, and the owner sees that as a chart before the setting is offered in the app. If it does badly, the constants change or the setting stays out, and the plan says which.
- **It is looked at again on real days.** Once this app holds eight weeks of the owner's own logging with weights, which is four for a first estimate and four more to judge it by, the same chart is drawn from those days and the outcome recorded here. That is an issue opened at the gate. It does not hold the gate (decision 14).
- **Cost.** The day view gains one aggregate over 28 days, in its existing batch of reads, through `scope.query()` with its own matrix case.

**As built (T2.12, 11 Dec 2026), mock only.** The setting and the measured switch are drawn in calculation settings at `/mock/calculation/adaptive`, and the breakdown's new lines in `BreakdownLines`, from optional fields of the screens' `Breakdown` (`expenditure`, `measured`) that T2.16 fills. `CalculationScreen` draws neither unless it is given `adaptive`, so nothing reaches the connected page before the trial has been shown to the owner.

**As built (T2.16, 12 Dec 2026), server and shared package.** The estimate is `adaptiveEstimate()` in `packages/schema/src/adaptive.ts`, with its constants named there: `ADAPTIVE_WINDOW_DAYS` (28), `ADAPTIVE_MIN_DAYS` (20), `ADAPTIVE_MIN_WEIGHTS` (6), `ADAPTIVE_MIN_SPAN_DAYS` (14), `ADAPTIVE_LOGGED_SHARE` (0.5), `ADAPTIVE_HOLD` (0.25) and `MEASURED_RESTING_DAYS` (90). The window is the 28 days before the day, the day itself left out (`adaptiveWindowRange()`). The blend weights the estimate by the share of the 28 days that count, so a full window uses the estimate alone. One simplification: a day counts against the resting energy of the day in question, not of each day in the window, since nothing is stored per day and the two differ by a weight's worth of a few kilocalories.

- **Settings.** `CalculationSettings` gains `expenditure` (`"formula"` or `"adaptive"`, default `"formula"`) and `measuredResting` (default `false`), both with defaults, so stored rows read as before and no migration is needed. Under 18 both are refused like the losing goal modes (`settingsNotOffered()` names `expenditure` and `measured`).
- **`energyTarget()`** takes the window (`adaptive`) and the latest reading of the `restingEnergy` kind on or before the day (`measuredResting`). The answer gains `adaptive` (the estimate, or why there is none), `expenditure` (the figure the goal mode applies to) and `resting.measured` (the reading used with the formula's figure beside it, or that it ran out after 90 days). A measured resting energy replaces the formula's for resting, activity and the floor. The formula still needs its inputs, since the blend and the hold are against its figure.
- **The day view** reads the window in its existing batch: `dailyEnergyQuery()` in `repos/diary.ts` sums the member's own entries a day through `scope.query()` (its matrix case is in `test/goals/adaptive.test.ts`), and the weights and the latest resting reading through the usual helpers. Nothing is stored, so a past day's figure moves only when an entry or weight in its window changes.
- **Trends** works out each day's goal the same way, reading the window from 28 days before the range's start, so its energy goal equals the day view's (tested).
- **The phone's saved cache** goes to version 4, since the day view's answer changed shape.
- **The trial.** `packages/schema/src/fixtures/adaptive.ts` makes the seven invented histories of this section from seeded randomness, each from a known expenditure, and `runTrial()` sets the estimate beside it at the end of each week from week 4 to 16; `fixtures/adaptive.test.ts` holds the outcome. On 12 Dec 2026: the four tidy histories (steady, loss, gain, a change of course) came within 41 kcal a day on average and 186 at worst, against the formula's 200 to 250; a scale wandering a kilogram, 94 on average and 293 at worst; with a third of days missed, 7 of 13 weeks had too little to go on and kept the formula, the other 6 came within 51 on average; with one day in five logged at half, the estimate read about 200 low every week, since a half day still passes the half-resting test. The chart was shown to the owner on 12 Dec 2026. **The owner accepted the trial on 12 Dec 2026** ("approved proceed"), so the setting is offered in the app. The look again on the owner's own days after eight weeks stands, and does not hold the gate.

**As built (T2.21, 12 Dec 2026): the adaptive setting on real data.** `GET /calculation-settings?date=` now answers `CalculationDayResponse`: the settings in force and `inputs`, the energy logged and the weights of the 28 days before the day and the latest measured resting energy on or before it, read through the day view's own queries (`adaptiveInputsOn()` in `repos/diary.ts`), the member's own alone; `PUT` answers as before. Calculation settings give `CalculationScreen` its `adaptive` offer (`adaptiveOfferOf()` in `pages/goals/fromServer.ts`: the choice saved, the days and weights counted as the estimate counts them, the latest reading and whether it is within 90 days), work the breakdown out with the shared `energyTarget()` on those inputs as the choice changes, and save the choice in the settings' `expenditure` and `measuredResting` (`withChoice()`). `breakdownFrom()` takes the day and fills the breakdown's `expenditure` and `measured` lines on Today and in the settings; the screen words the trend as a change, negative for a loss, the opposite sign of the estimate's `trendKcal`. The saved cache's version is 5, since the kept calculation answer changed shape.

## 10. The gate

Amended on 10 Dec 2026 ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). This section held the ten sampled dates, the order of the import and the move. What follows replaces it, and the owner approved it on 10 Dec 2026 (decisions 13 and 15).

### 10.1 What the gate is

Phase 1's gate was a day of food logged with no workaround. Phase 2's is the same idea for what Phase 2 adds. One member, the owner unless they name another, does four things on a phone, in the app installed to the home screen:

1. **A week of Check-in.** On seven days in a row: a weight on at least five of them, and at least once in the week a tape measurement, a vital, a mood, a mindfulness session, a night's sleep, a fast started and ended, and a progress photo taken with the phone. Food and water are logged on those days as usual.
2. **Trends reads the week back.** Over those seven days, every section with something in it shows it, and each chart agrees with its table. On three days the member picks, the energy and macros in Trends equal Today's for that day, and the weight, one measurement and the night's sleep equal what was typed.
3. **A file in.** A CSV that is not in this app's format, holding a few days from before the week, made in a spreadsheet or taken from another app, goes through mapping and review and is written. Those days' totals here equal the file's own, as the app shows them. Then the import is undone, and those days are empty again.
4. **The data out.** The member asks for the whole-profile export, downloads it, opens it, and finds the week in its files.

The gate passes when all four are done with no workaround. A workaround is written up as an issue, and is fixed, or accepted by the owner in writing, as at Phase 1's gate.

Not part of the gate: the adaptive target, which has nothing to go on until about four weeks of logging ([§9](#9-the-adaptive-target)); and the other members, who start using Check-in when they like.

**As built (T2.22, the end-to-end run and polish, 15 Dec 2026).** The gate's week has a rehearsal in the end-to-end run, `e2e/week.spec.ts`: a new member turns on Mood and Sleep under More, then on each of the last seven days, from Today on that day, checks in a weight, a mood and a night; imports the week before from a scale's file through mapping and review; and reads the two weeks back in Trends (the latest weight, Weight's table with all fourteen days, Mood's and Sleep's tables on the week), with axe on the way. Every screen's axe run (`e2e/every-screen.spec.ts`), in both themes, now has Check-in on Today with every thing turned on and something in each history, and adds the measurement and vital histories, a fast, a night, every Trends table, Import, choosing a file and the export, and each of Check-in's sheets over Today; the import's steps and the export's states keep their own axe runs. The load-time guard (`e2e/load-time.spec.ts`) now has Check-in on Today with every thing on, and waits for its card as well as the diary: 3.7 seconds on a first visit and 0.6 once installed, against 12 and 6, in this container's Chromium. Fixed on the way, each with a test that fails without it: weight's smoothed line, which carries the days before the range, could start above every point and was drawn over the headline (the line's values now fit the axis too); weight's, a measurement's and blood pressure's axes rounded half-pound lines to the same whole number (an axis number now has the decimals its round number needs); a long title beside the member's initial alone sent the initial to a line of its own, as on Calculation settings (it now wraps within its own room, and only a title beside Today's date stepper sends what is beside it down); and a table's file name broke inside ".csv" (it now breaks either side of "to"). The run in WebKit is CI's: this container has no WebKit.

**As built (T2.25, the gate, 21 Dec 2026): passed, by a run the owner asked Claude to make.** The owner did not log the week on a phone. On 21 Dec 2026 they asked Claude to do the logging for them and to check whether it passed, and they chose a test member on staging over their own account. So the week was logged through the app's own API into that member, as the member, on staging, and the four steps were checked there:

1. **A week of Check-in**, 15 to 21 Dec 2026: food and water on all seven days, a weight on six, a waist measurement on two, blood pressure, resting heart rate and steps on each day, a mood and a night's sleep on each day, mindfulness on three, one fast started and ended, and one progress photo. Counted again in staging's database, read only.
2. **Trends** read the week back: on the days checked, energy and macros equal Today's, and weight, a measurement and the nights equal what was sent. One failure was found: a night sent with an awake total but no stages was taken for a breakdown, so Sleep drew empty bars on a "0 h" axis, though its headline was right; and Fasting's axis said its one fast's date twice. Both are fixed in #109, merged before this record, and checked again on staging: seven full bars, and the date once.
3. **A file in:** a food log in another app's shape (US dates, its own headers), 24 to 26 Nov 2026, went through mapping and review and came to 1,530, 1,310 and 1,970 kcal, the file's own totals. Undo removed all eleven rows, and those days are empty again.
4. **The data out:** the export was made, downloaded and opened whole, with its photo.

No workaround was needed once #109 was in. The owner accepted this run as the gate on 21 Dec 2026, choosing to count it once the Sleep chart was fixed. What a run through the API cannot show was not covered and stays with the owner: the app installed to an iPhone's home screen, a photo taken with its camera (HEIC), a fast left running overnight, the timer's tone and wake lock, and downloading a Trends CSV and the export in Safari and the installed app. The second look at the adaptive target on real days is #110.

### 10.2 Where and when

- **Where** is the owner's choice, as it was for Phase 1's gate, which ran on staging (decision 2, amended). Both run the same code. What is checked in on staging stays in staging's database; the export's CSV files and the importers can carry a diary and check-ins from one to the other afterwards, though not goals, settings or photos.
- **When.** The gate is recorded after the authorization review (T2.23). The week of step 1 may begin as soon as T2.18 to T2.20 are connected, so that the seven days are not spent waiting; a fix that lands during the week does not start it again unless it changes what was already logged.

### 10.3 The address

**Decided by the owner on 10 Dec 2026 (decision 15): the app stays on the address it has.** That address was called temporary because the app was to take over the old instance's address after the gate, bringing the household's history with it. With no history to bring, a move would only cost each member a new sign-in, a new passkey and a new install. T2.24 and T2.26 are dropped, and the old instance is the owner's to switch off when they like, outside this repository.

The address can still change later, to the old one or any other: it is the production hostname secret and a deploy, with nothing in the repository changed. What follows a change of address, whenever it happens:

1. Before it, each member makes sure they can sign in with a password, or is sent a fresh invitation afterwards.
2. Every session ends, because a session's cookie belongs to a host. Each member signs in on the new address by password and adds a passkey again: a passkey belongs to the app's own host, and the relying-party ID is never widened (the owner's decision of 30 Nov 2026).
3. Each member removes the old home screen icon and installs from the new address. The phone's saved copy belongs to the old address and is not carried over.
4. Open invitation and reset links made before the change point at the old address; they are made again.

## 11. Decisions for the owner

Each has a default. Approving the plan with no other word accepts them. **Decided 10 Dec 2026: the owner approved the plan with every default below.** They are recorded in the first plan's [Decisions](implementation-plan.md#decisions). **Amended the same day** ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)): decisions 1, 3 and 11 no longer have anything to decide, decision 2 follows the new gate, and decisions 13 to 15 are new, and **the owner approved all three that day**.

| # | Decision | Default |
| --- | --- | --- |
| 1 | **The importer's route** (the first plan's question 10). (a) Through the old instance's own exports, with the mapping from its columns made on screen and kept in the install, so this repository names none of them. (b) The same, with the mapping written into this repository as code. (c) A script that reads a database dump on your machine | (a). It gives up nothing the gate needs if the export has each entry's nutrients, which T2.1 finds out. (b) is less work for other households one day, and asks whether an export's headers are "its column names"; that is the legal view the build plan already asks you to get. (c) only for what the exports lack, and only on your word. **Dropped 10 Dec 2026:** no history is imported |
| 2 | **Where the gate runs.** Phase 1's ran on staging | Rehearsed on staging; recorded when production holds the history, because the move makes production the household's app. **Amended 10 Dec 2026:** with no history and no move, where the gate runs is your choice, as at Phase 1 ([§10.2](#102-where-and-when)) |
| 3 | **Whose history the gate checks**, since nobody opens another member's profile | Yours. Each other member imports their own. **Dropped 10 Dec 2026:** the gate checks no history. It is done by one member, you unless you name another |
| 4 | **Charts**: this app's own components on `d3-scale` and `d3-shape`, or `recharts` | Its own ([§7.3](#73-charts)) |
| 5 | **Imported foods**: private to the member who imported them, or the household's | Private. A member can share one afterwards |
| 6 | **Where Check-in and Trends live.** The tab bar has five places: Today, Foods, Log food, Goals, More | Check-in is a section of Today, under Water, with a row for each thing the member has turned on (weight on, the rest off, chosen under More). Trends takes Goals' place in the tab bar, and Goals moves under More and stays one tap from Today's energy card. Drawn both ways for you in T2.9 before anything is connected |
| 7 | **Paced breathing** with patterns, as the reference product has | Not in Phase 2: a plain timer and typed sessions. Phase 7 if wanted |
| 8 | **Vitals with no judgement**: no ranges, colours or warnings on a reading | Yes, none. The app is a record |
| 9 | **The adaptive target under 18** | Not offered |
| 10 | **Photos in the export** | Left out unless ticked |
| 11 | **How long the old instance stays** after the move, at another address | Yours to choose. Four weeks, read-only if it can be, is a reasonable margin. **Dropped 10 Dec 2026:** there is no move; the old instance is yours to switch off when you like |
| 12 | **Who builds.** The first plan's split stands unless you say otherwise: this plan, the feature spec and the authorization review by Fable, every other task by Opus | As the first plan |
| 13 | **The new gate**, in place of the ten sampled dates: a week of Check-in, Trends reading it back, a file in and undone, and the data out, by one member on a phone with no workaround | As [§10.1](#101-what-the-gate-is) writes it. A shorter week, or fewer kinds of check-in, is yours to say. **Decided 10 Dec 2026: as written** |
| 14 | **What the adaptive target is tried on**, now that there is no imported history. (a) Invented histories with a known answer before the setting is offered, and your own days once there are eight weeks of them, which does not hold the gate. (b) The setting stays out of the app until it has been tried on your own days | (a) ([§9](#9-the-adaptive-target)). The setting is off unless chosen, and gives nothing until a member has four weeks of days, so nobody is steered by it early either way. **Decided 10 Dec 2026: (a)** |
| 15 | **The address.** (a) The app stays where it is. (b) It still moves to the old instance's address, as a task after the gate | (a) ([§10.3](#103-the-address)). It can change later by a setting and a deploy. **Decided 10 Dec 2026: (a), the app stays on the address it has** |

Things only the owner can do: give the deploy token leave to manage Queues, and turn on image transformations if the account needs it (T2.3, T2.7); approve the mock screens on a phone (T2.13); look at the adaptive target tried on invented histories (T2.16); the gate (T2.25).

## 12. Task list

Each task is one pull request with its ID in the title, built by Opus unless the last column says otherwise. Sizes are as in the first plan: S an hour or two of a session, M most of a session, L a full session that may need a second. "Needs owner" marks a dashboard step, a decision or an approval.

| ID | Task | Acceptance checks | Size | Who |
| --- | --- | --- | --- | --- |
| T2.0 | **This plan.** | The owner approves it, with their answers to [§11](#11-decisions-for-the-owner) recorded in it and in the first plan's Decisions | M | Fable; needs owner |
| T2.1 | **The export survey.** Dropped on 10 Dec 2026: there is no export to survey ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). The ID is not used again | — | — | — |
| T2.2 | **Feature spec, Phase 2.** New sections of `docs/feature-spec.md` for every screen of [§6](#6-check-in) to [§10](#10-the-gate): states, rules, decisions, caps | Every screen has its states and rules; every Default is marked; the reference product's pages read are listed, and nothing of its design is taken | M | Fable; needs owner |
| T2.3 | **Jobs.** The queues and the trigger in both configurations; `scripts/deploy.mjs` makes a queue that is missing; `jobs` with its policy entry and matrix case; `src/jobs/` with the runner and the job actor; the daily sweep of [§4.3](#43-the-daily-sweep); a job route to list, read and cancel; `docs/operations.md` | A stage delivered twice writes once; a message for another member's job is dropped and writes nothing; a failed message ends on the dead-letter queue and fails its job; the sweep removes a stale pending asset and an object with no row for each of two members and touches each only in its own scope; `pnpm check:data` allows `openProfile(` in the runner and refuses it in a handler; both dry runs pass with no credentials | L | Opus; needs owner (the token's Queues permission) |
| T2.4 | **Shared package.** `measurements.ts` (kinds, units, ranges), temperature and glucose units, `bodyfat.ts` (the two methods), `csv.ts` (reader and writer), `transfer.ts` (this app's CSV format, a schema per file), fixtures | Each body fat method matches hand-worked cases from its publication, for both sexes; the CSV reader passes RFC 4180's cases, quoted line breaks included, a chunk at a time; every fixture validates | M | Opus |
| T2.5 | **Measurements on the server.** `measurement_categories`, `measurements`, weight history, `GET /check-in/:date`; body fat reaching `energyTarget()` | A once-a-day kind saved twice on a day leaves one; a several-a-day kind keeps both; a pair needs both numbers; an archived category's readings stay; Katch-McArdle gives a target once a body fat exists and the day before stays as it was; the matrix passes | M | Opus |
| T2.6 | **Fasting, mood, mindfulness and sleep on the server.** Their four tables, repositories and routes | A second open fast is refused, also when two starts race; a fast cannot end before it starts; an empty mood entry is refused; a night is listed on the day it ended; summary minutes cannot exceed the session; the matrix passes for all four | M | Opus |
| T2.7 | **Progress photos on the server.** `progress_photos`, the Images binding in both configurations, the two copies | A real iPhone HEIC is tried on staging and the result recorded in [§2](#2-what-was-checked-and-what-it-changed); the copies carry no EXIF but orientation; replacing a pose removes the old objects; with no binding the photo is still stored and shown; another member gets 404 on every address; the matrix passes | M | Opus; needs owner (image transformations, the phone's photo) |
| T2.8 | **Trends on the server.** The section routes of [§7.2](#72-how-it-is-read), and the CSV downloads | A day's goal in a range equals the day view's goal for that day, across a plan change, a preset edit and a one-day goal; a range of ten years answers within the batch limits on generated data; each `scope.query()` has its matrix case; a CSV download imports back equal (with T2.14) | M | Opus |
| T2.9 | **Mock: Check-in and measurements.** Today's Check-in section, the sheets for weight, measurements and vitals, histories, categories and what-to-show under More. Both placements of decision 6 | Every state at `/mock` on staging | M | Opus |
| T2.10 | **Mock: fasting, mood, mindfulness, sleep, photos.** | As above; a fast in progress, a night with stages and one without, a day with one pose of three | M | Opus |
| T2.11 | **Mock: Trends.** The chart components, the house style in `DESIGN.md`, every section, comparing, a table, an empty range | As above; every chart colour is a token with its contrast pairing tested in both themes; each chart has its table and its spoken summary; axe finds nothing serious | L | Opus |
| T2.12 | **Mock: importing, export, and the adaptive target.** Upload, mapping, review, progress, the result, undo; the export; the calculation setting and its breakdown | As above; a file with bad rows, a day that already has entries, a job that failed | M | Opus |
| T2.13 | **Design gate.** The owner reviews T2.9 to T2.12 on a phone on staging | Approval recorded in the pull request; no screen is connected before it | S | Needs owner |
| T2.14 | **The importers.** `import_csv` and `import_undo`: upload, reading as a stream, mapping and saved mappings, review, the range, skipped days, foods and meal types, writing in stages, undo; the `import_job_id` columns | An export of a full invented profile imports into an empty one and the two read equal; a 25 MB file is read without being held whole; nothing is written before review is accepted; a write stage delivered twice writes once; an import delivered whole twice makes no second row; undo removes what the import wrote and keeps an edited row; a day with entries is skipped unless asked; hostile cells (formulas, long text, odd encodings) are stored as text or refused, never run | L | Opus |
| T2.15 | **The history import, rehearsed.** Dropped on 10 Dec 2026: no history is imported ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)). The ID is not used again | — | — | — |
| T2.16 | **The adaptive target.** `adaptive.ts`; the measured resting energy; the setting; the day view's aggregate; the trial on invented histories | Hand-worked cases: steady weight gives the mean intake, a steady loss adds its energy, too little to go on gives none, the blend and the 25% hold; a past day's figure does not move when a later day is logged; under 18 it is refused; the invented histories of [§9](#9-the-adaptive-target) are fixtures, each made from a known expenditure; the trial's chart is shown to the owner and its outcome recorded here, before the setting is offered | M | Opus; needs owner (the trial) |
| T2.17 | **The whole-profile export.** The `export` job, the multipart helper, the zip | The zip opens and holds every file of [§7.5](#75-the-whole-profile-export); photos only when ticked; nothing of another member's, a household food included; it is gone after seven days; memory stays flat on a profile of 100,000 entries | M | Opus |
| T2.18 | **Check-in and measurements** on real data | A weight, a waist and a blood pressure are logged from Today on a phone; an estimate fills body fat; a custom category is made and logged; last week's weight is corrected | M | Opus |
| T2.19 | **Fasting, mood, mindfulness, sleep and photos** on real data | A fast is started, left overnight and ended; a photo taken on an iPhone is stored and compared with another day's; nothing of a photo is in the phone's saved copy | M | Opus; needs owner (phone check) |
| T2.20 | **Trends** on real data | Every section matches its table; a range change redraws without a blank screen; a CSV downloads on an iPhone and opens | M | Opus |
| T2.21 | **Importing, export and the adaptive setting** on real data | A file is imported from a phone start to finish; a failed job says why and can be tried again; an export is asked for and downloaded | M | Opus |
| T2.22 | **End-to-end run and polish.** | The run, in Chromium and WebKit, checks in a week, imports a file and reads Trends; axe finds nothing serious or critical on any new screen in either theme; the load-time guard still passes with Check-in on Today | M | Opus |
| T2.23 | **Authorization review** of everything since T1.23: `data/`, `auth/`, `src/jobs/`, every new route, the sweep, the photos' addresses, the phone's saved copy | As T1.23. In particular: a queue message cannot be made to run in another member's scope; the sweep cannot be made to read one member's rows into another's; no export holds another member's row | M | Fable |
| T2.24 | **The move, written out.** Dropped on 10 Dec 2026: the app keeps its address (decision 15). `docs/operations.md` points at [§10.3](#103-the-address) for what follows a change of address. The ID is not used again | — | — | — |
| T2.25 | **Gate.** One member, the owner unless they name another, does the four steps of [§10.1](#101-what-the-gate-is) on a phone | Recorded in the pull request that closes the phase, with every workaround and what became of it; an issue is opened for the second look at the adaptive target on real days | S | Needs owner |
| T2.26 | **The move.** Dropped on 10 Dec 2026, with T2.24. The ID is not used again | — | — | — |

T2.2 starts as soon as the plan is approved. T2.3 and T2.4 can run beside it, and T2.5 to T2.8 follow T2.3 and T2.4, one migration at a time. The mock tasks T2.9 to T2.12 need T2.2 and can run beside the server tasks. T2.14 needs T2.3, T2.4 and T2.8's CSV writer. T2.16 needs T2.5 and waits for nothing else, since its trial is on invented histories. T2.18 to T2.21 need T2.13. T2.23 follows T2.22, and T2.25 follows T2.23; the gate's week may begin once T2.18 to T2.20 are connected ([§10.2](#102-where-and-when)).

### As built (T2.23, 15 Dec 2026)

The review of everything since T1.23, at `main` as it stood after T2.21 (one reader: `data/`, `src/jobs/`, every Phase 2 route, the sweep, the photos' addresses and the phone's saved copy; `auth/` has not changed since T1.23). It found no way for one member to read or change another member's rows or files, no write a read-only credential could make, and nothing to fix. Every Phase 2 route is in the route table, every Phase 2 table has a matrix case, and every writing repository function is in `test/data/read-only.test.ts`. What the task named:

- **A queue message cannot be made to run in another member's scope.** Only `src/jobs/` names the queue, and a message's member is the scope's own (`queueJob()`, and the runner's next message). The runner opens the profile of the member the message names and reads the job through that scope, so a message naming one member and another's job finds nothing and is dropped, on the dead-letter queue too (`test/jobs/runner.test.ts`). A route that carries a job on (`resumeJob()`) reads it through the caller's own scope first.
- **The sweep cannot read one member's rows into another's.** `sweepMember()` is given one scope and holds nothing between members; the two functions that are not a member's (`forgetOldIdempotencyKeys()`, `removeObjectsOfFormerMembers()`) read no profile row, and the second deletes only under an ID no member row has (`test/jobs/sweep.test.ts`).
- **No export holds another member's row.** Every file is read with `rows()`, which reaches the profile's own rows alone, so a household food or meal another member made is not in it; an item of the member's own meal that names one keeps its name only while the member can read it, and never its ID (`test/exports/exports.test.ts`).

And what else was read:

- **The scope's new helpers** (`insertMany()`, `updateOrFail()`, `removeMany()`, `remove()` with conditions, `writeObject()`, `getObject()` with a range, `listObjects()`) each set or check the owner and derive the key from the scope, as the helpers before them do. Every `scope.query()` (Trends' sums and means, the day's counts, the adaptive window, an import's days and counts) names `own()` on its one table; none joins a table or holds a subquery.
- **An import's working files** are assets of kind `import_work`, which no client can declare (`ASSET_KINDS`), so the rows a `write` stage reads back are the ones the server prepared. Every row is written through the member's scope with an ID made on the server, and a food an import makes is private.
- **Saved mappings** are the install's and read by every member, as §8.2 has it: header pairs and answers, with no room for a value from a file, and nothing that says who saved one.
- **Photos** are placed only from an asset of the member's own, and an image is served through the member's scope, `private, no-cache`, so the session is checked before each use. The phone keeps none; of Phase 2's answers it keeps only a day of Check-in, under the member's profile ID (`KEPT_KINDS`).
- **The Worker's log.** An error nobody foresaw is logged as it is. The database library puts the values bound to a failed statement in its error only when asked (`paramsInErrors`), and `data/core` does not ask; `test/data/failed-statement.test.ts` now fails if an upgrade changes that.

Added with the review, each passing as the code stands: probes in `test/matrix/cross.test.ts` for the IDs Phase 2's routes take in a query or a body (a category's and a custom nutrient's trend, an import started from another member's file, another member's photo asset deleted) and Trends and its downloads read as the other member; and the test of a failed statement's error.

Three things need nothing now and are written down for later:

- **Guards that name one table.** The import and export routes are guarded as `jobs` and reach `assets` and the tables a file is written to, as logging a meal reaches `meals` under `diary_entries` (T1.23's note). Every profile table still has the same rights for the one scope that opens, and each repository checks each table again.
- **A disabled member's leftovers** (an export's zip, an import's file) wait until the member is active again or gone, as [§4.5](#45-as-built-t23-10-dec-2026) says: the sweep opens no profile for a member who is not active. Nobody else can read them. If a disabled member's export should go after its seven days all the same, that is a decision for the owner.
- **Not authorization:** `sweepAssets()` removes an object with no row, and since T2.14 a job's stage writes its object a moment before its row (a working file, an export's file). A sweep that lists a profile's objects in that moment would remove one, and the stage after it would fail as "file gone", to be tried again by the member. The comment there still says an object is written only after its row.

T2.22 runs beside this review. What its pull request changes under `apps/worker/src/` or `apps/web/src/api/` is read against this note before the gate (T2.25).

## What was read

The reference product's public feature pages, on its documentation site, on 10 Dec 2026: the feature index; check-in; measurements; reports; importing your data; sharing (for its export); calculation settings. They were read for what the product does. No text, name, threshold of its own design, image or layout was taken from them, its repository was not opened, and the two pages that list its schema were not read.

Where this plan and that product do the same thing, it is because the build plan asks for the same behaviour: measurements with custom categories, fasts against a target, several moods a day, sleep sessions, three photo poses, charts over a range with a CSV for each table, importers that map columns by name and end in a review, a target that adapts to weight. Where the behaviour is a matter of design, this project's own is used: the list of measurement kinds and vitals, the mood and energy scales and tags, every size cap, the layout of Trends and its chart style, this app's CSV format and its column names, the import's review, range, skipped days and undo, the adaptive estimate, every number in it and the invented histories it is tried on, and the gate.

The two body fat methods are implemented from their publications: Hodgdon and Beckett, Naval Health Research Center reports 84-11 and 84-29 (1984); Deurenberg, Weststrate and Seidell, British Journal of Nutrition 65 (1991).
