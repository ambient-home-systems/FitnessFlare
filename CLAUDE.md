# CLAUDE.md

Guidance for Claude Code working in this repository.

## What this is

FitnessFlare is a household fitness tracker on Cloudflare: one TypeScript Worker serving a React PWA and a JSON API, with D1 and R2, and in later phases Queues, Workers AI and Durable Objects. One household per install, with a sign-in per person; each member sees only their own data (the owner's decision of 1 Dec 2026: no family sharing). It aims at near feature parity with SparkyFitness as an independent implementation, not a port.

**Status: Phases 0, 1 and 2 are done. The owner accepted the Phase 2 gate (T2.25) on 21 Dec 2026: at their request Claude logged a week of Check-in into a test member on staging through the app's API, read it back in Trends, imported a CSV and undid it, and made the export, with the Sleep chart fixed first (#109); the iPhone checks stay with the owner, and the adaptive target's second look on real days is issue #110; see the plan's §10.1. Phase 3's plan is `docs/phase-3-plan.md` (T3.0, written 21 Dec 2026): the owner approved it that day with every default of its section 13, so its tasks may start, T3.3 and T3.4 first. T3.1, the feature spec for Phase 3's first half (strength), is written: sections 37 to 58 of `docs/feature-spec.md`, every choice of its own a Default the owner sees at the design gate (T3.12). T3.4 has built the shared package's strength parts: `training.ts` (the lists, references, exercises, routines, plans, the workout's one write with `rev`, training settings), `strength.ts` (the one-rep formulas, volume, records, plates, warm-ups), `progression.ts` and `timers.ts`, with the numbers of the feature spec's §58, the settings' distance unit and `training` (the saved cache's version is 6), and fixtures; see the plan's §6.6. T3.3 has checked what the plan could not: wger's API and every license it names (`docs/licenses/exercise-sources.md`; the owner decided on 21 Dec 2026 to read it despite its `robots.txt`, only when an import is run, and to keep its AI-marked pictures), `fit-file-parser` in the Workers runtime (about 13.5 times a file's size in memory, so the activity file cap is 4 MB, not 8), and the installed app's storage on the owner's iPhone (`persist()` granted without a prompt; IndexedDB kept through a closed app and a restart); see the plan's §2. T3.11 has drawn timers and Training settings from `apps/web/src/pages/training/` (`TimerScreens.tsx`, `TrainingSettingsScreen.tsx`): the five kinds before, running from the clock through the shared `timerState()` (lead-in, work and rest, paused, found again, ended while away or early), each result, logged, and the panel a routine's timer is drawn in (`/mock/training/timers`), and the settings with their plates (`/mock/training/settings`); a running timer's time uses the new `timer` text size (`apps/web/DESIGN.md`); none is connected before the design gate (T3.12). T3.6 has built a member's own exercises, their settings for an exercise, routines and plans on the server: `exercises` (the household library's, as foods; "Delete" archives), `exercise_settings`, `routines` and `training_plans` (private), a routine keeping an item whose exercise left the library or was made private, a plan naming only the member's own routines, `GET /training-plans/on/:date` decided by the shared `planInForce()`, and a catalog reference taken as sent until T3.5; see the plan's §5.1. T3.5 has built the exercise catalog on the server: `catalog_exercises` and `catalog_exercise_images` under a new policy kind, `catalog` (read by every member through their scope's `catalog()` and `catalogFields()`, written by no scope), the catalog writer (`data/core/catalog.ts`, made only by the job runner for a `catalog_import` job of the owner's or an admin's, `openCatalogWriter()`), the two sources (`src/providers/freeExerciseDb.ts`, `wger.ts`), the job (`src/jobs/catalog.ts`: both sources, then the pictures, eight a stage, then what is gone retired or removed), pictures in R2 under `catalog_exercise_images/<id>`, and the routes under `/catalog` (the read routes for every member; the import's for the owner and admins); see the plan's §5.2. T3.9 has drawn more of Phase 3's mock screens, from `apps/web/src/pages/training/`: the Training place (`/mock/training`), the exercise library with its search on the phone, its filters and its chooser sheet (`/mock/training/exercises`), an exercise with its pictures and their credits or this project's own muscle diagram (`MuscleDiagram.tsx`), its settings and a slot for its history (`/mock/training/exercise`), the own-exercise editor, routines and their editor, the plan and its editor (`/mock/training/...`), Exercise library and Credits under More (`/mock/more/exercise-library`, `/mock/more/credits`), the band for a workout in progress (`AppShell`'s `workout`), Log's Workout row (`AddFoodScreen`'s `training`), and both placements of decision 4 (`/mock/training/placement`; the shell's `training` prop draws Training in Foods' place, on mock screens only); none is connected before the design gate (T3.12). T3.7 has built workouts on the server: `workouts`, `workout_exercises` and `workout_sets` (private), each row synced by the phone's `rev` and deleted by a change (`deleted_at`), written only by `PUT /workouts/:id` through the scope's new `upsertNewer()` (a row replaced only by a higher `rev`; anyone else's ID, or the member's own under another workout, fails the batch as 409 `id_taken`) and `derive()` (the workout's summaries and the sets' copies of their exercise and day, worked out in SQL in the same batch), a workout refused whole past its caps, a day's or a month's workouts (`GET /workouts?from&to`), and an exercise's history, records (worked out when read, with where each was made: `bestsMadeIn()`) and last finished workouts with their bests (`/exercise-history`), none of which reads anything deleted; see the plan's §5.3. Nothing else of Phase 3 is built, and nothing is built from `docs/later-phases.md`. The owner passed the Phase 1 gate (T1.24) on 10 Dec 2026, on staging by their choice, with a day logged and no workaround, after the fixes for issues #71 to #79: the providers call `runtimeFetch()`, a busy provider is asked once more and a failure is logged with its reason, Open Food Facts text search asks Search-a-licious, and Today's "Set up your profile" leads to the first-run profile, which asks for weight. Phase 2's plan is `docs/phase-2-plan.md` (T2.0, written 10 Dec 2026): the owner approved it that day with every default of its section 11, so its tasks may start. T2.2, the Phase 2 feature spec, is written: sections 17 to 36 of `docs/feature-spec.md`, with the owner's decision of 10 Dec 2026 that fasting is not offered under 18; T2.4 has built the shared package's Phase 2 parts: measurement kinds (`measurements.ts`), temperature and glucose units, the two body fat methods (`bodyfat.ts`), a CSV reader and writer (`csv.ts`) and this app's own CSV format (`transfer.ts`), with fixtures. T2.3 has built jobs: the `jobs` table (private), the jobs queue and its dead-letter queue (binding `JOBS`) and a daily Cron Trigger in both configurations, the runner in `apps/worker/src/jobs/` (each stage run in its member's own scope, opened as a job actor; a stage delivered twice writes once), the daily sweep, the job routes to list, read and cancel, and a deploy step that makes a missing queue; see the plan's §4.5. T2.5 has built measurements on the server: `measurement_categories` and `measurements` (private), readings checked by the shared package, a once-a-day kind replaced in place, the measurements sheet's Save as one batch with an idempotency key, body fat estimates for adults only, nothing logged more than a day past the server's UTC date, `GET /check-in/:date` (the first use of `scope.query()`), and the latest body fat reaching `energyTarget()` in the day view; see the plan's §5. T2.6 has built fasting, mood, mindfulness and sleep on the server: `fasts`, `mood_entries`, `mindful_sessions` and `sleep_sessions` (private), one open fast a member (a partial unique index, so two starts racing leave one), no fast on a day the member is under 18 (`fastingOffered()` in the shared package's `checkin.ts`, with the other rules: `checkFast()`, `checkSleep()`, `isEmptyMood()`), no moment later than now, a night listed on the day it ended, an empty mood entry refused, a sleep's summaries held to the session, and the four added to `GET /check-in/:date`; see the plan's §5. T2.7 has built progress photos on the server: `progress_photos` (private), a photo uploaded as an asset of kind `photo` (JPEG, PNG or HEIC, at most 20 MB) and placed in a pose on a day, a pose replaced only when the request names the photo it replaces, a display copy and a thumbnail made in the same request with the Images binding (`IMAGES`, optional: with none or a failure the photo is shown as sent) and stripped of every metadata segment but the colour profile (`src/photos.ts`), an image served `private, no-cache`, a photo's images removed with it, the day's poses in `GET /check-in/:date`, and unplaced photo assets swept after a day; an iPhone HEIC was tried against the real binding and taken, and the binding was found to keep EXIF, hence the stripping; see the plan's §2 and §5. T2.9 has drawn Check-in's first mock screens from `apps/web/src/pages/check-in/`: Today's Check-in card (`/mock/check-in`), the weight, measurement, body fat estimate and vital sheets (`/mock/check-in/sheets`), a history (`/mock/check-in/history`), What to show and Measurement categories under More (`/mock/settings/check-in`, `/mock/settings/categories`), and both placements of decision 6 (`/mock/placement`; the shell's `trends` prop draws Trends in Goals' place, on mock screens only); none is connected before the design gate (T2.13). T2.10 has drawn the rest of Check-in from the same folder: fasting (`/mock/check-in/fasting`: starting, a fast under way, near and past its target, ending, changing, every fast), mood and energy in words with tags (`/mock/check-in/mood`), Mood tags under More (`/mock/settings/mood-tags`), mindfulness with its plain timer (`/mock/check-in/mindfulness`), sleep with a night that has stages and one that does not (`/mock/check-in/sleep`), and progress photos: a day's three poses, all photos and comparing two days (`/mock/check-in/photos`); Units gains tape, temperature and glucose, drawn only where they are given (the mock gives them; the page does once Check-in is connected). T2.11 has drawn Trends: this app's own SVG charts in `apps/web/src/ui/charts/` (bars against a goal, a line with points, a pair, stacked bars, each in `ChartFrame`, with `d3-scale` and `d3-shape`), their house style in `apps/web/DESIGN.md` under Charts, the three sleep stage tokens, and Trends from `apps/web/src/pages/trends/` at `/mock/trends` (every section, the ranges with weeks and months, Compare, the pickers, a day under a finger, nothing in the range, a section failing, needs a connection) and a section's table at `/mock/trends/table`; the shell's `trends` link now leads there on the mock screens. Nothing of it is connected before the design gate (T2.13). T2.12 has drawn the last of Phase 2's mocks, from `apps/web/src/pages/data/` and the calculation settings: Import under More (`/mock/import`: the member's imports, one open at a time), choosing a file (`/mock/import/file`), matching columns with the questions a file cannot answer, meal names and the household's saved mappings (`/mock/import/mapping`), review with bad rows, days that already have something, a range and foods (`/mock/import/review`), the job's progress, result, failure and undo (`/mock/import/job`), the export (`/mock/export`), and "Energy you use" and a measured resting energy in calculation settings, with the breakdown's new lines (`/mock/calculation/adaptive`; `CalculationScreen` draws them only when given `adaptive`, so the connected page is unchanged until T2.16's trial has been shown to the owner). Nothing of it is connected before the design gate (T2.13). T2.8 has built Trends on the server: `GET /trends/:section?from&to` for each of the nine sections, a row a day in stored units with a day of nothing a gap, the sums and means in SQL through `scope.query()` (each with its matrix case in `test/trends/trends.test.ts`), each day's goal from the day view's own `dayGoal()` with the rows in force that day, read once for the range, a range of at most ten years (`LIMITS.trendRangeDays`), `GET /trends` for the first day "All" starts on, and each section's CSV download (`/trends/:section/csv`) in this app's own format, streamed a page at a time; see the plan's §7.4. The owner passed the design gate (T2.13) on 11 Dec 2026, keeping decision 6's first placement. T2.18 has connected Check-in's weight, measurements and vitals: the card on Today (`TodayCheckIn`, from `GET /check-in/:date`, kept on the phone for today and the six days before), its sheets (`CheckInSheets`: weight, measurements with the body fat estimate on the phone through the shared `estimateBodyFat()`, vitals), the histories at `/check-in/weight`, `/check-in/measurements/:kind` and `/check-in/vitals/:kind` (with Trends' `LineChart`), What to show (`/more/check-in`) and Measurement categories (`/more/check-in/categories`) under More, and Units' tape, temperature and glucose; the settings gained those units and `checkIn` (the shared package's `checkInSettings.ts`, every field with a default), the saved cache's version is 3, and calculation settings read the latest body fat; see the plan's §6. T2.19 has connected the rest of Check-in: all eight things are offered (`CONNECTED_THINGS`); the start-a-fast, past-fast, mood, mindfulness and sleep sheets over Today (`DaySheets.tsx`); every fast and one at `/check-in/fasting?fast=<id>`, the mood and mindfulness histories, every sleep and a night at `/check-in/sleep?night=<id>`, the timer at `/check-in/mindfulness/timer` (kept on the phone only, worked out from the clock, a Web Audio tone and a wake lock where the browser has them: `timer.ts`, `timerDevice.ts`), progress photos (a day's at `/check-in/photos?day=`, all at `/check-in/photos`, comparing at `/check-in/photos/compare`), sent in two steps with their progress through `upload()` and drawn from the API's own address, never kept on the phone; Mood tags under More (`/more/check-in/mood-tags`) and Fasting's usual target in What to show; the iPhone checks (a fast overnight, an iPhone photo, the timer's tone and wake lock installed) are the owner's; see the plan's §6. T2.14 has built the importers on the server: a file uploaded as an asset of kind `import` (at most 25 MB) and the `import_csv` job (`scan` the whole file once as a stream, wait for the member's mapping unless the file is in this app's format, `read` it 512 KiB at a time by byte range, `match`, wait for review, `write` 250 rows a stage, `finish`) and `import_undo`, the rows kept in working files (assets of kind `import_work`), never in the job; the mapping questions, cell readers and row plan in the shared package's `imports.ts`; an `import_job_id` on every table an import writes; nothing written before review is accepted, rows written with IDs made when the file was read so a stage run twice writes once, days that already have something skipped unless asked, a range, foods made private, meal types and categories made as a file needs; undo of rows unchanged since, keeping a food the member has used; Try again from the stage that failed; one import open at a time; the rows not imported downloadable with each cell guarded; and saved mappings in `install_settings`, made by the owner or an admin, read by any member; see the plan's §8.3. T2.21 has connected importing: Import under More (`/more/import`), choosing a file (`/more/import/new`: refused on the phone when not CSV, empty or over 25 MB, this app's own header filling in what it holds, sent in two steps with its progress), and one import at `/more/import/:id` at the step it is on, asked again every two seconds while its job works: mapping (a unit asked only for a column matched to its field, saved mappings applied by header, and saved, renamed and deleted by the owner and admins), review worded in the member's units, writing, Stop, Try again, undo and "Import it again" from the same file (`fileId` in `GET /imports/:id`); the import views are Zod schemas (`ImportDetail`). The owner accepted T2.16's trial on 12 Dec 2026, and the adaptive setting is connected: calculation settings offer "Energy you use" and "Use my measured resting energy" from `GET /calculation-settings`, which now sends the day's inputs (the 28 days before it and the latest measured resting energy, `CalculationDayResponse`), so the phone works out the day view's breakdown with the shared `energyTarget()` (`adaptiveOfferOf()` and `withChoice()` in `pages/goals/fromServer.ts`); Today's breakdown and the settings' show the estimate's and the measured reading's lines (`breakdownFrom()`, which now takes the day); the saved cache's version is 5. The export is connected at `/more/export` (`ExportPage`), on T2.17's routes: asked again every two seconds while it is made, downloaded by a plain link to its file, deleted and replaced after asking (`e2e/export.spec.ts`). T2.17 has built the whole-profile export on the server: the `export` job (`src/jobs/export.ts`: `write` one file a stage, deflated as it is read and kept as an asset of kind `export_work`; `pack` them, and the photos when ticked, into one zip, an asset of kind `export`; `finish`), this project's own streaming zip writer (`src/zip.ts`), `Scope.writeObject()` (an object of unknown length written through R2's multipart upload, one part held), the zip's files (every CSV of this app's format, the member's own foods, `meals.json`, `settings.json`, `photos/`; `exports.ts` in the shared package), only the member's own rows, and the routes under `/exports` (one at a time; kept seven days by the sweep; "Delete now"); see the plan's §7.5. T2.20 has connected Trends: the tab bar is decision 6's on every page (Trends in Goals' place; Goals a row under More, and from Today's energy card at `/goals?from=today`), `/trends` reads each section's route for the range (with Compare, the range before), keeps the last answers dimmed while a new range loads, and holds its range and picks in the address and, while the app stays open, in memory (`state.ts`); a section's table at `/trends/:section` downloads its CSV through `download()` in `src/api/client.ts`; weight's `leadIn` is read into the smoothed line; the histories' "See in Trends" opens their kind; the CSV's iPhone check is the owner's; see the plan's §7.4. T2.16 has built the adaptive target on the server: `adaptiveEstimate()` in the shared package's `adaptive.ts` (28 days before the day, 20 that count, 6 weights over 14 days, blended by the share counted and held within 25% of the formula), calculation settings' `expenditure` and `measuredResting` (both defaulted, refused under 18), a measured resting energy used for 90 days, the window read in the day view through `dailyEnergyQuery()` and in Trends' goals the same way, the saved cache's version 4, and the trial on invented histories (`fixtures/adaptive.ts`), which the owner accepted on 12 Dec 2026; see the plan's §9. T2.22 has finished the end-to-end run and polish: the gate's week rehearsed (`e2e/week.spec.ts`: seven days of Check-in from Today, the week before imported, both read back in Trends), every Phase 2 screen and Check-in's sheets in the axe run in both themes with data on them, and the load-time guard with Check-in on Today; see the plan's §10.1. T2.23 has reviewed authorization since T1.23 (15 Dec 2026) and found nothing to fix: a queue message runs only in the scope of the member it names, the sweep holds nothing between members, and an export reads the member's own rows alone; it added probes to `test/matrix/cross.test.ts` for the IDs Phase 2's routes take in a query or a body, and `test/data/failed-statement.test.ts`, which holds that a failed statement's error says none of the values bound to it (the Worker logs such an error as it is, so `data/core` never turns on the database library's `paramsInErrors`); see the plan's §12, As built. Every Phase 2 task is built. The plan was amended the same day for a fresh start, because the household has no history in its old instance worth bringing: no history import, no ten sampled dates and no move (its conflict 11; T2.1, T2.15, T2.24 and T2.26 are dropped), and the owner approved the amendment that day: the app stays on the address it has, and the gate is the one in its section 10. Do not build Phase 2 from `docs/later-phases.md`. Phase 0: T0.1 to T0.20 are built, and the owner passed its gate on 2 Dec 2026 (T0.14) with a passkey sign-in on the production address. Phase 1: T1.1, the feature spec (`docs/feature-spec.md`), is written, and T1.2 to T1.5 draw its screens. T1.2 has drawn Today and All nutrients at `/mock/today`, in every state, from `apps/web/src/pages/today/`, T1.3 Add food, the log sheet and scanning at `/mock/log` and `/mock/scan`, from `apps/web/src/pages/log/`, T1.4 the Foods place, the food editor and meals at `/mock/foods`, `/mock/food`, `/mock/food-editor`, `/mock/meal` and `/mock/meal-editor`, from `apps/web/src/pages/foods/`, and T1.5 Goals, the weekly plan, calculation settings, the first-run profile and the Food and units settings under More at `/mock/goals`, `/mock/goal-editor`, `/mock/weekly-plan`, `/mock/calculation`, `/mock/first-run` and `/mock/settings/...`, from `apps/web/src/pages/goals/` and `apps/web/src/pages/settings/`; the owner passed the design gate (T1.6) on 2 Dec 2026, approving the four mocks with one change, plural portion names (a portion's `plural`, stored, with `pluralOf()`'s guess in the editor), so their screens may now be connected. On the server, T1.7 to T1.10 are built, in one pull request: profiles, settings and weight; the household food library with its search index, favourites and the household library kind in the policy table; the two food providers; and meal types, diary entries, the day view and copying a day. T1.11 has built meals: a meal's items as a JSON list on the meal, meals in the household library like foods, starred meals, and logging a meal as one group of entries with an idempotency key. T1.12 has built water containers: a member's own, at most 20, each logged at its volume times what it counts as, worked out once when the entry is logged, and listed with the day's water; the water goal comes with T1.14's goals. T1.13 has built the energy target: `energyTarget()` in the shared package's `energy.ts`, the five resting-energy formulas from their publications, activity, the goal modes, the safety floor, a typed goal, the under-18 rules and macros, one pure function the server and the screens share. T1.14 has built goals: the usual goal and a day's goal (`goal_sets`), presets and the weekly plan as dated versions, dated calculation settings checked against the under-18 rule, and custom nutrients, the member's alone; the day view gives the day's goal, where it came from, its energy target with the breakdown and the macros in grams. T1.15 has connected Today: `/today` (with `?date=`) and `/today/nutrients` on the member's own data, through query keys that begin with their ID; the coach's line is `coach()` in the shared package's `coach.ts`; Undo after deleting an entry is `POST /diary-entries/restore`, which puts it back as it was. Under 10 a typed energy goal is used as typed (the owner's decision of 2 Dec 2026). T1.16 has connected Add food: `/log` (with `?date=` and `?meal=`), Recent, Favourites and Meals, the library searched as the member types, the providers asked only on "Search online", and the log sheet; a provider's food is saved only when it is logged, saved or starred. T1.17 has connected scanning: `/log/scan` reads EAN-13, EAN-8, UPC-A and UPC-E on the phone with a WebAssembly reader (`barcode-detector` over `zxing-wasm`, its `.wasm` served from the app's own address; iOS Safari has no built-in reader), looks the number up in the library then Open Food Facts, and compares Other sources; typing the number always works. Its phone check on an iPhone is the owner's. T1.18 has connected the Foods place: the library at `/foods`, a food at `/foods/:id`, the food editor (`/foods/new`, `/foods/:id/edit`, `/foods/:id/copy`), and a meal, its log sheet and the meal editor under `/meals`, on the member's own data; leaving an editor with changes asks first (`useLeaveGuard()`), and a conflict starts the editor again from the server's version. The food providers' USDA key and contact can be saved in the app by the owner or an admin (`install_settings`, the key sealed with `AUTH_SECRET`); the screen, **More** > **Food providers** (`/more/providers`, `ProviderSettingsPage`), is connected. T1.19 has connected Goals: `/goals`, the goal editor (`/goals/edit`, with `?date=` for one day's goal from Today), presets (`/goals/presets/new`, `/goals/presets/:presetId`), the weekly plan (`/goals/plan`), calculation settings (`/goals/calculation`), whose breakdown is worked out on the phone with the shared `energyTarget()` on the day view's inputs as each setting changes, and the first-run profile (`/welcome/profile`), which the passkey prompt after signing up now leads to; every save names the phone's today as the day it applies from. T1.20 has connected the Food and units settings under More: Profile (`/more/profile`; the time zone saved with `PATCH /api/v1/me`, the member's own row only), Units, Meal types (with `GET /meal-types/:mealTypeId/entries` before deleting one), Nutrients and Water containers; units change only how stored values are shown. T1.21 has made the app installable and readable offline: a hand-written service worker (`apps/web/src/sw.ts`, built by `vite-plugin-pwa`) keeps the app's own files and never an API answer or a navigation's page, and the query cache is saved on the phone (`src/api/persist.ts`), the member's own answers only, so the shell, Today and the six days before open with no connection; its iPhone install check is the owner's. T1.22 has finished the end-to-end run: a full day logged through the app at a phone's size in Chromium and WebKit, axe on every screen and Today's sheets in both themes, and the load-time guard (Today with a full day on an imitated slow phone, within 12 seconds on a first visit and 6 once installed, in Chromium). T1.23 has reviewed authorization since T0.13 and fixed every finding (issues #58 to #66): in another member's meal an item the member cannot open has no name; an entry links only to a food the member can see; every repository write calls `scope.mustWrite()` first; a fresh idempotency key fails a racing batch; API answers say `no-store`; the phone saves only the signed-in member's answers, and signing out needs a connection. What Phase 0 built: the workspace, the root Wrangler file, a Worker with a health route, `pnpm dev`, the Vitest projects, the CI workflow, the deploys to staging and production, the shared package's foundations (`LIMITS`, local dates and time zones, units and their display rounding, the nutrient list, and the first fixtures), the database foundations (Drizzle, the `data/core` skeleton and the four guards that keep the database inside it), the sign-in spike's report (`docs/spikes/sign-in.md`), and sign-in and members: the sign-in middleware with its session and dev providers, `members` and `invitations`, invitation-only sign-up, reset links, the rate limit, the same-origin check, `GET /api/v1/me` and the admin routes; and the authorization layer: the policy table, `openProfile()` and its scopes, `systemScope()` and `adminScope()`, the route guard, `idempotency_keys`, `water_entries` with its repository and routes, and the permission matrix; and large records in R2: `assets`, uploaded in two steps and checked against a declared size and SHA-256, served with headers that never show HTML or SVG inline, the bucket reached only through a scope; and the product brief and visual direction: `PRODUCT.md`, the owner's choice of the category standard with Apple Health and Fitness as the bar, `apps/web/DESIGN.md`, the tokens and their contrast test; and the shell and the Phase 0 mock screens at `/mock`; and the sign-in screens on the real thing (T0.12): the approved screens connected through `api()`, TanStack Query and the sign-in library's client, the owner's sign-up on an empty install (`GET /api/v1/install`), the manifest and icons, and the end-to-end run in Chromium and WebKit with an axe check. The household screens (T0.16, approved: members, invitations, inviting someone, a member's reset link, role and sign-in) and the reset-password screen are connected (T0.17), for the owner and admins under More. Each member sees only their own data (the owner's decision of 1 Dec 2026), so the shell has no profile switcher, and T0.15 took family sharing out of the server: `openProfile()` opens only the actor's own profile, `/me` lists only it, and grants, their permissions and family audit rows are gone. T0.18 dropped `family_grants` and `audit_events`, a release after T0.15 reached production. T0.13's review of the authorization layer is done and every finding is fixed: sign-up no longer says whether an address is a member's; every reset link is recorded in `password_resets` and `/me` lists it to its member; a read-only credential writes nothing on any route; `pnpm check:data` holds repositories and scope makers by name; asset content is checked with the server before each use; and invitation tokens stay out of request paths. The reset notice the member sees is drawn (T0.19, approved) and connected (T0.20): a band on every screen until "Got it" on that phone, and "Password resets" under More.** When a pull request changes a command, a path or a rule below, it updates this file in the same pull request, and this paragraph says which tasks are built.

## Read first

- `docs/build-plan.md` is the owner's design doc: scope, architecture, the eight phases and their gates, risks and ground rules. If something in it conflicts with a fact you can verify, stop and say so; do not work around it quietly.
- `docs/implementation-plan.md` covers Phases 0 and 1: what was checked, the authorization layer, sign-in, the data model, and the task list (T0.1 to T0.14, T1.1 to T1.24). Its "Decisions" tables record what the owner has decided. **Those decisions are made; do not reopen them.** Where one amends the build plan, it wins. Its open questions each have a default to build on.
- `docs/feature-spec.md` says how each screen behaves: its states, its rules and the owner's decisions. Sections 1 to 16 are Phase 1 (decisions of 2 Dec 2026); sections 17 to 36 are Phase 2 (T2.2, decisions of 10 Dec 2026), whose Defaults the owner sees at T2.13; sections 37 to 58 are Phase 3's first half, strength (T3.1, decisions of 21 Dec 2026), whose Defaults the owner sees at T3.12. Read the sections for the screen you are building. What it marks "Decided" is not reopened; what it marks "Default" is changed only by the owner, at the design gate or when asked.
- `docs/phase-2-plan.md` covers Phase 2 (check-in, Trends, importing, the adaptive target, jobs, the move): its task list is T2.0 to T2.26, less the four dropped by the amendment of 10 Dec 2026 (no history is imported, and the app does not move). The owner approved it on 10 Dec 2026; its section 11 records the decisions, which are not reopened.
- `docs/phase-3-plan.md` covers Phase 3 (training: the exercise library, strength, logging with no connection, timers, activities from files, Trends and the energy target): its task list is T3.0 to T3.31. The owner approved it on 21 Dec 2026; its section 13 records the decisions, which are not reopened.
- `docs/later-phases.md` outlines Phases 2 to 7. It is not a task list. Do not build from it; each phase gets its own plan first.

## How to work

- One task from the implementation plan per pull request into `main`. Put the task ID in the title, for example `T0.8 The authorization layer`.
- A task is done when its acceptance checks in the plan pass. Say which you ran and which you could not.
- Stay inside the current task and phase. A missing Phase 2 feature is not a bug in Phase 1.
- If a task changes the data model, the shared package, the API or a rule below, update `docs/implementation-plan.md` in the same pull request, under an "As built" note in the section it touches.
- Tasks marked "needs owner" stop at the step you cannot do. Say exactly what the owner must do, and do not guess a value.
- Decisions are the owner's. Raise one with the options and a recommendation; never make one silently.
- No screen is connected to data before the owner has approved its mock screen. Server work with no screen does not wait.
- Check Cloudflare and library specifics against the live docs before relying on them. Package names and limits moved several times during planning; the plan's first table says what was verified and when.
- The household's Recipeflare repository (`ambient-home-systems/maverick-recipeflare`, public, the owner's own code) uses the same stack. Port its scripts, workflows and patterns where the plan says to; read it before inventing something it already solved.

