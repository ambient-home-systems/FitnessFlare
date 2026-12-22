# FitnessFlare — Implementation Plan (Phase 3: Training)

21 Dec 2026. Companion to the [build plan](build-plan.md), which stays the source of truth for scope and gates, to the [implementation plan for Phases 0 and 1](implementation-plan.md) and the [Phase 2 plan](phase-2-plan.md), whose authorization layer, jobs, data model, conventions and decisions this builds on, and to the [outline of later phases](later-phases.md), whose Phase 3 section this replaces. This document turns Phase 3 into buildable work.

**Status: approved.** The owner approved this plan on 21 Dec 2026 with no other word, which accepts every default in [section 13](#13-decisions-for-the-owner). T3.0 is done, and T3.1, the feature spec for the first half, is written ([sections 37 to 58](feature-spec.md#37-phase-3-strength-how-this-part-is-read) of the feature spec), and T3.4 has built the shared package's strength parts ([§6.6](#66-as-built-the-shared-package-t34)); T3.3 has checked what this plan could not ([§2](#2-what-was-checked-and-what-it-changed)), T3.6 has built a member's own exercises, routines and plans on the server ([§5.1](#51-as-built-own-exercises-exercise-settings-routines-and-plans-t36)), T3.11 has drawn the timers and Training settings, and T3.5 has built the exercise catalog on the server ([§5.2](#52-as-built-the-exercise-catalog-t35)). T3.13 has connected the library, routines, plans, Training settings, Exercise library and Credits ([§4.5](#45-as-built-the-library-routines-and-plans-on-real-data-t313)). Phase 2's gate passed on 21 Dec 2026.

## Contents

- [1. What Phase 3 is](#1-what-phase-3-is)
- [2. What was checked, and what it changed](#2-what-was-checked-and-what-it-changed)
- [3. Conflicts with the build plan and the outline](#3-conflicts-with-the-build-plan-and-the-outline)
- [4. The exercise library](#4-the-exercise-library)
- [5. Data model](#5-data-model)
- [6. Strength](#6-strength)
- [7. Logging with no connection](#7-logging-with-no-connection)
- [8. Timers and guided workouts](#8-timers-and-guided-workouts)
- [9. Activities](#9-activities)
- [10. Routes and weather](#10-routes-and-weather)
- [11. Training in Trends, the energy target, importing and export](#11-training-in-trends-the-energy-target-importing-and-export)
- [12. The gate](#12-the-gate)
- [13. Decisions for the owner](#13-decisions-for-the-owner)
- [14. Task list](#14-task-list)
- [What was read](#what-was-read)

## 1. What Phase 3 is

From the build plan's scope table and phase table, and the outline:

| Feature | What it means here |
| --- | --- |
| Exercise library | Exercises with instructions, muscles, equipment and pictures, brought in from Free Exercise DB and wger, each under its stated license; a member's own exercises beside them |
| Strength logging | A workout of exercises and sets: weight and reps, time or distance; supersets; warm-up sets; bodyweight exercises; a rest timer; records and an estimated one-rep maximum; a plate calculator |
| Routines and plans | A routine is a saved workout to start from (the build plan's "presets"). A plan puts routines on days of the week |
| Progression and coaching | What to lift next, worked out from what was lifted, by rules of this project's own design, each suggestion with its reason |
| Logging with no connection | A workout is logged on the phone with no connection and reaches the server later, once, with no set written twice |
| Interval and WOD workouts | Timers of fixed kinds (intervals, as many rounds as possible, every minute, for time) with the result logged |
| Guided workouts | The app leads a routine: the next exercise, its picture, the set, the rest |
| Imported activities | A run, walk, ride or hike from a file: its track drawn, its splits, heart rate against the member's zones |
| Heart-rate zones | Five zones from a maximum or a reserve, or typed |
| Shoes, fitness tests | Distance counted on a pair of shoes; a few published field tests with their results kept |
| Run programs | Multi-week running programs written fresh for this project |
| Route generation and weather | A loop of a chosen length from a routing server; the weather on an activity |
| Training in Trends | Strength, running and consistency sections ("training consistency" and "running trends" in the build plan's Reports row) |
| Exercise in the energy target | Energy used in training added to the day's target, by a rule the member chooses; different targets on different weekdays |
| Workout CSV importer and export | A workout file through Phase 2's importer; training in the whole-profile export |

**Gate (the build plan's):** a planned strength workout and an imported run are both logged, with history and trends correct; every library exercise shows its instructions and images; a workout logged with no connection syncs later without duplicate sets. [Section 12](#12-the-gate) says how each part is checked, and [conflict 1](#3-conflicts-with-the-build-plan-and-the-outline) is about the word "images".

**Not in Phase 3**, though the reference product's pages now list them: recording a run with the phone's GPS, anything on a watch, sending workouts to Apple Health (all with the iOS app, after Phase 7); anything synced from a service (Phase 4); an assistant that reviews training (Phase 6); spoken instructions, a race plan builder and pace zones from a time trial (not in the build plan's scope table; Phase 7's scope walk decides). A missing one is not a bug in Phase 3.

**Size.** This is the largest phase so far. It is planned as two halves, each with its own feature spec task and its own design gate, so that strength is on real data while activities are still being drawn: **3A** is the library, strength, routines, plans, timers and logging with no connection; **3B** is activities, zones, shoes, tests, programs, Trends, the energy target, importing and export. The gate is one, at the end ([decision 13](#13-decisions-for-the-owner)).

## 2. What was checked, and what it changed

Checked on 21 Dec 2026 against the live Cloudflare docs, npm, the two libraries' own repositories, and this repository's code. This session's network reached Cloudflare's docs, npm and GitHub; it did not reach wger's own site or documentation, Open-Meteo, or the Valhalla and map tile projects' sites, so what depends on them is under "Not verified" below.

| Fact | Source | Effect on this plan |
| --- | --- | --- |
| **Free Exercise DB's data is public domain; its pictures are not cleared.** The exercise data (800 and more exercises as JSON) is released under The Unlicense. Its README now says of the pictures: do not assume they are public domain, and review who owns them before using them. Its issue 13 has asked since 2024 whose they are; in 2026 a reader said they appear to come from a commercial exercise site, and the maintainer wrote on 2 Aug and 14 Dec 2026 that they are looking at replacing them | The repository's README, `schema.json` and issue 13, read 21 Dec 2026 | [Conflict 1](#3-conflicts-with-the-build-plan-and-the-outline) and decision 1: its data is imported, its pictures are not |
| Each Free Exercise DB exercise has, all required: an ID, a name, `force` (3 values), `level` (3), `mechanic` (2), `equipment` (12), primary and secondary muscles (from 17), a list of instruction steps, a `category` (7) and a list of picture paths | `schema.json`; the data itself at commit `a304abf2`, read by T3.3 | 895 of its 897 exercises have instructions; two have an empty list (T3.3, below), and are shown with their muscle diagram and no steps. [§4.2](#42-what-an-exercise-holds) maps its words to this project's own lists |
| wger's code is AGPL-3.0-or-later. Its exercise data is "Creative Commons (see individual entries)". The licenses an entry can carry, from its own list: CC-BY-SA 3.0 and 4.0, CC-BY 4.0, CC0 1.0, and ODbL | Its README and `wger/core/fixtures/licenses.json`, read 21 Dec 2026 | Each exercise and each picture from wger is stored with its license, its author and its address, and shown with them ([§4.3](#43-licenses-kept-and-shown)). An entry whose license is not one of the four Creative Commons ones is not imported |
| FIT parsers on npm: `fit-file-parser` 7.1.0 is MIT, depends only on `buffer`, takes a whole file as a `Buffer` or `ArrayBuffer`, and reads sessions, laps and records. `@garmin/fitsdk` 21.223.0 is under Garmin's FIT Protocol License: not an open-source license, it forbids licensing it so that source must be disclosed, and either side can end it | npm; the two repositories; Garmin's `LICENSE.txt`, read 21 Dec 2026 | `fit-file-parser`. Garmin's SDK cannot go into an AGPL-3.0-only project. The parser holds the whole file, so a file has a cap ([§9.2](#92-reading-a-file)) |
| Workers: 128 MB per isolate; a request gets 30 seconds of CPU by default on Paid and 5 minutes at most; 10,000 subrequests a request on Paid; a request body of 100 MB on the Free and Pro plans; a static asset file of 25 MiB at most | [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) (modified 17 Dec 2026) | An activity file is parsed in a job stage, never in a request. The catalog import fetches a bounded number of pictures a stage |
| Queues are as Phase 2 found them: 128 KB a message, 15 minutes of wall time and 30 seconds of CPU a consumer invocation (5 minutes with `limits.cpu_ms`), a delay of up to 24 hours | [Queues limits](https://developers.cloudflare.com/queues/platform/limits/) (modified 30 Oct 2026) | The jobs of [§4.4](#44-bringing-it-in) and [§9.2](#92-reading-a-file) are Phase 2's mechanism unchanged |
| D1: 10 GB a database, 2 MB a row, 100 bound parameters a statement, 1,000 queries a Worker invocation on Paid | [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) (modified 30 Nov 2026) | A track never sits in D1. A workout's sync is chunked and stays far inside 1,000 statements ([§7.3](#73-how-it-reaches-the-server)) |
| Map libraries: `maplibre-gl` 6.23.0 (BSD-3-Clause, 18 dependencies, draws vector tiles with WebGL); `leaflet` 1.9.4 (BSD-2-Clause, none); `pmtiles` 4.5.0 (BSD-3-Clause, reads a single-file tile archive by byte range) | npm | [§9.4](#94-the-map) and decision 6. All three are compatible with AGPL-3.0-only |
| Valhalla is MIT. It runs as a server from a Docker image. FOSSGIS hosts a public demonstration server with the whole planet, under a fair-use policy enforced in part by rate limits, and asks a published app to say so and send an `X-Client-Id` header. Its README lists routes, isochrones, elevation and map matching, and no request for a loop of a given length | Valhalla's README, read 21 Dec 2026 | [§10](#10-routes-and-weather) and decision 7. A loop is made by this project's own method from ordinary route requests |
| Cloudflare Containers run a Docker image beside a Worker, on the Paid plan, reached through a Durable Object, and stop when idle. Instance types go from 256 MiB with 2 GB of disk to 12 GiB with 20 GB | [Containers](https://developers.cloudflare.com/containers/) and its limits page (modified 3 Dec 2026) | A Valhalla server for one region could run there. It is one of decision 7's options, and the costliest to look after |
| The reference product's offline logging is in its phone apps only; its website needs a connection. Its timers are worked out from the clock. Its route generation has no server of its own: a member or an admin names a Valhalla server, and the page warns that route points go to it | Its public feature pages, read 21 Dec 2026 ([What was read](#what-was-read)) | This app is a website installed to the home screen, so [§7](#7-logging-with-no-connection) is designed for that and owes nothing to theirs. The warning about a routing server is taken seriously in decision 7 |
| In this repository: an asset kind `track` exists and T0.9 tested it with a 5 MB object; the phone's saved copy of the query cache is in `localStorage`; `energyTarget()` takes no exercise yet; the policy table has three kinds (a profile table, a household library table, a system table) and an index kind; the scope has no helper that writes "only if newer" | `packages/schema/src/assets.ts`, `apps/web/src/api/persist.ts`, `packages/schema/src/energy.ts`, `apps/worker/src/data/core/policy.ts`, `scope.ts` | A track is an asset. Workouts waiting to be sent need a store with more room than `localStorage` ([§7.2](#72-what-the-phone-holds)). [§4.1](#41-two-kinds-of-exercise) asks for a fourth policy kind, and [§7.3](#73-how-it-reaches-the-server) for one new scope helper |

**Not verified when the plan was written, and who checks.** Each is checked by the task named, and its result is written into this section before anything depends on it.

| What | Why it matters | Who |
| --- | --- | --- |
| Open-Meteo's terms today (from memory: free without a key for non-commercial use within a daily limit, its data under CC BY 4.0) | [§10.2](#102-weather) | T3.27 |
| The FOSSGIS server's fair-use policy as written, and the terms of whichever public tile source decision 6 names | Decisions 6 and 7 | T3.27, T3.24 |

**What T3.3 found (21 Dec 2026).** The three other rows of that table, checked.

| Fact | How it was found | Effect on this plan |
| --- | --- | --- |
| wger's API, read whole on 21 Dec 2026 (ten pages of `exerciseinfo` and its license list): 988 exercises, each with English; 963 with English instructions. Exercises are CC-BY-SA 4.0 (830), CC-BY-SA 3.0 (132) or CC0 (26), none ODbL; an exercise's English text carries its own license and author, which can differ from the exercise's. 402 pictures on 290 exercises, all on `wger.de`, CC-BY-SA 4.0, 3.0 or CC0; 104 name no author; 46 are marked AI-generated; PNG, JPEG, WebP, GIF and one AVIF. No key, no challenge, no rate-limit headers on the API; but its `robots.txt` says `Disallow: /api/v2` to every robot, and the website's pages sit behind a bot check | `docs/licenses/exercise-sources.md` | The catalog stores the license and author of the instructions from the translation, and of each picture from the picture. A CC-BY-SA work with no author is credited to "wger contributors" with a link. The import reads only when the owner asks, about ten pages and the pictures, paced, with a `User-Agent` that names this app. The owner decided on 21 Dec 2026 that the import reads wger despite its `robots.txt`, only when they or an admin run it, as above. The owner also decided that day to keep the AI-marked pictures: they are imported as the rest, under the license wger gives them |
| `fit-file-parser` 7.1.0 in the Workers runtime (`wrangler dev --local`, workerd) and in Node, on generated FIT activities of one record a second: the parse holds about **13.5 times the file's size** of JavaScript heap, whatever the fields (113 MB for an 8 MB file of 310,000 records; 57 MB for 4 MB). Node with a 100 MB heap fails on the 8 MB file; with 48 MB it fails on 4 MB and passes 3 MB. workerd's memory rose 132 MB for the 8 MB file and 79 MB for 4 MB. CPU: about 0.5 s for 8 MB, 0.27 s for 4 MB. The raw reader (`readFitMessages`) holds about 750 MB for 8 MB | Measured by T3.3 | **8 MB does not fit in a 128 MB isolate, and the raw reader is no way round it.** The cap is **4 MB**: about 57 MB to parse, 30 hours or more at a point a second. [§5](#5-data-model) and [§9.2](#92-reading-a-file) say so. A file is parsed and dropped before the track is built, so the two are not held at once |
| On an iPhone, in the app installed to the home screen: IndexedDB through a closed app and a restart, and `navigator.storage.persist()` | A storage check page deployed to staging from T3.3's branch alone and never merged; the owner's phone | Checked by the owner on 21 Dec 2026 on an iPhone with Safari 27.2 (its user agent still says iOS 18_7, as recent iOS freezes it), in the staging app opened from the home screen. Before asking, `persisted()` answered false; `persist()` was granted at once, with no prompt, and `persisted()` answered true from then on. A 1 MB record in IndexedDB, its SHA-256 checked, and a `localStorage` marker were intact after the app was closed and after the phone was restarted. The quota offered was about 38 GB. WebKit says a home screen web app's own storage is not under Safari's seven-day cap; a week without opening the app was not tried here, and the gate's offline check covers it in practice. The design of [§7.2](#72-what-the-phone-holds) holds as written: ask for `persist()` (on the first workout, since it is granted without a prompt) and keep waiting workouts in IndexedDB. The check page was on staging from T3.3's branch alone and is not in the repository's main line |

## 3. Conflicts with the build plan and the outline

None reopens a decision. Each is a fact found while planning, with the reading this plan takes so that the owner can object.

1. **"Every library exercise shows its instructions and images."** Free Exercise DB's pictures have no known owner's leave ([§2](#2-what-was-checked-and-what-it-changed)), and the build plan itself says to confirm each library's content license first. Copying them into the install's bucket would be copying pictures nobody has licensed. **Reading:** Free Exercise DB's data is imported and its pictures are not. A picture is imported only where its source names a license that allows it, which today means wger's. Every exercise shows its instructions; it shows its pictures where it has licensed ones, and where it has none it shows a diagram of the muscles it works, drawn by this project from the exercise's own muscle list. The gate's sentence is read as: every library exercise shows its instructions, every picture stored is served, and no exercise shows a broken or missing picture. Decision 1.
2. **The outline gives the library to its "owner", visible to the household.** An imported exercise has no member who made it. Made a household library row of the admin who ran the import, it could be edited by that one member, and would go when that member's rows go. **Reading:** imported exercises are a **catalog**: read by every member, written only by the install through the import. That is a fourth kind in the policy table, which the owner sees in T3.5's pull request ([§4.1](#41-two-kinds-of-exercise), decision 2). A member's own exercises are a household library table, as foods are.
3. **"Timers that survive a locked phone."** A website cannot run, sound or vibrate while an iPhone is locked, and iOS has no way for a page to set a notification for later without a server sending it. **Reading:** every timer is worked out from the clock, as Phase 2's mindfulness timer is, so it is right the moment the phone is looked at again; its tone plays only with the app on screen; and a workout can keep the screen awake. A notification when a rest ends would need Web Push, which the outline puts in Phase 5 with reminders. Decision 8.
4. **"Imported activities" and the household's devices.** The household's only wearable is the Apple Watch, whose workouts leave the phone only through an app that exports them, and such apps write FIT or GPX. The build plan names FIT alone. **Reading:** the importer reads FIT and GPX. Which app the owner uses to get a file out is theirs to choose and is not named here. A run can also be typed, with no track. Decision 5.
5. **"Valhalla", and a Worker cannot be one.** Somebody's server gets the start point of every route asked for, and a start point is usually where a member lives. **Reading:** the app has no routing server of its own choosing. An install setting names one, set by the owner or an admin; with none set, route generation is not shown. Decision 7 is which server, if any.
6. **"GPS display" needs a map, and map tiles come from somewhere.** A phone that fetches tiles from a public tile server tells it where the member ran. **Reading:** a track is always drawn on its own, as a line with its distance marks and an elevation profile, by this app's own SVG as the charts are. A map under it is decision 6.
7. **"Adaptive coaching", "progression", "run programs".** These are the reference product's own design where it has them. **Reading:** this project designs its own ([§6.4](#64-progression-and-coaching), [§9.7](#97-run-programs)), smaller: suggestions for the next set from the sets before, with the reason shown; no reading of how a session felt, no reports of pain, no swapping of exercises by rule.
8. **The outline's policy column** names family permissions for Phase 3's tables. Family sharing is gone. **Reading:** every Phase 3 table is private, but the catalog (conflict 2) and a member's own exercises, which follow the food library's rule. Routines and plans are private (decision 3).
9. **"Hevy and similar."** An importer written for one product's export would name its columns in this repository. **Reading:** as Phase 2 decided for every importer: a workout file goes through the member's own mapping on screen, saved mappings live in the install, and no other product's column is named here ([§11.3](#113-importing-and-export)).
10. **Exercise energy and the activity level.** The activity multiplier of [§7.2 of the first plan](implementation-plan.md#72-the-energy-target) already stands for a person's exercise. Adding logged exercise on top counts it twice. **Reading:** earning energy back is off unless chosen, and choosing it says what to do about the activity level ([§11.2](#112-the-energy-target)).
11. **"Writing offline arrives with workouts in Phase 3"** (the first plan). **Reading:** workouts only. Food, water and Check-in still need a connection to log, as Phases 1 and 2 built them; the feature spec's "Logging check-ins offline: Phase 3, with logging offline" is not taken up, and decision 10 says so.

## 4. The exercise library

### 4.1 Two kinds of exercise

- **Catalog exercises** come from an import. Every member reads them; nobody edits them in the app; an import replaces them. They live in `catalog_exercises` and `catalog_exercise_images`, under a new policy kind, `{ catalog: true }`: read through any profile scope's new `catalog()` helper, written only by `data/core/system.ts` functions that the catalog import calls. Nothing in a catalog row is a member's, so reading one tells nobody anything about anybody.
- **A member's own exercises** live in `exercises`, a household library table (`{ owner: "member_id", household: "visibility" }`): visible to the household unless marked private, edited only by its maker, exactly as a food is.
- **Whatever names an exercise** (a routine's item, a workout's exercise, a set) holds a reference, `catalog:<id>` or `own:<id>`, and a copy of the exercise's name and of what its sets record. A workout is a record of what was done: retiring or deleting an exercise never changes one, as a food never changes a diary entry.
- **A member's settings for an exercise** (starred, a usual rest, a private note, the weight step) are their own rows in `exercise_settings`, for a catalog exercise or anyone's.

### 4.2 What an exercise holds

This project's own lists, in the shared package (`training.ts`), validated there and not with `CHECK`: muscles (the 17 of Free Exercise DB's schema are a good list and are facts, not design; wger's are mapped onto them), equipment, a category, a level, and **what a set of it records**: weight and reps; reps alone (bodyweight); added or assisted weight and reps (weighted bodyweight); time; distance and time. Free Exercise DB does not say what a set records, so the import works it out from the category and equipment by a table of this project's own, and a member can change it for themselves in their settings for the exercise.

### 4.3 Licenses, kept and shown

- Every catalog exercise and every picture holds its source, its license (one of `unlicense`, `cc0`, `cc-by-4.0`, `cc-by-sa-3.0`, `cc-by-sa-4.0`), its author where the source names one, and its address at the source.
- An exercise's screen says where it came from, under which license and by whom, with a link, wherever the license asks for attribution; a "Credits" screen under More lists the sources. That is what CC-BY and CC-BY-SA ask of someone who shows the work.
- **Nothing from wger is merged into another exercise's words.** An exercise's instructions come from one source, unchanged. Where both sources have an exercise of the same name, Free Exercise DB's text is kept and wger's pictures are shown beside it, each with its own credit: a collection, not an adaptation.
- **The content is not in this repository.** It is fetched into an install by its owner. The repository's tests use invented exercises. `docs/licenses/exercise-sources.md` records each source, its license as read, the date, and the commit or API version read (the build plan's "confirmed and recorded").

### 4.4 Bringing it in

- A job, `catalog_import`, made only by an admin route (**More > Exercise library**, for the owner and admins). It is the first job that writes something that is not its member's: the runner checks through a system scope that the job's member is still the owner or an admin, and hands the handler a `catalog` tool that can write the two catalog tables and their objects and nothing else. No handler sees a system scope. `pnpm check:data` gains that one named use.
- **Free Exercise DB** is read as one JSON file from its repository at a commit named in the shared package, so what is imported is what was reviewed. **wger** is read through its public API, a page a stage, with pictures fetched a few a stage and stored as R2 objects under `catalog_exercise_images/<id>`, checked by their first bytes as every stored file is (`blobs.ts`).
- Each provider is a module in `src/providers/` that takes `fetch`, as the food providers do, so tests hand it invented answers.
- Running it again updates: a row is matched by its source and the source's ID; one the source no longer has is marked retired, not deleted, since workouts name it.
- **Reading.** The phone asks for the whole catalog's short form once (name, muscles, equipment, what a set records, whether it has a picture: about a thousand small rows), keeps it, and searches it on the phone, so the library can be searched with no connection and needs no full-text index. Instructions and pictures are asked for an exercise at a time. A picture is served to any signed-in member with the stored-file headers; the service worker keeps none, as its rule says.

### 4.5 As built: the library, routines and plans on real data (T3.13)

Connected on 22 Dec 2026, after the owner passed the design gate (T3.12) that day. No server change and no migration: the screens T3.9 and T3.11 drew are fed by the routes of T3.5 and T3.6, through T3.8's kept queries. The pages are in `apps/web/src/pages/training/` (`TrainingPages.tsx`, `RoutinePages.tsx`, `PlanPages.tsx`, `SourcesPages.tsx`, `TodayTraining.tsx`), the mapping in `fromServer.ts`, and the addresses are the feature spec's §39 (`links.ts`).

- **The library** is the catalog's short form and the member's own and the household's exercises, read once and searched on the phone with the shared `filterExercises()`: no request is made to search, so it works with no connection. Retired catalog exercises and archived own ones are not listed. Before the catalog is brought in the list says so; a catalog that has not arrived yet is not called "not set up".
- **An exercise opened** asks for its whole row once (`catalogExercise` or `exercise` in the query keys, both kept on the phone, so an exercise opened once shows its instructions with no connection). Never opened and with no connection, a catalog exercise is drawn from its short form with "Instructions need a connection". Its pictures are served from the API's own address and never kept by the service worker. Settings for an exercise are saved whole at the version read; a 409 tries once more on the row it carries.
- **Routines**: "Duplicate" makes the copy on the server at once, named "… (copy)", and opens its editor. When a routine was last used is read from the last 31 days of workouts (the longest range one request reads) with a connection, and the phone's seven days without; a routine used only before that says "not used yet" until T3.14 or a later task gives the server's own date. A routine's timer is kept as it is, or one of the timers' starting shapes is chosen; T3.15 connects the timers themselves.
- **The plan screen** shows the plan in force, or else the next to start. **Saving the editor** makes a new plan from the day chosen (today or later), as the spec's §50 says, so the days before keep the plan they had; a plan that has not begun yet is changed in place instead. **"Stop this plan"** ends it yesterday, and removes a plan that began today or later, which has no yesterday to end on.
- **Today's Training card** shows the plan's routine for the day until a workout from it is finished, the workout open on the phone, and the day's finished workouts, from the server's seven kept days and the phone's store. "Show Training on Today" off hides it but on a day with a workout.
- **Training settings** (§54) are connected: each change saves the whole settings at the version read.
- **Exercise library** (`/more/exercise-library`, the owner and admins; a member is sent back to More) starts the import after its question, asks every two seconds while it works, and refreshes the catalog when it ends; "Try again" goes on from the stage that failed; an import failed as `not_admin` is shown as stopped. **Credits** (`/more/credits`) is every member's.
- **Not yet connected**: a workout, history, timers and the waiting list (T3.14, T3.15). Their addresses (`/training/workout`, `/training/history`, `/training/timers`, `/training/waiting`) lead to one page that says they are connected next, so no link leads nowhere. "Start" on Today, on the Training place and on a routine goes there.
- **The tab**: Training's pages are drawn with `place="training"`; which tab that marks is the shell's, built by the Training tab's own task.
- **The first import on staging** is the owner's to run (the plan's §13: wger is read only when the owner or an admin runs it).

## 5. Data model

This project's own tables, with the conventions of [§6 of the first plan](implementation-plan.md#6-data-model) and [§5 of the Phase 2 plan](phase-2-plan.md#5-data-model). Unless it says otherwise a table is **private** (`{ owner: "member_id" }`), and each ships with its policy entry and its matrix case.

| Table | Columns | Notes |
| --- | --- | --- |
| `catalog_exercises` | `source`, `source_id`, `name`, `category`, `equipment`, `level`, `records` (what a set records), `primary_muscles`, `secondary_muscles`, `instructions` (JSON lists), `license`, `author`, `source_url`, `retired`; unique on (`source`, `source_id`); versioned | **Catalog** ([§4.1](#41-two-kinds-of-exercise)) |
| `catalog_exercise_images` | `exercise_id`, `sort`, `content_type`, `bytes`, `sha256`, `width`, `height`, `license`, `author`, `source_url` | **Catalog.** One R2 object each |
| `exercises` | `member_id`, `visibility`, `name`, `category`, `equipment`, `records`, `primary_muscles`, `secondary_muscles`, `instructions` (text), `archived`; versioned | **Household library**, as `foods`. At most 500 a member. No pictures in Phase 3 |
| `exercise_settings` | `member_id`, `exercise_ref`, `starred`, `rest_seconds`, `step_kg`, `records` (nullable: the member's own choice), `note`; unique on (`member_id`, `exercise_ref`); versioned | |
| `routines` | `member_id`, `name`, `note`, `items` (JSON: exercises in order, each with its reference, name, group for a superset, and its planned sets), `timer` (JSON, nullable: [§8](#8-timers-and-guided-workouts)), `archived`; versioned | A routine's items are a JSON list on the routine, as a meal's are. At most 100 routines, 30 exercises in one, 20 sets an exercise |
| `training_plans` | `member_id`, `name`, `days` (JSON: for each week of the cycle, which routine on which weekday), `starts_on`, `ends_on` (nullable); versioned | Dated, like the weekly goal plan: the plan in force on a day is the latest that starts on or before it |
| `workouts` | `member_id`, `local_date`, `started_at`, `ended_at` (nullable), `name`, `kind` (`strength`, `timed`), `routine_id` (nullable), `result` (JSON, nullable: a timed workout's rounds, reps or time), `note`, `sets_done`, `volume_kg`, `duration_s` (summaries, written with the sets), `rev`, `deleted_at`, `import_job_id`; index on (`member_id`, `local_date`) | [§7.3](#73-how-it-reaches-the-server) for `rev` and `deleted_at` |
| `workout_exercises` | `member_id`, `workout_id`, `sort`, `exercise_ref`, `name`, `records`, `superset` (nullable), `note`, `rev`, `deleted_at` | The name and what its sets record are copies |
| `workout_sets` | `member_id`, `workout_id`, `workout_exercise_id`, `exercise_ref`, `local_date`, `sort`, `kind` (`warmup`, `work`, `drop`), `weight_kg`, `reps`, `duration_s`, `distance_m`, `effort` (nullable, 1 to 10), `done_at` (nullable), `rev`, `deleted_at`, `import_job_id`; index on (`member_id`, `exercise_ref`, `local_date`) | `exercise_ref` and `local_date` are repeated on the set so that an exercise's history and records are read from one table, with no join, through `scope.query()` |
| `activities` | `member_id`, `local_date`, `started_at`, `ended_at`, `sport` (`run`, `walk`, `hike`, `ride`, `swim`, `other`), `name`, `source` (`file`, `typed`), `file_asset_id`, `track_asset_id`, `display_asset_id` (each nullable), `file_sha256` (nullable), `distance_m`, `moving_s`, `elapsed_s`, `ascent_m`, `descent_m`, `avg_hr`, `max_hr`, `avg_cadence`, `avg_power`, `energy_kcal`, `energy_source` (`device`, `estimate`, `typed`), `laps`, `splits`, `zone_seconds`, `weather` (JSON, each nullable), `shoe_id` (nullable), `test_kind` (nullable), `note`, `import_job_id`; unique on (`member_id`, `file_sha256`); index on (`member_id`, `local_date`); versioned | The summary a list and Trends need. The track is in R2 ([§9.3](#93-a-stored-track)). The same file sent twice is one activity |
| `shoes` | `member_id`, `name`, `started_on`, `retired_on` (nullable), `start_distance_m`, `target_distance_m` (nullable), `usual` (for which sport, nullable); versioned | At most 50. A pair's distance is its start plus its activities', summed when read |
| `fitness_tests` | `member_id`, `local_date`, `kind`, `value`, `value2` (nullable), `activity_id` (nullable), `note`; versioned | [§9.6](#96-shoes-and-fitness-tests) |
| `program_enrolments` | `member_id`, `program` (a key of the shared package's list), `starts_on`, `weekdays` (JSON), `done` (JSON: session key to an activity ID or a tick), `ended_on` (nullable); unique on `member_id` where `ended_on` is null; versioned | One program at a time. The programs themselves are data in the shared package, not rows |

Changes to tables that exist:

- **`assets.kind`** gains `activity_file` (the file as sent, kept so it can be read again by a better reader) and `track_display`. `track` exists.
- **`member_settings.settings`** gains `training`: the unit weights are typed in, the bar and the plates the member owns, the usual rest, the one-rep formula, whether a workout keeps the screen awake and whether its timers sound, and the heart-rate zones (method, a typed maximum, typed bounds). Each has a default, so a stored row reads as before.
- **`calculation_settings.settings`** gains `exercise` (`none`, `all`, `half`) and `weekdayShift` (seven percentages), both defaulted ([§11.2](#112-the-energy-target)).
- **`install_settings`** gains the routing server's address and the map tiles' source, set by the owner or an admin (decisions 6 and 7).

Rules the tables depend on:

- **Nothing is rounded before it is stored**, and weights are kilograms, distances metres, times seconds, whatever the member types in.
- **Sizes** join `LIMITS`: 40 exercises and 400 sets in a workout; an activity file of 4 MB (T3.3 found 8 MB does not fit); 100,000 points in a stored track and 2,000 in its display copy; 500 laps; 20 workouts waiting on a phone.
- **Migrations merge one at a time.** T3.5, T3.6, T3.7, T3.17 and T3.18 each add one.

The API follows [§6.5 of the first plan](implementation-plan.md#65-the-api-as-planned): every route under `/api/v1/profiles/:profileId/`, declared with `profileRoute(table, access)`, with its row in the matrix's route table and a probe in `cross.test.ts` where it takes an ID. The catalog's routes are read routes any member may call and are declared on `catalog_exercises`. Each task adds its rows to an "API as built" table in this document.

### 5.1 As built: own exercises, exercise settings, routines and plans (T3.6)

Built on 21 Dec 2026, in the migration `training_library`: the four tables of the table above, each with its policy entry and its matrix case. `exercises` is a household library table as `foods` is (`{ owner: "member_id", household: "visibility" }`); `exercise_settings`, `routines` and `training_plans` are private. The repository is `src/data/repos/training.ts`, the routes `src/routes/training.ts`. Where it differs from the table above or adds to it:

- **A plan's column is `weeks`**, not `days`: a JSON list of the shared `PlanWeek`, one a week of the cycle, as T3.4's `TrainingPlan` holds it.
- **"Delete" archives an own exercise** (feature spec §41.4): `DELETE /exercises/:id` sets `archived` on the member's own, and nothing on anyone else's. An archived exercise is left out of `GET /exercises` and still read by its ID, by its maker and, if it is the household's, by everyone, so workouts and routines that name it can show it. A row is removed outright only with its member, and by the permission matrix through `removeExercise()`, which no route reaches. At most 500 own exercises a member, archived ones counted.
- **Settings for an exercise** are one row a member and reference, saved whole by `PUT /exercise-settings/:ref` (`version` null makes it, and answers 409 with the row when it is already there). The reference must be a catalog one or an own exercise the member can read; one they cannot answers 404, as one that does not exist does. Settings already made stay the member's own if the exercise later turns private.
- **A catalog reference is taken as sent** until T3.5 brings the catalog's tables, in a routine's item and in settings alike. The catalog is nobody's, so it reveals nothing; T3.5 may add the check that it exists, but must keep a retired one.
- **A routine's items** are checked as a meal's are: an item naming an own exercise the member can read takes that exercise's name now; one naming an exercise they can no longer read (archived ones they can still read) is kept only if the routine already held the same item with the same reference, under the name it had; otherwise the routine is refused with `no_exercise`. So a routine keeps an exercise that left the library or was made private, and nobody learns another member's private exercise by naming it. At most 100 routines a member, archived ones counted; deleting a routine removes it.
- **A plan's days** name only the member's own routines (`no_routine` otherwise), except one the plan already named, so a plan whose routine was deleted can be saved again, stopped included. Deleting a routine leaves plans as they are, and the day reads as nothing.
- **The plan in force on a day** is read as one row, the latest starting on or before it, of two the same day the higher ID, and decided by the shared `planInForce()`, so the server and the phone agree; `test/training/training.test.ts` compares the two over 63 days of four plans. Plans are not capped: changing the plan saves a new one.

API as built:

| Method and path (under `/api/v1/profiles/:profileId`) | Table, access | Does |
| --- | --- | --- |
| `GET /exercises?whose=all\|mine\|household` | `exercises`, read | The member's own exercises and the household's, archived ones left out, by name |
| `POST /exercises` | `exercises`, write | Makes one with the client's ID (201; 200 when sent again; 409 `id_taken`; 422 `too_many`) |
| `GET /exercises/:id` | `exercises`, read | One the member may read, archived or not |
| `PUT /exercises/:id` | `exercises`, write | The whole exercise at the version read (403 `not_yours` on the household's; 409 with the current one) |
| `DELETE /exercises/:id` | `exercises`, write | Archives the member's own (204 always) |
| `GET /exercise-settings` | `exercise_settings`, read | Every one of the member's settings for an exercise |
| `PUT /exercise-settings/:ref` | `exercise_settings`, write | The whole row for one reference (201 made, 200 changed, 409 with the current row, 404 for an exercise the member cannot read) |
| `DELETE /exercise-settings/:ref` | `exercise_settings`, write | Clears them (204) |
| `GET /routines`, `GET /routines/:id` | `routines`, read | The member's routines, archived ones included, by name; one |
| `POST /routines` | `routines`, write | Makes one with the client's ID (422 `no_exercise` or `too_many`) |
| `PUT /routines/:id`, `DELETE /routines/:id` | `routines`, write | Changes one at the version read; deletes one |
| `GET /training-plans`, `GET /training-plans/:id` | `training_plans`, read | The member's plans, the latest starting first; one |
| `GET /training-plans/on/:date` | `training_plans`, read | `{ plan, week, routineId }`: the plan in force, the week of its cycle from 0, and the day's routine if the member still has it |
| `POST /training-plans`, `PUT /training-plans/:id`, `DELETE /training-plans/:id` | `training_plans`, write | Makes, changes at the version read ("Stop this plan" gives a last day), deletes (422 `no_routine`) |

The answers' shapes are in the shared package's `training.ts` (`ExercisesResponse`, `ExerciseSettingsListResponse`, `RoutinesResponse`, `TrainingPlansResponse`, `PlanOnDayResponse` and the one-row answers). Every route that takes an ID has a probe in `cross.test.ts`; the writers are in `test/data/read-only.test.ts`, whose pattern now counts `archive` as writing.

### 5.2 As built: the exercise catalog (T3.5)

Built on 21 Dec 2026, in the migration `exercise_catalog`: the two catalog tables of the table above, under the new policy kind `catalog` (decision 2), which the owner sees as the policy snapshot's two new lines. Where it differs from §4 and the table above or adds to them:

- **The `catalog` kind** (`{ catalog: true }` in `policy.ts`): every member's scope reads a catalog table through `catalog()` (whole rows) or `catalogFields()` (chosen columns, for the short form and counts), a read-only credential included; `canWrite()` is false for it in every scope, and every write helper, `rows()` and `query()` refuse it. The permission matrix has a case for each catalog table (`CatalogCase`): every actor reads it in their own profile and writes it by no helper, and `catalog()` refuses any table that is not a catalog table. A picture's object is read through the scope's `catalogObject()`, under `catalog_exercise_images/<id>`, a key with no profile in it, since the picture is nobody's.
- **The catalog writer** (`data/core/catalog.ts`): the one way to write the two tables and the pictures. `openCatalogWriter()` takes a system scope and a member, and refuses anyone but the owner and admins. Only the job runner calls it (`pnpm check:data` holds this: `openCatalogWriter(` is allowed in `data/core/`, `data/index.ts` and `src/jobs/runner.ts`), for a `catalog_import` job, after reading the job's member again for that message: a member who is no longer the owner or an admin has the import failed as `not_admin` and is never handed the writer. The handler gets it as `tools.catalog` (null for every other kind of job) and never sees the system scope behind it.
- **Columns added to the table above.** Both tables have `seen_at`, when an import last found the row at its source: what an import did not find since it started is retired (an exercise) or removed with its object (a picture; nothing else names one). A picture also has `source` and `source_id` (wger's picture UUID), unique together, so it is matched again as an exercise is; its `content_type`, `bytes` and `sha256` are null until a later stage stores it, and nothing serves it until then. `width` and `height` stay null: neither source gives them, and nothing reads them yet.
- **The job, `catalog_import`** (`src/jobs/catalog.ts`), its stages: `free_exercise_db` (the one file at the commit the shared package's `catalog.ts` names, 200 exercises saved a stage), `wger` (its API a page of 100 a stage, the next page's offset taken from wger's `next` and nothing else of that address), `pictures` (8 a stage, fetched only from under `https://wger.de/media/`, at most 5 MB each, `LIMITS.catalogPictureBytes`), `finish`. The catalog's writes are not in the stage's batch, since they are not the member's scope's: each matches rows by source and source ID, so a stage delivered twice, or the whole import run again, leaves each exercise once. A source that is busy is tried again by the queue; one that answers with something else fails the job as `source_unreadable`, and "Try again" carries on from the stage and cursor it failed at (`queueJob()` now takes the cursor a resumed job carries on from).
- **Merging the two sources** (§4.3): a wger exercise whose name is the same as one of Free Exercise DB's, compared lower case with accents and punctuation dropped (`nameKey()`), is not made again: its licensed pictures are stored beside that exercise, each with its own credit, and its words are not used. In wger's data of 21 Dec 2026, 59 of its 988 names are Free Exercise DB's, so the catalog would hold 897 exercises from Free Exercise DB and 906 from wger, about 1,800 in all (the plan's §4.4 said about a thousand: the short form is still small, about 350 KB), and 391 pictures.
- **What is left out, counted** (feature spec §55.1, `CATALOG_LEFT_OUT`): text or a picture under a license outside the list (ODbL); a picture that is not a PNG, JPEG, GIF, WebP or AVIF by its first bytes, larger than 5 MB, or gone from its address; a wger exercise with no English instructions and no twin (23 on 21 Dec 2026; the gate wants every exercise to show its instructions, and Free Exercise DB's two with none are kept as the plan's §2 says); instructions of more than 40 steps or a step of more than 2,000 characters (none on 21 Dec 2026). AI-marked pictures are kept (the owner's decision of 21 Dec 2026).
- **Mapping.** Free Exercise DB's words map one for one onto the shared lists (`expert` is `advanced`); wger's categories give `cardio` or `strength`, its 15 muscles map by their Latin names onto the 17, its equipment by name, the first of an exercise's in a fixed order, `other` where it names none, and it has no level. What a set records comes from `recordsFor()`. wger's HTML instructions become steps, one a list item or a paragraph, tags dropped and words unchanged (`stepsFromHtml()`). An exercise's credit links to its page at its source: Free Exercise DB's JSON file at the commit, and wger's `https://wger.de/en/exercise/<id>/view-base`, which answers, though behind its bot check, so its content could not be read here.
- **The import asks with a `User-Agent`** that names the app and says an install's owner runs it, and with nothing of any member's.
- **One import at a time is a member's**: a second while one of theirs works is refused (409 `import_running`). Two admins could each run one at once; both write the same rows by the same keys, so nothing is doubled, and the later one's start is the one whose `finish` retires what neither saw.
- **A catalog reference stays as sent** in a routine and in settings (§5.1): a reference to an exercise the catalog never had draws as one no longer in the library, and a check would refuse references made before the first import.

API as built:

| Method and path (under `/api/v1/profiles/:profileId`) | Guard | Does |
| --- | --- | --- |
| `GET /catalog/exercises` | `catalog_exercises`, read | The whole catalog's short form (`CatalogExercisesResponse`), by name, retired ones included and marked |
| `GET /catalog/exercises/:id` | `catalog_exercises`, read | One exercise whole, with its stored pictures in order, each with its credit |
| `GET /catalog/images/:imageId` | `catalog_exercises`, read | A stored picture, with the stored-file headers (`private, no-cache`, the ETag, 304 when unchanged) |
| `GET /catalog/sources` | `catalog_exercises`, read | Each source's exercises, retired ones, pictures and when it was last read, for Credits |
| `GET /catalog/imports` | `jobs`, read, then `adminOnly` | The latest import the owner or admin ran, and the sources |
| `POST /catalog/imports` | `jobs`, write, then `adminOnly` | Starts one with the client's ID (201; 200 when sent again; 409 `import_running`) |
| `GET /catalog/imports/:id` | `jobs`, read, then `adminOnly` | One, with how far it has got and what it counted (`CatalogImportView`) |
| `POST /catalog/imports/:id/retry` | `jobs`, write, then `adminOnly` | "Try again" on a failed one, from where it failed (409 `not_failed`) |

The matrix's route table marks the last four `admin`: its profile owner is a plain member, who is refused with 403 after the guard. Cancelling is `POST /jobs/:id/cancel`, as for every job. No route writes the catalog. `cross.test.ts` probes a catalog exercise and a picture by the ID of a member's own row, and an admin reading or trying again another member's catalog import.

### 5.3 As built: workouts (T3.7)

Built on 21 Dec 2026, in the migration `workouts`: the three workout tables of the table above, each private, with its policy entry and its matrix case. The repository is `src/data/repos/workouts.ts`, the routes `src/routes/workouts.ts`, the answers' shapes the shared package's `workouts.ts`. Where it differs from §7.3 and the table above or adds to them:

- **Two scope helpers, not one.** `upsertNewer(table, rows, { parent })` is §7.3's: a row with a new ID is inserted into the profile; one already the profile's own is replaced only when the `rev` sent is higher, taking the columns sent and keeping the rest (the summaries, an import's `import_job_id`). An ID already used by anyone else's row, or by one of the member's own under another parent (an exercise or a set under another workout), fails the whole batch the way `updateOrFail()` does, by setting the owner to null, which NOT NULL refuses: the write answers 409 `id_taken`, as a create with a taken ID does everywhere else, and nothing in it is written. So another member's row is never replaced or answered, though it cannot answer exactly as an ID nobody has, which is made; `cross.test.ts` holds that it says nothing of the row and changes nothing. The second helper is **`derive(table, where, tables, build)`**: an UPDATE of the profile's own rows whose values are SQL over the profile's rows of the tables named, each held by `own()` as `query()`'s are, so a batch can work a summary out from what its own writes just wrote. It is the same sharp tool as `query()`, for writing a value worked out from the member's own rows into another of their rows; each use says why and has its matrix case. A table synced by `rev` has a matrix case with `replace` in place of `update`.
- **Each statement keeps to D1's 100 bound parameters**: `upsertNewer()` counts the conflict clause's two, and throws before a statement would bind more.
- **The sets' copies.** A set's `exercise_ref` and `local_date` are set by the server, not sent: from its exercise and workout as they will be, then again in the same batch by `derive()` from what is stored, so a workout moved to another day or an exercise whose reference changed moves its sets.
- **The summaries.** `sets_done` and `volume_kg` are worked out in the same batch by `derive()`, as `workoutSummary()` does: done work and drop sets, none deleted, whose exercise in the workout is not deleted either; `duration_s` from the workout row's own start and end. A set of a deleted exercise counts nowhere, even when the set itself was not deleted: T3.8 sends an exercise's sets as deleted with it, so the phone's sums agree.
- **Refused whole, with nothing written**: a body past `PutWorkoutRequest`'s caps (400); a workout's day more than one day past the server's UTC date (422 `ahead`, as Check-in); its stored rows and the new ones together past 40 exercises or 400 sets, deleted ones counted (422 `too_many`); a set naming an exercise neither sent nor stored in this workout (422 `no_exercise`); a set that does not fit what its stored exercise records (422 `set_problem`; one whose exercise is sent is checked by the shared schema); the body's workout not the address's (422 `wrong_id`). A set's `done_at` is taken as sent, before the workout's start included, so a set typed for an earlier day is done at the start time the phone gives it (§6, "Workouts").
- **"Put it back"** is a write of the workout with a higher `rev` and no `deleted_at`, and needs nothing more.
- **Reading back.** Lists, history and records read no deleted workout, exercise or set, nor a set of a deleted exercise. `GET /workouts?from&to` is a day's training for Today and the phone's seven days, and a month of history: whole workouts, open ones too (a workout open on one phone shows on the others), at most 31 days. An exercise's history pages 30 workouts at a time by start. Its records are worked out when read with the shared `bestsOf()`, from the done sets that recorded what the exercise recorded the last time it was in a workout, with the member's formula, and with where each was first made (`bestsMadeIn()`, new in `strength.ts`, found by `bestsOf()` itself over each set and each workout). The last workouts of a workout's exercises (`GET /exercise-history?refs=`) are finished ones only, at most `LIMITS.lastWorkouts` (9: three rounds of the suggestions' count of short workouts, past which a run is counted as nine long), with bests over finished workouts, so the workout being logged is never its own last time.
- **No route removes a row.** `removeWorkout()` and its two neighbours exist for the permission matrix alone; a member's rows go with the member.

API as built:

| Method and path (under `/api/v1/profiles/:profileId`) | Table, access | Does |
| --- | --- | --- |
| `PUT /workouts/:id` | `workouts`, write | The one write (`PutWorkoutRequest`): answers the workout as stored, deleted rows included (`WorkoutResponse`); 409 `id_taken`; 422 as above |
| `GET /workouts/:id` | `workouts`, read | One workout whole, deleted rows included, a deleted workout too |
| `GET /workouts?from&to` | `workouts`, read | The workouts of up to 31 days, whole, nothing deleted, the latest started first (`WorkoutsResponse`) |
| `GET /exercise-history/:ref?before=` | `workout_sets`, read | The workouts with a done set of the exercise, each with those sets, 30 a page (`ExerciseHistoryResponse`, `next`) |
| `GET /exercise-history/:ref/records` | `workout_sets`, read | Its records, the kind they are read as, the formula, and where each was made (`ExerciseRecordsResponse`) |
| `GET /exercise-history?refs=a,b` | `workout_sets`, read | For up to 40 exercises: the last finished workouts with their done sets, and the bests (`LastSetsResponse`) |

Every route that takes an ID or a reference has a probe in `cross.test.ts`; the writers are in `test/data/read-only.test.ts`; the checks of §7.5 for the Worker, the records worked by hand and the matrix cases of each `query()` and `derive()` are in `test/training/workouts.test.ts`.

## 6. Strength

How each screen behaves is the feature spec's to say (T3.1). This section fixes what the server holds and the rules that are not a matter of drawing.

**As written (T3.1, 21 Dec 2026).** The feature spec's [sections 37 to 58](feature-spec.md#37-phase-3-strength-how-this-part-is-read) say how each screen of this section, of [§4](#4-the-exercise-library), [§7](#7-logging-with-no-connection) and [§8](#8-timers-and-guided-workouts) behaves. No decision was asked of the owner for it: everything it adds is a Default the owner sees drawn at T3.12. What it adds to this plan is listed in its [§58](feature-spec.md#58-what-this-changes-in-the-phase-3-plan), and the tasks named there build it:

- **The shared package (T3.4)**: the ranges and caps of the spec's §38.7; a distance unit and a unit for weights lifted; the settings' new fields, each defaulted (a rest after each set, effort asked, Training on Today, the plates' unit, a count of pairs a plate size); the Defaults of the rules: warm-ups at 50%, 70% and 85% of the first work set for 8, 5 and 2 reps, a step of 5 lb or 2.5 kg, the lower of two equally near weights from the plate calculator, a tenth less rounded to the step; `progression.ts` answering which case a suggestion is and its numbers, never words; volume counting weight added to a bodyweight set and nothing for an assisted or plain one; no estimated maximum from added weight; a first time not a record.
- **Routines (T3.4, T3.6)**: a planned set holds its kind and its reps, time or distance, and a work set may hold a starting weight used until the exercise has been logged once; the rule and its range of reps are on the routine's exercise. All inside `items`.
- **Workouts (T3.7, T3.8)**: finishing sends the planned sets left as deleted rows; one workout open at a time is the phone's rule and the server does not refuse a second; a workout deleted on another device can be put back by a write with a higher `rev`; a set typed for an earlier day is done at the workout's start time.
- **The screens (T3.9 to T3.11)**: the addresses of the spec's §39, the same under either placement of decision 4; a band on every screen while a workout is open; the states of a waiting workout in its §53.
- **Own exercises (T3.6)**: "Make my own copy" of a catalog exercise copies no instructions and no pictures, which stay their author's.

### 6.1 A workout

- A workout is started empty, from a routine, or from the plan's routine for the day. Starting from a routine copies its exercises and planned sets into the workout; changing the workout never changes the routine, and the member is offered "Update the routine" at the end when they differ.
- **A set** is of one kind: warm-up, work, or drop. It is planned until it has `done_at`, and only a done work or drop set counts toward records, volume and the next suggestion.
- **A superset** is exercises sharing a letter in the workout; the screen walks them in turn. It changes nothing on the server but the letter.
- **Bodyweight.** A set of a bodyweight exercise is its reps. A weighted or assisted one holds the weight added, negative when assisted. Volume and records for these are by reps and by weight added; the member's own weight is not added in (Default).
- **Editing afterwards** is the same write as logging ([§7.3](#73-how-it-reaches-the-server)): a past workout can be changed or deleted, and one can be added for an earlier day. Nothing is logged for a day more than one day ahead, as in Check-in.

### 6.2 Records and the one-rep estimate

- **Estimated one-rep maximum** by Epley's formula (1985) or Brzycki's (1993), the member's choice, Epley by default, each implemented from its publication and tested against hand-worked cases, and given only for sets of 1 to 12 reps, beyond which neither was meant to be used.
- **Records** for an exercise: the heaviest weight, the best estimated maximum, the most reps at each weight, the most volume in one workout; for a timed or distance exercise, the longest. They are worked out when read, from done sets, through `scope.query()` with its matrix case; nothing is stored, so a corrected set corrects the records.
- **A record made in a workout** is marked on the phone as the set is ticked, from the bests it was given when the workout was opened, so it is marked with no connection too.

### 6.3 Warm-ups and plates

- **Warm-up sets** are offered from the first work set's weight by a rule of this project's own (a few lighter sets at fixed shares of it with fewer reps, each rounded to a weight the member's plates can make). They are a suggestion the member adds or ignores. The shares are named constants.
- **The plate calculator** is one pure function in the shared package: a target, a bar, the plates owned; it answers the plates a side and the nearest weight that can be made. It runs on the phone.

### 6.4 Progression and coaching

This project's own design, one pure function in the shared package (`progression.ts`), tested against hand-worked cases, with every number a named constant and a Default the owner can change.

- **A routine's exercise has a rule**: none; **add when done** (when every work set last time reached its planned reps, add the exercise's step); or **reps, then weight** (work within a range of reps; when every work set reaches the top of the range, add the step and start again at the bottom).
- **The suggestion** for a set is the last workout's same set, moved by the rule. After two workouts running that fell short, it repeats the weight; after three, it suggests a tenth less. Each suggestion says why in a line ("All 3 sets at 8 last time: up 2.5 kg").
- **It suggests and never writes.** A suggestion fills a planned set, which the member changes freely. Nothing changes a routine but the member.
- **Not offered**: judgements of effort, pain or recovery, swapping an exercise for another, anything that reads as medical or as a verdict. `PRODUCT.md`'s voice applies.
- **Under 18** the same suggestions are offered, since they only repeat what the member did and add a small step (Default; decision 11).

### 6.5 Plans

A plan is a cycle of one to eight weeks, each with a routine or nothing on each weekday, starting on a date. Today shows the day's routine and "Start". A day's routine not done is simply not done: nothing moves, and nothing is marked missed. One plan is in force at a time, by date.

### 6.6 As built: the shared package (T3.4)

Built on 21 Dec 2026, with the numbers of the feature spec's [§58](feature-spec.md#58-what-this-changes-in-the-phase-3-plan) (T3.1), read on its pull request before it merged and checked again after. Every number below is a named constant and a Default.

- **`training.ts`**: the lists (17 muscles, 12 kinds of equipment, 7 categories, 3 levels, the 5 things a set records, the 5 licenses and 2 sources), `recordsFor()` (what a set records from the category and equipment, this project's own table), references (`catalog:<id>`, `own:<id>`: `parseExerciseRef()`, `exerciseRef()`), the catalog's short form and whole exercise, a member's own exercise and their settings for an exercise, `setProblem()` (a set against what its exercise records and the spec's §38.7 ranges: a weight lifted 0 to 1,000 kg, added or taken off up to 500 kg, distance and time with either left empty but not both), routines (a planned set's starting weight on a work set only; the rule and its range on the routine's exercise), plans (`planInForce()`, `planWeekIndex()` counting sevens of days from the start, `routineOnDay()`; of two plans starting the same day the higher ID wins), and the workout's one write: `WorkoutRow`, `WorkoutExerciseRow`, `WorkoutSetRow` with their `rev` and `deletedAt`, `PutWorkoutRequest` (each row once, at most 40 exercises and 400 sets, a done set checked against its exercise when the exercise is in the body, a workout of more than nothing and at most a day), `Workout` (the answer, deleted rows included, with its summaries), `takenRows()` and `isNewer()` (the rule `upsertNewer()` will hold). Also `TrainingSettings` (§54: the unit lifted in, the bar, the plates' unit, plate sizes each with a count of pairs or none for as many as a weight needs, the rest, a rest after each set, the formula, effort, the screen awake, sound, Training on Today), `defaultTrainingSettings()` from the body weight unit, and the step: `usualStepKg()`, 5 lb or 2.5 kg.
- **`strength.ts`**: `oneRepMax()` by Epley (1985) and Brzycki (1993), for 1 to 12 reps, a single rep being its own maximum; `counts()`, `setVolume()` (weight added counts, assisted nothing), `workoutSummary()`, `workoutDuration()`; `bestsOf()` for each of the five kinds of exercise as the spec's §47 lists them (no estimate from added weight; the least assistance only while nothing was done unassisted), `newRecords()` (from the bests the phone was given and the earlier sets of the same workout; an exercise with no history, or a first set at a weight, marks nothing), `isVolumeRecord()` for the summary; `platesFor()` (every loading one side can make, so a weight that taking the heaviest plate first would miss is found; the nearest weight, the lower of two equally near; fewer plates, then heavier); `roundToStep()`; `warmUpSets()` (50%, 70% and 85% for 8, 5 and 2; under the bar is the bar; two the same are one).
- **`progression.ts`**: `suggestSets()`, one suggestion a planned work set with the case it is and its numbers (`never_logged`, `same_as_last`, `all_reached`, `fell_short`, `in_range`, `top_reached`, `short_twice`, `ease_off`), never words. Short workouts are counted running from the latest; the second says so, the third eases off a tenth to the step, and the count then starts again. An assisted set eases off by taking more off.
- **`timers.ts`**: the six shapes of the spec's §51 (`every_minute` with a round of a minute or longer), their ranges (1 to 100 rounds, a span of 5 seconds to an hour, 50 steps, six hours in all), `TimedResult` (rounds with reps, a time, or capped with reps), a running timer's record with a lead-in of ten seconds and `skipLeadIn()`, `timerState()` (a pure function of the record and the moment), `nextChangeAt()` for the tone, and `timerResult()` for the form at the end.
- **The settings**: `units.distance` (`mi` or `km`, defaulted to `mi`) and `training`, absent until saved, read through `trainingSettingsOf()`. The web app's `CACHE_VERSION` is 6. No screen shows either yet; the Units page keeps the distance it reads.
- **`LIMITS`** gains the caps of the plan's §5 and the spec's §38.7. **Fixtures** (`fixtures/training.ts`): invented catalog exercises, two own exercises, two routines, a two-week plan, and a workout as sent and as answered.

## 7. Logging with no connection

The gate's third sentence, and the one part of this phase with no earlier pattern to copy. This app is a website installed to the home screen, so everything here must hold in iOS Safari with no background work at all.

### 7.1 What it covers

- **With no connection a member can**: start a workout (empty, from a routine, from the plan), log, change and remove its sets and exercises, add an exercise from the library, use the rest timer, the plate calculator and the suggestions, finish the workout, and see the workouts still waiting. They can do the same to a workout already on the phone from the last seven days.
- **Needing a connection**: making or changing a routine, a plan or an exercise; an exercise's instructions and pictures unless already opened; history beyond what the phone holds; everything outside training, as before ([conflict 11](#3-conflicts-with-the-build-plan-and-the-outline)).
- **A phone that has never opened Training with a connection** cannot start a workout without one, and says so: it would not know the member's units, routines or exercises.

### 7.2 What the phone holds

- **The saved copy** (the query cache, T1.21) gains, under the member's profile ID as its rule requires: the catalog's short form and the member's own exercises, their routines, the plan in force, their exercise settings, the last seven days of workouts, and for each exercise in a routine its last workout's sets and its bests. `CACHE_VERSION` is raised. The catalog's short form is too large for `localStorage` beside the rest, so the saved copy moves to IndexedDB in the task that adds it (T3.8).
- **The workouts waiting** are a second store in IndexedDB, under the member's ID: each workout whole (itself, its exercises, its sets), with which rows have changes not yet taken by the server. It is the truth for a workout until the server has it.
- **It is never thrown away by the app.** A waiting workout stays until the server has taken it or the member discards it, asked first. Signing out with workouts waiting sends them first, and if that fails says how many would be left on the phone and asks. They are kept under the member's ID and shown only to that member signed in again: another member signing in on the same phone sees nothing of them and is told nothing.
- **The phone is asked to keep its storage** (`navigator.storage.persist()`), and T3.3 finds out on an iPhone what that is worth.

### 7.3 How it reaches the server

The rest of the app makes a row with the client's ID and changes it by naming the version it read. A phone with no connection cannot read a version, so a workout's three tables work differently, and only they do:

- **Every row has a `rev`**, a counter the phone raises each time it changes that row, and **deleting is a change**: the row stays with `deleted_at` set.
- **One write, `PUT /workouts/:id`**, carries the workout and those of its exercises and sets that have changes, each whole, with its `rev`. The server writes each with a new scope helper, `upsertNewer()`: insert the row, or, where a row of that ID is already the profile's own, replace it only when the `rev` sent is higher. All of it is one batch, chunked to the parameter cap, with the workout's summaries worked out again in the same batch.
- **So the same write sent twice changes nothing the second time**, a write that arrives late and out of order cannot undo a newer one, and no set can be written twice, because a set is its ID. That is the gate's "without duplicate sets", and it holds without an idempotency key.
- **The answer is the workout as the server now holds it.** The phone marks as taken every row whose stored `rev` is at least the one it sent, and redraws from the answer.
- **The same set changed in two places.** Two phones that each changed a set from the same starting point both send the same `rev`. The first to arrive is kept; the second changes nothing, and that phone sees the stored set in the answer. One person on two phones at once is rare enough that this plan does not ask them a question about it; the feature spec says what the screen shows when a row the phone sent comes back different. A workout deleted on one phone and changed on another stays deleted unless the change has the higher `rev`.
- **A row of another member's ID** is never replaced (the helper writes only where the stored row is the profile's own) and never answered; the write answers as it would for an ID nobody has, and a probe in `cross.test.ts` holds that.
- **Deleted rows are kept**, small as they are, so that a write arriving months late cannot bring a set back. No list, record, Trends section or export reads them.
- **With a connection the app uses the same write.** There is one way a set reaches the server, not an online way and an offline way that could disagree.

### 7.4 When it is sent

iOS gives a website no background sync, so sending happens only while the app is open: when a change is made with a connection, when the connection comes back, when the app is opened or returns to the screen, and every half minute while something waits. A workout that is waiting says so on Today and on itself. A write that the server refuses for a reason that will not pass (a workout past its caps, a session ended) is kept, marked with the reason, and not sent again until the member acts; a session that has ended asks the member to sign in and then sends.

### 7.5 How it is checked

- **In the Worker's tests**: the same write twice; writes in every order; a lower `rev` after a higher; a write split and sent as two; another member's IDs.
- **In the web's tests**: the store and the sender against a server that fails, answers late, answers twice and loses the answer.
- **In the end-to-end run**, in Chromium and WebKit: the connection cut, a whole workout logged, the app closed and opened again, the connection back; then the sets counted on the server.
- **On an iPhone**, by a person, at the gate: there is no other way to know the installed app keeps a workout through aeroplane mode, a closed app and a locked phone.

### 7.6 As built: the phone's store and sender (T3.8)

Built on 22 Dec 2026, in the web app's `src/api/`, with no screen of its own: the workout screens that write to the store are connected after the design gate (T3.14). Where it differs from §7.2 to §7.4 or adds to them:

- **One database, two stores** (`idb.ts`): IndexedDB's `fitnessflare` database, with `cache` (the saved query cache, one JSON text under `fitnessflare:cache`) and `workouts` (one record a workout, keyed `<member ID> <workout ID>`, with an index by member). `idb.ts` is the only file that opens it. `main.tsx` asks for `navigator.storage.persist()` at start (T3.3 found an iPhone grants it with no prompt).
- **The saved copy** (`persist.ts`) is written to IndexedDB through a `CacheStore`, at most once a second as before, and decides at the moment of writing as before (nothing while the session has ended; only the member `/me` names). Only a full disk (`QuotaExceededError`) leaves the oldest answers out; any other failed write keeps the copy there was. A write asked for as the page unloads may be lost with it, where `localStorage`'s was not; on a phone the app is hidden before it is closed, and the hidden event writes it first. The copy a release before left in `localStorage` is removed unread at start (`dropOldCopy()`). `CACHE_VERSION` is 7.
- **Training's kept answers** (`training.ts`, `KEPT_KINDS`): `catalog`, `exercises`, `exerciseSettings`, `routines`, `trainingPlans` (every plan; the one in force on a day is worked out on the phone with `planInForce()`, so no day's answer is needed), `workouts` (today and the six days before) and `lastSets` (one a routine, by its exercises' references). `keepTrainingOnPhone()` asks for all of them, as Training will when it is opened with a connection; `trainingOnPhone()` says whether a workout can be started with none (§42).
- **The store of waiting workouts** (`workoutStore.ts`): each record holds the workout's three kinds of row, deleted ones too, and `taken`, the `rev` the server is known to hold of each row; a row with a higher `rev` is waiting. A change is a function from the workout to the workout: `withRevs()` checks each row with the shared schema (trimming a name as the server would) and raises the `rev` of each row whose content changed, and only those; a row left out is kept, never dropped. `removeExercise()` deletes an exercise with its sets, and `finishWorkout()` deletes the planned sets left (feature spec §43.7, §58). One open workout a member (`start()` answers the open one), and nothing new at `LIMITS.waitingWorkouts`. Every function takes the member's ID and reads only that member's records; changes run one at a time. A record leaves the store only when the member discards it or the server holds it whole once it is finished; an open workout stays, since the band is drawn from the store (§58).
- **The answer** (`withAnswer()`): every row it holds is marked as held at its `rev`; a row this phone has not changed since becomes the server's, and if it differs from what this phone had, the workout says once that it was changed elsewhere (§53.4); a row changed while the write was on its way is kept and still waits; rows another device added are taken in. A deletion from elsewhere keeps this phone's rows as they are and asks; "Put it back" (`putBack()`) sends the workout undeleted and each row with a `rev` above the server's.
- **The sender** (`workoutSender.ts`): `PUT /profiles/<member ID>/workouts/:id`, never `me`, so under another member's session the server answers 404 and writes nothing. It is started by `SignedInFrame` for the member `/me` names, and sends at once, on every change the member makes (`onChanged()`, which an answer or a read never sets off), when the connection returns, when the app comes back to the screen, when the session is alive again, and every 30 seconds while something waits (`RETRY_MS`). A round stops at no connection or an ended session; a 401 leaves every waiting workout's line at "Sign in again"; 422 `too_many` is refused as too big, 422 `ahead` as a day the server will not take, and any other 400, 409 or 422 as `problem`, a third reason the spec did not name (a fault in what the app sent, which "Discard" answers); anything else (5xx, 404, 429, an answer this release cannot read) is kept and tried again. A refused workout is not sent again until the member changes it. The same rows already answered once are not sent again, so a server that kept an older `rev` cannot set off a loop.
- **Signing out** (`sendBeforeSignOut()`, `MorePage`): sends first, then asks in place of the button with the spec's words when workouts are still only on this phone (`MoreScreen`'s `signOutWaiting`, at `/mock/shell/more?scene=sign-out-waiting`); "Sign out anyway" signs out and removes nothing from the store. It is drawn in More's own style; T3.10's `SignOutWaitingSheet` draws the same question for the design gate, and T3.14 keeps one of them.
- **How it is checked** (§7.5, the web's): `workoutStore.test.tsx` (revs, a closed app's database opened again, another member seeing and drawing nothing, one open at a time and the cap, every kind of answer), `workoutSender.test.ts` (a server in memory that keeps rows as `upsertNewer()` does: a whole workout logged with no connection then sent once, a server failing, an answer lost, late and twice, four writes in every order, an ended session, a refusal, the triggers), `persist.test.ts` (IndexedDB, Training's kinds, a full disk, the old copy dropped), `training.test.ts`, and `pages.test.tsx` (signing out with workouts waiting). The end-to-end run reads the copy from IndexedDB (`savedCopy()` in `e2e/helpers.ts`) and drops an old `localStorage` copy; logging a workout with the connection cut is T3.14's, once there is a screen to log it on.

## 8. Timers and guided workouts

- **Kinds**, generic and named in plain words: a rest timer between sets; **intervals** (work and rest, a number of rounds); **every minute** (a round starts each minute for a number of minutes); **as many rounds as possible** (in a set time); **for time** (a stopwatch, with an optional cap); and a list of steps each with its own time.
- **A timer's shape** can be saved on a routine. Run with a routine it is a workout of kind `timed`; its result (rounds and reps, or the time) is kept with the workout, and its sets can be ticked as usual.
- **Every timer is worked out from the clock** and kept on the phone under the member's ID, as T2.19's is: locking the phone, switching apps or closing the app loses nothing ([conflict 3](#3-conflicts-with-the-build-plan-and-the-outline)). The tone is Web Audio, opened by a press; the screen is kept awake where the member has chosen it and the browser allows.
- **A guided workout** is the workout screen leading: it shows one exercise at a time with its picture and first instruction, the set to do, a large "Done", then the rest timer, then the next. Timed sets count down and tick themselves. It is a way of showing a workout, with nothing of its own on the server. It does not speak (not in Phase 3).

## 9. Activities

### 9.1 What an activity is

A run, walk, hike, ride, swim or other, on a day, with a distance and a time. It comes from a file, with a track and often heart rate, or it is typed, with neither. Strength workouts are not activities and activities are not workouts: Today's Training card and Trends show both.

### 9.2 Reading a file

- The file is uploaded as an asset of kind `activity_file` in T0.9's two steps: FIT or GPX, told apart by its first bytes, at most 4 MB.
- A job, `import_activity`: `read` parses the file (FIT with `fit-file-parser`; GPX with a small reader of this project's own, since GPX is plain XML with a published schema), works out the summary, splits, laps and time in zones with the shared package's functions, and writes the track and its display copy as assets; then it waits for **review**: the member sees the day, sport, distance, time and the line of the track, picks the sport and shoes if the guess is wrong, and saves. `save` writes the activity. Cancelling removes the files.
- **The same file twice** is found by its SHA-256 and answers the activity already there.
- **The day** an activity belongs to is the day it started in the member's time zone, shown at review and changeable there.
- **Several files** can be chosen at once; each is its own job, at most ten waiting (Default).
- **Memory.** The parser holds the whole file and makes an object a record: about 13.5 times the file's size in heap, as T3.3 measured. Eight megabytes needs about 113 MB and does not fit in a Worker's 128 MB; four needs about 57 MB and is the cap, which is still more than 30 hours of recording at a point a second ([§2](#2-what-was-checked-and-what-it-changed)). The parse's result is let go before the track is built.
- **What is distrusted**: a file is somebody else's program's output. Every number read is range-checked by the shared schema; a point outside the world, a time that goes backwards and a heart rate outside the vital's range are dropped and counted; a file with no usable record fails with a reason the app can say.

### 9.3 A stored track

This project's own format, in the shared package (`track.ts`), versioned in its first field:

- **The track** is one gzip-compressed JSON object of columns: seconds from the start, latitude and longitude as whole numbers of hundred-thousandths of a degree, elevation in decimetres, distance in metres, heart rate, cadence and power, each column delta-coded and any but time allowed to be absent. At most a point a second and 100,000 points; a longer recording is thinned evenly and says so.
- **The display copy** is the same shape thinned to at most 2,000 points, which is what a phone draws and all it needs for the line, the elevation profile and the heart-rate chart.
- **D1 holds only the summary**, with splits a kilometre or a mile worked out for both at import, laps as the device marked them, and seconds in each zone.
- A track is its member's alone, served through their scope `private, no-cache`, never kept by the service worker, and in no saved copy.

### 9.4 The map

A track is always drawn without one ([conflict 6](#3-conflicts-with-the-build-plan-and-the-outline)). Decision 6 is whether a map goes under it, and from where: the install's own tiles (a single PMTiles file of the household's region in the install's bucket, served by the Worker, so nothing leaves), a public tile server (simplest, and it learns where members run), or no map. With a map, `maplibre-gl` is loaded only on an activity's screen.

### 9.5 Heart-rate zones

Five zones, by one of three methods, each from its publication and tested against hand-worked cases: a share of the maximum heart rate; a share of the reserve between resting and maximum (Karvonen's method), with the resting figure from Check-in's latest; or bounds the member types. The maximum is typed, or estimated from age by Tanaka, Monahan and Seals' formula (2001), and the app says which. The default bounds are the widely published tenths from 50% to 100%. Zones are numbered, not named, and no zone is called good or bad. **An activity's seconds in each zone are worked out when it is imported and kept**: changing zones later does not change past activities, and an activity can be read again from its file to use the new ones.

### 9.6 Shoes and fitness tests

- **Shoes**: a pair has a name, a start date and distance, and a target. An activity names a pair; a usual pair for a sport is picked for it at review. A pair past its target says so once, plainly.
- **Fitness tests**, a short list of this project's own choosing from published protocols, each a number the member types or an activity they mark as the test: the 12-minute run (Cooper, 1968), with its published estimate of maximal oxygen uptake shown as an estimate for adults; a timed 5 km; a count of push-ups; a typed one-rep maximum for an exercise; a measured maximum heart rate, which the zones can then use. Results are kept and drawn over time. No result is graded, and no table of norms is shown.

### 9.7 Run programs

Written fresh for this project by T3.2, as data in the shared package (`programs.ts`): a few programs to start with (walking and running to a first 5 km; building from 5 km to 10 km; steady easy running). Each is weeks of sessions, a session a list of steps (walk, run, easy, by time or by distance). A member starts one on a date and picks their weekdays; Today shows the next session; a session is done when an activity is marked as it, or ticked by hand. Its steps can be run on the interval timer. A session not done waits, and the days after it move with it. The programs say plainly that they are general, not advice for a body or a condition. **The owner reads each program's content at the design gate** before it ships.

## 10. Routes and weather

Neither is part of the gate, and both wait on decisions; they are the last tasks, and either can be waived to Phase 7's scope walk.

### 10.1 Routes

A member asks for a loop of a length from a start point, for running, walking or riding. The Worker asks the routing server the install names for ordinary routes through points this project places around the start by its own method (Valhalla has no loop request), keeps the best of a few tries, and shows it on the activity's map or line with its length and climb. A route can be saved, and downloaded as GPX to follow in another app. The phone never talks to the routing server; the Worker does, so the server sees the install's address and the points, not the member's. With no server set, the feature is not shown.

### 10.2 Weather

The temperature, wind and sky at an activity's start, asked once when it is imported and kept on the activity; and the next hours' forecast on a planned run. The Worker asks Open-Meteo, with the place rounded to two decimals of a degree (about a kilometre), and shows its credit as its license asks. Off unless the owner or an admin turns it on for the install (decision 9).

## 11. Training in Trends, the energy target, importing and export

### 11.1 Trends

New sections, each one route with a range in and a row a day out, grouped by week and month on the phone, each with its table and CSV, as [§7 of the Phase 2 plan](phase-2-plan.md#7-trends-tables-and-export) built them:

| Section | Shows |
| --- | --- |
| Training days | Which days had a workout or an activity (the strip of days Phase 2 planned and did not need), days a week, and weeks in a row with at least one |
| Strength | Workouts, work sets and volume a week; for one exercise the member picks, its best estimated maximum and heaviest set on each day it was done; work sets a muscle a week |
| Running | Distance a week for a sport the member picks; each activity's pace; the longest; average heart rate against pace where a track has heart rate |
| Heart-rate zones | Time in each zone a week, stacked |

No race time is predicted and no "fitness" or "load" score is made up: Trends shows what was done.

### 11.2 The energy target

This project's own design, in the shared package's `energy.ts`, each number a named constant and a Default.

- **A day's exercise energy** is the sum of its activities' and workouts' energy. An activity's is the device's figure where its file gives one; otherwise, and for a strength or timed workout, an estimate from the time, the member's weight and a metabolic equivalent for the sport from the 2011 Compendium of Physical Activities (Ainsworth and others), less what resting would have used in that time. The app says which each is.
- **Earning it back** is a calculation setting, dated like the rest: `none` (the default), `all`, or `half`. With it on, the day's target is raised by that share of the day's exercise energy, after the goal mode and before the floor, and the breakdown on Today names the line.
- **Not twice** ([conflict 10](#3-conflicts-with-the-build-plan-and-the-outline)). Turning it on says, once, that the activity level should now describe the day outside training, and offers to change it. With the **adaptive** figure of Phase 2 it is not offered: that estimate is worked out from what the member ate and weighed, so it already holds their training.
- **Different days of the week.** `weekdayShift` moves each weekday's target by a percentage, the seven summing to zero and each within a quarter either way, so a week's total is unchanged. The floor still applies to each day. Not offered under 18, like everything that lowers a day's target.
- The day view's answer changes shape, so `CACHE_VERSION` is raised; Trends' goal for a day is worked out the same way, as it is for the adaptive figure.

### 11.3 Importing and export

- **This app's format gains files**: `workouts` (a row a set: day, workout, exercise, set order and kind, weight, reps, time, distance, effort, note), `activities` (a row an activity, its summary) and `exercises` (the member's own).
- **A workout file from elsewhere** goes through Phase 2's importer unchanged in shape: mapping on screen, a unit question for weight, review, writing in stages, undo. One new step in review: an exercise name the library does not have is matched by the member to one it does, or made as their own, as meal names are. No other product's column is named in this repository.
- **The whole-profile export** gains those three files, routines, plans and training settings in `settings.json`, and, when ticked, `tracks/` as GPX, a file an activity. Tracks are left out unless ticked, as photos are: a track is where a member lives.

## 12. The gate

One member, the owner unless they name another, on an iPhone, in the app installed to the home screen:

1. **A planned strength workout.** A plan with a routine on a day; on that day Today offers it; it is logged set by set with the rest timer, at least one superset and one warm-up; it is finished. Its history shows it. The records and the volume the app shows equal those worked out by hand from the sets typed, and Trends' Strength section shows the week.
2. **An imported run.** A file from the household's own watch, got out by whatever app the owner chooses, is imported. Its distance, time and average heart rate equal what the watch's own app shows for that run, to the rounding the app displays. Its track is drawn, its splits and time in zones are shown, and Trends' Running section has it.
3. **Every library exercise shows its instructions and images**, as [conflict 1](#3-conflicts-with-the-build-plan-and-the-outline) reads it. A test walks the whole imported catalog on staging: every exercise has instructions, every picture stored is served, every exercise has a picture or its muscle diagram, and every exercise and picture that needs a credit shows one. The owner opens ten exercises of their choosing.
4. **A workout logged with no connection.** With the phone in aeroplane mode: a workout is started from a routine, logged, the app closed and opened again part way, and finished. The connection comes back and the workout is sent with no press. The sets on the server are the sets typed, each once; sending the same write again by hand changes nothing.

The gate passes when all four are done with no workaround; a workaround is written up as an issue and fixed, or accepted by the owner in writing, as before.

**Where:** on staging unless the owner says otherwise, as the last two gates were. **Who:** parts 1, 2 and 4 need a person and a phone. Phase 2's gate was run through the API at the owner's request; that cannot stand in for part 4, whose whole point is the phone, and this plan says so now rather than at the gate. The end-to-end run rehearses all four in Chromium and WebKit first (T3.29).

**Not part of the gate:** timers and guided workouts beyond the rest timer, programs, shoes, tests, the energy setting, routes, weather, the workout importer. Each has its own acceptance checks in [§14](#14-task-list).

## 13. Decisions for the owner

Each has a default. Approving the plan with no other word accepts them. **Decided 21 Dec 2026: the owner approved the plan with every default below.** They are recorded in the first plan's [Decisions](implementation-plan.md#decisions).

| # | Decision | Default |
| --- | --- | --- |
| 1 | **Exercise pictures.** Free Exercise DB's pictures have no known license. (a) Import its data without its pictures; show licensed pictures (wger's) where an exercise has them and this project's muscle diagram where it has none; read the gate so. (b) Import its pictures anyway, for a private household. (c) Hold the library until its maintainer replaces them | (a). (b) copies pictures nobody has leave to copy into an install of a public, AGPL project, and the build plan asks for the license to be confirmed first. The import can be run again when the source's pictures are cleared |
| 2 | **A catalog kind in the policy table**: imported exercises read by every member, written only by the import. Or (b) household library rows belonging to whoever ran the import | The catalog kind. It is a new kind, not a loosened entry, and it holds nothing of any member's. You see it as a policy snapshot diff in T3.5 |
| 3 | **Routines and plans**: each member's own, or shared in the household as meals are | Each member's own. A member can be given "share a routine" later; taking it back would be harder |
| 4 | **Where Training lives.** The tab bar is Today, Foods, Log, Trends, More. (a) A Training card on Today (the day's routine, Start or Resume, the day's activities), "Workout" beside food in Log, and the rest (routines, plan, history, library, programs, shoes, tests) in a Training place under More. (b) Training takes Foods' place in the tab bar, and Foods is reached from Log and More | (a), drawn both ways at the first design gate before anything is connected, as decision 6 of Phase 2 was |
| 5 | **Files read**: FIT and GPX, or FIT alone as the build plan names | FIT and GPX. The apps that get a workout off an Apple Watch write one or the other. TCX is not read |
| 6 | **A map under a track.** (a) No map: the track as a line with its marks and profile. (b) The install's own tiles: you make one file of your region once and upload it; nothing leaves the app. (c) A public tile server: no work, and it sees where each member ran | (a) first, with (b) built so that a map appears when the install has a tiles file. (c) only on your word |
| 7 | **A routing server for routes.** (a) None: route generation is not shown, and is taken up at Phase 7's scope walk. (b) The public FOSSGIS server, under its fair-use policy, which then sees every start point. (c) Your own Valhalla, on Cloudflare Containers or elsewhere, for your region | (a) until you name a server; the feature is built to an install setting so (b) or (c) is a setting, not a change to the code. T3.27 is built only if you choose (b) or (c) |
| 8 | **A notification when a rest ends or a timer finishes**, with the phone locked | Not in Phase 3. It needs Web Push, which Phase 5 plans for reminders; the timers are right when the phone is looked at |
| 9 | **Weather**, from Open-Meteo, with the place rounded to about a kilometre | Built, off until you turn it on for the install |
| 10 | **What works with no connection**: workouts only, or food, water and Check-in too | Workouts only, as the build plan's gate asks. The rest would be a phase's work of its own on tables built for another way of writing |
| 11 | **Under 18.** Suggestions for the next set, the programs, fitness tests and zones offered at any age; the weekday shift not offered under 18; earning energy back offered, since it only raises a day's target | As written. Any of them is yours to withhold |
| 12 | **Earning energy back with the adaptive figure** | Not offered together ([§11.2](#112-the-energy-target)) |
| 13 | **Two design gates** (strength, then activities) and one phase gate, or one of each | Two design gates, so strength is in use while activities are drawn |
| 14 | **Who builds.** As before: this plan, the feature spec and the authorization review by Fable, every other task by Opus | As before |

**The design gate, 3A (T3.12), passed 22 Dec 2026.** The owner reviewed T3.9 to T3.11 on staging and answered: "training should be its own tab in place of food as the default. But make it an option for each user depending on their priorities. Some may not use the food tracking at all. Everything else approved." So:

- **Decision 4 is changed: placement (b), as each member's choice.** Training takes Foods' place in the tab bar for every member by default (Today, Training, Log, Trends, More), and each member may choose Foods there instead, under More > Food and training (`/more/food-and-training`). Whichever is not in the tab bar is a row under More; Foods is also reached from Log. The choice is a setting of the member's own (`settings.tab`, `training` or `foods`, defaulted to `training`, so a row saved before it reads as Training), and changes the tab bar and the rows, never the screens or their addresses ([feature spec §39](feature-spec.md#39-where-training-is)). The tab was drawn only once the Training place it leads to was connected (T3.13).
- **Every other screen of T3.9 to T3.11 is approved as drawn**, with its Defaults. That settles the one question asked beside the gate: the plate calculator opens from an exercise's menu in a workout, not beside each weight, which has no room at a phone's width.
- **A member who does not track food may turn it off.** The owner's words went further than the tab ("some may not use the food tracking at all"), so the choice was put to them on its own, and they decided the same day: add a switch. "Track food", on for everyone, is under More > Food and training; with it off Today and Log draw no food, the tab is Training, and nothing logged is deleted ([feature spec §39](feature-spec.md#39-where-training-is)). What it hides is drawn as mock screens for the owner before it is connected.

**As built (T3.12's tab choice, 22 Dec 2026).** `TabChoice` and `Settings.tab` in the shared package's `profile.ts`; the shell reads the member's settings (`useTab()` in `apps/web/src/shell/tab.ts`) and `SignedInFrame` draws Training in Foods' place for a member whose tab is Training, with a Foods screen inside More, or a Training screen inside More for a member who keeps Foods; More gains the other place's row and "Food and training"; the Food and training screen (`FoodAndTrainingScreen`, `FoodAndTrainingPage`) at `/more/food-and-training`, its mock at `/mock/settings/food-and-training`. Track food is `Settings.food` (on by default); `tabOf()` gives Training when it is off. Its screens are mocks only: `FoodAndTrainingScreen`'s `food`, `TodayScreen`'s `food`, `AddFoodScreen`'s `foodOff` and the shell's `food` (the Log button's name) are given on the mock screens alone, and the connected pages pass none of them until the owner has seen them. `TRAINING_TAB_READY` in `tab.ts` held the tab and the rows back until `/training` was connected; this change reached `main` after T3.13 and turned it on, so every member now has Training in the tab bar unless they choose Foods. The saved cache's version is 8 (after T3.8's 7) for the settings' new fields.

Things only the owner can do: allow wger's and the sources' hosts for the session that reads them, and try storage on their phone (T3.3); approve the catalog kind (T3.5); run the first import on staging and production (T3.13); approve the mock screens and read the programs (T3.12, T3.23); choose the app that gets a file off the watch, and the gate (T3.31).

## 14. Task list

Each task is one pull request with its ID in the title, built by Opus unless the last column says otherwise. Sizes are as in the first plan: S an hour or two of a session, M most of a session, L a full session that may need a second. "Needs owner" marks a dashboard step, a decision or an approval.

| ID | Task | Acceptance checks | Size | Who |
| --- | --- | --- | --- | --- |
| T3.0 | **This plan.** | The owner approves it, with their answers to [§13](#13-decisions-for-the-owner) recorded in it and in the first plan's Decisions | M | Fable; needs owner |
| T3.1 | **Feature spec, 3A.** New sections of `docs/feature-spec.md` for the library, an exercise, a workout and its sheets, routines, plans, timers, guided workouts, logging with no connection, Training on Today and under More, training settings | Every screen has its states and rules, the states of a waiting workout among them; every Default is marked; the reference product's pages read are listed and nothing of its design is taken | M | Fable; needs owner |
| T3.2 | **Feature spec, 3B, and the programs.** Activities, importing a file, zones, shoes, tests, programs with their content, Training in Trends, the energy settings, the workout importer, the export's new files, routes and weather as decided | As T3.1; each program is written out week by week for the owner to read | M | Fable; needs owner |
| T3.3 | **What was not verified.** wger's API read and each license counted; `fit-file-parser` at the cap in the Workers runtime; storage in the installed app on an iPhone. `docs/licenses/exercise-sources.md` | [§2](#2-what-was-checked-and-what-it-changed)'s "Not verified" table is filled in with what was found; a cap or a design that does not hold is changed in this plan in the same pull request | M | Opus; needs owner (hosts, phone) |
| T3.4 | **Shared package, 3A.** `training.ts` (the lists, references, routines, workouts, the sync's shapes), `strength.ts` (the two one-rep formulas, records, volume, warm-ups, plates), `progression.ts`, `timers.ts` (each kind worked out from the clock), fixtures | Each formula matches hand-worked cases from its publication; the plate calculator's cases include a weight that cannot be made; each progression rule's cases are worked by hand; a timer's state is the same however often it is asked; every fixture validates | M | Opus |
| T3.5 | **The catalog on the server.** The catalog policy kind and `catalog()`; the two tables; `catalog_import` with its tool; the two providers; pictures in R2; the read routes and the admin routes | A member reads the catalog and cannot write it by any route; an admin's import run twice leaves each exercise once; an exercise gone from its source is retired, not deleted; an entry with a license outside the list is not imported; a picture that is not an image is refused; `pnpm check:data` allows the one new use and refuses it in a handler; the policy snapshot's diff is in the pull request | L | Opus; needs owner (the policy kind) |
| T3.6 | **Own exercises, exercise settings, routines and plans on the server.** | A private exercise is nobody else's and a household one is read by all and written by its maker; a routine keeps an item whose exercise was retired; the plan in force on a day is the latest starting on or before it; the matrix passes | M | Opus |
| T3.7 | **Workouts on the server.** The three tables, `upsertNewer()`, `PUT /workouts/:id`, a day's training, an exercise's history and records, the last workout's sets | The checks of [§7.5](#75-how-it-is-checked) for the Worker; a deleted set is in no list, record or sum; records equal hand-worked ones and move when a set is corrected; a workout past its caps is refused whole; each `scope.query()` has its matrix case; the matrix and the cross-member probes pass | L | Opus |
| T3.8 | **The phone's store and sender.** The saved copy moved to IndexedDB with Training's kept answers; the store of waiting workouts; sending | The checks of [§7.5](#75-how-it-is-checked) for the web; the saved copy still holds only the signed-in member's answers and a waiting workout is never drawn for another member; signing out with a workout waiting asks; an old saved copy in `localStorage` is dropped cleanly | L | Opus |
| T3.9 | **Mock: the library, an exercise, routines, plans, Exercise library and Credits under More, both placements of decision 4.** | Every state at `/mock` on staging; an exercise with pictures and one with the muscle diagram; a credit shown | M | Opus |
| T3.10 | **Mock: a workout.** Logging, sets of each kind, a superset, the rest timer, suggestions with their reasons, warm-ups, plates, a record, guided, finishing, history, an exercise's history, every waiting state | As above; no connection, waiting, sent, refused with a reason | L | Opus |
| T3.11 | **Mock: timers.** Each kind running, paused, finished and logged; training settings | As above | S | Opus |
| T3.12 | **Design gate, 3A.** The owner reviews T3.9 to T3.11 on a phone on staging | Approval recorded in the pull request; no screen is connected before it. **Passed 22 Dec 2026**, with Training in the tab bar as each member's choice ([§13](#13-decisions-for-the-owner)) | S | Needs owner |
| T3.13 | **The library, routines and plans** on real data, and the first import | The owner or an admin runs the import on staging; a member searches the library with no connection; a routine is made, put on a plan and offered on Today | M | Opus; needs owner (the import) |
| T3.14 | **A workout** on real data, with and without a connection | A workout from a routine is logged on a phone start to finish; the same with the connection cut and the app closed part way; the end-to-end run counts the sets on the server | L | Opus; needs owner (phone check) |
| T3.15 | **Timers and guided workouts** on real data | Each kind runs through a locked phone and is right on return; a timed workout's result is kept | M | Opus; needs owner (phone check) |
| T3.16 | **Shared package, 3B.** `track.ts` (the format, thinning, splits, climb), `gpx.ts` (reader and writer), `zones.ts`, `activityEnergy.ts`, `fitnessTests.ts`, `programs.ts`, the transfer format's new files, fixtures | A track round-trips; splits and climb match a hand-worked track; each zone method and each test's estimate match hand-worked cases from its publication; a GPX written reads back equal; hostile XML (entities, depth, size) is refused | M | Opus |
| T3.17 | **Activities on the server.** `activities`, `shoes`; `import_activity`; the track's assets; typed activities; the routes | A FIT and a GPX of the same invented run give the same summary; a file sent twice is one activity; a file at the cap is read; a file of rubbish fails with a reason; a stage delivered twice writes once; another member gets 404 on every address, the track's included; the matrix passes | L | Opus |
| T3.18 | **Fitness tests and programs on the server.** | One program at a time, also when two starts race; a session done by an activity is undone when the activity is deleted; the matrix passes | M | Opus |
| T3.19 | **Trends for training on the server**, and the CSV downloads | Each section's sums equal those worked by hand on a fixture; deleted rows are in none; each `scope.query()` has its matrix case; each download reads back equal | M | Opus |
| T3.20 | **Exercise in the energy target.** The day's exercise energy, earning back, the weekday shift | Hand-worked cases for each; the week's total is unchanged by a shift; the floor holds on every day; the adaptive figure and earning back are refused together; under 18 the shift is refused; Trends' goal for a day equals the day view's | M | Opus |
| T3.21 | **Mock: activities.** Choosing files, review, an activity with its track, splits, zones and shoes, a typed activity, shoes, zones in settings | Every state at `/mock`; a track with no heart rate; a file that failed | L | Opus |
| T3.22 | **Mock: programs, tests, Training in Trends, the energy settings**, and routes and weather as decided | As above; the strip of days as a chart with its table and spoken summary | M | Opus |
| T3.23 | **Design gate, 3B.** The owner reviews T3.21 and T3.22, and reads the programs | Approval recorded; no screen is connected before it | S | Needs owner |
| T3.24 | **Activities, shoes and zones** on real data, with the map as decided | A file is imported from a phone start to finish; the track is drawn; nothing of a track is in the phone's saved copy | L | Opus; needs owner (a file from their watch) |
| T3.25 | **Programs, tests, Trends and the energy settings** on real data | A program is started and a session marked done by an activity; every Trends section matches its table | M | Opus |
| T3.26 | **The workout importer and the export.** The new files in both, exercise names matched in review, tracks in the export when ticked | A full invented profile exported and imported into an empty one reads equal, workouts and activities included; undo removes what the import wrote; an unmatched exercise is asked about, never guessed | M | Opus |
| T3.27 | **Routes and weather.** Only what decisions 7 and 9 leave in | The Worker, not the phone, asks each service; with no setting nothing is shown and nothing is asked; a place is rounded before it is sent; each service's terms as read are recorded in [§2](#2-what-was-checked-and-what-it-changed) | M | Opus; needs owner (the settings) |
| T3.28 | **Sweeps and limits.** The daily sweep gains activity files left at review, catalog pictures with no row and tracks with no activity; `docs/operations.md` | Each is removed for each of two members only inside that member's scope; a waiting review older than seven days is cancelled | S | Opus |
| T3.29 | **End-to-end run and polish.** | The run, in Chromium and WebKit, rehearses the gate's four parts; axe finds nothing serious or critical on any new screen in either theme; the load-time guard still passes with Training on Today | M | Opus |
| T3.30 | **Authorization review** of everything since T2.23: `data/`, `src/jobs/`, the catalog kind and its tool, `upsertNewer()`, every new route, the tracks' addresses, the phone's two stores | As T2.23. In particular: no member writes the catalog; a workout's write cannot touch or reveal another member's row; a waiting workout is never shown to another member on the same phone; no track is served or exported to anyone but its member | M | Fable |
| T3.31 | **Gate.** The four parts of [§12](#12-the-gate), on a phone | Recorded in the pull request that closes the phase, with every workaround and what became of it | S | Needs owner |

T3.1 and T3.3 start as soon as the plan is approved, and T3.4 beside them. T3.5 to T3.7 follow T3.4, one migration at a time, and T3.8 follows T3.7's shapes. The mock tasks T3.9 to T3.11 need T3.1. T3.13 to T3.15 need T3.12, and T3.14 needs T3.8. T3.2 can be written while 3A is built; T3.16 to T3.20 follow it; T3.21 and T3.22 need it; T3.24 to T3.26 need T3.23. T3.27 waits on its decisions. T3.30 follows T3.29, and T3.31 follows T3.30.

## What was read

The reference product's public feature pages, on its documentation site, on 21 Dec 2026: interval and WOD workouts; guided workouts; offline workouts; training programs; fitness tests; route generation; adaptive coaching; heart-rate zones; training consistency; running trends; and its exercise search, exercise database and exercise diary pages, which say almost nothing. They were read for what the product does. No text, name, threshold of its own design, image or layout was taken from them, its repository was not opened, and the two pages that list its schema were not read. The feature spec tasks (T3.1, T3.2) read the rest of that group of pages the same way and list them.

Where this plan and that product do the same thing, it is because the build plan asks for the same behaviour: a library from the same two public sources, sets with weight and reps, supersets and warm-ups, records, timers of the usual kinds, files imported with their tracks, zones, shoes, programs, a workout logged with no connection. Where the behaviour is a matter of design, this project's own is used: the catalog and its credits, what a set records, the progression rules and every number in them, the warm-up rule, how a workout reaches the server and what happens when two phones disagree, the stored track's format, the list of fitness tests, the programs' content, the Trends sections, how exercise changes the energy target, and the gate's reading.

Formulas are implemented from their publications: Epley (1985) and Brzycki (1993) for the one-rep estimate; Karvonen, Kentala and Mustala (1957) for the heart-rate reserve; Tanaka, Monahan and Seals (2001) for maximum heart rate from age; Cooper (1968) for the 12-minute run; Ainsworth and others (2011) for the Compendium's metabolic equivalents. T3.4 and T3.16 check each against its source before using it.
