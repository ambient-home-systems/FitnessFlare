# FitnessFlare — Implementation Plan (Phase 2: Check-in, reports, migration)

10 Dec 2026. Companion to the [build plan](build-plan.md), which stays the source of truth for scope and gates, to the [implementation plan for Phases 0 and 1](implementation-plan.md), whose authorization layer, data model, conventions and decisions this builds on, and to the [outline of later phases](later-phases.md), whose Phase 2 section this replaces. This document turns Phase 2 into buildable work.

**Status: approved.** The owner approved this plan on 10 Dec 2026 with no other word, which accepts every default in [section 11](#11-decisions-for-the-owner). T2.0 is done; T2.1 and T2.2 are next, and T2.3 and T2.4 may run beside them. Phase 1's gate passed on 10 Dec 2026.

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
- [10. The gate and the move](#10-the-gate-and-the-move)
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
| The one-time importer | The household's history from its existing instance, through that product's own exports |
| Adaptive target | Energy expenditure worked out from logged food and the weight trend, and a measured resting energy, now that weight history exists |
| Jobs | The first background work: a queue, a dead-letter queue and a daily sweep |
| The move | The app takes over the old instance's address after the gate |

**Gate (the build plan's):** history from the household's existing instance is loaded, and daily totals match the old instance on ten sampled dates. [Section 10](#10-the-gate-and-the-move) says how the dates are chosen and what counts as a match.

**Not in Phase 2**, though the reference product's check-in page lists them: oral care and symptoms (Phase 5, with the health modules), anything synced from a wearable (Phase 4, and Apple Health after Phase 7), exercise reports (Phase 3), medication reports (Phase 5). A missing one is not a bug in Phase 2.

## 2. What was checked, and what it changed

Checked on 10 Dec 2026 against the live Cloudflare docs, npm, the household's Recipeflare repository as it stands, and this repository's code. What the outline recorded on 30 Nov 2026 was checked again where it could be.

| Fact | Source | Effect on this plan |
| --- | --- | --- |
| Queues: a message is at most 128 KB; a consumer invocation gets 15 minutes of wall time and 30 seconds of CPU by default, up to 5 minutes with `limits.cpu_ms`; up to 100 retries; a delay of up to 24 hours; `sendBatch` takes 100 messages or 256 KB. Queues are on the Free plan too, with messages kept 24 hours | [Queues limits](https://developers.cloudflare.com/queues/platform/limits/) | A message carries a job's ID and a cursor, never rows. A stage does a bounded piece of work and sends the next message ([§4](#4-jobs)) |
| Cron Triggers are `triggers.crons` in the Wrangler file, run on UTC, and can be set per environment. On Paid, a trigger at an interval of an hour or more gets 15 minutes of CPU. A local run is a request to `/cdn-cgi/local/scheduled` | [Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) | One daily trigger for the sweeps. Whether an environment inherits the top-level `triggers` is not stated, so T2.3 repeats it under `env.staging`, as every binding is |
| Recipeflare's import jobs: one queue and its dead-letter queue, consumed by the same Worker; a message is `{ jobId, stage }` and a message for a stage the job has left is dropped; a handler answers with the next stage or the finished result; errors are retryable or permanent; the dead-letter consumer marks the job failed. Its tests drive the consumer with `createMessageBatch` and `getQueueResult` from `cloudflare:test`. Its deploy script creates a queue the Worker only consumes | `apps/worker/src/imports/runner.ts`, `wrangler.jsonc`, `scripts/deploy.mjs` and `test/imports.test.ts` in that repository | [§4](#4-jobs) is that pattern, with one change: a job here belongs to a member and runs inside that member's scope |
| The Images binding is an `images` block in the Wrangler file. It takes up to 20 MB of image bytes, `.info()` is free, and a transformation is billed once a month per source image and set of parameters: 5,000 a month included, then $0.50 per 1,000. `wrangler dev` and the Vitest integration use an offline version that resizes and converts | [Images binding](https://developers.cloudflare.com/images/transform-images/bindings/), [Images pricing](https://developers.cloudflare.com/images/pricing/) | Two sizes per photo, made once and stored, so a photo costs two transformations ever ([§6.6](#66-progress-photos)). The binding is optional in code, as in Recipeflare |
| **Not confirmed today:** that the binding takes HEIC in. The pages read on 10 Dec 2026 do not list input formats; the outline recorded on 30 Nov 2026 that it does | The outline; the pages above | T2.7 tries a real iPhone HEIC on staging before relying on it. If it fails, photos are stored as the phone sends them, and the phone is asked for JPEG |
| The Workers Vitest integration keeps storage per test file, cannot fake SQLite's clock, and offers the offline Images version | [Known issues](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/) | Job tests pass the time in, as the rest of the Worker's tests do |
| `energyTarget()` already takes `bodyFatPercent` and has the Katch-McArdle and Cunningham formulas waiting for it; `KCAL_PER_KG` is 7,700; `weight_entries` has range reads, a change and a delete by ID | `packages/schema/src/energy.ts`, `apps/worker/src/routes/profile.ts` | Body fat needs no new formula for resting energy. Weight history is a screen and a range read, not a new table |
| The scope reaches one R2 object per row, of a length known before it is written (`putObject` through a `FixedLengthStream`) | `apps/worker/src/data/core/scope.ts` | An export's length is not known before it is written. T2.17 adds one helper that writes through R2's multipart upload, with the same key rule |
| The policy table has three kinds and an index kind; every profile table is private; the callers of `openProfile(`, `systemScope(` and `adminScope(` are listed in `scripts/check-data-access.mjs` | `apps/worker/src/data/core/policy.ts`, that script | Every Phase 2 table is private. Jobs add one named caller of `openProfile(`, which the owner sees in T2.3's pull request |
| Chart libraries on npm today: `recharts` 3.11.3 (MIT, ten dependencies, a React component per chart part); `d3-scale` 4.0.3 and `d3-shape` 3.2.1 (ISC; arithmetic only, no drawing); `uplot` 1.6.32 (MIT, canvas); `@observablehq/plot` 0.6.19 (ISC, draws outside React) | npm registry | [§7.3](#73-charts) and decision 4 |
| `fflate` 0.8.4 (MIT, no dependencies) writes a zip as a stream | npm registry | The whole-profile export ([§7.5](#75-the-whole-profile-export)) |
| The reference product's public pages describe three generic CSV importers and a whole-account CSV export. They do not say what the export holds, and describe no way to import its own export | Its data import and sharing pages, read 10 Dec 2026 | The export has to be looked at before the importer is designed past [§8](#8-importing): T2.1 |

**Not verified, and who checks:** what the old instance's export holds (T2.1, the owner's file); HEIC through the Images binding (T2.7); R2 multipart upload in the local simulator (T2.17); how a custom domain moves from one thing to another in the owner's Cloudflare zone (T2.24, in the dashboard).

## 3. Conflicts with the build plan and the outline

None reopens a decision. Each is a fact found while planning, with the reading this plan takes so that the owner can object.

1. **"One-time importer from the existing SparkyFitness database."** Reading that database means writing code against its table and column names, which this project's licensing rule forbids opening. **Reading:** the history comes through that product's own documented exports, which each member downloads from their own account ([conflict 10](implementation-plan.md#conflicts-with-the-build-plan) of the first plan, and its question 10). [Section 8.4](#84-the-history-import) goes one step further: this repository never names a column of that export either. Decision 1.
2. **Nobody opens another member's profile** (the owner's decision of 1 Dec 2026). So nobody, the owner included, can import another member's history for them. **Reading:** each member exports their own data from the old instance and imports it into their own profile here. The gate's ten dates are checked on the owner's own profile. Decision 3.
3. **The outline gives Phase 2's tables family policies and calls `import_jobs` a system table.** Family sharing is gone, and the outline already says to read those as private. **Reading:** every Phase 2 table is private, the job table included: a job is its member's, read by them through their own scope, and run by a consumer that opens that member's profile ([§4.2](#42-whose-a-job-is)). That is tighter than a system table, which code holding a system scope could read across members.
4. **"Sleep with stages."** A stage needs a device. The household's only wearable is the Apple Watch, and Apple Health waits until after Phase 7. **Reading:** a member types a bedtime and a wake time. A sleep session can hold stages, and they arrive only where an import brings them. Trends draws stages when a night has them.
5. **Vitals.** The reference product's public pages describe no vitals screen, only readings synced from devices. **Reading:** this project designs its own: a short list of readings a member types ([§6.2](#62-vitals)).
6. **"Reports."** The reference product's reports are a desktop page of many charts, and `PRODUCT.md` says this app must not become a wall of charts and tiles. **Reading:** Trends is designed for a phone: one range, one section at a time, each chart with its table ([§7](#7-trends-tables-and-export)). It matches what can be read, not how it is laid out.
7. **"Workflows for multi-step imports."** Settled by [conflict 5](implementation-plan.md#conflicts-with-the-build-plan) of the first plan: its default is Recipeflare's queue stages. **Reading:** taken. Nothing found while planning needs more: the longest job is a history import, which is a few hundred short stages.
8. **The gate and where it runs.** The owner ran Phase 1's gate on staging. Phase 2's gate ends in the move, which is production taking the old address, so the history has to be in production's database. **Reading:** the import is rehearsed on staging, and the gate is recorded when production holds the history. Decision 2.
9. **The Phase 1 gate's "without touching the old instance".** If the household has logged here since, some days exist in both places. **Reading:** an import skips a day that already has entries here unless the member says otherwise ([§8.3](#83-review)).
10. **"Nightly export to R2"** stays in Phase 7 ([conflict 6](implementation-plan.md#conflicts-with-the-build-plan) of the first plan). The export here is a member's own, asked for by them.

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

The sweep is the first code that walks every member. It holds no profile data in a variable between members, and its test has two members and checks that each one's rows are touched only inside that member's scope.

### 4.4 Kinds in Phase 2

| Kind | Stages | Ends in |
| --- | --- | --- |
| `import_csv` (diary, check-ins, the history) | `read`, `match`, `review` (waits), `write` (many), `done` | Rows in the member's profile, each naming the job |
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
- **The sweep** (`sweepMember()` per member, `runSweep()` for the install) uses `sweepAssets()` and `failStuckJobs()` through the member's scope, a new scope helper `listObjects(table)` that lists only the profile's own keys, and two functions in `data/core/system.ts`: `forgetOldIdempotencyKeys()` and `removeObjectsOfFormerMembers()`. A `SystemScope` now holds the bucket too, reached only by those functions. It walks active members only, as the plan says; a disabled member's leftovers wait until they are active again or gone. The asset kinds `import`, `import_work` and `export` are swept after seven days (`TEMPORARY_ASSET_KINDS`); they join `ASSET_KINDS` with T2.14 and T2.17.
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

- `measurements.ts` holds the kinds as planned, with keys in camelCase as the nutrient keys are (`restingEnergy`, `bloodPressure`, `upperArm`; this section's `resting_energy` is `restingEnergy`). Each kind has its stored unit, a range in that unit (a guard against a typo, both ends included, never shown as a judgement), whether it is a whole number, whether it is a pair, and whether it is taken once a day. `onceKey()` gives a reading's `once_key`; `checkReading()` and `checkCustomReading()` say what is wrong with a reading's values, for T2.5's routes; `BodyFatMethod` is `hodgdonBeckett` or `deurenberg`, the values of a reading's `method`.
- `units.ts` gains temperature (`c`, `f`, stored in Celsius) and blood glucose (`mgdl`, `mmoll`, stored in mg/dL, 18.0156 mg/dL to the mmol/L from glucose's molar mass), each with its own converter, since neither is a factor of a base unit, and `formatReading()`. The member's choice of these units is added to `Settings` by the task that first shows a vital (T2.5 or T2.18), since changing that schema changes what a stored settings row must hold.
- `bodyfat.ts`: `hodgdonBeckett()` (the reports' density equations in centimetres, then Siri's), `deurenberg()` (the adults' formula), `bodyMassIndex()`, and `estimateBodyFat()`, which names what is missing, refuses under 18 and gives no answer outside the body fat kind's range.
- `checkin.ts` holds the small vocabularies the transfer format and T2.6 share: the mood scale, tags, mindfulness kinds, sleep stages and their spans, and two guards of this project's own (a sleep session at most 24 hours, a fast's target at most 30 days).
- `csv.ts`: `CsvReader`, fed text a chunk at a time (`push()`, `end()`), `readCsv()` and `readCsvChunks()`; `csvCell()`, `csvRecord()` and `writeCsv()`. Decoding bytes is the caller's (`TextDecoderStream`). Lenient on CRLF, LF or CR, a missing last line break, a byte order mark, a bare quote inside an unquoted cell and empty lines (skipped); it refuses text after a closing quote, an open quote at the end, and a cell or record past `LIMITS.csvCellLength` and `LIMITS.csvRecordCells`. `guardText()` puts an apostrophe before text a spreadsheet would run as a formula, and `unguardText()` takes it off; it round-trips any text.
- `transfer.ts`: the nine files, each a list of columns (`TRANSFER_COLUMNS`) and a row schema (`TRANSFER_ROWS`), with `matchHeader()` (by name, case and space ignored, in any order), `readRow()` (issues by column), `writeRow()` and `transferLines()`. `transferColumnNames()` is the list the export survey (T2.1) matches against. A nutrient's column is its key and unit, `energy_kcal`, `saturated_fat_g`, `vitamin_b12_ug`; the diary's are what the entry comes to and the foods' are per basis, energy required in both. A diary row names its food in `foods` by `food_id`, a reference within one export, never a stored ID. Text cells are guarded; numbers are written in full; a night's stages, a mood's tags and a food's portions are JSON in their cells. A member's own nutrients are not in the format yet; the export (T2.17) decides how they travel.
- `LIMITS` gains the caps of the list above, and the CSV reader's two.
- The fixtures gain `alexTransfer`, a few invented days of every file, and `alexWaterCsvByHand`, a file written as another program might.

**As built (T2.5, 10 Dec 2026): measurements on the server.** One migration (`measurements`).

- **`measurement_categories`** and **`measurements`** as the table above says, both private (`{ owner: "member_id" }`), with their matrix cases. The repository is `apps/worker/src/data/repos/measurements.ts`; the routes are `src/routes/measurements.ts`.
- **A reading is checked** by the shared package's `checkReading()` or `checkCustomReading()` before anything is written. A refusal is 422 `invalid_reading` with an issue for each problem, its `code` the shared package's word (`valueNeeded`, `pairOrder` and so on) and its path the field. `FieldIssue` gains an optional `code` for this.
- **Once a day**: saving a kind taken once a day on a day that has one replaces it in place and keeps its ID (200, as weight does); several a day adds a reading, at most `LIMITS.readingsPerKindPerDay` (`day_full`). Moving a once-a-day reading to a day that has one is 409 `day_taken`.
- **Undo** sends the deleted reading again with its own ID; a delete removes the row, so the create makes it again.
- **Not logged ahead** (feature spec §18.2): a reading, the sheet's Save and a weight on a day more than one day after the server's UTC date are refused, 422 `day_ahead` (`isAhead()` in `measurements.ts`).
- **A body fat estimate** (a reading with a `method`) is refused, 422 `estimate_not_offered`, unless the profile in force on the day has a birth date and the member is 18 by then. A typed figure is anyone's. Only body fat takes a method. The server stores the estimate the phone worked out with `estimateBodyFat()`; it does not work it out again.
- **Categories**: at most 30, archived ones counted; the unit is a label of at most 12 characters (`LIMITS.categoryUnitLength`) and a text reading at most 200 (`LIMITS.readingTextLength`). An archived category keeps its readings, which can be changed, and takes no new ones (`category_archived`). A deleted category's readings stay stored and are read as none; a new one in it is `unknown_category`, as is another member's category and one never made.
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

The API follows [§6.5 of the first plan](implementation-plan.md#65-the-api-as-planned): every route under `/api/v1/profiles/:profileId/`, declared with `profileRoute(table, access)`, with its row in the matrix's route table and a probe in `cross.test.ts` where it takes an ID. Each task adds its rows to an "API as built" table in this document. The one read that joins the new tables to Today is `GET /check-in/:date`: everything Check-in shows for a day, in one batch of reads. The day view's own shape does not change, so the phone's saved copy of a day stays good.

## 6. Check-in

How each screen behaves is the feature spec's to say (T2.2). This section fixes what the server holds and the rules that are not a matter of drawing.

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

### 7.4 Tables and CSV

Every section has its table, and every table has "Download CSV". A download is a streamed answer from a route, in this app's own CSV format: one file per kind of thing, a header row of this app's own names, ISO dates, stored units named in the header, full precision. The same format is what the importers read ([§8.1](#81-this-apps-own-format)), and a test exports a profile and imports it into an empty one and compares.

### 7.5 The whole-profile export

A job ([§4.4](#44-kinds-in-phase-2)): every CSV of §7.4, the member's foods and meals, their goals and settings as JSON, and, if ticked, their photos, written to one zip in R2 through a streamed zip writer and R2's multipart upload. The member downloads it for seven days, then the sweep removes it. It holds only the member's own data: the household's foods are included only where the member made them.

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
- **A range** can be set: only days from one date to another. That is how the last days before the move are brought over without importing everything twice.
- **Foods.** An imported diary entry is a snapshot, like any entry, and needs no food. Where the import also has the member's foods, or the member asks, a food is made for each distinct food so that Recent and search find it; an entry is linked to the food it names. Imported foods are **private** by default (decision 5), since four members importing their histories would otherwise fill the household library with four of everything.
- **Meal types.** A meal name the member does not have is mapped by them to one they do, or made as a new meal type, up to the cap.
- **Writing** is the `write` stage, many times: each message writes a few hundred rows in one batch, with IDs that were made when the file was read, so a stage delivered twice writes once. Every row names its job.
- **Undo.** An import that has finished can be removed whole: every row that names it and has not been changed since. Rows the member has edited are kept and counted.

### 8.4 The history import

The one-time importer is §8.1 to §8.3 used on the old instance's exports, with a saved mapping. Nothing more is built for it unless T2.1 shows something is needed.

- **Each member does their own**: signs in to the old instance, downloads their whole-account export and, if needed, its per-table downloads, and imports them here.
- **No column of that export is named in this repository** (decision 1). The mapping from its headers to this app's is made once, by the owner, on the mapping screen, saved in the install, and picked by each other member. This repository's code, tests, fixtures and documents hold only this app's own names and the generic words of §8.2. That keeps the licensing rule whole without asking whether a header in an export file is one of "its column names".
- **T2.1 comes first.** Nobody working on this project has seen that export. The owner downloads one; a script in this repository, run on the owner's machine, reports for each file its number of columns and rows, its span of dates, and which columns match this app's names or the generic words of §8.2. It lists the other headers on the owner's own screen, prints no cell, sends nothing anywhere and writes no file. From that the owner and the planner work out which of this app's fields the export can fill. What is found is recorded here in this app's words, without the export's own names. If the export lacks what the gate needs, which is each entry's energy and macros by day, this section is rewritten before T2.14 is built.
- **What may be missing.** Photos, sleep stages, goals as they were on past days, and the foods library may not be in a CSV export. The default is to do without and say so at review. A script that reads a database dump on the owner's machine and writes this app's format stays the fallback of the first plan's conflict 10; it would be kept out of this repository, and it needs the owner's word first.
- **Never committed**: the export, anything from it, the saved mapping, a screenshot of the old instance. Test files for the importers are invented.

## 9. The adaptive target

This project's own design. The reference product has one; only the idea, that expenditure can be worked out from food and weight, is shared, and it is not that product's idea.

- **The estimate** (`adaptive.ts` in the shared package, one pure function): over the 28 days before the day in question, expenditure is the mean energy logged on the days that count, less the weight trend's daily change times `KCAL_PER_KG`. The weight trend is the slope of a straight line fitted to the weights in the window. A day counts when its logged energy is at least half that day's resting energy, which leaves out days that were plainly not logged in full.
- **Enough to go on** means at least 20 days that count and at least 6 weights spanning at least 14 days. With less, there is no estimate and the formula stands.
- **How much it is trusted.** The figure used is a blend of the formula's expenditure and the estimate, weighted toward the estimate as the window fills, and held within 25% of the formula's figure either way. The breakdown on Today names every step and both numbers.
- **Off unless chosen.** It is a calculation setting, dated like the rest, so turning it on changes today onward. The goal mode, the safety floor and a typed goal apply after it exactly as they do after the formula. **Not offered under 18**, like the goal modes that lose weight.
- **A past day** uses the 28 days before that day, so the figure for a day does not move when later days are logged. It does move if an old weight or entry is changed, since nothing is stored.
- **A measured resting energy** (a reading of the `resting_energy` kind, from a clinic or a scale) is used in place of the formula's when the member has turned that on and has one from the 90 days before the day.
- **Every number above is a Default of this project's own**, named as a constant. **It is tried before it steers anyone** (T2.16): run over the owner's imported history week by week, its estimate at each point is set beside what the weight then did, and the owner sees that as a chart before the setting is offered in the app. If it does badly, the constants change or the setting stays out, and the plan says which.
- **Cost.** The day view gains one aggregate over 28 days, in its existing batch of reads, through `scope.query()` with its own matrix case.

## 10. The gate and the move

### 10.1 The ten dates

- **Which.** The app picks them from the days the import wrote, by rule, so they can be picked again: the first day, the last day, the day with the most entries, and seven more at even steps through the days in between. The screen that lists them is the import's own result screen.
- **What is compared.** For each date, the day's energy, protein, carbs and fat as this app totals them, against the old instance's own screen for that date, read by the owner.
- **A match** is energy within 2 kcal or half a percent, whichever is more, and each macro within 1 g or one percent. The two apps round at different points, and this allows for that and no more. Water is compared where the import brought it, to the nearest 10 ml.
- **A date that does not match** is looked into and written up as an issue. The gate passes when all ten match, or when each that does not has a cause the owner accepts in writing.
- **Whose.** The owner's own profile (decision 3). Every other member imports their own and tells the owner it is in.

### 10.2 The order of things

1. The import is rehearsed on staging with the owner's export, and the ten dates checked there. Undo makes a second try cheap.
2. Each member imports into production.
3. The owner checks the ten dates on production. **The gate is recorded.**
4. The move, on a day the owner picks.

### 10.3 The move

Written out in full in `docs/operations.md` by T2.24, with every setting by name and no value. In outline:

1. Each member makes sure they can sign in to this app with a password, or is sent a fresh invitation.
2. Each member imports the days since their first import, with the range of §8.3.
3. The old instance is moved to another address or switched off; that is the owner's, outside this repository.
4. The production hostname secret is changed to the old address and production is deployed. `APP_ORIGIN` follows from it. Nothing in the repository changes.
5. Every session ends, because a session's cookie belongs to a host. Each member signs in on the new address by password and adds a passkey again: a passkey belongs to the app's own host, and the relying-party ID is never widened (the owner's decision of 30 Nov 2026).
6. Each member removes the old home screen icon and installs from the new address. The phone's saved copy belongs to the old address and is not carried over.
7. Open invitation and reset links made before the move point at the old temporary address; they are made again.

The temporary address is then retired, by the owner.

## 11. Decisions for the owner

Each has a default. Approving the plan with no other word accepts them. **Decided 10 Dec 2026: the owner approved the plan with every default below.** They are recorded in the first plan's [Decisions](implementation-plan.md#decisions).

| # | Decision | Default |
| --- | --- | --- |
| 1 | **The importer's route** (the first plan's question 10). (a) Through the old instance's own exports, with the mapping from its columns made on screen and kept in the install, so this repository names none of them. (b) The same, with the mapping written into this repository as code. (c) A script that reads a database dump on your machine | (a). It gives up nothing the gate needs if the export has each entry's nutrients, which T2.1 finds out. (b) is less work for other households one day, and asks whether an export's headers are "its column names"; that is the legal view the build plan already asks you to get. (c) only for what the exports lack, and only on your word |
| 2 | **Where the gate runs.** Phase 1's ran on staging | Rehearsed on staging; recorded when production holds the history, because the move makes production the household's app |
| 3 | **Whose history the gate checks**, since nobody opens another member's profile | Yours. Each other member imports their own |
| 4 | **Charts**: this app's own components on `d3-scale` and `d3-shape`, or `recharts` | Its own ([§7.3](#73-charts)) |
| 5 | **Imported foods**: private to the member who imported them, or the household's | Private. A member can share one afterwards |
| 6 | **Where Check-in and Trends live.** The tab bar has five places: Today, Foods, Log food, Goals, More | Check-in is a section of Today, under Water, with a row for each thing the member has turned on (weight on, the rest off, chosen under More). Trends takes Goals' place in the tab bar, and Goals moves under More and stays one tap from Today's energy card. Drawn both ways for you in T2.9 before anything is connected |
| 7 | **Paced breathing** with patterns, as the reference product has | Not in Phase 2: a plain timer and typed sessions. Phase 7 if wanted |
| 8 | **Vitals with no judgement**: no ranges, colours or warnings on a reading | Yes, none. The app is a record |
| 9 | **The adaptive target under 18** | Not offered |
| 10 | **Photos in the export** | Left out unless ticked |
| 11 | **How long the old instance stays** after the move, at another address | Yours to choose. Four weeks, read-only if it can be, is a reasonable margin |
| 12 | **Who builds.** The first plan's split stands unless you say otherwise: this plan, the feature spec and the authorization review by Fable, every other task by Opus | As the first plan |

Things only the owner can do: download an export from the old instance and run the survey script (T2.1); give the deploy token leave to manage Queues, and turn on image transformations if the account needs it (T2.3, T2.7); approve the mock screens on a phone (T2.13); look at the adaptive target tried on your history (T2.16); the import, the ten dates and the move (T2.24 to T2.26).

## 12. Task list

Each task is one pull request with its ID in the title, built by Opus unless the last column says otherwise. Sizes are as in the first plan: S an hour or two of a session, M most of a session, L a full session that may need a second. "Needs owner" marks a dashboard step, a decision or an approval.

| ID | Task | Acceptance checks | Size | Who |
| --- | --- | --- | --- | --- |
| T2.0 | **This plan.** | The owner approves it, with their answers to [§11](#11-decisions-for-the-owner) recorded in it and in the first plan's Decisions | M | Fable; needs owner |
| T2.1 | **The export survey.** `scripts/survey-export.mjs`: given a folder of CSV files, reports each file's columns and rows by count, its span of dates and the columns that match this app's names, and lists the other headers on the screen; prints no cell and writes no file. The owner runs it on their own export | Its test runs it on invented files; the owner's run is recorded in [§8.4](#84-the-history-import) in this app's words; §8 is confirmed or rewritten | S | Opus; needs owner (the export) |
| T2.2 | **Feature spec, Phase 2.** New sections of `docs/feature-spec.md` for every screen of [§6](#6-check-in) to [§10](#10-the-gate-and-the-move): states, rules, decisions, caps | Every screen has its states and rules; every Default is marked; the reference product's pages read are listed, and nothing of its design is taken | M | Fable; needs owner |
| T2.3 | **Jobs.** The queues and the trigger in both configurations; `scripts/deploy.mjs` makes a queue that is missing; `jobs` with its policy entry and matrix case; `src/jobs/` with the runner and the job actor; the daily sweep of [§4.3](#43-the-daily-sweep); a job route to list, read and cancel; `docs/operations.md` | A stage delivered twice writes once; a message for another member's job is dropped and writes nothing; a failed message ends on the dead-letter queue and fails its job; the sweep removes a stale pending asset and an object with no row for each of two members and touches each only in its own scope; `pnpm check:data` allows `openProfile(` in the runner and refuses it in a handler; both dry runs pass with no credentials | L | Opus; needs owner (the token's Queues permission) |
| T2.4 | **Shared package.** `measurements.ts` (kinds, units, ranges), temperature and glucose units, `bodyfat.ts` (the two methods), `csv.ts` (reader and writer), `transfer.ts` (this app's CSV format, a schema per file), fixtures | Each body fat method matches hand-worked cases from its publication, for both sexes; the CSV reader passes RFC 4180's cases, quoted line breaks included, a chunk at a time; every fixture validates | M | Opus |
| T2.5 | **Measurements on the server.** `measurement_categories`, `measurements`, weight history, `GET /check-in/:date`; body fat reaching `energyTarget()` | A once-a-day kind saved twice on a day leaves one; a several-a-day kind keeps both; a pair needs both numbers; an archived category's readings stay; Katch-McArdle gives a target once a body fat exists and the day before stays as it was; the matrix passes | M | Opus |
| T2.6 | **Fasting, mood, mindfulness and sleep on the server.** Their four tables, repositories and routes | A second open fast is refused, also when two starts race; a fast cannot end before it starts; an empty mood entry is refused; a night is listed on the day it ended; summary minutes cannot exceed the session; the matrix passes for all four | M | Opus |
| T2.7 | **Progress photos on the server.** `progress_photos`, the Images binding in both configurations, the two copies | A real iPhone HEIC is tried on staging and the result recorded in [§2](#2-what-was-checked-and-what-it-changed); the copies carry no EXIF but orientation; replacing a pose removes the old objects; with no binding the photo is still stored and shown; another member gets 404 on every address; the matrix passes | M | Opus; needs owner (image transformations, the phone's photo) |
| T2.8 | **Trends on the server.** The section routes of [§7.2](#72-how-it-is-read), and the CSV downloads | A day's goal in a range equals the day view's goal for that day, across a plan change, a preset edit and a one-day goal; a range of ten years answers within the batch limits on generated data; each `scope.query()` has its matrix case; a CSV download imports back equal (with T2.14) | M | Opus |
| T2.9 | **Mock: Check-in and measurements.** Today's Check-in section, the sheets for weight, measurements and vitals, histories, categories and what-to-show under More. Both placements of decision 6 | Every state at `/mock` on staging | M | Opus |
| T2.10 | **Mock: fasting, mood, mindfulness, sleep, photos.** | As above; a fast in progress, a night with stages and one without, a day with one pose of three | M | Opus |
| T2.11 | **Mock: Trends.** The chart components, the house style in `DESIGN.md`, every section, comparing, a table, an empty range | As above; every chart colour is a token with its contrast pairing tested in both themes; each chart has its table and its spoken summary; axe finds nothing serious | L | Opus |
| T2.12 | **Mock: importing, export, and the adaptive target.** Upload, mapping, review, progress, the result with its ten dates, undo; the export; the calculation setting and its breakdown | As above; a file with bad rows, a day that already has entries, a job that failed | M | Opus |
| T2.13 | **Design gate.** The owner reviews T2.9 to T2.12 on a phone on staging | Approval recorded in the pull request; no screen is connected before it | S | Needs owner |
| T2.14 | **The importers.** `import_csv` and `import_undo`: upload, reading as a stream, mapping and saved mappings, review, the range, skipped days, foods and meal types, writing in stages, undo; the `import_job_id` columns | An export of a full invented profile imports into an empty one and the two read equal; a 25 MB file is read without being held whole; nothing is written before review is accepted; a write stage delivered twice writes once; an import delivered whole twice makes no second row; undo removes what the import wrote and keeps an edited row; a day with entries is skipped unless asked; hostile cells (formulas, long text, odd encodings) are stored as text or refused, never run | L | Opus |
| T2.15 | **The history import, rehearsed.** The owner makes the mapping for the old export on staging and imports their own history there | The ten dates are listed; what the export lacked is written into [§8.4](#84-the-history-import); every workaround is an issue | S | Needs owner; Opus fixes |
| T2.16 | **The adaptive target.** `adaptive.ts`; the measured resting energy; the setting; the day view's aggregate; the trial on the owner's history | Hand-worked cases: steady weight gives the mean intake, a steady loss adds its energy, too little to go on gives none, the blend and the 25% hold; a past day's figure does not move when a later day is logged; under 18 it is refused; the trial's chart is shown to the owner and its outcome recorded here | M | Opus; needs owner (the trial) |
| T2.17 | **The whole-profile export.** The `export` job, the multipart helper, the zip | The zip opens and holds every file of [§7.5](#75-the-whole-profile-export); photos only when ticked; nothing of another member's, a household food included; it is gone after seven days; memory stays flat on a profile of 100,000 entries | M | Opus |
| T2.18 | **Check-in and measurements** on real data | A weight, a waist and a blood pressure are logged from Today on a phone; an estimate fills body fat; a custom category is made and logged; last week's weight is corrected | M | Opus |
| T2.19 | **Fasting, mood, mindfulness, sleep and photos** on real data | A fast is started, left overnight and ended; a photo taken on an iPhone is stored and compared with another day's; nothing of a photo is in the phone's saved copy | M | Opus; needs owner (phone check) |
| T2.20 | **Trends** on real data | Every section matches its table; a range change redraws without a blank screen; a CSV downloads on an iPhone and opens | M | Opus |
| T2.21 | **Importing, export and the adaptive setting** on real data | A file is imported from a phone start to finish; a failed job says why and can be tried again; an export is asked for and downloaded | M | Opus |
| T2.22 | **End-to-end run and polish.** | The run, in Chromium and WebKit, checks in a week, imports a file and reads Trends; axe finds nothing serious or critical on any new screen in either theme; the load-time guard still passes with Check-in on Today | M | Opus |
| T2.23 | **Authorization review** of everything since T1.23: `data/`, `auth/`, `src/jobs/`, every new route, the sweep, the photos' addresses, the phone's saved copy | As T1.23. In particular: a queue message cannot be made to run in another member's scope; the sweep cannot be made to read one member's rows into another's; no export holds another member's row | M | Fable |
| T2.24 | **The move, written out.** `docs/operations.md` gains the steps of [§10.3](#103-the-move), checked against the Cloudflare dashboard as it is | The owner reads it and says it can be followed; nothing in it names an address | S | Opus; needs owner |
| T2.25 | **Gate.** Each member imports into production; the owner checks the ten dates | Recorded in the pull request that closes the phase, with any date that did not match and why | S | Needs owner |
| T2.26 | **The move.** | The app answers on the old address; each member has signed in there and added a passkey | S | Needs owner |

T2.1 and T2.2 start as soon as the plan is approved. T2.3 and T2.4 can run beside them, and T2.5 to T2.8 follow T2.3 and T2.4, one migration at a time. The mock tasks T2.9 to T2.12 need T2.2 and can run beside the server tasks. T2.14 needs T2.1, T2.3, T2.4 and T2.8's CSV writer. T2.15 needs T2.14 and T2.21, since the owner imports through the app. T2.16 needs T2.5 and is tried once T2.15 has put a history on staging. T2.18 to T2.21 need T2.13. T2.23 follows T2.22. T2.25 follows T2.23, and T2.26 follows T2.25 and T2.24.

## What was read

The reference product's public feature pages, on its documentation site, on 10 Dec 2026: the feature index; check-in; measurements; reports; importing your data; sharing (for its export); calculation settings. They were read for what the product does. No text, name, threshold of its own design, image or layout was taken from them, its repository was not opened, and the two pages that list its schema were not read.

Where this plan and that product do the same thing, it is because the build plan asks for the same behaviour: measurements with custom categories, fasts against a target, several moods a day, sleep sessions, three photo poses, charts over a range with a CSV for each table, importers that map columns by name and end in a review, a target that adapts to weight. Where the behaviour is a matter of design, this project's own is used: the list of measurement kinds and vitals, the mood and energy scales and tags, every size cap, the layout of Trends and its chart style, this app's CSV format and its column names, the import's review, range, skipped days and undo, the adaptive estimate and every number in it, and how the ten dates are picked and matched.

The two body fat methods are implemented from their publications: Hodgdon and Beckett, Naval Health Research Center reports 84-11 and 84-29 (1984); Deurenberg, Weststrate and Seidell, British Journal of Nutrition 65 (1991).
