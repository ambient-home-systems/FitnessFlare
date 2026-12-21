# FitnessFlare — Phases 2 to 7 in outline

30 Nov 2026. Companion to the [build plan](build-plan.md) and the [implementation plan](implementation-plan.md) for Phases 0 and 1. Updated the same day with the owner's answers, which are recorded in the implementation plan's [Decisions](implementation-plan.md#decisions).

This is an outline, not a task list to build from. Each phase gets its own `docs/phase-N-plan.md`, written when the phase before it has passed its gate, because what is learned building one phase changes the next, and because the build plan requires mockups and the owner's approval before a phase's screens are built. The outline exists so that Phases 0 and 1 make no choice a later phase has to undo, and so the size of what is ahead can be seen.

What is firm here: the order, each gate (they are the build plan's), the policy kind of each group of tables, and the platform facts checked on 30 Nov 2026. What is not: the task split and everything under "the plan must settle".

**Since T0.15 (1 Dec 2026) each member sees only their own data.** The owner dropped family sharing, and the server holds no grants and no permissions. Where a Policy column below says "family-written" or names permissions in brackets (`checkin`, `reports`, `medications` and so on), read it as **private**: the member's own, which every profile table now is ([§4.2 of the implementation plan](implementation-plan.md#42-the-policy-table)). The columns are left as the outline was written; each phase plan gives its tables the kinds that exist.

## How every phase runs

| Step | Who | Produces |
| --- | --- | --- |
| 1. Phase plan | Fable, approved by the owner | `docs/phase-N-plan.md` in the shape of the implementation plan: what was checked, conflicts, data model with each table's policy, the design of anything hard, the task list with acceptance checks, open questions |
| 2. Feature spec | Fable with the owner | The phase's section of `docs/feature-spec.md`: how each screen behaves |
| 3. Mock screens | Opus | The phase's screens at `/mock`, from fixtures, in every state |
| 4. Design gate | Owner | Approval on a phone on staging. No screen is connected before this |
| 5. Server tasks | Opus | Tables with their policy entries and matrix cases, repositories, routes. These may run while steps 3 and 4 happen |
| 6. Screen tasks | Opus | The approved screens on real data |
| 7. End-to-end and polish | Opus | The phase's main path in Playwright, axe on every new screen |
| 8. Authorization review | Fable | Everything under `data/` and `auth/` since the last review, and every new route |
| 9. Gate | Owner | The build plan's exit criteria, recorded |

The planner reads the reference product's public feature pages for the phase and writes the behaviour down in this project's own words. It does not open that product's repository, and it keeps away from the two pages of its documentation that list its schema. Where the reference product's behaviour is the product of its own design (its coaching rules, its running programs, its adaptive estimates), the phase plan designs this project's own.

## Phase 2 — Check-in, reports, migration

**Planned in [phase-2-plan.md](phase-2-plan.md)** (approved by the owner on 10 Dec 2026), which replaces this section. Where the two differ, the plan wins. It was amended that day for a fresh start: the gate, the one-time importer and the cutover below are not what is built.

**Gate:** the household's history is loaded, and daily totals match the old instance on ten sampled dates.

| Work | Notes | Policy |
| --- | --- | --- |
| Jobs | The first background work. An `import_jobs` table, one queue and its dead-letter queue, a job as stages with one message each, as Recipeflare built it; Cron Triggers for sweeps | System |
| Measurements | Weight, body measurements, custom categories; body fat by the two published methods | Family-written [`checkin`, `reports`] |
| Fasting, mood, mindfulness, sleep with stages, vitals | Sleep stages and other series small enough for a JSON column stay in D1; anything larger follows [§9 of the implementation plan](implementation-plan.md#9-large-records-in-r2) | Family-written [`checkin`, `reports`]; fasting settings private |
| Progress photos | `assets` plus the Images binding for sizes and HEIC | Family-written [`checkin`]; never public |
| Reports | Charts, tables, custom ranges, comparisons, CSV export per table and whole-profile export | Reads only; `reports` |
| CSV importers | Diary and check-ins. Each is a job that ends in a review, never a silent write | — |
| The one-time importer | From the household's existing instance ([conflict 10](implementation-plan.md#conflicts-with-the-build-plan)) | — |
| Adaptive TDEE and measured BMR | Now that weight history exists | — |
| Cutover | The old address moves to this app after the gate. Passkeys belong to the old host, so each member signs in once on the new address by password or a fresh invitation and adds a passkey again; the plan writes those steps out | Needs owner |

**The plan must settle:** the importer's route and its legal comfort; the chart library and a house chart style; the adaptive estimator, designed fresh and tested on the imported history before it steers anyone's target; whether a job mechanism beyond queue stages is needed; how the ten sample dates are compared, and what counts as a match when the two apps round differently.

**Checked 30 Nov 2026:** a queue consumer gets 15 minutes of wall time and 5 of CPU; a message is at most 128 KB; default 3 retries, and a failed message is dropped unless a dead-letter queue is named. The Images binding takes HEIC in, gives JPEG, WebP or AVIF out, bills by unique transformation with 5,000 a month included, and is optional in Recipeflare's code for that reason. Cron Triggers get 15 minutes at hourly or longer intervals.

## Phase 3 — Training

**Planned in [phase-3-plan.md](phase-3-plan.md)** (written 21 Dec 2026, waiting for the owner's approval), which replaces this section. Where the two differ, the plan wins.

**Gate:** a planned strength workout and an imported run are both logged, with history and trends correct; every library exercise shows its instructions and images; a workout logged with no connection syncs later without duplicate sets.

| Work | Notes | Policy |
| --- | --- | --- |
| Exercise library | Free Exercise DB and wger, imported with instructions, muscle groups and images (images in R2). Each library's content license is confirmed and recorded before anything is imported, as the build plan says | Owner-written [`diary`, `exerciseLibrary`]; visible to the household by default, as foods are, unless the owner says otherwise in the phase plan |
| Strength logging | Sessions, sets, supersets, rest timer, records, estimated one-rep maximum, warm-up sets, bodyweight exercises, plate calculator | Family-written [`diary`, `reports`] |
| Presets, plans, progression, coaching | The coaching rules are this project's own design | Owner-written |
| Offline workout logging | An outbox on the device replays creates by their client-made IDs; this is what [§3.1 of the implementation plan](implementation-plan.md#31-writes-that-are-safe-to-repeat) was built for | — |
| Interval, WOD and guided workouts | Timers that survive a locked phone | Family-written |
| Imported activities | FIT files streamed from R2 and parsed in stages; GPS display; heart-rate zones; running trends; training consistency; shoes; fitness tests | Family-written; tracks private to their scope like any asset |
| Run programs | Written fresh for this project, not copied | Owner-written |
| Route generation and weather | Valhalla and Open-Meteo | — |
| Exercise in the energy target | Earn-back modes and calorie cycling, now that exercise calories exist | — |
| Workout CSV importers | Hevy and similar | — |

**The plan must settle:** the offline protocol (what the device holds, replay order, what happens when the same set was changed in two places); the format of a stored track and of heart-rate series; the map library and where tiles come from; where a Valhalla server runs, since a Worker cannot be one; the FIT parser and its license; how a Worker under 128 MB reads a large FIT file.

**Checked 30 Nov 2026:** 128 MB per isolate; paid Workers get 30 s of CPU by default, 5 minutes at most. Two FIT parsers are on npm (`fit-file-parser`, `@garmin/fitsdk`); neither's license has been read yet.

## Phase 4 — Sharing and sync

**Family sharing is dropped** (the owner's decision of 1 Dec 2026): each member sees only their own data. The sharing screens below are not built, and the first half of this gate goes with them; the Phase 4 plan proposes the gate that replaces it.

**Gate:** a second user views a shared diary with read-only rights enforced by tests; two providers sync unattended for a week.

**The second half of this gate cannot be met as written.** On 30 Nov 2026 the owner said the household's only wearable is Apple Watch and named no device service it uses. Apple Watch data reaches the app only through Apple Health, which the build plan defers to an iOS app after Phase 7. The one source the owner named is Recipeflare, the household's own recipe app, which is not on the build plan's list. The build plan's own rule is to register only for what the household owns. So the Phase 4 plan must put three things to the owner: which providers, if any, are built at all; a gate that what the household uses can meet; and whether the iOS app moves earlier, which the owner asked to decide again at this point.

| Work | Notes | Policy |
| --- | --- | --- |
| ~~Family sharing screens~~ | Dropped, 1 Dec 2026. T0.15 removed grants from the server | — |
| API keys | The API-key provider in the sign-in middleware; full or read-only; expiry; shown once | Private |
| Sync engine | A connection per member and provider with its tokens encrypted; a cron that enqueues one message per member and provider; one sync at a time per member; upserts keyed by the provider's own record ID so a repeat changes nothing | Connections private, never shared |
| Sync engine's first source | Recipeflare: the household's recipes offered as meals. It is the owner's own app, so both ends can be shaped to fit | — |
| Device and service providers | The build plan's list: Google Health (which now carries Fitbit), Withings, Oura, Polar, Strava, COROS, Hevy, Liftosaur, Intervals.icu, ZeppBridge. The household uses none today; each is built only if the owner says it is wanted | — |
| Recipe sources and the remaining food providers | Mealie, Tandoor (Recipeflare is replacing Mealie in the household, so these two may be waived); FatSecret, Nutritionix and the others in the scope table | Each member's own providers and keys; with no sharing there is no `integrations` permission (T0.15 removed them all) |
| Email | If the owner has chosen a provider | — |

**The plan must settle:** how tokens are encrypted and where the key lives; the per-member lock (the build plan names a Durable Object; a claimed row in D1 is the other candidate); polling against webhooks, per provider; each provider's developer registration, which the owner does, and which providers need approval; how history is back-filled without tripping rate limits.

**Checked 30 Nov 2026:** Durable Objects are now declared with an `exports` map, the `migrations` list being the legacy way, and `wrangler versions upload` fails when `exports` is present. The documented per-user lock is one object per user, relying on its single thread, and never holding `blockConcurrencyWhile()` across a network call. The reference product's own pages note that Google gives an unpublished app a refresh token that lasts seven days, which the owner's Google project will hit.

## Phase 5 — Health modules

**Gate:** each module passes the owner-only permission tests.

| Work | Notes | Policy |
| --- | --- | --- |
| Medications and supplements | Inventory, schedules, dose logs, pens and injection sites, titration plans; supplements carry nutrients that count in the diary (NIH supplement database) | Family-written [`medications`, `reports`]; what counts in the diary also needs `diary` |
| Symptoms and episodes | Severity, triggers, treatments, photos, a symptom library | Family-written [`symptoms`, `reports`] |
| Lab reports and markers | PDFs in R2; markers over time | Private |
| Cycle, trying-to-conceive and pregnancy modes | Daily logs, tests, predictions by this project's own method | Private, always: no permission reaches these, `reports` included |
| Oral care, appointments | | Appointments private |
| Blood alcohol and caffeine estimates | Published formulas, shown as estimates with the warning the reference product also gives | Derived from the diary |
| Reminders | For doses and schedules | — |

**The plan must settle:** how reminders reach an iPhone (Web Push works there only for an app installed to the home screen, and needs a subscription per device); what the app says about being an estimate and not medical advice; how the prediction methods are chosen and tested.

## Phase 6 — AI and MCP

**Gate:** photo logging meets an accuracy bar the owner sets on the evaluation set; an external MCP client logs a meal.

| Work | Notes |
| --- | --- |
| The AI module | Recipeflare's pattern, brought over: only `apps/worker/src/ai/` uses the AI binding; model IDs live in profiles; every call goes through AI Gateway; every answer is checked against a schema before use; a scripted stand-in for localhost and tests |
| The evaluation set, first | Fixed photos, labels, voice clips and lab reports with known answers. Models are chosen by it, and the owner sets the bar. This is the build plan's second unverified item, checked before anything depends on it |
| Chat with logging tools | Each tool calls the same repositories through the member's own scope, so a tool can do nothing its member could not. Anything a model proposes is shown for approval before it is saved. Chat history is private. Stream state in a Durable Object |
| Photo, voice, label and lab-report logging | Each ends in a review screen |
| MCP server | A stateless handler at `/mcp` with OAuth; the MCP-token provider in the sign-in middleware |
| Cloud provider keys | Optional, through AI Gateway |

**The plan must settle:** which authorization server the MCP endpoint uses (better-auth's MCP plugin, whose client-metadata transport ships for Node only, or Cloudflare's OAuth provider library); what a tool may do without asking; what is logged of a conversation, and for how long.

**Checked 30 Nov 2026:** `McpAgent` is deprecated; `createMcpHandler` from the `agents` package is stateless, speaks Streamable HTTP and needs no Durable Object. Workers AI lists vision models with tool calling (`@cf/google/gemma-4-26b-a4b-it`, `@cf/meta/llama-4-scout-17b-16e-instruct`, `@cf/qwen/qwen3.8-27b`, `@cf/moondream/moondream3.1-9B-A2B`) and speech-to-text (`@cf/openai/whisper-large-v3-turbo`, `@cf/deepgram/nova-3`). The catalog moves fast: four models were deprecated ten days before this was written, so the list is re-read when the phase starts. JSON mode takes a JSON Schema, does not stream, and does not guarantee the schema is met. Recipeflare found that some models reason at length unless told not to, which turned a six-second call into three minutes.

## Phase 7 — Remaining parity

**Gate:** every row of the build plan's scope table is ticked off or explicitly waived by the owner.

| Work | Notes |
| --- | --- |
| Challenges | Members read, only the server writes; progress is worked out by queue jobs, since there are no database triggers |
| Admin settings and OIDC sign-in | better-auth's generic OAuth plugin for a provider fixed in configuration |
| Scheduled exports to R2 | Written by the app, table by table, because `wrangler d1 export` does not work with the search index; plus a practised Time Travel restore |
| Dashboard layouts | |
| NFC tags | Web NFC exists only in Chrome on Android, and the household uses iPhones. The design that can work is a tag holding an address that the phone opens in the app to log something, which the plan must confirm on an iPhone |
| National catalog imports | Large files read from R2 in stages |
| Open Food Facts contribution | With the member's own account there |
| The scope walk | Every row of the scope table checked against the app |

After Phase 7, as the build plan says: the small iOS app for Apple Health and on-device GPS recording.

## What Phases 0 and 1 already do for later phases

| Later need | Provided by |
| --- | --- |
| Offline workout logging without duplicates (Phase 3) | Client-made IDs and repeatable writes from T0.8 |
| ~~Family sharing (Phase 4)~~ | Dropped, 1 Dec 2026: each member sees only their own data |
| API keys and MCP tokens (Phases 4 and 6) | Identity providers in one middleware, and an actor that can carry a limit, from T0.7 |
| Jobs that cannot bypass permissions (Phase 2 on) | Repositories that only take a scope |
| GPS tracks, photos, PDFs (Phases 2, 3, 5) | The R2 pattern from T0.9 |
| Adaptive targets, earn-back, cycling (Phases 2 and 3) | An energy function with those inputs already optional, and dated settings, from T1.13 and T1.14 |
| Translations (if ever) | Every string in one place from T0.11 |
| Private health modules (Phase 5) | A policy table in which every profile table is its own member's, from T0.15 |
