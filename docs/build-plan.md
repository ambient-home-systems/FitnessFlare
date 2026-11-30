# Cloudflare Fitness Tracker: Build Plan

23 Nov 2026. Written by the owner. The repository is public, so this copy says "the owner" in place of a name, leaves out the household's hostnames, and describes the architecture diagram in place of showing it. Nothing else is changed. Decisions made after this date are recorded in the [implementation plan](implementation-plan.md), not here.

## Summary

Build a household fitness tracker on Cloudflare (Workers, D1, R2, Queues, Workers AI) that reaches near feature parity with SparkyFitness v1.12.1, as an independent implementation rather than a port.

- **Reference product:** [SparkyFitness](https://github.com/CodeWithCJ/SparkyFitness), reviewed at v1.12.1 on 2026-11-23. It has 153 Postgres tables, 714 API endpoints and about 450k lines of server and web code.
- **Why a rebuild:** its data layer depends on Postgres row-level security (236 policies), 72 triggers and interactive transactions. None of these exist on D1, so the data layer and authorization are written fresh.
- **Users:** one household, with per-person accounts and family sharing.
- **Delivery:** eight phases (0 to 7), each leaving the app usable on its own. Phase 1 replaces daily food logging; later phases add training, sync, health modules and AI.
- **Before any code:** two open decisions in the next section need an answer from the owner: the license position and the storage shape.

## Decisions

Five decisions are settled; six are open, each with a recommendation the plan assumes until the owner says otherwise.

### Settled by the owner

| Decision | Outcome |
| --- | --- |
| Scope | Near feature parity with SparkyFitness |
| Garmin Connect sync | Dropped; no Garmin devices in the household |
| Local LLMs (Ollama, LM Studio) | Replaced by models on Workers AI |
| Apple Health and Health Connect | Deferred; likely a small iOS app after the web app is complete |
| Bulk catalogs, Open Food Facts contribution, CSV importers | Kept |

### Open, with the assumed answer

| # | Decision | Recommendation the plan assumes | Why |
| --- | --- | --- | --- |
| 1 | License position | Independent implementation. Work from SparkyFitness's public feature docs and observed behavior. Do not copy its code, SQL schema, UI assets or translations. | Its license is non-commercial and requires derivative works to carry the same terms. Copying would rule out AGPL or any paid offering. This is not legal advice; get a legal view before distributing. |
| 2 | Storage shape | One shared D1 database, with every query going through a single authorization layer | Shared food libraries, family sharing and challenges all read across users. This reverses the earlier lean toward one Durable Object per user, which fit a narrower scope. |
| 3 | Sign-in | better-auth on D1 with passkeys, TOTP and API keys, confirmed by a Phase 0 spike. Fallback: Cloudflare Access in front, plus app-issued API keys. | SparkyFitness uses better-auth, so features map one to one. D1 support is unverified, hence the spike. |
| 4 | Languages | English only at launch, with all strings in a translation file | SparkyFitness ships about 20 languages. Translating is the largest parity item with no household value. |
| 5 | Distribution | Private household deployment first; a Deploy to Cloudflare button only after decision 1 is settled | Distribution is what makes the license position matter. |
| 6 | Name and repository | Not chosen. Needed before Phase 0 starts. | The repository, Worker names and domain all depend on it. |

Two scope cuts follow from these and are assumed: API compatibility with the SparkyFitness mobile apps is out, and existing SparkyFitness backup files are not restorable (a one-time data importer replaces that).

## Scope

Everything SparkyFitness does on the web is in scope except the items listed as changed, deferred or dropped below.

### In scope

| Area | Features |
| --- | --- |
| Nutrition | Food library and variants, live provider search, barcode lookup, custom foods, meals, meal plans, meal types, favorites, allergens, custom nutrients, nutrient display settings |
| Diary | Food diary, water with containers, daily calorie goal card, nutrition summary, blood alcohol and caffeine estimates, NFC tag logging |
| Goals | Calorie and macro goals, goal presets, weekly goal plans, BMR and TDEE formulas, adaptive TDEE |
| Check-in | Measurements and custom categories, fasting, mood, mindfulness, sleep with stages, progress photos, vitals |
| Training | Exercise library with instructions and demonstration images, strength sets, presets, plans, progression, adaptive coaching, warm-ups, interval and WOD workouts, guided workouts, offline workout logging, heart-rate zones, run programs, fitness tests, shoes, plate calculator, FIT import, GPS activity display, route generation, weather |
| Health modules | Medications with schedules, pens and titration; symptoms and episodes; lab reports and markers; cycle, trying-to-conceive and pregnancy modes; oral care; appointments |
| Reports | Charts, tables, custom date ranges, exports, comparisons, training consistency, running trends |
| Sharing and access | Family sharing with granular permissions, API keys, passkeys, TOTP, OIDC sign-in, admin settings |
| Integrations | Fitbit, Withings, Oura, Polar, Strava, COROS, Google Health API, Hevy, Liftosaur, Intervals.icu, ZeppBridge; Open Food Facts, USDA, FatSecret, Nutritionix and the other food providers; Mealie and Tandoor; Free Exercise DB and wger; NIH supplement database; Valhalla; Open-Meteo |
| AI | Chat with logging tools, food photo logging, voice logging, label and lab report scans, MCP server |
| Data | CSV importers for diary, workouts and check-ins; national catalog imports; Open Food Facts contribution |

### Changed, deferred or dropped

| Item | Status | What happens instead |
| --- | --- | --- |
| Garmin Connect sync | Dropped | FIT file import still covers Garmin-format files |
| Local LLM providers | Changed | Workers AI by default; cloud keys optional through AI Gateway |
| Native iOS, Android and watch apps | Deferred | Installable PWA now; a small iOS app for Apple Health later |
| Apple Health and Health Connect sync | Deferred | Arrives with the iOS app |
| On-device GPS recording | Deferred | Depends on the native app; imported GPS activities still display |
| Backup and restore | Changed | D1 Time Travel plus scheduled exports to R2 |
| Challenges | Changed | Same behavior, rebuilt on Queues because the original relies on database triggers |
| Translations | Changed | English only, translation-ready |
| Docker, Helm, proxy and client-certificate support | Dropped | Not applicable on Cloudflare |

## Architecture

One Worker serves the web app and the API, and every read or write passes through a single authorization layer that replaces Postgres row-level security.

_(The original has a system architecture diagram here, with nine components. It is not reproduced; the table below lists them.)_

Background jobs run in the same Worker as the API, so sync and imports cannot bypass the permission checks.

| Concern | Choice | Notes |
| --- | --- | --- |
| API | Hono on Workers, Zod schemas shared with the frontend | REST under `/api`, plus `/mcp` for the MCP server |
| Frontend | React, Vite, TanStack Query, installable PWA | Served as Worker static assets; mobile-first layouts |
| Database | D1 with Drizzle migrations | Nutrients and other wide records stored as JSON columns, since D1 allows 100 columns per table |
| Authorization | One data-access module; no route may query D1 directly | Takes the signed-in user and the profile being viewed; enforces owner-only, family-permission and admin tiers |
| Large data | R2 | GPS tracks, intraday heart-rate samples, photos, lab PDFs and exports. D1 rows are capped at 2 MB. |
| Images | Cloudflare Images binding | HEIC conversion and resizing |
| Jobs | Cron Triggers feeding Queues; Workflows for multi-step imports | One queue message per user and provider, so a failure retries alone |
| Concurrency | D1 batches, idempotency keys on writes, a Durable Object lock per user for sync | D1 has no interactive transactions |
| AI | Workers AI through AI Gateway; chat stream state in a Durable Object | Optional cloud provider keys stay supported through the gateway |
| Email | An HTTP email API | For sign-up verification and password reset |
| Backups | D1 Time Travel plus a nightly export to R2 |  |
| Tests | Vitest with the Workers pool; a permission matrix test per table | The matrix is the regression guard for authorization |

## Phases

Eight phases run in order, and each ends with something the household can use. Every phase starts with UI mockups and annotated rationale for the owner to approve before implementation.

No calendar estimate is given. At 8 to 12 hours a week the total is many months; measure the pace on Phase 1 and project from there. Sizes below are relative.

| Phase | Size | Deliverables | Exit criteria |
| --- | --- | --- | --- |
| 0. Foundations | Small | Repository, CI, deploy pipeline. Sign-in spike. Authorization layer with the permission matrix test harness. R2 storage pattern for large records. App shell and design system. | A user signs in with a passkey on a deployed URL. One table has passing owner, family and stranger tests. Open decisions 1, 2, 3 and 6 are closed. |
| 1. Nutrition core | Large | Food library, variants, custom foods. Open Food Facts and USDA search, barcode lookup. Diary, meals, meal types, water. Goals, presets, BMR and TDEE. Daily summary and nutrient display settings. | A household member logs a full day of food and water on a phone, against goals, without touching the old instance. |
| 2. Check-in, reports, migration | Medium | Measurements, fasting, mood, sleep, progress photos, vitals. Reports with date ranges and export. CSV importers. One-time importer from the existing SparkyFitness database. | History from the household's existing SparkyFitness instance is loaded. Daily totals match the old instance on ten sampled dates. |
| 3. Training | Large | Exercise library with Free Exercise DB and wger, importing and storing each exercise's instructions, muscle groups and demonstration images (images in R2; confirm each library's content license first). Offline workout logging in the PWA: an in-progress session is saved on the device and synced on reconnect. Strength logging, presets, plans, progression, adaptive coaching. Interval and WOD workouts. FIT import, GPS display, heart-rate zones, run programs, shoes, fitness tests, route generation, weather. | A planned strength workout and an imported run are both logged, with history and trends correct. Every library exercise shows its instructions and images. A workout logged with no connection syncs later without duplicate sets. |
| 4. Sharing and sync | Large | Family sharing with granular permissions. API keys. Provider sync through Cron Triggers and Queues, starting with the devices the household owns. Mealie and Tandoor. Remaining food providers. | A second user views a shared diary with read-only rights enforced by tests. Two providers sync unattended for a week. |
| 5. Health modules | Medium | Medications with schedules and titration. Symptoms. Lab reports and markers. Cycle, trying-to-conceive and pregnancy modes. Oral care. Appointments. Blood alcohol and caffeine estimates. | Each module passes the owner-only permission tests, since most of these are private-tier data. |
| 6. AI and MCP | Medium | Chat with logging tools and approval prompts. Photo, voice, label and lab scans. MCP server with OAuth. A fixed evaluation set for choosing Workers AI models. | Photo logging meets an accuracy bar the owner sets on the evaluation set. An external MCP client logs a meal. |
| 7. Remaining parity | Medium | Challenges on Queues. Admin settings and OIDC. Scheduled R2 exports. Dashboard layouts. NFC tags. National catalog imports. Open Food Facts contribution. | Every row of the scope table is ticked off or explicitly waived by the owner. |