Stop and ask before any of these:

- Loosening a table's entry in the policy table, or adding a query outside `apps/worker/src/data/`.
- Copying anything from SparkyFitness.
- Committing a hostname, an ID, an email address or any other household detail.
- Starting a task past the current phase's gate.

## Layout and commands

The full layout, as planned, is in the implementation plan's section 2. What exists so far:

```text
wrangler.jsonc          Worker config at the repo root; names resources (D1 `DB`, R2 `BLOBS`, the queue `JOBS`, the
                        Images binding `IMAGES`) and the daily cron, never IDs or hostnames
vitest.config.ts        Names the four test projects; each has its own vitest.config.ts
.github/workflows/      ci.yml: the checks, then a staging deploy on main; deploy.yml: deploys by hand
apps/worker/            The Worker: Hono API under /api/v1
  src/index.ts          The Worker's default export: fetch, queue (jobs) and scheduled (the daily sweep)
  src/app.ts            createApp(): middleware order and every route mount
  src/http.ts           errorBody(), the shared error body
  src/blobs.ts          What a stored file is, from its first bytes, and the headers it is served with; no R2 code
  src/photos.ts         A progress photo's two copies with the Images binding, and `stripJpegMetadata()`; no R2 code
  src/zip.ts            A zip written as a stream (T2.17): stored and deflated entries, CRC-32; no R2 code
  src/auth/             Sign-in: the library's options (options.ts), its settings (settings.ts), createAuth() and
                        authFor() (index.ts), the middleware (middleware.ts), the providers (session.ts, dev.ts),
                        the sign-up and session checks (gate.ts), invitation tokens (tokens.ts), AppEnv (types.ts)
  src/routes/           One file per resource: me.ts (and the member's own time zone), admin.ts, invitations.ts, install.ts, water.ts (water
                        entries and containers), assets.ts,
                        profile.ts (profile, settings, weight), foods.ts (foods, favourites), diary.ts (days,
                        entries, meal types), meals.ts (meals, logging one, starred meals), goals.ts (goals,
                        a day's goal, presets, the weekly plan, calculation settings, custom nutrients),
                        providers.ts (online food search, no profile data; Open Food Facts' text search is Search-a-licious),
                        jobs.ts (a member's jobs: list, read, cancel), measurements.ts (measurement
                        categories, readings, the sheet's Save, a day of Check-in), checkin.ts (fasts,
                        mood entries, mindfulness and sleep sessions), photos.ts (progress photos, their copies and images),
                        trends.ts (a route a Trends section, and its CSV download, T2.8),
                        training.ts (own exercises, exercise settings, routines, plans, T3.6),
                        workouts.ts (the one write, a range of days, an exercise's history, records and
                        last workouts, T3.7),
                        catalog.ts (the exercise catalog: reading it, and the import for the owner and admins, T3.5),
                        imports.ts (a member's imports and the install's saved mappings, T2.14; the admin's
                        routes for saved mappings are in admin.ts), exports.ts (the member's export, T2.17);
                        profiles.ts holds openProfileScope (the middleware) and profileRoute() (the guard)
  src/data/index.ts     What the rest of the Worker may import from the data layer
  src/data/core/        The only code that touches D1 and R2: schema.ts (Drizzle tables), database.ts, bindings.ts,
                        policy.ts (who may read and write each table), scope.ts (openProfile(), the scope and
                        its helpers), system.ts (systemScope(), adminScope()), errors.ts, auth-adapter.ts (the
                        sign-in library's way in), auth-schema.ts (its tables, generated), members.ts and
                        install-settings.ts (the food providers' key, sealed, and contact), catalog.ts (the
                        catalog writer: the one way to write the exercise catalog, T3.5)
  src/data/repos/       One file per group of profile tables; every function takes a scope: water.ts (entries,
                        containers), assets.ts,
                        profile.ts, foods.ts (the library, its search, favourites), diary.ts (meal types, entries, the day),
                        meals.ts (meals and their items, logging a meal, starred meals, deleting a food),
                        goals.ts (dated goals, preset versions, the plan, calculation settings, which goal a
                        day uses), nutrients.ts (custom nutrients, and keeping them the member's own),
                        jobs.ts (jobs: making, claiming and ending a stage, failing, cancelling, the stuck sweep),
                        measurements.ts (categories, readings, the sheet's Save, a day of Check-in, body fat on a day),
                        fasts.ts, mood.ts, mindfulness.ts, sleep.ts (T2.6), and checkin.ts (what they share:
                        their refusals, the birth date on a day), photos.ts (progress photos: placing,
                        replacing, the copies, the sweep of unplaced ones, T2.7), trends.ts (Trends' sections
                        and the rows of each CSV download, T2.8), imports.ts (an import's files, checking and
                        preparing its rows, their writes, the days already there, what it wrote, undo, T2.14),
                        exports.ts (what an export reads: own foods, meals, settings, photos; its assets, T2.17),
                        training.ts (own exercises, exercise settings, routines, plans, the plan on a day, T3.6),
                        workouts.ts (a workout's one write through `upsertNewer()`, its summaries and copies
                        through `derive()`, workouts read back, history, records, last workouts, T3.7),
                        catalog.ts (the exercise catalog read: its short form, one exercise, a picture, the sources, T3.5)
  src/jobs/             Jobs (T2.3): runner.ts (the message, the job actor, asJobMember(), the queue handler),
                        handlers.ts (each kind's handler), queue.ts (the runner's tools, queueJob()), sweep.ts;
                        imports.ts (T2.14: the `import_csv` and `import_undo` handlers); export.ts (T2.17);
                        catalog.ts (T3.5: the `catalog_import` handler)
  src/providers/        Food providers (T1.9): openFoodFacts.ts, usda.ts, shared.ts; each takes `fetch` and maps
                        to this app's shape. Exercise sources (T3.5): freeExerciseDb.ts, wger.ts, exercises.ts
  migrations/           One folder per migration, as drizzle-kit writes them; applied by Wrangler
  drizzle.config.ts     drizzle-kit's config, for `generate` and `check` only
  auth.config.ts        The sign-in library's config for its CLI, for `pnpm auth:generate` only
  test/                 Worker tests, run in workerd against the real migrations; their own tsconfig.json
  test/matrix/          The permission matrix: the cast (the owner, and everyone else, who gets nothing), a case
                        per table (cases.ts), the route table
                        (routes.ts), and the policy snapshot (policy.snapshot.txt)
PRODUCT.md              The product brief: who the app is for, its voice, what it must not become
apps/web/               Vite React app; builds to apps/web/dist, served by the Worker as static assets
  DESIGN.md             The design system the owner chose (T0.10): read it before building any screen
  index.html, public/   The page's head (theme colours, the manifest, the home screen icon) and the icons; the
                        PNGs are drawn from public/icon.svg by scripts/make-icons.mjs
  src/router.tsx        The route table: the app's pages (sign-in, invitation, the places, More), the mock screens
                        under `/mock`; pages that use the sign-in library load on demand
  src/api/              client.ts (`api()`, the one fetch to our API, and `upload()`, the one `PUT` of a file's bytes with
                        its progress, T2.19; `download()`, a file the API answers, T2.20), checkIn.ts (Check-in's queries and writes, T2.18; fasts, mood, mindfulness,
                        sleep and photos, sending a photo in two steps, T2.19), trends.ts (Trends' sections
                        and their CSV, T2.20), imports.ts (importing: the member's imports, one import,
                        saved mappings, sending a file, each step, T2.21), exports.ts (the member's export,
                        making and deleting it, its file's address, T2.17),
                        auth.ts (the sign-in library's client and
                        every call the app makes to it), queries.ts (TanStack Query: the cache, keys, hooks),
                        today.ts (Today's queries and writes), log.ts (Add food's queries and writes),
                        foods.ts (a food, a meal, the editors' writes, logging a meal),
                        goals.ts (goals, presets, the plan, calculation settings, the profile, weight),
                        settings.ts (settings, meal types, custom nutrients, containers, the time zone),
                        session.ts (whether a request found the session ended), useOnline.ts,
                        persist.ts (the query cache saved on the phone, T1.21)
  src/sw.ts, src/sw/    The service worker (T1.21): sw.ts, built to /sw.js; rules.ts (what it answers and keeps);
                        register.ts
  src/theme/            Light or dark from the phone's setting, set before the first render
  src/shell/            The frame: AppShell (bands, large title, the member's initial, tab bar), TabBar,
                        PlainFrame (screens with no navigation), SignedInFrame (the shell fed from `/me`, which
                        sends someone not signed in to the sign-in screen)
  src/ui/charts/        Trends' charts (T2.11): ChartFrame (axes, the mark, touch and keys), BarChart, LineChart,
                        RangeBarChart, StackedBarChart; geometry.ts (scales, slots, paths), drawn as SVG
  src/ui/               Shared components: Button, AppLink (a link to a `Target`), Card, Field, Select, Segmented, Switch, ChoiceList, ChooseFile, Notice,
                        Sheet, Skeleton, ScreenProblem, CopyButton, ShareLink (a link to hand over)
  src/pages/            Screens, given everything as props, and the pages that feed them (`*Page.tsx`): sign-in/,
                        account/ and household/ (for the owner and admins; roles.ts says who may manage whom;
                        ProviderSettingsScreen, the food providers' settings);
                        today/ (T1.2): TodayScreen, its cards and sheets, types.ts (the shape Today is given),
                        reading.ts (what an entry comes to, totals, a reading against a goal), format.ts;
                        TodayPage (T1.15) and fromDay.ts (the day view mapped to that shape);
                        log/ (T1.3): AddFoodScreen, LogSheet, ScanScreen, OtherSourcesSheet, types.ts,
                        logging.ts (the suggested meal, the first amount, comparing sources, barcodes);
                        AddFoodPage (T1.16) and fromLibrary.ts (the library and providers mapped to choices);
                        ScanPage, scanner.ts (the reader) and camera.ts (T1.17); useLogSheet.ts (the log sheet's
                        work and the meal and day, shared by Add food and scanning);
                        foods/ (T1.4): LibraryScreen, FoodScreen, FoodEditorScreen, MealScreen and its log sheet,
                        MealEditorScreen, types.ts, meals.ts (totals, depth, the energy check, reading a draft);
                        the pages (T1.18): LibraryPage, FoodPage, FoodEditorPage, MealPage, MealEditorPage,
                        FoodsRoute; fromServer.ts (the server's foods and meals mapped, drafts to requests),
                        shared.ts (units, refreshing, the addresses), useLeaveGuard.ts (asking before leaving);
                        goals/ (T1.5): GoalsScreen, GoalEditorScreen, WeeklyPlanScreen, CalculationScreen,
                        FirstRunScreen, BodyFields, types.ts, goals.ts (age, under 18, what a formula needs,
                        percent into grams, ranges); the pages (T1.19): GoalsPage, GoalEditorPage, WeeklyPlanPage,
                        CalculationPage, FirstRunPage, GoalsRoute; fromServer.ts (dated rows mapped, the live target,
                        `datedRow()`), useGoalsData.ts, links.ts; settings/ (T1.5): the five Food and units screens, and SettingsPages.tsx (T1.20), their pages;
                        check-in/ (T2.9): CheckInCard, the sheets (WeightSheet, MeasurementsSheet,
                        EstimateSheet, VitalsSheet), HistoryScreen, CheckInSettingsScreen, CategoriesScreen,
                        types.ts, format.ts (local times and moments too: `localOf()`, `momentOf()`), ranges.ts
                        (a typed number into its stored unit, checked against `MEASUREMENT_KINDS`' ranges);
                        T2.18, connected: TodayCheckIn (the card on Today), CheckInSheets (the sheets on real
                        data), HistoryPage, CheckInSettingsPages, CheckInRoute, fromServer.ts (the server's
                        Check-in mapped, and What to show back to the settings), HistoryChart (Trends' LineChart);
                        T2.10: FastingScreens, MoodScreens (and Mood tags), MindfulnessScreens (the timer),
                        SleepScreens, PhotoScreens, ListParts; T2.19, connected: DaySheets (fasting, mood,
                        mindfulness and sleep sheets), DayPages (fasts, histories, a night, the timer), PhotoPages,
                        timer.ts (the timer from the clock, kept on the phone), timerDevice.ts (tone, wake lock);
                        training/ (T3.9): TrainingScreen (the place), MuscleDiagram, format.ts (weights lifted,
                        times, distances, a planned set in a line, `filterExercises()`), types.ts; library/
                        (LibraryScreen, ExerciseChooserSheet, ExerciseScreen, ExerciseEditorScreen), routines/,
                        plans/, more/ (Exercise library and Credits); T3.11: TimerScreens (the timers' kinds,
                        set-up, running, result, logged, a routine's panel), TrainingSettingsScreen (Training
                        settings and its plates);
                        trends/ (T2.11): TrendsScreen, TableScreen, types.ts (the rows a day it is
                        given), trends.ts (ranges, grouping by week and month, means, the smoothed line),
                        sections.ts (each section's charts, headlines and summaries), tables.ts;
                        T2.20, connected: TrendsPage, TablePage, TrendsRoute, state.ts (the range and picks,
                        in the address and remembered), fromServer.ts (kinds and nutrients for the pickers),
                        saveFile.ts (a downloaded file saved);
                        data/ (T2.12): ImportScreens (the Import screen, choosing a file, mapping,
                        review, the job and undo), ExportScreen, types.ts (what each is given);
                        T2.21, connected: ImportPages (each step on real data), ImportRoute, fromServer.ts
                        (the server's import mapped, a saved mapping applied, answers and saved mappings back);
                        ExportPage and exportFromServer.ts (the export on real data)
  src/mock/             The /mock harness: each screen fed fixtures, in each of its states (`?scene=`);
                        today.ts, log.ts, foods.ts, goals.ts, checkIn.ts, trends.ts, yourData.ts and training.ts hold the invented days, foods, meals, goals, check-ins, history, imports and adaptive targets
  src/styles/           tokens.css (every colour, size and radius, light and dark), app.css (Tailwind theme from
                        the tokens), and their tests: contrast in both themes, and no stray colour in a component
  src/strings/          Every word the app shows, in one place; nutrients.ts names each nutrient and unit
packages/schema/        @fitnessflare/schema: Zod schemas and types shared by the API and the web app
  src/primitives.ts     LIMITS (every size cap), Timestamp, Name, Note, the error body
  src/dates.ts          LocalDate, LocalTime, TimeZone, day arithmetic, localDateIn() and localDateOf()
  src/units.ts          Units of mass, volume, length and energy; convert(), display rounding, formatAmount();
                        temperature and blood glucose, each with its own converter (T2.4)
  src/nutrients.ts      The nutrient list: keys, units, default goal directions; kcal per gram
  src/profile.ts        The profile and settings (the US set for a new member); weight.ts, a day's weight
  src/checkInSettings.ts Check-in's part of the settings: the eight things, the kinds on, fast target, mood tags (T2.18)
  src/food.ts           Foods, portions, measures, provider foods, and the arithmetic of an amount (basisFactor())
  src/diary.ts          Meal types, diary entries, the day, copying a day
  src/meal.ts           Meals, their items (a food or an inner meal), logging a meal
  src/energy.ts         The energy target (T1.13): the formulas, calculation settings, the floor, under 18, macros;
                        the adaptive figure and a measured resting energy (T2.16)
  src/adaptive.ts       The adaptive estimate of energy used, from 28 days of food and weight (T2.16)
  src/goals.ts          Goals, presets, the weekly plan, stored calculation settings, custom nutrients (T1.14)
  src/coach.ts          The coach's line on Today (T1.15): one finding, and a recent food to suggest
  src/measurements.ts   Measurement kinds (T2.4): stored units, ranges, once a day or several, checking a reading;
                        the categories, readings and Check-in day of the API, `isAhead()` (T2.5)
  src/bodyfat.ts        Body fat estimated by Hodgdon and Beckett's and Deurenberg's methods (T2.4)
  src/training.ts       Training's lists, exercise references, own exercises, routines, plans, the workout's one write
                        (`PutWorkoutRequest`, `rev`), training settings and the step (T3.4)
  src/strength.ts       The one-rep estimate (Epley, Brzycki), volume, records, the plate calculator, warm-ups (T3.4)
  src/progression.ts    The suggestion for each planned work set: a case and its numbers, never words (T3.4)
  src/timers.ts         Training's timers: their shapes, results, and a timer's state from the clock (T3.4)
  src/workouts.ts       Workouts read back (T3.7): a range of days, an exercise's history, its records with where
                        each was made, the last workouts of a workout's exercises with their bests
  src/catalog.ts        The exercise catalog (T3.5): the sources' addresses and Free Exercise DB's commit, the read
                        routes' answers, the import's progress, counts and view
  src/checkin.ts        Mood levels and tags, mindfulness kinds, sleep stages (T2.4); the rules and API of fasts,
                        mood, mindfulness and sleep (T2.6)
  src/csv.ts            The CSV reader, a chunk at a time, and writer; the formula guard (T2.4)
  src/transfer.ts       This app's CSV format: the nine files, their columns and row schemas (T2.4)
  src/trends.ts         Trends' sections, their queries and answers, the file each downloads (T2.8)
  src/photos.ts         Progress photos (T2.7): poses, the types taken, the copies' sizes, the API's schemas
  src/exports.ts        The whole-profile export (T2.17): the zip's files, its names, the routes' shapes
  src/imports.ts        Importing (T2.14): matching headers, the mapping's questions, the scan, reading cells
                        (dates, times, moments, numbers) and a row through a mapping, why a row is refused,
                        the import routes' requests and answers, saved mappings
  src/fixtures/         Invented data for tests and mock screens, at @fitnessflare/schema/fixtures only; adaptive.ts
                        holds the adaptive target's trial: invented histories from a known expenditure (T2.16); sample.ts,
                        weeks of invented days for trying the app by hand (`pnpm sample-data`)
scripts/                Node scripts behind the root package scripts, and their tests (the `scripts` project);
                        e2e-server.mjs serves the end-to-end run, make-icons.mjs draws the icons, sample-data.mjs writes the sample history
e2e/                    The end-to-end run (Playwright): the owner's set-up, the passkey story, password and
                        authenticator app, the household, Today, Add food, scanning, the Foods place, Goals and the settings on real data, Check-in, Trends, importing a file, reading offline, a full day, a week (Check-in, a file in, Trends), axe on every screen in both themes, the load-time guard; playwright.config.ts is at the root
docs/                   Plans, the feature spec (Phases 1 and 2, and Phase 3's strength half), spike reports, operations.md (every deploy setting, by name), and design/ (the
                        T0.10 sketches)
```