After Phase 7: the iOS app for Apple Health and on-device GPS recording.

## Risks

Authorization is the highest risk, because a mistake exposes one family member's private health data to another. The rest are platform limits with known workarounds.

| Risk | Why it matters | How it is retired |
| --- | --- | --- |
| Authorization without row-level security | SparkyFitness enforces all isolation in the database. Here a single missed check leaks data. | Phase 0: one data-access module, a lint rule that blocks direct D1 calls elsewhere, and a permission matrix test for every table. |
| Sign-in library on D1 | Passkeys, TOTP, API keys and the OAuth provider for MCP all depend on it. Support is unverified. | Phase 0 spike, limited to two sessions. If it fails, switch to the Cloudflare Access fallback. |
| D1 limits | 2 MB per row, 100 columns per table, 100 bound parameters per query, 10 GB per database ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)). | Large series go to R2. Wide records use JSON columns. Bulk inserts are chunked. |
| No interactive transactions | SparkyFitness uses 127 explicit transactions and 55 row locks. | Atomic batches, idempotency keys on every write, and a per-user lock for sync jobs. |
| Worker memory and CPU | 128 MB per isolate; scheduled jobs get up to 15 minutes ([Workers limits](https://developers.cloudflare.com/workers/platform/limits/)). | Stream FIT and catalog files from R2. Split long imports into Workflow steps. |
| Workers AI quality | Food photo estimates, label scans and voice logging depend on model quality that is untested for this use. | Phase 6 evaluation set before committing. Cloud provider keys remain available through AI Gateway. |
| Provider API access | Fitbit, Withings, Oura, Polar, Strava, COROS and Google Health each need a registered developer app, and some need approval. | Register only for devices the household owns, at the start of Phase 4. |
| Size against available time | The reference product is about 450k lines of server and web code. | Phases are independently useful. The owner can stop after any phase and keep a working app. |
| License exposure | Copying protected material would bind the project to non-commercial terms. | Decision 1, plus the ground rules in the handoff notes. |

## Handoff notes

Whoever picks this up, person or coding agent, starts with the open decisions and then Phase 0. Nothing has been built yet.

### Ground rules

- Treat SparkyFitness as a behavioral reference only. Read its [feature docs](https://codewithcj.github.io/SparkyFitness/) and use the running instance; do not copy code, SQL, assets or translation files into this project.
- No route, job or tool queries D1 directly. All data access goes through the authorization module.
- Every new table ships with its permission matrix test in the same change.
- Every phase begins with mockups and written design rationale for the owner's approval. No UI is implemented before that.
- Decisions are raised to the owner explicitly, with options and a recommendation. None are made silently.
- Anything stated here as unverified (sign-in library on D1, Workers AI quality) is checked before work depends on it.

### Reference material

| Item | Where |
| --- | --- |
| Reference product source and license | [github.com/CodeWithCJ/SparkyFitness](https://github.com/CodeWithCJ/SparkyFitness), v1.12.1 |
| Feature index | `docs/src/features/index.md` in that repository |
| Permission model to match | `docs/src/developer/database-security-tiers.md` in that repository (three tiers: owner-only, family-shared, public) |
| Existing household data | The household's own SparkyFitness instance (its address is not kept in this repository) |
| Platform limits | [D1 limits](https://developers.cloudflare.com/d1/platform/limits/), [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) |

### First tasks

- [ ] Owner: confirm or change open decisions 1 to 6
- [ ] Owner: list the wearables and services the household uses, to order Phase 4
- [ ] Create the repository and Cloudflare project; set up CI and preview deploys
- [ ] Run the sign-in spike on D1: passkey, TOTP, API key
- [ ] Build the authorization module and the permission matrix harness on one sample table
- [ ] Prove the R2 pattern: store and read back one multi-megabyte GPS track
- [ ] Produce Phase 1 mockups for the diary, food search and goals screens