Run from the repository root. Needs Node 22.12 or later and pnpm 10 (`corepack enable` picks the pinned version).

| Command | Does |
| --- | --- |
| `pnpm install` | Install dependencies |
| `pnpm dev` | Worker (`wrangler dev --local`, port 8787) and web app (Vite, port 5173) together. Open `http://localhost:5173`; Vite proxies `/api` to the Worker, so the app and the API share one origin. No Cloudflare account is needed. Sign-in needs `.dev.vars`: copy `.dev.vars.example`; its `AUTH_MODE=dev` lines skip signing in, on localhost only, and `DEV_CREDENTIAL=read-only` makes that sign-in read-only. Wrangler loads only the `secrets.required` names from `.dev.vars`, so `pnpm dev` and `pnpm dev:worker` start Wrangler through `scripts/dev-worker.mjs`, which passes `AUTH_MODE`, `DEV_MEMBER_EMAIL` and `DEV_CREDENTIAL` on as `--var` flags; a bare `wrangler dev` ignores them |
| `pnpm dev:worker` | The Worker alone (`wrangler dev --local` through `scripts/dev-worker.mjs`, port 8787). Extra arguments go to Wrangler. Set `APP_ORIGIN=http://localhost:8787` in `.dev.vars` when using it without Vite |
| `pnpm build` | Build the web app into `apps/web/dist` |
| `pnpm lint` | Biome lint and format check. `pnpm format` applies fixes. Markdown is not formatted |
| `pnpm typecheck` | Regenerate the Worker's types, then run TypeScript in every package, the Worker's tests and `scripts/` included |
| `pnpm test` | Run the four Vitest projects once: `schema` in Node, `worker` in workerd through `@cloudflare/vitest-plugin`, `web` in happy-dom, `scripts` in Node (the database guards, tried against a bad route). `pnpm test:watch` keeps them running. `pnpm vitest run --project worker` runs one |
| `pnpm db:generate --name <what_changed>` | Generate a migration from a change to `apps/worker/src/data/core/schema.ts`. Add `--custom` for a hand-written one |
| `pnpm db:check` | Fail if the schema has a change with no migration, or the migration folders disagree |
| `pnpm db:migrate:local` | Apply the migrations to the local database that `pnpm dev` uses. Run it after pulling a new migration |
| `pnpm auth:generate` | Regenerate the sign-in library's tables into `apps/worker/src/data/core/auth-schema.ts` after changing its options or version; then `pnpm db:generate` |
| `pnpm e2e` | The end-to-end run: builds the app, serves it from a local Worker with an empty database and the app's own sign-in (`scripts/e2e-server.mjs`, port 8799), and drives it at a phone's size in Chromium and WebKit. `pnpm e2e --project=setup --project=chromium` runs Chromium alone. Needs Playwright's browsers (`pnpm exec playwright install chromium webkit` on a machine without them) |
| `pnpm sample-data` | Write the sample history (`packages/schema/src/fixtures/sample.ts`): 42 invented days ending yesterday, one CSV a kind in this app's own format (diary, water, weight, measurements, sleep, mood, fasts, mindfulness), into `sample-data/` (git-ignored), for importing by hand under More > Import on a development or staging install. `--end YYYY-MM-DD`, `--days`, `--zone` and `--out` change it; the same options write the same files |
| `node scripts/make-icons.mjs` | Draw the PNG icons from `apps/web/public/icon.svg` after changing it; commit what it writes |
| `pnpm check:data` | Fail if Worker code outside `src/data/core/` reaches the database or the bucket (`orm`, `bucket`, `systemOrm` and `systemBucket` included, by name), a file not on its list names a scope maker (`systemScope`, `adminScope`, `openProfile`, `openCatalogWriter`, imports included), anything but the sign-in middleware sets the actor, or code outside `src/jobs/` names the `JOBS` queue; prints where each is allowed |
| `pnpm vitest run --project worker test/matrix/policy.test.ts -u` | Rewrite the policy snapshot after an intended change to `policy.ts`. The diff is what the owner reads |
| `pnpm run deploy` | Build, apply migrations and deploy production; `pnpm run deploy:staging` for staging. Add `--dry-run` to bundle without contacting Cloudflare. Normally run by GitHub Actions; see `docs/operations.md`. Not `pnpm deploy`, which is a different pnpm command |
| `pnpm types` | Regenerate `apps/worker/worker-configuration.d.ts` from `wrangler.jsonc`. The file is git-ignored; run this after changing bindings |

To see the built app served by the Worker alone, as in production: `pnpm build`, then `pnpm dev:worker`, then open `http://localhost:8787`.

CI (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`: install with a frozen lockfile, `pnpm lint`, `pnpm typecheck`, `pnpm db:check`, `pnpm check:data`, `pnpm test`, `pnpm build`, then `pnpm run deploy --dry-run` for production and for staging, which bundles the Worker without contacting Cloudflare, then `pnpm e2e`. On a push to `main` it then deploys staging. Production deploys only when the owner starts it from the Actions tab, from `main` only. Run the same commands locally before pushing. A test file goes beside what it tests (`*.test.ts` in `src/` for `schema` and `web`, `apps/worker/test/` for `worker`, `scripts/` for `scripts`); the end-to-end run's specs are in `e2e/`.

## Rules that are easy to break

### Authorization

This is the rule that matters most. A mistake here shows one family member's health data to another.

- Only `apps/worker/src/data/core/` touches the database. Routes, jobs and tools call repository functions from `apps/worker/src/data/index.ts`, and every one takes a scope.
- Routes are given the Worker's bindings without `DB` or `BLOBS`: they get `c.env.database`, a token with no methods that only `data/` can turn into queries or reach the bucket with. Four guards hold this, and none is loosened to make a change pass: Biome refuses an import of `drizzle-orm/d1`, `data/core` or the `env` of `cloudflare:workers` outside `src/data/`, and of `authAdapter` outside `src/data/` and `src/auth/`; the types refuse `c.env.DB`; `pnpm check:data` refuses database calls outside `data/core/`; and the permission matrix in `apps/worker/test/matrix/`.
- R2 objects are reached only through a scope's `putObject`, `writeObject` (in parts, T2.17), `getObject` and `removeObject`, which check the table's right and derive the key from the scope's own profile (`<table>/<profile ID>/<row ID>`). Never build a key elsewhere or hand a route the bucket. The one exception is the catalog's pictures (T3.5), nobody's, under `catalog_exercise_images/<id>`: read through a scope's `catalogObject()`, written only by the catalog writer.
- The exercise catalog (`catalog_exercises`, `catalog_exercise_images`; T3.5) is the policy's `catalog` kind: every member reads it through their scope's `catalog()` or `catalogFields()`, and no scope writes it. Only the catalog writer in `data/core/catalog.ts` writes it, made by `openCatalogWriter()` for the owner or an admin, which only `src/jobs/runner.ts` calls, for a `catalog_import` job, after reading the member again; a handler gets it as `tools.catalog` and never sees a system scope. Nothing of any member's goes into the catalog.
- A scope is made only by `openProfile()` (or `adminScope()` and `systemScope()` for system tables). Never build one by hand, and never pass a member ID to a repository in place of a scope. `pnpm check:data` lists the files allowed to call each; adding one is a change a reviewer must see.
- A repository function that writes calls `scope.mustWrite(table)` before anything else, so a read-only credential is refused even where nothing would be written (T1.23). `test/data/read-only.test.ts` lists every one and fails on a writing export it does not know.
- A repository reaches rows only through the scope's helpers (`rows`, `insert`, `insertMany`, `update`, `remove`, `removeMany`, `upsertNewer`, `query`, `derive`; the two `Many`s and `upsertNewer` keep to the 100-parameter cap) and writes through `scope.write([...])`, one batch. It never calls `.batch(` itself. `scope.query()` is for what the others cannot express, and `scope.derive()` (T3.7) for setting a column to a value worked out in SQL from the profile's rows in the same batch; each use of either says why, applies `own()` to every table it names, and has its own matrix case.
- A workout's three tables (T3.7) are written only through `upsertNewer()`, by `PUT /workouts/:id`: a row is replaced only by one with a higher `rev`, deleting is a change (`deleted_at`) and never a removal, and an ID that is anyone else's fails the whole batch (`IdTaken`, 409 `id_taken`). Nothing that lists, sums or works out a record reads a deleted workout, exercise in a workout or set.
- A household library table (so far `foods`, `meals` and `exercises`) is read through `scope.library()` and `scope.search()`, which add the household's rows to the profile's own; every write helper still reaches the profile's own rows alone. A full-text index has an `index` entry and is read only through `scope.search()`, with text a person typed passed through `ftsQuery()`.
- Every table has an entry in `data/core/policy.ts`, and nothing else decides who may read or write a row. A new table ships with its policy entry and its permission-matrix case in the same pull request.
- A changed policy entry changes the policy snapshot. A loosened one needs the owner's approval in that pull request.
- A write with a read-only credential is refused on every route by `readOnlyReads`, before the route runs. Do not move a route above it, or write anything a read-only actor asks for.
- Every route under `/api/v1/profiles/:profileId/` is declared with `profileRoute(table, "read" | "write")`. A new route gets its row in the route table the matrix reads. New middleware is named in `MIDDLEWARE` in `test/matrix/routes.test.ts`; anything else the app registers is a route.
- A resource the caller may not see answers 404, not 403. Another member's row ID sent through the caller's own profile answers exactly as an ID that does not exist (`test/matrix/cross.test.ts`); a new route that takes an ID gets a probe there.
- Every answer under `/api/v1` says `Cache-Control: no-store` (`noStore` in `src/http.ts`) unless it sets its own.
- Each member sees only their own data (the owner's decision of 1 Dec 2026). `openProfile()` opens the actor's own profile, by `me` or their ID, and answers 404 for any other, whoever asks. Admins manage the install, and so does its owner; neither role opens another member's profile. Do not build anything that shows one member's data to another; the household food library (T1.8) is the one exception the owner decided, and a member reads it through their own scope.
- A job runs in its member's own scope. Only `asJobMember()` in `src/jobs/runner.ts` opens a profile for one, after checking the member is active; a handler is given the scope and never opens a profile or sees an actor. Only `src/jobs/` names the `JOBS` binding, and a message names the member whose scope made the job. A stage's writes go in one batch with `endStage()` (an `updateOrFail()`), so a stage delivered twice writes once. A message carries IDs, a stage and a cursor, never rows or anything a member typed.
- The daily sweep walks members one at a time, each through their own scope, and holds nothing of one member's when it moves to the next.
- The Worker's log holds nothing a member typed or logged. Log counts and fixed words; never set `paramsInErrors` on the database library, which would put a failed statement's values in its error (`test/data/failed-statement.test.ts`).
- Do not weaken a matrix test to make a change pass. If the matrix refuses something the plan says should work, the policy or the plan is wrong: stop and say so.

### Database (D1)

- There are no interactive transactions. A write that touches several rows is one `db.batch()`; nothing it depends on happens outside the batch.
- Every write is safe to repeat: creates take the client's ID and use `ON CONFLICT DO NOTHING`; updates name the `version` they read; multi-row commands carry an `Idempotency-Key`.
- At most 100 bound parameters per statement. Chunk multi-row inserts and pass `IN` lists as one JSON parameter expanded with `json_each`.
- Never build SQL by concatenating values. Never pass a person's text to FTS `MATCH` except through the query builder.
- IDs are UUIDv7 text. Timestamps are ISO 8601 UTC text. A day is a `local_date` string chosen by the client; the server never derives a diary's "today" from a UTC clock.
- Values are stored in one unit each (grams, millilitres, centimetres, kilocalories; `STORED_UNITS`) and converted only for display, with `convert()` and `formatAmount()` from the shared package. Nothing is rounded before it is stored.
- A diary entry is a snapshot of what was eaten. Editing or deleting a food never changes one.
- A new food or meal is visible to the whole household unless its creator marks it private. Only its creator edits it.
- Enumerations that will grow are validated in the shared schema, not with `CHECK`.

### Migrations

- Forward only. Never edit a migration that has been applied; add a new one.
- Generate with `pnpm db:generate --name <what_changed>`. Virtual tables, triggers and seed data are hand-written with `--custom`. Never run `drizzle-kit push`.
- A migration must work with the previously deployed code. Dropping or renaming a column takes two releases.
- Never rename or move a migration folder, and do not let a formatter touch generated files.
- Two branches that each add a migration cannot both merge as they are: the second rebases and generates its migration again.
- The D1 binding is `DB`. Do not rename it.

### Sign-in

- Route handlers read the actor from the request context (`c.get("actor")`). They never read identity from headers, cookies or tokens; that is the middleware's job (`requireActor` in `src/auth/middleware.ts`).
- A member row is made only by `memberForSignIn()`, on a sign-in's first request, in one batch that decides the owner and spends the invitation. Never make one anywhere else.
- A new way to sign in is a new identity provider in `apps/worker/src/auth/`, not a branch in a route.
- The dev provider must stay refused off localhost. A request a provider recognises but finds wrong is refused; it never falls through to another provider.
- The sign-in library's writes are not atomic on D1. Never tie a write of ours to one of its writes.
- The sign-in library and its plugins are pinned to one exact version. Moving it is its own pull request.
- The library's tables are generated (`pnpm auth:generate`), never edited by hand, and reached only through `authAdapter` in `data/core/`. Its adapter is the `relations-v2` entry, the one for Drizzle 1.0.
- `AUTH_SECRET` and `APP_ORIGIN` are Worker secrets. Without them the sign-in routes answer 503; never give them a fallback value in code.
- Nobody signs up without an invitation, except the first person on an empty install.
- A reset link is recorded in `password_resets` before it is made, and `/me` shows it to its member for 30 days. Nothing dismisses, updates or deletes that record, and using the link removes the member's passkeys. A reset must never be silent (the owner's decision of 1 Dec 2026, after the T0.13 review).
- A second factor is asked for and never forced: a member may sign in with a password alone. That is the owner's decision; do not add a block.
- The passkey relying-party ID is the app's own host. Never set it to a parent domain: the owner uses that domain for other apps, some with passkeys of their own.

### Licensing and the reference product

- SparkyFitness is a behavioural reference only. Its license is non-commercial and binds derivative works. Work from its public feature pages and from what the running app does.
- Do not open its repository. Do not copy its code, SQL, schema, table or column names, UI text, images, prompts or translations into anything in this project.
- Two pages of its documentation list its schema (`developer/database` and `developer/advanced/chatbot-workflow`). Do not read them. The permission behaviour this project needs is already written down in the implementation plan, section 4.
- Where its behaviour comes from its own design (coaching rules, running programs, adaptive estimates and their thresholds), design this project's own and say so in the phase plan.
- Formulas from published papers (BMR, body fat, blood alcohol) are implemented from the publication and tested against hand-worked cases.
- This project is AGPL-3.0-only. New dependencies must be compatible with it.
- Do not use the word Cloudflare or its flare shapes in the app's name or icon.

### Secrets and privacy

- The repository is public. Do not commit the household's domain, hostnames, Cloudflare account or resource IDs, email addresses or names. This applies to docs, tests, fixtures, commit messages and pull requests too.
- `wrangler.jsonc` names resources and never holds an ID, a route or a hostname. Hostnames and keys are GitHub environment secrets, passed at deploy time.
- What Wrangler prints during a deploy goes through `scripts/deploy.mjs`, which hides IDs, the hostname and its domains. A new deploy step runs through it too, and a new setting is named in `docs/operations.md` with no value.
- No secrets in the repository or in CI logs. Local secrets go in `.dev.vars`; deployed ones are Wrangler secrets. Never print a secret or a hostname from a script or a workflow step.
- Fixtures and test data are invented. Never commit a real person's health data, a real provider response, or anything exported from the household's existing instance. Test email addresses are at `example.com`.

### Web

- A screen is given its data as props and fetches nothing; its page calls the hooks. A mock screen renders the real screen from fixtures; do not draw a second copy.
- A screen is also given its state (the step, what is busy, what went wrong) and its links, as `Target`s drawn with `AppLink`, so its page and the mock harness can each point it where they need. A new screen gets a mock address with every state as a `?scene=` in `src/mock/`, and `mock.test.tsx` opens each one.
- Every request to our API goes through `api()` in `src/api/client.ts`; the sign-in library's routes are reached only through its client, in `src/api/auth.ts`, and no screen reads its error codes. Query keys for a member's data begin with the profile ID, and signing in and signing out clear the cache, so one person's data is never shown as another's.
- Only an answer from a route that needs a session (`neededSession()` in `src/api/client.ts`) marks the app signed in again. The saved copy holds only the answers of the member `/me` names (`ownOnly()` in `src/api/persist.ts`). Signing out needs a connection: `signOut()` ends a session only when the server has the request.
- The service worker keeps only the app's own files: never an answer from `/api` and never what a navigation brought back. A new kept query key is added to `KEPT_KINDS` in `src/api/persist.ts` only if it is the member's own data under their profile ID; a search is never kept. A change to the shape of a kept answer raises `CACHE_VERSION` in the same pull request.
- Every screen handles loading, empty, error and offline. Each member sees only their own data: no screen shows another member's, and there is no profile switcher (the owner's decision of 1 Dec 2026). The server holds no grants since T0.15.
- Every word shown to a person comes from `apps/web/src/strings/`. Do not assemble a sentence from fragments in a component.
- Colours, sizes and radii come from design tokens (`apps/web/src/styles/tokens.css`) through Tailwind classes. No hex colour and no `dark:` variant in a component; `theme-classes.test.ts` refuses both. A new colour is a token in both themes with its contrast pairing in `tokens.test.ts`.
- The end-to-end run sends each test's own client address in `CF-Connecting-IP` (`e2e/fixtures.ts`), picked at random, because both sign-in rate limits count per address and every request of the run comes from one machine. Do not raise or turn off a rate limit to make the run pass.
- The look is the category standard, played straight, at Apple Health and Fitness's finish (`apps/web/DESIGN.md`). Do not add a world, motif or quirk of your own to it.
- Mobile first at 390 px. Every link and button is at least 44 by 44 CSS pixels.
- The household uses iPhones only. A screen that works in desktop Chrome is not done until it works in iOS Safari and as an app installed to the home screen.

## Testing

- New behaviour comes with a test. A bug fix comes with a test that fails without it.
- Worker tests run in the Workers runtime against the real migration files. They have no network: a test that needs a provider's answer hands the provider its own `fetch`.
- Test tooling is installed at the workspace root only.
- Never skip, weaken or delete a test to get a green run.

## Style

- TypeScript throughout, strict mode. No `any` without a comment saying why.
- Database tables and columns are `snake_case`; API JSON is `camelCase`.
- API errors use the shared error body: `{ error: { code, message, issues? } }`.
- Docs are written in plain words, in the manner of the plans. Markdown is not auto-formatted.
