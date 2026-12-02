# FitnessFlare — Implementation Plan (Phases 0 and 1)

30 Nov 2026. Companion to the [build plan](build-plan.md), which stays the source of truth for scope, architecture, phases and risks. This document turns Phase 0 (foundations) and Phase 1 (nutrition core) into tasks a coding agent can build one pull request at a time, and says which model does what. Phases 2 to 7 are outlined in [later-phases.md](later-phases.md); each gets its own detailed plan when it starts.

**Built so far: T0.1** (the workspace scaffold), **T0.2** (CI and the test projects), **T0.3** (the deploys), **T0.4** (the shared package's foundations), **T0.5** (the database foundations and the guard), **T0.6** (the sign-in spike), **T0.7** (sign-in and members), **T0.8** (the authorization layer), **T0.9** (large records in R2), **T0.10** (the product brief and visual direction), **T0.11** (the shell and the Phase 0 mock screens, approved by the owner on staging on 1 Dec 2026 with one change), **T0.12** (the sign-in screens on the real thing), **T0.16** (the household screens, approved by the owner on 1 Dec 2026), **T0.17** (the household and reset-password screens on the real thing) **T0.15** (family sharing taken out of the server), the rest of Phase 0 to its gate (T0.14, passed 2 Dec 2026) **and T1.1** (the [feature spec](feature-spec.md), written with the owner on 2 Dec 2026). The repository otherwise holds these documents and `CLAUDE.md`. The owner answered this plan's questions on 30 Nov 2026; the answers are in [Decisions](#decisions). Sections 2 to 11 describe what will be built and are kept current as tasks change them.

## Contents

- [What was checked, and what it changed](#what-was-checked-and-what-it-changed)
- [Conflicts with the build plan](#conflicts-with-the-build-plan)
- [Decisions](#decisions)
- [1. How the work is run](#1-how-the-work-is-run)
- [2. Stack and repository layout](#2-stack-and-repository-layout)
- [3. Conventions](#3-conventions)
- [4. The authorization layer](#4-the-authorization-layer)
- [5. Sign-in](#5-sign-in)
- [6. Data model](#6-data-model)
- [7. Shared package and the energy calculations](#7-shared-package-and-the-energy-calculations)
- [8. Food providers](#8-food-providers)
- [9. Large records in R2](#9-large-records-in-r2)
- [10. Web app](#10-web-app)
- [11. Testing, CI, migrations and deploys](#11-testing-ci-migrations-and-deploys)
- [12. Task list](#12-task-list)
- [13. Open questions](#13-open-questions)

## What was checked, and what it changed

Checked on 30 Nov 2026 against the live Cloudflare docs, the published packages on npm, the household's Recipeflare repository, and a local probe. The build plan marks two things as unverified (the sign-in library on D1, and Workers AI quality); the first is now checked, the second waits for Phase 6.

| Fact | Source | Effect on this plan |
| --- | --- | --- |
| better-auth 1.7.29 runs on D1 inside the Workers runtime. With the D1 binding passed straight in, sign-up, sign-in, reading a session, creating and verifying an API key, and enabling TOTP with backup codes all passed in workerd. A passkey was registered and then used to sign in, in headless Chromium with a virtual authenticator, against `wrangler dev` | [Local probe](spikes/sign-in-probe.md) written for this plan; better-auth docs at tag `v1.7.29` | Open decision 3 stands on evidence. The spike (T0.6) repeats it in this repository through the Drizzle adapter and on a deployed address with a real phone ([§5](#5-sign-in)) |
| better-auth does not use transactions on D1: its steps run one after another. Its docs name the consequence: a failed password reset can spend the token without saving the password | better-auth docs, "Email and password"; adapter source | Accepted for sign-in tables only. Nothing of ours shares a write with the library's ([§5.3](#53-what-the-library-owns)) |
| Its default password hash is scrypt. One sign-in took about 100 ms in local workerd, far over the 10 ms of CPU a Free-plan Worker gets | Local probe; [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) | Password sign-in needs the Workers Paid plan (30 s of CPU by default). The owner has confirmed the account is on it |
| better-auth's plugins moved: passkeys are `@better-auth/passkey`, API keys `@better-auth/api-key`, the MCP authorization server `@better-auth/mcp`; the CLI is `npx auth@latest`, and `@better-auth/cli` is out of date | npm; better-auth 1.7 upgrade guide | [§5](#5-sign-in) names the current packages. The library is pinned exactly, because three releases in a row moved things |
| D1: 10 GB per database; 2 MB per row, string or blob; 100 columns per table; 100 bound parameters per statement; 100 KB per statement; 30 s for a whole batch; 50 MB per result; 1,000 queries per invocation on Paid, 50 on Free | [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) | Wide records are JSON columns; multi-row inserts are chunked; large series go to R2 ([§9](#9-large-records-in-r2)) |
| `db.batch()` is one transaction that rolls back whole if a statement fails, and counts as one query. No interactive transaction is documented | [D1 database API](https://developers.cloudflare.com/d1/worker-api/d1-database/) | The write rules in [§3.1](#31-writes-that-are-safe-to-repeat) |
| Time Travel keeps 30 days on Paid, 7 on Free | [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) | Recovery from a bad migration is a restore to the minute before the deploy |
| `wrangler d1 export` does not work on a database with virtual tables | Recipeflare's plan, checked 22 Nov 2026 against [import and export](https://developers.cloudflare.com/d1/best-practices/import-export-data/) | Conflict 6 |
| The Workers Vitest integration is `@cloudflare/vitest-plugin` 1.10 (Vitest 4.1 or 5), configured with `cloudflareTest()`. `@cloudflare/vitest-pool-workers` is deprecated. Storage is isolated per test file, not per test | npm; [Vitest integration](https://developers.cloudflare.com/workers/testing/vitest-integration/) | [§11.1](#111-tests) |
| Biome 2.6.9's `noRestrictedImports`, with `paths`, `patterns` and a per-folder override, refuses an import of `drizzle-orm/d1` outside one folder | Tried locally | [§4.6](#46-how-the-rule-is-enforced) |
| With SPA asset handling, browser navigations skip the Worker unless `assets.run_worker_first` lists the path; it takes patterns such as `["/api/*"]` | [Wrangler configuration](https://developers.cloudflare.com/workers/wrangler/configuration/) | `run_worker_first: ["/api/*"]`, and later `/mcp` |
| `nodejs_compat` is on by default from compatibility date 2026-08-04. The test plugin also adds it by itself, which can hide a deploy failure | [Vitest integration, known issues](https://developers.cloudflare.com/workers/testing/vitest-integration/known-issues/) | The Wrangler file declares the flag anyway, as Recipeflare's does, so tests and production match |
| The Rate Limiting binding is generally available; it counts per location and approximately | [Rate Limiting binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/) | Used in front of the sign-in routes ([§5.4](#54-keeping-strangers-out)) |
| Cloudflare's Email Sending is in public beta. Sending to any address needs Workers Paid and a sending domain on Cloudflare DNS | [Email Service](https://developers.cloudflare.com/email-service/) | Conflict 7; a candidate when email is added |
| The account already runs sibling apps with D1, R2, Queues, Workers AI, the Images binding and Durable Objects, each with a `-staging` twin on its own hostname, all behind Cloudflare Access | Read-only look at the account through the Cloudflare API | The deploy shape in [§11.4](#114-environments-and-deploys); question 3 in [§13](#13-open-questions) |
| The reference product documents five BMR formulas, percentage and weekly-change goal modes, a safety floor, dated calculation settings, seven family-sharing permissions, and a per-item public switch on foods and exercises | Its public feature pages, read 30 Nov 2026 | [§4.2](#42-the-policy-table), [§7.2](#72-the-energy-target) |

Checked for later phases and recorded in [later-phases.md](later-phases.md): queue and Workflow limits, the Durable Object config change, the Images binding, the Workers AI model list, AI Gateway, and the move from `McpAgent` to a stateless MCP handler.

Not verified: a passkey on a real iPhone against a deployed address; whether iOS Safari has a built-in barcode reader (T1.17 checks before choosing); Open Food Facts' and USDA's current rate limits and terms (T1.9 reads them first).

## Conflicts with the build plan

None of these reopens a settled decision. Each is a fact found while planning, with the reading this plan takes so that the owner can object.

1. **The repository is public.** Open decision 5 says "private household deployment first", and decision 1 says the license position matters once the work is distributed. A public repository is distribution of the source. **Reading:** the clean-room rules apply from the first commit, and nothing that identifies the household is ever committed ([§11.4](#114-environments-and-deploys)). **Settled 30 Nov 2026:** the repository stays public, and its code is AGPL-3.0-only, as Recipeflare's is.
2. **Name and repository (open decision 6).** The repository exists and is called FitnessFlare. **Reading:** the Worker is `fitnessflare`, with `fitnessflare-staging` beside it, following the household's Recipeflare app. **Settled 30 Nov 2026:** the app is called FitnessFlare. It runs on a temporary address until the Phase 2 gate, and then takes over the address of the household's current SparkyFitness instance.
3. **"Vitest with the Workers pool."** `@cloudflare/vitest-pool-workers` has been renamed. The package is now `@cloudflare/vitest-plugin`, and its API is different. **Reading:** [§11.1](#111-tests) uses the new package.
4. **"A lint rule that blocks direct D1 calls."** The household's linter is Biome, not ESLint. Biome's `noRestrictedImports` rule with a per-folder override does this, and was tried on Biome 2.6.9 while planning. **Reading:** the lint rule, a CI script and the types all enforce it ([§4.6](#46-how-the-rule-is-enforced)).
5. **"Workflows for multi-step imports."** Recipeflare found that the Deploy to Cloudflare button does not provision Workflows, and built multi-step imports as stages on a job row, one queue message per stage. **Reading:** no job mechanism is needed before Phase 2. The Phase 2 plan decides, and its default is the Recipeflare pattern, because it is proven in the household's own code and keeps a Deploy button possible.
6. **"Nightly export to R2."** `wrangler d1 export` does not work on a database that has virtual tables, and food search uses an FTS5 virtual table. **Reading:** backups are D1 Time Travel plus an export the app writes itself, table by table, in Phase 7. Nothing in Phases 0 and 1 depends on it.
7. **Email.** The build plan lists "an HTTP email API" for sign-up verification and password reset. A household of a few people does not need one to start. **Reading:** Phase 0 ships invitation links and reset links that the owner hands over by any means, and no email. **Settled 30 Nov 2026:** the owner agreed; email is looked at again before Phase 4.
8. **Sign-in "unverified".** It is now largely verified ([§5.1](#51-what-the-probe-showed)). The Phase 0 spike shrinks to confirming it inside this repository and on a deployed address with a real phone.
9. **Adaptive TDEE and Phase 1.** The scope table puts adaptive TDEE under Goals. It needs weight history, and measurements arrive in Phase 2. **Reading:** Phase 1 builds the formula-based target (BMR, activity level, goal mode, safety floor, presets, weekly plans). Adaptive TDEE, calorie cycling and exercise earn-back are designed in the Phase 2 and Phase 3 plans, when their inputs exist.
10. **The one-time importer from the existing instance (Phase 2).** Reading another product's database means writing code against its table and column names. **Reading:** the importer first uses the reference product's own documented exports (its full CSV export and per-table downloads). Only what those do not carry is read from a dump of the household's own data, by a script that runs on the owner's machine and writes a neutral file this app imports. The Phase 2 plan settles it, and the owner may want the legal view the build plan already asks for.

Places where this plan reads the build plan in a particular way:

- **"The profile being viewed"** is a member's own body of data. In Phases 0 to 7 a profile and a member are the same thing: one person, one sign-in, one profile. The API puts the profile in the address (`/api/v1/profiles/<id>/…`), so a profile with no sign-in of its own (a child, say) could be added later without changing routes.
- **"Owner-only, family-permission and admin tiers"** is implemented as a per-table policy that names who may read and who may write ([§4.2](#42-the-policy-table)). The reference product's seven sharing permissions were matched in behaviour until the owner dropped family sharing on 1 Dec 2026; since T0.15 the tiers are the member's own data, the household library and the system tables, and no table has a family tier.
- **"One table has passing owner, family and stranger tests"** is met with two real tables, not a throwaway: `water_entries` and `assets`. Since T0.15 every member but the owner, family included, must get nothing from either.
- **"Every phase starts with UI mockups"** follows Recipeflare: a mockup is the real screen component fed with invented data at `/mock`, reviewed on a phone on staging, with the reasons written beside it. Server work that has no screen does not wait for mockups.

## Decisions

Made by the owner on 30 Nov 2026 in answer to this plan's questions, with later ones dated as they are made. Where one amends the build plan, this table wins and the build plan's text is left as written.

The build plan's six open decisions:

| # | Decision | Choice | What it changes |
| --- | --- | --- | --- |
| 1 | License position | Independent implementation; nothing copied from the reference product | The licensing rules in `CLAUDE.md` are in force from the first commit |
| 2 | Storage shape | One shared D1 database behind one authorization layer | [§4](#4-the-authorization-layer) is its design |
| 3 | Sign-in | The app's own sign-in only: better-auth on D1 with passkeys and TOTP, and API keys in Phase 4. No Cloudflare Access in front | [§5](#5-sign-in). The app faces the internet behind its own sign-in, so [§5.4](#54-keeping-strangers-out) matters. Access stays the fallback if the spike fails ([§5.6](#56-if-the-spike-fails)). **The spike passed and the owner said go on 30 Nov 2026** ([spikes/sign-in.md](spikes/sign-in.md)); the fallback is not needed |
| 4 | Languages | English only, every string in one place | [§10](#10-web-app) |
| 5 | Distribution | The repository is public and stays public; the deployment is the household's own | Nothing that identifies the household is committed ([§11.4](#114-environments-and-deploys)). A Deploy to Cloudflare button is not planned before Phase 7 |
| 6 | Name and repository | FitnessFlare. The Worker is `fitnessflare`, with `fitnessflare-staging` beside it | The word Cloudflare and its flare shapes stay out of the name and the icon, as with Recipeflare |

Decisions this plan asked for:

| Decision | Choice | What it changes |
| --- | --- | --- |
| License of this code | AGPL-3.0-only, as Recipeflare | `LICENSE` is in the repository; T0.1 sets the `license` field of every package; new dependencies must be compatible |
| Workers plan | The account is on Workers Paid | Password sign-in fits the CPU limit. T0.6 still measures it on staging |
| Address | A temporary address while building; at the Phase 2 gate the app takes over the address of the household's existing instance | Hostnames are GitHub environment secrets and change at cutover without a code change. Passkeys are tied to an address: see the next row |
| Passkeys across the move | A passkey belongs to the app's own host. Members add a passkey again after the move; the relying-party ID is never the parent domain, because the owner uses that domain for other things, some with passkeys | [§5.3](#53-what-the-library-owns). The Phase 2 cutover includes each member signing in once by password or a fresh invitation and adding a passkey on the new address |
| Second factor | Encouraged, not required. A member may sign in with a password alone | [§5.4](#54-keeping-strangers-out): the app asks for a passkey or TOTP after sign-up and again from settings, and does not block. The owner was told a leaked password is then enough to get in; rate limits and invitation-only sign-up are what stand in front of that |
| Email | None in Phases 0 and 1. Invitations and resets are links the owner hands over | Looked at again before Phase 4 |
| Who sees a new custom food or meal | The whole household by default; its creator can mark it private. Only the creator edits it | A change from the reference product, which defaults to private. [§4.2](#42-the-policy-table) and [§6.2](#62-phase-1): `visibility` is `household` or `private` |
| Offline in Phase 1 | Reading only. Logging needs a connection | [§10](#10-web-app). Writing offline arrives with workouts in Phase 3 |
| Phones | iPhone only | Every phone check is on iOS Safari: the passkey (T0.6), scanning (T1.17), installing (T1.21). The end-to-end run adds WebKit ([§11.1](#111-tests)) |
| Wearables and services | Apple Watch is the household's only wearable. The only service named for sync is Recipeflare, the household's own recipe app | None of the build plan's Phase 4 device providers is in use, which its Phase 4 gate depends on: see [later-phases.md](later-phases.md#phase-4--sharing-and-sync) |
| The iOS app for Apple Health | Stays after Phase 7, and is decided again in the Phase 4 plan | Nothing in Phases 0 to 3 |
| The `main` branch | Created from the planning commit; every task is a pull request into it | The owner still has to make it the repository's default branch in GitHub's settings, which cannot be done from a session |
| Visual direction | The category standard, played straight: grouped white cards on a grey ground, one teal accent, a ring for the energy left, one colour per macro, the iPhone's own type. Chosen on 30 Nov 2026 from three sketches (the others were a family wall calendar and a nutrition label); Apple Health and Fitness are the bar for finish | Recorded in `apps/web/DESIGN.md` with tokens in `apps/web/src/styles/tokens.css`; every screen is built from them. The sketches are in `docs/design/t0.10-directions/` |
| Approving production deploys | No required reviewer on the `production` environment (30 Nov 2026): starting the deploy by hand from the Actions tab is the approval. Production still deploys from `main` only, and `main` takes only pull requests that passed CI | T0.3's check "production deploys by hand with approval" is met by the deploy being started by hand. A reviewer is added if anyone else is given write access to the repository ([operations](operations.md)) |
| No family sharing | Each member sees their own data and only their own (1 Dec 2026, on reviewing T0.11's mock screens). Nobody, the owner and admins included, opens another member's profile. This amends the build plan's family sharing and its Phase 4 gate | The shell has no profile switcher (T0.11, as amended). T0.15 took grants, their permissions and family audit rows out of the server: `openProfile()` opens only the actor's own profile, and [§4](#4-the-authorization-layer) describes the layer as it stays; T0.18 drops the two tables. Phase 1's mock tasks drop the "someone else's profile" state. The household-wide food library (the row on custom foods above) is a separate decision and stands |
| Measurement system | US customary measures for cups, fluid ounces, teaspoons and tablespoons (30 Nov 2026) | `units.ts` in the shared package (T0.4): the cup is 236.5882365 ml. Imperial measures are not offered |
| Body weight in Phase 1 | Dated weight entries in a private table of their own, `weight_entries` (2 Dec 2026, for the feature spec). The formulas need a weight and no Phase 1 table held one | [§6.2](#62-phase-1) gains the table, built by T1.7. A day's target uses the latest weight on or before it. Phase 2's Check-in builds its weight history on the same table |
| Members under 18 | The formula is Oxford (Henry); goal mode offers Maintain and Gain only; the safety floor cannot be turned off or lowered; a fixed goal can still be typed; the app says why in one line (2 Dec 2026). Settles the point `PRODUCT.md` left undecided | [§7.2](#72-the-energy-target); [feature spec §11.6](feature-spec.md#116-members-under-18). The rule is in `energy.ts` and checked by the server on every save |
| The coach's line | Fixed rules pick one finding; where a food would help, the suggestion names one of the member's own recent foods; no AI (2 Dec 2026) | `coach.ts` in the shared package; [feature spec §3.3](feature-spec.md#33-the-coachs-line) |
| Goal modes | Maintain; Lose gently (−10%), Lose steadily (−20%), Gain gently (+5%), Gain steadily (+10%); Custom from −25% to +15%; or a weekly weight change of up to 1 kg down and 0.5 kg up (2 Dec 2026). This project's own steps and words | [§7.2](#72-the-energy-target); [feature spec §11.3](feature-spec.md#113-goal-mode) |
| A new member's units | US: pounds, feet and inches, fluid ounces, kilocalories; each changeable (2 Dec 2026) | `member_settings`' defaults (T1.7) |
| Who made a household food | Not shown: a food or meal is "Yours" or "Household" (2 Dec 2026) | The foods API gives no creator's name or ID to another member (T1.8) |
| The first-run profile | Offered once, with "Not now"; logging works without it; sex can be left out (2 Dec 2026) | `profiles`' columns may all be empty; with one missing there is no calculated target until a goal is typed |
| Plural portion names | A portion, and the thing a counted basis counts, store a plural beside the name: "2 slices", not "2 slice". The food editor fills in a guess and the member can correct it; one or less reads singular, more reads plural (2 Dec 2026, at the design gate) | `Portion.plural` in `foods.portions` and in each entry's snapshot, `foods.basis_plural`; `pluralOf()` and `countedName()` in the shared package (T1.6) |
| A typed goal under 10 | Used as typed: no floor applies under 10, since the fixed minimum is an adult's (2 Dec 2026, on #48's question) | `energyTarget()` marks it neither raised nor under the floor; the goal editor shows no floor note (T1.15) |
| The design gate (T1.6) | The owner approved the mock screens of T1.2 to T1.5 on 2 Dec 2026, with every choice made in drawing as drawn, and asked only for plural portion names | Their screens may now be connected (T1.15 to T1.21) |

## 1. How the work is run

### 1.1 Who does what

| Role | Model | Does |
| --- | --- | --- |
| Planner and reviewer | Claude Fable 5.2 | Writes this plan and each later phase's plan. Writes the feature spec with the owner. Reviews the authorization layer at T0.13 and at every phase gate. Takes over a task that has failed twice |
| Builder | Claude Opus 5.5 | Builds every task in [§12](#12-task-list): code, tests, migrations, mock screens, and the docs a task changes |
| Owner | — | Answers decisions, does the steps that need the Cloudflare or GitHub dashboard, approves mockups, and runs each gate |

**Should any task be built by Fable?** No. The owner asked for Opus unless there is a very strong argument, and there is not one for building. Every task here is specified with acceptance checks that a test or a person can run, which is the kind of work to hand to the builder. The one place a mistake is expensive is authorization, and the answer there is not a stronger builder but a second reader: the layer is designed here ([§4](#4-the-authorization-layer)), built by Opus against that design, guarded by tests that fail when a table or route is added without its checks, and then read by Fable with the single aim of getting one member's data out through another member's session (T0.13, and again at each gate). That costs a few review sessions for the whole project.

This is a judgement from the shape of the tasks, not a measurement of either model on this codebase. The escalation rule below is the correction if it proves wrong.

### 1.2 One task, one session, one pull request

- A task is one row of [§12](#12-task-list). It is built in one session by Opus and merged as one pull request with the task ID in its title, for example `T1.8 Foods API`.
- The session's prompt is short, because `CLAUDE.md` and this plan carry the context: *"Build task T1.8 from docs/implementation-plan.md. Read CLAUDE.md first. Stop and ask before doing anything the plan marks as needing the owner."*
- A task is done when its acceptance checks pass. The pull request says which were run and which could not be.
- A task that changes the data model, the shared package, the API table or a rule in `CLAUDE.md` updates this plan in the same pull request, under an "As built" note in the section it touches. The plan is kept true; it is not rewritten.
- Tasks marked "needs owner" stop at the step they cannot do and say exactly what the owner has to do.
- Tasks in the same phase with no dependency between them ([§12](#12-task-list) says which) may run as separate sessions at the same time, each on its own branch.

### 1.3 When the builder stops and asks

- The plan conflicts with a fact that can be checked. Say so; do not work around it.
- A task needs a table's policy to be looser than this plan gives it, or needs a query outside the data module.
- A decision in [§13](#13-open-questions) blocks the task and its default does not cover the case.
- Anything would be copied from the reference product: code, SQL, schema, text, images or translations.
- A hostname, account ID, email address or other household detail would have to be committed.

### 1.4 When Fable is brought in

- **Planning.** Before each phase from 2 on: a session that reads the build plan, [later-phases.md](later-phases.md), the code as built and the reference product's public feature pages for that phase, and writes `docs/phase-N-plan.md` in the shape of this document. The owner approves it before any task starts.
- **Review.** T0.13 and the review task at the end of each phase. The reviewer reads the diff of everything under `apps/worker/src/data/` and `apps/worker/src/auth/` since the last review, the policy table, and the route list, and writes findings as issues. Opus fixes them.
- **Escalation.** A task whose acceptance checks still fail after two Opus sessions, or whose pull request the owner has sent back twice, goes to a Fable session, which either builds it or rewrites the task.

## 2. Stack and repository layout

The stack is Recipeflare's, on purpose: the household already runs it, its deploy path and test setup are proven, and anyone (or any agent) who has worked on one repository can work on the other. The public Recipeflare repository (`ambient-home-systems/maverick-recipeflare`) is the reference for layout, scripts and workflow files, and its `scripts/`, CI workflows and `apps/worker/src/http.ts` are to be ported, not reinvented. It is the owner's own code, so the clean-room rule does not apply to it.

| Concern | Choice | Version when planned |
| --- | --- | --- |
| Workspace | pnpm workspace, Node 22.12 or later, TypeScript strict | pnpm 10, TypeScript 7.0 |
| Lint and format | Biome | 2.6 |
| API | Hono on Workers; routes chained so the web app gets a typed client | Hono 4.13 |
| Validation | Zod, in a shared package used by the API and the web app | Zod 4.6 |
| Database | D1 through Drizzle; migrations generated by drizzle-kit, applied by Wrangler | drizzle-orm and drizzle-kit pinned to exactly `1.0.0-rc.6` |
| Sign-in | better-auth with the passkey and two-factor plugins | 1.7.29, pinned exactly |
| Web | React, Vite, TanStack Router and Query, Tailwind, a hand-written service worker built by vite-plugin-pwa | React 19.3, Vite 8, Tailwind 4.3 |
| Tests | Vitest; Worker tests run in workerd through `@cloudflare/vitest-plugin`; Playwright for the end-to-end run | Vitest 5.1, plugin 1.10, Playwright pinned exactly |
| Deploy | Wrangler from GitHub Actions through `scripts/deploy.mjs` | Wrangler 4.169 |

Versions are what npm served on 30 Nov 2026. T0.1 installs the current ones and records them; a library still at release-candidate stage (Drizzle) and the sign-in library are pinned exactly and moved on purpose.

**As built (T0.1, 30 Nov 2026).** Installed: pnpm 10.34.9 (pinned in `packageManager`), TypeScript 7.0.2, Biome 2.6.9, Wrangler 4.169.1, Hono 4.13.23, Zod 4.6.7, React 19.3.1, Vite 8.4.0 with `@vitejs/plugin-react` 6.3.0. The Wrangler file's compatibility date is 2026-11-30, and `workers_dev` and `preview_urls` are off at the top level and for staging. Each library is added by the task that first uses it rather than all at once: Vitest and the test plugin with T0.2, Drizzle with T0.5, better-auth with T0.6, Tailwind with T0.10, TanStack Router and Query with T0.11, vite-plugin-pwa with T1.21. The Wrangler file has no bindings yet; the D1 binding `DB` arrives with T0.5 and the R2 bucket with T0.9. (T0.3 brought both forward: see [§11.4](#114-environments-and-deploys).) `packages/schema` holds only `primitives.ts` (the error body) and `api.ts` (the health answer) until T0.4.

**As built (T0.7, 30 Nov 2026).** `src/routes/` exists, with `me.ts`, `admin.ts` and `invitations.ts`. `src/http.ts` has Recipeflare's `jsonBody()`, `invalid()`, `fieldIssues()` and `notFound()`; `queryParams()` is ported when a route first needs it. The sign-in middleware's types (`AppEnv`, `Actor`, `AuthError`) are in `src/auth/types.ts`, and `app.ts` re-exports `AppEnv`.

**As built (T0.8, 30 Nov 2026).** `src/data/core/` gains `policy.ts`, `scope.ts`, `system.ts` and `errors.ts`; `src/data/repos/water.ts` is the first repository. `src/routes/profiles.ts` holds the middleware that opens a profile and the `profileRoute()` guard, and `src/routes/water.ts` the water routes. `src/http.ts` gains Recipeflare's `queryParams()`. The permission matrix is in `apps/worker/test/matrix/`.

**As built (T0.9, 30 Nov 2026).** `src/blobs.ts` is as planned, but holds no R2 code: it works out what a file is from its first bytes and the headers it is served with. The bucket itself is reached only from `src/data/core/`, like the database ([§9](#9-large-records-in-r2)). `src/data/repos/assets.ts` and `src/routes/assets.ts` are the assets' repository and routes.

**As built (T0.12, 1 Dec 2026).** `apps/web/src/api/` holds `client.ts`, `queries.ts` and `session.ts` as planned, with `auth.ts` beside them (the sign-in library's client, and every call the app makes to it), `passkeys.ts` (the passkey list, kept apart so the library's client loads only with the pages that use it) and `useOnline.ts`. `src/shell/SignedInFrame.tsx` is the shell fed from `/me`; there is no profile switcher (the owner's decision of 1 Dec 2026). `e2e/`, `playwright.config.ts` and `scripts/e2e-server.mjs` exist; `scripts/make-icons.mjs` draws the icons. The service worker (`src/sw.ts`) arrives with T1.21.

```text
wrangler.jsonc          Worker config at the repo root; names resources, never IDs or hostnames
apps/worker/
  src/index.ts          The Worker's default export: fetch now; queue and scheduled from Phase 2
  src/app.ts            createApp(): middleware order and every route mount
  src/auth/             Sign-in: better-auth setup, identity providers, the member lookup
  src/data/core/        The ONLY code that touches env.DB: db handle, policy table, scopes, guards
  src/data/repos/       One file per group of tables; every function takes a scope
  src/data/index.ts     What the rest of the Worker may import from data/
  src/routes/           One file per resource; handlers call repos, never SQL
  src/providers/        Food providers (Open Food Facts, USDA): fetch, map, cache
  src/blobs.ts          Large records in R2
  src/http.ts           jsonBody(), queryParams(), the shared error body
  migrations/           One folder per migration
  test/                 Worker tests; test/matrix/ is the permission matrix
apps/web/
  src/api/              client.ts (the one fetch), queries.ts (TanStack Query hooks), session.ts
  src/shell/            Frame, navigation, profile switcher, signed-out band
  src/ui/               Shared components
  src/pages/            Screens (given data as props) and pages (fetch, then hand over)
  src/mock/             The /mock harness: the same screens fed fixtures
  src/theme/            Light or dark, from the phone's setting (T0.11)
  src/strings/          Every word the app shows, in one place (open decision 4)
  src/sw.ts             The service worker
packages/schema/        @fitnessflare/schema: Zod schemas, types, units, nutrients, energy maths, fixtures
scripts/                deploy.mjs, check-migrations.mjs, check-data-access.mjs, e2e-server.mjs
e2e/                    Playwright
docs/                   Plans, feature spec, operations, spike reports
```

## 3. Conventions

- **Names.** Tables and columns are `snake_case`; API JSON is `camelCase`. The sign-in library's own tables keep the names it gives them and are the only exception.
- **IDs.** Text UUIDv7, generated by whoever creates the row. **The client may send the ID of a row it creates.** That one rule gives idempotent creates now and offline logging in Phase 3 without changing the API ([§3.1](#31-writes-that-are-safe-to-repeat)).
- **Timestamps.** ISO 8601 UTC text with milliseconds, set by the Worker, in columns ending `_at`.
- **Days.** Anything that belongs to a day carries `local_date`, a `YYYY-MM-DD` string chosen by the client in the member's own time zone. The server never works out "today" from a UTC clock for a diary. Each member has an IANA `time_zone` for jobs that must (sync in Phase 4, reminders in Phase 5).
- **Units.** Stored in one unit each and converted only for display: mass in grams (body weight in kilograms), volume in millilitres, length in centimetres (distance in metres), energy in kilocalories. A member's display units are preferences. Conversion and rounding live in the shared package and are tested there; nothing is rounded before it is stored.
- **Booleans** are `INTEGER` 0 or 1. **JSON columns** are `TEXT`, validated by the shared schema on write and on read.
- **Enumerations that will grow** are validated in the shared schema, not with `CHECK`.
- **Foreign keys** are always enforced by D1. Rows that belong to a member cascade when the member is deleted.
- **Errors.** `{ error: { code, message, issues? } }`. A resource the caller may not see answers 404, not 403, so that nothing is learned from the difference.
- **Routes.** Everything is under `/api/v1`. A route's body goes through `jsonBody(Schema)` and its query through `queryParams(Schema)`.
- **Strings.** Every word shown to a person comes from `apps/web/src/strings/`. No sentence is assembled from fragments in a component, so that a translation could be added later without touching screens.

### 3.1 Writes that are safe to repeat

D1 has no interactive transactions, phones lose their connection mid-request, and Phase 3 logs workouts offline. So every write can be sent twice without harm:

- **Create.** The client sends the row's ID. The Worker runs `INSERT … ON CONFLICT(id) DO NOTHING` and reads the row back through the caller's scope. Sending it again returns the same row. If the ID exists but the caller cannot see it, the answer is 409 `id_taken` and nothing about the other row.
- **Update.** Every editable row has an integer `version`. An update names the version it read; `UPDATE … WHERE id = ? AND version = ?` either changes one row or none. None means 409 with the current row, and the screen decides.
- **Delete.** Deleting what is already gone answers 204.
- **Commands that are not one row** ("copy yesterday", "log this meal") carry an `Idempotency-Key` header. The key and the answer are written to `idempotency_keys` in the same batch as the command's rows; a repeat returns the stored answer. Keys are kept for a day.
- **A write that touches several rows is one `db.batch()`**, which D1 runs as one transaction that rolls back whole. Nothing a write depends on happens outside its batch.

## 4. The authorization layer

The reference product keeps members' data apart inside the database, with row-level security. D1 has none, so this layer is the only thing between one family member's health data and another's.

**Each member sees only their own data** (the owner's decision of 1 Dec 2026, [Decisions](#decisions)). Nobody opens another member's profile: not another member, not an admin, not the owner of the install. T0.8 built this layer with family grants; T0.15 took them out, and this section describes the layer as it now stays. The policy table, the scopes and the matrix are T0.8's. The aim is that leaving a check out is hard to do and fails CI when done, not merely that the checks written are correct.

### 4.1 Words

| Word | Meaning |
| --- | --- |
| Member | A person with a sign-in. A row in `members` |
| Profile | The body of data that belongs to one member. Its ID is the member's ID, and only that member opens it |
| Actor | Who is making this request: a member, how they proved it (session, dev sign-in; later an API key or an MCP token), and any limit that proof carries (a read-only key) |
| Scope | An actor's opened view of their own profile, with their rights already worked out: everything, or reading only with a read-only credential. Every repository function takes one. It is the only way to reach profile data |

The actor never changes during a request, and a scope is always the actor's own profile, so whoever writes a row in a profile is its owner.

### 4.2 The policy table

`apps/worker/src/data/core/policy.ts` holds one entry per table and nothing else decides who may touch a row. A table is one of three kinds:

| Kind | Who reads | Who writes | Examples in Phases 0 and 1 |
| --- | --- | --- | --- |
| **Private** | The profile's own member | The same, unless their credential is read-only | `assets`, `water_entries`; in Phase 1 `profiles`, `member_settings`, `meal_types`, `diary_entries`, `favorites`, `water_containers`, `custom_nutrients`, `goal_sets`, `goal_presets`, `weekly_goal_plans`, `calculation_settings`; later every health module |
| **Household library** | Its creator, and every other member unless the row is marked private | Its creator | `foods` and `meals` rows with `visibility = 'household'`, which is the default ([Decisions](#decisions)), and their portions and items |
| **System** | Code holding a system or admin scope | The same | `members`, `invitations`, `idempotency_keys`, the sign-in library's tables, and since T0.13 `password_resets`. `family_grants` and `audit_events` were system tables until T0.18 dropped them |

The household library is the one place a member reads a row another member made, and they read it through their own scope: a member's food search asks their own scope for their foods and the household's, and never opens the creator's profile. A diary entry copies what it logs ([§6.2](#62-phase-1)), so nothing in a member's own profile changes when another member edits or deletes a food.

An entry names the column that says whose a row is. Family sharing's permissions went with it, and no entry names one:

```ts
water_entries: { owner: "member_id" },
foods:         { owner: "owner_member_id", household: "visibility" },   // from T1.8
members:       { system: true },
```

**A change to this file is a change to who can see health data.** The file has a snapshot test, so any change shows in a pull request as a diff of the snapshot, and `CLAUDE.md` says a loosened entry needs the owner's word in that pull request.

### 4.3 Opening a profile

One function, `openProfile(db, actor, profileId)`, makes a scope:

1. If `profileId` is `me` or the actor's own ID, the scope has every right in that profile, cut down only by the actor's own limit (a read-only key cannot write). Nothing is read to decide this.
2. Any other `profileId`, whatever it names, throws `NotFound`, and the route answers 404. The answer is the same for another member's ID, an ID that names nobody, and a string that is not an ID, so a refusal says nothing about who is a member.

Being the owner of the install or an admin opens nothing but one's own profile: both are about managing the install, and give no way to read anyone's data.

### 4.4 Repositories

- Code outside `apps/worker/src/data/` never sees the database. It imports repository functions from `data/index.ts`, and each takes a scope first: `listDiaryEntries(scope, date)`, `createDiaryEntry(scope, input)`.
- Inside a repository, rows are reached through four helpers on the scope, which add the owner filter and check the right before building anything:
  - `scope.rows(table)` starts a select already filtered to the profile (and, for a household-library table, to the profile's rows or the household's shared ones, as the caller asks).
  - `scope.insert(table, values)` sets the owner column itself; a caller cannot name another owner.
  - `scope.update(table, id, version, values)` and `scope.remove(table, id)` filter by owner and by ID.
  - Each returns Drizzle statements, so a repository can put several in one `db.batch()` through `scope.batch([...])`.
- A helper asked for a table the scope may not read or write throws `Forbidden` before any SQL exists.
- A query the helpers cannot express (a join across tables, an aggregate for a report) uses `scope.query(tables, build)`, which checks the right on every table named and hands the builder the owner filter to apply. It is the one sharp tool, and each use carries a comment saying why and a matrix case of its own.
- System tables are reached through `systemScope(reason)` and `adminScope(actor)`, which only `auth/`, the admin routes and (later) jobs may call. The CI script lists the callers.

### 4.5 Routes and guards

```text
/api/v1/health                       no sign-in
/api/v1/auth/*                       the sign-in library
/api/v1/me                           the actor: member, how they signed in, their own profile
/api/v1/profiles/:profileId/...      everything that belongs to a profile
/api/v1/providers/...                food provider search (a member, no profile data)
/api/v1/admin/...                    members and invitations; owner and admins only
```

- Middleware order is fixed in `createApp()`: sign-in first, then the same-origin check for writes, then, for `/profiles/:profileId/*`, `openProfile`. All three run before a body is parsed, so someone naming a profile that is not theirs gets their 404 whatever they send.
- Every route under `/profiles/:profileId/` is declared with the table it serves and whether it reads or writes: `profileRoute("diary_entries", "write")`. The guard refuses before the handler runs; in the actor's own profile, that is a write with a read-only credential. The repository checks again; the guard exists so that refusals can be tested for every route without building a valid body for each.
- `profileId` may be the word `me`. The address keeps the profile, as T0.8 built it, so a profile with no sign-in of its own could still be added later without changing routes; the app always uses its own.

### 4.6 How the rule is enforced

"No route may query D1 directly" is held four ways, because any one of them alone can be got round by accident:

1. **Types.** Routes are typed with the Worker's bindings minus `DB`. `c.env.DB` does not compile outside `data/core/`.
2. **Lint.** Biome's `noRestrictedImports` refuses `drizzle-orm/d1`, the Drizzle schema and `data/core/**` anywhere but under `src/data/` (and `src/auth/` for the sign-in library's adapter).
3. **A CI script.** `scripts/check-data-access.mjs` fails on `.prepare(`, `.batch(`, `.exec(`, `drizzle(` or `systemScope(` outside the files allowed to use them, and prints the allowed list so a reviewer sees when it grows.
4. **Tests that count.** [§4.7](#47-the-permission-matrix).

**As built (T0.5, 30 Nov 2026).** The first three guards exist; the matrix comes with T0.8.

- **Types.** Routes are typed with `AppBindings`, which is the Worker's `Env` without `DB` and with `database`, a `Database` token, in its place. The Worker's entry point calls `appBindings(env)` from `data/` once per request, so `DB` is not on `c.env` at run time either. The token is a class with a private field and no methods; only `orm()` in `data/core/database.ts` turns it into a query builder. So `c.env.DB` does not compile in a route, and neither does using the token as a query builder. The types alone do not refuse the import of a `data/core` file; the lint rule and the script do.
- **Lint.** An override in `biome.json` applies `noRestrictedImports` to `apps/worker/src/**` except `src/data/**`. It refuses `drizzle-orm/d1`, any path through `data/core`, and also the `env` export of `cloudflare:workers`, which would hand any module the raw bindings. Worker tests are outside the rule: their setup applies migrations through `env.DB`. The exception for `src/auth/` arrives with T0.6, when there is an adapter to allow. (T0.6 put the adapter in `data/core/` instead, so no exception was needed: see [§5.3](#53-what-the-library-owns).)
- **The script** looks for the five calls listed above, and also for the D1 binding (`.DB`, `["DB"]`, or `DB` taken out of an object), `drizzle-orm/d1`, and an import through `data/core`. Each is allowed in `src/data/core/` only, except the `data/core` import, which all of `src/data/` may make. Lines that are only a comment are skipped. `.exec(` also matches a regular expression's `exec`, so code outside the data layer uses `match` or `matchAll`. Repositories in `data/repos/` will call `scope.batch()` ([§4.4](#44-repositories)); T0.8 decides whether that widens `.batch(` or the helper takes another name, and the change shows in the printed list.
- **`authAdapter`** (T0.7). The lint rule now has two overrides: one for `src/**` outside `src/data/` and `src/auth/`, which also refuses importing `authAdapter` from `data/`, and one for `src/auth/`, which refuses only what it did before. So only `src/auth/` can hand the sign-in library the database. The members and invitations functions that T0.7 added to `data/core/members.ts` take the database token, like `authAdapter`; they are called from `src/auth/` and the admin routes only, and T0.8 puts them behind `systemScope()` and `adminScope()` ([§4.4](#44-repositories)).
- **The R2 bucket** (T0.9) is held to the same rule as `DB`: routes' bindings leave out `BLOBS` as well, the database token carries the bucket beside D1, and `pnpm check:data` refuses `BLOBS` outside `data/core/`. The lint rule needed nothing new, since it already refuses the `env` of `cloudflare:workers`. See [§9](#9-large-records-in-r2).
- **Their test.** `scripts/data-guard.test.ts`, in a fourth Vitest project, `scripts`, writes a route file that imports `data/core`, imports `drizzle-orm/d1` and calls `c.env.DB.prepare()`, and checks that Biome, TypeScript and the script each refuse it, while a route that only carries the token passes all three. If someone switches a guard off, that test fails.

**As built (T0.13, 1 Dec 2026).** The review found two ways past the script that the other guards did not close either:

- **A repository without a scope** (issue #21). `data/repos/` may import from `data/core/`, and nothing refused `orm()` or `bucket()` there, so a repository could take the database token and a member ID and reach anyone's rows or objects. The script now refuses `orm`, `bucket` and `systemOrm` by name, imports included, anywhere outside `data/core/` (not after a hyphen, so `drizzle-orm` is not one). The route table also has to say `why` for any route outside `/profiles/` that takes an ID from its path, and a test fails on one that does not.
- **A scope maker under another name** (issue #22). The rules for `openProfile`, `systemScope` and `adminScope` matched a call, so `import { openProfile as open }` passed anywhere. They now match the name, imports included; `data/index.ts` joins each list, since it names each once to export it. A new rule lets only `src/auth/middleware.ts` set the actor (`c.set("actor", …)`), since a route that set it could open anyone's profile. The actor stays a plain object rather than a class only the middleware can make: with every way to a scope and to the actor held by name, that would add little, and every test builds actors by hand.

### 4.7 The permission matrix

`apps/worker/test/matrix/` is the regression guard the build plan asks for. It has a fixed cast, seeded afresh for each table and each route:

| Actor | Relation to the profile under test |
| --- | --- |
| `owner` | It is theirs. To the install they are a member, so that the install's owner is someone else |
| `readOnlyOwner` | The owner, through a read-only credential |
| `otherMember` | Another member of the household |
| `admin` | An admin of the install |
| `installOwner` | The owner of the install |
| `readOnlyAdmin`, `readOnlyInstallOwner` | The admin and the owner of the install, through a read-only credential (T0.13) |
| `anonymous` | Not signed in |

Three kinds of test, and each fails when something is added without its checks:

- **Per table.** A table's case gives a way to seed one row for the owner and the repository's list, get, create, update and delete. The harness runs every actor through every operation and works out what should happen from the policy entry: the owner does everything, `readOnlyOwner` reads and every write throws, and every other actor's `openProfile()` throws `NotFound`. Each actor opening their own profile never sees the owner's row, and a write naming its ID changes nothing. A meta-test lists the tables in the database and fails if one has no policy entry or no case.
- **Per route.** A meta-test lists the routes registered on the app and fails if one is missing from the route table. For every profile route the harness then checks, with no valid body: `anonymous` gets 401; every actor but the owner gets 404; `readOnlyOwner` gets 403 on a write.
- **The policy snapshot.** The policy table printed as text, compared with a committed copy.

The expectations come from the policy, so a wrong policy entry would pass its own tests. The snapshot is what catches that: a person reads the diff.

### 4.8 Who wrote a row

Whoever writes a row in a profile is its owner, so a row needs no record of who made it. T0.8 recorded writes by family in `audit_events`, in the same batch as the write; T0.15 stopped writing it, and T0.18 drops it. `water_entries` keeps its `created_by_member_id`, which the scope fills with the owner, until a later migration needs to touch it; Phase 1 tables do not have the column. Reads are not recorded.

### 4.9 Jobs

Nothing in Phases 0 and 1 runs in the background. From Phase 2, a queue or cron handler builds an actor that names the member it works for and the job it is, opens that member's profile like any request, and uses the same repositories. A job has no way to reach a table that a route could not.

### As built (T0.8, 30 Nov 2026)

The design as T0.8 had it, with family grants, built. T0.15 took the grants out ([its note](#as-built-t015-1-dec-2026) follows this one); what this note says about grants, permissions, the family cast and audit rows describes code that is gone. Where the build adds to it or reads it a particular way:

- **The policy table** (`data/core/policy.ts`) has an entry for every table: the sign-in library's seven, `members`, `invitations`, `family_grants`, `audit_events` and `idempotency_keys` as system, and `water_entries` as `{ owner: "member_id", read: ["diary", "reports"], write: ["diary"] }`. The kind of an entry is worked out from its lists, not stated. Family may read whatever they may write; a test holds every entry to that. The household-library kind gets its field (`household`) with its first table, `foods`, in T1.8; until then the scope knows nothing of it.
- **The policy snapshot** is `apps/worker/test/matrix/policy.snapshot.txt`, one line per table, written by `describePolicy()` and compared by Vitest's file snapshot. In CI a missing or changed snapshot fails; locally `-u` rewrites it, and the diff is what the owner reads.
- **The actor** carries `limit`, `full` or `readOnly`. Sessions are `full`. The dev provider is `readOnly` when `.dev.vars` sets `DEV_CREDENTIAL=read-only`, so the read-only view can be tried locally and the matrix can call routes as `readOnlyOwner` before API keys exist (Phase 4).
- **`openProfile(database, actor, profileId, now?)`** is as [§4.3](#43-opening-a-profile). A grant gives nothing if it is revoked, if it has no permission in it, or if its `ends_on` is before today **in the owner's time zone** (`members.time_zone`, UTC if it is not a zone): the last day is included. A grant whose permissions do not parse is an error (500), not a refusal. A profile ID that is not an ID answers 404.
- **The scope's helpers** are `rows`, `insert`, `update`, `remove` and `query`, as [§4.4](#44-repositories). Each returns a `Write` that only the same scope's **`scope.write([...])`** runs, as one `db.batch()`. The plan's `scope.batch()` is named `write()` so that `pnpm check:data` can keep `.batch(` to `data/core/` alone: a repository never calls it. `insert` sets the owner, `created_by_member_id` (when the table has it) and the timestamps, and refuses values that name any of them; `update` adds `version + 1` and `updated_at`, and filters by ID, owner and version.
- **Audit rows** ([§4.8](#48-who-wrote-a-row)) go into the batch straight after each write by a scope that is not the owner's, as `INSERT … SELECT … WHERE changes() > 0`. SQLite's `changes()` reports the statement before it on the same connection, and a D1 batch runs on one connection as one transaction, so a create sent twice, an update with a stale version or a delete of a row already gone records nothing. A test renames `audit_events` and shows the write then fails whole. `audit_events.actor_member_id` has no foreign key, so the record outlives a removed member; `profile_member_id` cascades.
- **Idempotency keys** ([§3.1](#31-writes-that-are-safe-to-repeat)): `scope.recall(key, route)` gives back a stored answer from the same member within a day, and `scope.remember(key, route, status, body)` is a `Write` for the command's batch. A key reused within the day for another route throws `IdempotencyKeyReused`, answered 422 `idempotency_key_reused`. An older key is replaced. No route uses them yet; T1.10 and T1.11 are the first. Old rows are not swept until cron exists (Phase 2); they are ignored after a day.
- **System and admin scopes** are in `data/core/system.ts`. The members and invitations functions take a `SystemScope` (sign-in, the library's hooks, the invitation lookup, `/me`) or an `AdminScope` (the admin routes), never the database token. `adminScope()` refuses anyone but the owner and admins, and a read-only credential cannot write through it. `pnpm check:data` lists who may call each: `systemScope(` in `data/core/`, `src/auth/`, `routes/me.ts` and `routes/invitations.ts`; `adminScope(` in `data/core/` and `routes/admin.ts`; `openProfile(` in `data/core/` and `routes/profiles.ts`. The plan named `auth/` and the admin routes; `/me` and the invitation lookup are added because each reads only rows about the actor or one invitation.
- **Refusals** from the data layer are errors the app answers: `NotFound` 404, `Forbidden` 403 `forbidden`. A route never catches them.
- **Routes.** `createApp()` adds `.use("/profiles/:profileId/*", openProfileScope)` after `requireActor` and `sameOriginWrites`; every route there starts with `profileRoute(table, access)`, before its body or query is validated.
- **The matrix** ([§4.7](#47-the-permission-matrix)) is in `apps/worker/test/matrix/`. `cast.ts` seeds a fresh cast per table and works out each actor's grant from the table's entry: `writer`, `expired` and `revoked` hold its write permissions (every permission, for a table family cannot write); `reader` holds `reports`; `otherArea` one permission that touches the table not at all. `cases.ts` has a case for every policy entry, compelled by its type; a system table's case is `SYSTEM`, which checks that no profile scope, the owner's included, can reach it through any helper. `tables.test.ts` also checks that every table in the database has an entry and a case (with a table made on the spot to show it is caught), and that every actor opening their own profile never sees or changes the owner's row. `routes.ts` is the route table; `routes.test.ts` fails on a registered route missing from it or one listed that does not exist, and on a profile route whose first handler is not a guard matching its row, then calls every route as every actor through the dev provider with no valid body. Breaking the owner filter, the read-only limit or the revocation check, or dropping a guard, each turns it red; that was tried while building.

### As built (T0.15, 1 Dec 2026)

Family sharing taken out of the server, as the owner decided on 1 Dec 2026. What changed from T0.8's note above:

- **The policy table** has three kinds of entry, of which two exist so far: private (`{ owner: "member_id" }`, for `assets` and `water_entries`) and system. An entry names no permission. `describePolicy()` prints a private entry as `private  owner member_id`; the snapshot's diff in T0.15's pull request is `water_entries` going from `shared, family writes … read [diary, reports] write [diary]` to `private`, and `assets` losing its empty lists. That is a tightening, and the owner approves it in that pull request. `family_grants` and `audit_events` keep their system entries while the tables exist, because the matrix fails on a table with no entry.
- **`openProfile(database, actor, profileId)`** takes no clock and reads nothing: `me` or the actor's own ID opens their profile, and anything else throws `NotFound`. The scope has `profileId` (the actor's own ID) and `readOnly`, and no longer `actorMemberId`, `own` or `permissions`; `canRead()` is true for every profile table and `canWrite()` the same unless the credential is read-only. `insert` sets `created_by_member_id`, where a table has it, to the profile's member, and idempotency keys belong to the same member. `grantInForce()` and the audit statement are gone, and a `Write` carries one statement.
- **`/me`** lists one profile, the member's own, as `{ id, displayName }`; `profilesFor()` is gone and the route builds the list from the actor. The shared package's `permissions.ts` (`Permission`, `PERMISSIONS`, `GrantPermissions`, `FamilyGrant`) is gone, and `ProfileSummary` lost `own` and `permissions` ([§7.1](#71-modules)).
- **`family_grants` and `audit_events` stay in the database and in `schema.ts`**, read and written by nothing. Dropping a table the deployed code reads would break that code for the minutes between the migration and the deploy, and production deploys by hand, so T0.18 drops both in a release after this one is on production. Until then `pnpm check:data` has a fifth rule: `familyGrants`, `family_grants`, `auditEvents` and `audit_events` are allowed only in `data/core/schema.ts` and `data/core/policy.ts`, so no code can start reading or writing them again; `scripts/data-guard.test.ts` tries it. A grant row left in either environment's database opens nothing; there should be none, since no route ever made one.
- **The matrix** has the cast of [§4.7](#47-the-permission-matrix). `seedCast(tag)` takes no policy entry, and seeds the members and `grantHolder`'s grant in one batch. `expected()` is three lines: the owner, the owner read-only, and everyone else, who does not open the profile. The route table has a check that no registered route's path mentions a family, a grant or sharing. `scope.test.ts` opens every actor's profile by `me` and by ID, and every other actor's for each of them, and tries IDs that name nobody; `water.test.ts` calls every water route as every actor but the owner and checks each answers 404 and leaves the owner's entry and `audit_events` untouched, and that `/me` lists only the caller's own profile. With the check in `openProfile()` removed, 32 matrix tests fail; that was tried while building.
- **Jobs** ([§4.9](#49-jobs)) are unchanged in design: a job's actor is the member it works for, and it opens that member's profile.

### As built (T0.13, 1 Dec 2026)

- **A read-only credential writes nothing, on any route.** The review found two admin routes that wrote through the sign-in library with a read-only credential, which the admin scope's own check never saw (issue #20): inviting an address deleted the library's user behind it before the route was refused. `readOnlyReads` (`src/auth/middleware.ts`) now refuses every method but GET, HEAD and OPTIONS from a read-only actor with 403, after `openProfileScope`, so a profile the caller may not open still answers 404 first, and before any route runs. The scopes' own refusals stay behind it.
- **The matrix** gains `readOnlyAdmin` and `readOnlyInstallOwner`: the admin routes let them read and refuse every write with 403, and they open no profile but their own.
- **The route table's middleware is named** (issue #23). `routes.test.ts` left out every ALL route on a wildcard path as middleware, so a handler mounted that way, or a `.use()` that answers, was in no route table. It now leaves out only the six middleware it names (`signInRateLimit`, `sameOriginWrites`, `requireActor`, `openProfileScope`, `readOnlyReads`, `adminOnly`); anything else the app registers must have a row, and new middleware is added to that list where a reviewer sees it.

### As built (T0.18, 2 Dec 2026)

- **`family_grants` and `audit_events` are gone.** The owner confirmed on 2 Dec 2026 that T0.15 is on production (the production deploy of `main` at the T0.13 fixes), so no deployed code reads either table. Their policy entries, their matrix cases, the matrix's `grantHolder` and its seeded grant, the `pnpm check:data` rule that kept code from naming them, and the two tests that read them (a leftover grant is ignored; no audit row is written) went with them. `seedCast()` now seeds only members.

### As built (T1.7 to T1.10, 2 Dec 2026)

- **The household library kind exists**, with its first table. An entry may name `household`, the column that says a row is the household's: `foods: { owner: "owner_member_id", household: "visibility" }`. The scope's new **`library(table, ...where)`** reads the profile's own rows and every row whose `visibility` is `'household'`; `rows()`, `insert()`, `update()` and `remove()` are unchanged and reach the profile's own rows alone, so only a food's maker changes it. A private food is read by its maker alone, the owner of the install and admins included. No answer names who made a food, only whether it is the caller's (`mine`).
- **A fourth kind, `index`**, for a full-text index: `foods_fts: { indexOf: "foods" }`. No helper reads it as a table (`canRead("foods_fts")` is false for every scope). The scope's **`search(table, match, limit, orderBy)`** joins the index to its table through `rowid IN (SELECT rowid FROM foods_fts WHERE foods_fts MATCH ?)`, applies `library()`'s rule, and puts the profile's own rows first. `match` is a bound parameter, built by `ftsQuery()` in `repos/foods.ts`, which quotes every word as a prefix term and drops words with no letter or digit, so no FTS5 syntax a person types survives.
- **Two more helpers.** `insert(table, values, { onConflict: "any" })` does nothing on any unique key, not only the ID's: one weight a day, one favourite per food, one of each built-in meal type, one provider product per maker. `read([...])` runs selects made by the helpers as one batch, for the day view.
- **The policy snapshot's diff** in this pull request adds eight lines and changes none: six private tables, `foods` as household, `foods_fts` as index. The household kind is a loosening only in the sense the owner decided on 1 Dec 2026 (the household library); it applies to `foods` alone, and the owner approves it in this pull request.
- **The matrix** has a case for every new table. A household table's case also seeds a household row: `tables.test.ts` checks that every other actor, opening their own profile, reads the owner's household row, never their private one, and changes or deletes neither. An index entry's case is `INDEX`: no scope reads it as a table. A table whose rows are made and removed only (`favorites`) leaves out `update`. The check that every table has an entry leaves out FTS5's own shadow tables (`foods_fts_data`, `_idx`, `_docsize`, `_config`), found from the virtual tables SQLite lists, and an index entry need not be in the Drizzle schema, which cannot model one. The route test fills `:date`, `:code` and `:foodId` as it fills `:id`.

## 5. Sign-in

### 5.1 What the probe showed

A scratch Worker with better-auth 1.7.29, the D1 binding and Hono, run in workerd by the test plugin and then under `wrangler dev`. Its files and results are in [spikes/sign-in-probe.md](spikes/sign-in-probe.md), for T0.6 to start from:

- The library's own migration made its seven tables on D1.
- Email and password sign-up, sign-in and reading the session worked. Sign-in took about 100 ms, nearly all of it the scrypt hash.
- An API key was created and verified. TOTP was enabled, with backup codes.
- In headless Chromium with a virtual authenticator, a passkey was registered, the session ended, and the passkey signed back in.

Not shown by the probe: the Drizzle adapter path this plan uses (the probe passed the binding directly), a deployed address, a real phone's passkey, and the OAuth provider that Phase 6's MCP server needs. T0.6 covers the first three; the last is checked in the Phase 6 plan.

### 5.2 One middleware, several ways in

As in Recipeflare, every route under `/api/v1` except health and the sign-in library's own passes through one middleware that ends with an actor on the request context. Route handlers read the actor from context and never look at cookies, headers or tokens. The middleware runs an ordered list of identity providers; the first to recognise the request decides, and one that recognises a request but finds it wrong refuses it without falling through.

| Provider | Phase | Reads | Gives |
| --- | --- | --- | --- |
| Session | 0 | The sign-in library's session cookie | The member, full rights |
| Dev | 0, localhost only | A local variable | A member by email |
| API key | 4 | `Authorization: Bearer` | The member, with the key's limit (full or read-only) |
| MCP token | 6 | An OAuth access token for `/mcp` | The member, with the token's scopes |
| Cloudflare Access | Only if the fallback is taken | `Cf-Access-Jwt-Assertion` | A member by email |

A new way in is a new provider file in `apps/worker/src/auth/`, never a branch in a route. This is also what makes the fallback cheap: Recipeflare's Access provider is a file that can be brought over.

**As built (T0.7, 30 Nov 2026).** `requireActor` in `src/auth/middleware.ts`, ported from Recipeflare's `requireMember`, asks `sessionProvider` (`session.ts`) and then `devProvider` (`dev.ts`).

- **Session.** A request is the session provider's if it carries the library's session cookie (`better-auth.session_token`, with or without `__Secure-`). It reads the session with the library's `getSession`; a cookie that names no valid session is refused with 401 `session_invalid` and no other provider is asked. With a cookie but no `APP_ORIGIN` or `AUTH_SECRET` it answers 503. When the library extends a session it sends a new cookie, and the middleware passes it on with the answer.
- **Dev.** Recipeflare's: `AUTH_MODE=dev` and a loopback hostname (`localhost`, a name under it, `127.x.x.x`, `::1`), else it stays silent and the request is unauthenticated. It signs in `DEV_MEMBER_EMAIL` as a member with no sign-in library user.
- **The member.** `memberForSignIn()` in `data/core/members.ts` finds the member by the library's user ID (by address for the dev provider), and on a first request makes one in a single batch: on an install with no members, the owner, but only for the first user the library made (oldest `created_at`, then ID); otherwise only with an open invitation for that address made before the user was, whose role it takes and which it marks accepted in the same batch. A sign-in with no member is refused 403 `not_a_member`, and a disabled member 403 `member_disabled`.
- **The actor** on the context is `{ member, method, authUserId }`. T0.8 adds the limit a credential carries: `{ …, limit }` ([§4](#as-built-t08-30-nov-2026)).
- **Order.** In `createApp()`: health; the library's routes behind the rate limit and the same-origin check; the invitation lookup behind the rate limit; then `requireActor`, then `sameOriginWrites` for every route after them, as [§4.5](#45-routes-and-guards) says. A consequence: any unknown path under `/api/v1` answers 401 to someone not signed in, and 404 only once signed in. Paths under `/api` outside `/api/v1` still answer 404.

### 5.3 What the library owns

- **Its tables** (`user`, `session`, `account`, `verification`, `passkey`, `twoFactor`, `rateLimit`; `apikey` in Phase 4). They are generated into `apps/worker/src/auth/auth-schema.ts` by `npx auth@latest generate --adapter drizzle --dialect sqlite`, which needs no database connection, and migrated like every other table. The library reaches them through its Drizzle adapter, in `src/auth/` only. They keep the library's column names.
- **Its writes are not atomic on D1.** That is accepted for these tables. No write of ours is ever tied to one of its writes: the `members` row is made by our own middleware on the first request that carries a valid session, not inside the library's sign-up.
- **Setup.** One `createAuth(env, ctx)` builds the instance, per request, since bindings exist only then. `basePath` is `/api/v1/auth`. The base address and the secret are Worker secrets (`APP_ORIGIN`, `AUTH_SECRET`); the passkey's relying-party ID is always that address's host, never a parent domain, by the owner's decision. `advanced.ipAddress.ipAddressHeaders` is `["cf-connecting-ip"]`. Its rate limiter uses database storage; KV is documented as unsuitable. Work it wants done after the response goes through `ctx.waitUntil`.
- **Pinned exactly**, with the plugin packages at the same version. Moving it is its own pull request with the sign-in tests and the end-to-end passkey run.

**As built (T0.6, 30 Nov 2026).** The spike's report is [spikes/sign-in.md](spikes/sign-in.md); it names every setting. Every check passed, including the owner's passkey sign-in on an iPhone against staging, and a password sign-in took 103 ms of CPU time there. The owner's verdict is go. Where the build differs from the above:

- **The adapter and the tables live in `src/data/core/`**, as `auth-adapter.ts` and the generated `auth-schema.ts`, not in `src/auth/`. `src/auth/` imports `authAdapter` from `data/index.ts`, so none of the four guards of [§4.6](#46-how-the-rule-is-enforced) widened and `src/auth/` needs no lint exception. T0.7 closed what was left open here: a lint rule refuses `authAdapter` outside `src/auth/` ([§4.6](#46-how-the-rule-is-enforced)).
- **The adapter is `@better-auth/drizzle-adapter/relations-v2`**, the entry written for Drizzle 1.0; the default entry makes the CLI write relations that Drizzle 1.0 does not export. `pnpm auth:generate` runs the CLI against `apps/worker/auth.config.ts`; then `pnpm db:generate` makes the migration as usual.
- **The tables are `user`, `session`, `account`, `verification`, `passkey`, `two_factor` and `rate_limit`**, with snake_case columns, integer-millisecond timestamps and the library's own IDs. Their migration is `20261130170052_sign_in_tables`.
- **`APP_ORIGIN` is made by the deploy** from `APP_HOSTNAME`; only `AUTH_SECRET` is a new GitHub secret. Both are declared under `secrets.required` in `wrangler.jsonc`. With either missing or malformed, the sign-in routes answer 503.
- **Until invitations exist, only the first person on an empty install can sign up**, through a `databaseHooks.user.create.before` hook. T0.7 replaced it with the invitation check ([§5.4](#54-keeping-strangers-out)).
- **The library's rate limiter is turned on explicitly**: it is otherwise on only when the library believes it is in production.

### 5.4 Keeping strangers out

With its own sign-in the app faces the internet without Cloudflare Access in front, unlike the household's other apps. So:

- **Nobody signs up uninvited.** The first person to sign up on an empty install becomes the owner. After that, sign-up needs an invitation: the owner creates one for an email address and is given a link to pass on. A `databaseHooks.user.create.before` hook refuses any other address.
- **Passkey first.** The sign-in screen offers the passkey before the password, and a new member is asked to add one straight after signing up.
- **A second factor is asked for, not demanded.** A member who has a password and neither a passkey nor TOTP is asked to add one after signing up and reminded in settings, and can carry on without. This is the owner's decision of 30 Nov 2026; it leaves the rate limits and the invitation rule as what protects a weak password.
- **Rate limits.** The Rate Limiting binding in front of `/api/v1/auth/*`, by address, beside the library's own limiter.
- **Forgotten password.** Until email exists, the owner or an admin makes a one-time reset link for the member. The owner's own way back is a passkey or a backup code, and `docs/operations.md` says what to do if both are lost.
- **Writes come from the app.** As in Recipeflare, a small middleware in front of the member lookup requires a same-origin `Sec-Fetch-Site` or a JSON or binary content type on every write, and the library is given the app's own origin as its only trusted origin.
- **No side doors.** `workers_dev` and `preview_urls` are off for staging and production.

**As built (T0.7, 30 Nov 2026).**

- **Invitations.** `POST /api/v1/admin/invitations` takes the client's ID, an address and a role (`admin` or `member`, never `owner`). Its link is `<APP_ORIGIN>/invitation#<token>`: the token is after `#`, so it never reaches a server log when the page opens. The token is an HMAC of the invitation's ID under `AUTH_SECRET`, so a repeat with the same ID gives the same link and a copy of the database alone cannot make one; only its SHA-256 is stored. A new invitation replaces any open one for the address, and a partial unique index keeps it to one. It lasts 7 days and is spent on use. An address that is already a member is refused 409. If the address has a library user and no member (a sign-up that was never let in), inviting it removes that user, so the invitee can sign up. Changing `AUTH_SECRET` makes open invitations' links stop working, as it already signs everyone out.
- **Signing up with one.** The library's own sign-up, `POST /api/v1/auth/sign-up/email`, with an extra field `invitation` holding the token. The `user.create.before` hook (`src/auth/gate.ts`) lets the sign-up through if the token names an open, unexpired invitation for that address, or if the install is empty (no member and no user). The hook only reads. Two sign-ups at once on an empty install can both pass it; the member batch above gives only the first an owner's row, and the other is refused 403 on every request.
- **Looking one up.** `GET /api/v1/invitations/:token`, with no sign-in, answers the address and expiry of an open invitation, or 404, so the accept-invitation screen (T0.11, T0.12) can show who it is for. Not in [§6.5](#65-the-api-as-planned)'s planned routes; added for that screen.
- **Who may manage whom.** The owner manages admins and members; an admin manages members only; nobody manages themself; nobody is made owner. "Manage" covers changing role or status, making a reset link, and inviting at a role. Being an admin reads nobody's data.
- **Disabling.** `PATCH /api/v1/admin/members/:id` with `status: "disabled"` ends the member's sessions through the library. A `session.create.before` hook refuses a new session for a disabled member by any method, and the middleware refuses the member on every request.
- **Reset links.** `POST /api/v1/admin/members/:id/reset-link` calls the library's `requestPasswordReset` on the server; the library's `sendResetPassword` option hands the token to the route instead of sending an email. The link is `<APP_ORIGIN>/reset-password#<token>`, lasts 24 hours, works once, and sets the password through the library's `POST /api/v1/auth/reset-password`, which then ends the member's sessions (`revokeSessionsOnPasswordReset`). The library's own `POST /request-password-reset` is in `disabledPaths`, so nobody can ask for a token over HTTP. Nobody can make a link for the owner; [operations](operations.md) says what the owner does if locked out.
- **The second-factor prompt.** `GET /api/v1/me` answers `signIn: { method, password, passkeys, totp, askForSecondFactor }`. `askForSecondFactor` is true for a member with a password and neither a passkey nor TOTP. Nothing is blocked.
- **Rate limits.** The Rate Limiting binding `AUTH_RATE_LIMIT` (namespaces `7301` production and `7302` staging, chosen here, not assigned by Cloudflare) counts every `POST` under `/api/v1/auth` and every invitation lookup, by `cf-connecting-ip`: 20 a minute, then 429 `rate_limited`. Cloudflare's documentation advises against keying by address, since many people can share one; nothing else identifies someone not yet signed in, and 20 a minute leaves room for a household behind one address. The count is per location and approximate. The library's own limiter, 3 sign-in attempts in 10 seconds per address and path, stays behind it.
- **Same origin.** `sameOriginWrites` is Recipeflare's. It runs on the library's routes as well as ours, beside the library's own `trustedOrigins` check.

**As built (T0.12, 1 Dec 2026).**

- **The owner's sign-up.** The app could not tell an empty install from one with members, which the owner's sign-up needs. `GET /api/v1/install`, with no sign-in, answers `{ firstRun }`: true while there is no member and no user of the sign-in library, the same test the sign-up hook makes. It says nothing else. It is two counts of small tables and is not rate limited, so a household behind one address does not spend its sign-in attempts on it. It reads through `systemScope()`, so `routes/install.ts` joins the files `pnpm check:data` allows to make one; the scripts' test that pins that list changed with it. The sign-in screen hands someone on an empty install to the owner's sign-up at `/invitation`, with no token.
- **The rate limits in the end-to-end run.** Both limits in front of sign-in count per client address, the library's at 3 sign-in attempts in 10 seconds. Every request of the run comes from one machine, so the first run tripped the library's limit, and the app said so ("Too many tries"). Each test now sends its own invented address in `CF-Connecting-IP`, which `wrangler dev` passes through and Cloudflare replaces. Neither limit is changed for the run.

**As built (T0.13, 1 Dec 2026).**

- **Sign-up says nothing about who is a member.** The review found that the library looks the address up before it runs the `user.create.before` hook, so an uninvited sign-up answered 422 "already exists" for a member's address and 403 for any other: anyone could ask whether an address was the household's. `POST /api/v1/auth/sign-up/email` now runs `signUpNeedsInvitation` (`src/auth/middleware.ts`) before the library. It asks the same gate as the hook, with the body's address and invitation, and refuses with the hook's own 403 body (`SIGN_UP_REFUSED`), so a refused sign-up answers the same for every address. It reads a JSON body only; any other body counts as having no address and no invitation, which only an empty install lets through. The hook stays behind it. The route has its own row in the route table.
- **A reset cannot be hidden from its member.** The review found that the owner or an admin who makes a reset link can keep it, set the member's password, and sign in as them, with nothing to tell the member. Any way for an admin to let a locked-out member back in is also a way to get in as them, so the owner chose to keep reset links for every member and make them impossible to hide (1 Dec 2026), over refusing them to members with a passkey, which would leave a member who lost theirs no way back. Three things together:
  - **Recorded first.** `POST /api/v1/admin/members/:id/reset-link` writes a `password_resets` row (who it is for, who made it, when) through the admin scope before it asks the library for the token. A link is never made without its row, and a read-only credential is refused there, before any token exists.
  - **Shown to the member, with nothing to dismiss it.** `GET /api/v1/me` answers `passwordResets: [{ id, madeBy, madeAt }]`, the links made for the member in the last `PASSWORD_RESET_NOTICE_DAYS` (30), newest first; `madeBy` is the maker's display name, or null once they are no longer a member. No route dismisses or deletes one, since whoever used the link to sign in as the member could dismiss it too. The screen that shows it is drawn as a mock for the owner's approval before it is connected.
  - **Loud when used.** The library's `onPasswordReset` hook removes the user's passkeys, through the library's own adapter (`createAuth()`), as the reset already ends every session. A member whose password someone else reset is signed out and finds their passkey gone; a member who lost their passkey adds a new one after signing in with the new password. A member with an authenticator app keeps it, and still needs it to sign in.
- **Invitation links, from the review's notes** (issue #25):
  - **The token stays out of request paths.** The link keeps it after `#`, but the screen then looked it up with `GET /api/v1/invitations/<token>`, which put it in the path, where request logs keep it. The lookup is now `POST /api/v1/invitations/lookup` with `{ token }` in the body; the GET is gone.
  - **The token covers the address and role.** It was an HMAC of the invitation's ID alone, so an ID used again for another address, after its invitation was withdrawn, gave the old link's holder a working token. It is now an HMAC of the ID, the address and the role. Only the hash is stored and looked up, so links made before keep working; asking again with the ID of an invitation made before this change gives a link that does not.
  - **Enrolment checks expiry.** `memberForSignIn()` now lets an invitation in only while it is unexpired, as sign-up already did, so someone who signed up in time and makes their first request after the invitation's last day gets no member.

### 5.5 Local development and tests

`AUTH_MODE=dev` and `DEV_MEMBER_EMAIL` in `.dev.vars` sign a developer in on `localhost` only; the provider refuses any other hostname, so a misconfigured deploy cannot switch it on. Worker tests build their own app and state every auth setting themselves. The end-to-end run covers the real thing once: sign up, add a passkey with a virtual authenticator, sign out, sign in with it.

### 5.6 If the spike fails

If T0.6 finds a blocker on a deployed address, the fallback is the build plan's: Cloudflare Access in front, with the Access provider from Recipeflare, and API keys issued by the app in Phase 4. The members table, the middleware and the whole authorization layer are unchanged, because none of them knows how a member proved who they are. The spike is limited to two sessions; at the end of the second it reports and the owner chooses.

## 6. Data model

These are this project's own tables, designed from what the app must do. They are not taken from the reference product's schema, which nobody working on this project should open.

Every table below has `id` (UUIDv7 text primary key) and `created_at` unless it says otherwise. "Versioned" means it also has `version` and `updated_at` ([§3.1](#31-writes-that-are-safe-to-repeat)). The policy column is the entry it gets in [§4.2](#42-the-policy-table): **P** private, **H** household library, **S** system. (Until T0.15 this column also had shared kinds with the family permissions that could read them; they went with family sharing.)

### 6.1 Phase 0

| Table | Columns | Policy |
| --- | --- | --- |
| `members` | `auth_user_id` (unique, the sign-in library's user; null under the Access fallback), `email` (unique, lowercased), `display_name`, `role` (`owner`, `admin`, `member`), `status` (`active`, `disabled`), `time_zone`; versioned | S |
| `invitations` | `email`, `role`, `invited_by_member_id`, `token_hash`, `expires_at`, `accepted_at` | S |
| `family_grants` | `owner_member_id`, `grantee_member_id`, `permissions` (JSON list), `ends_on` (a local date, nullable), `revoked_at`; unique on owner and grantee; versioned. Read and written by nothing since T0.15; dropped by T0.18 (done) | S |
| `audit_events` | `at`, `actor_member_id`, `profile_member_id`, `table_name`, `row_id`, `action`. Written by nothing since T0.15; dropped by T0.18 (done) | S |
| `idempotency_keys` | Primary key (`member_id`, `key`); `route`, `status`, `body` (JSON), `created_at` | S |
| `assets` | `member_id`, `kind`, `content_type`, `bytes`, `sha256`, `status` (`pending`, `stored`) | P |
| `water_entries` | `member_id`, `local_date`, `amount_ml`, `container_id` (nullable), `logged_at`, `created_by_member_id` (always the owner since T0.15); index on (`member_id`, `local_date`); versioned | P |

`water_entries` arrives in Phase 0 with its repository and API, and no screen, so that the matrix has a table with routes from the first day (a family-written one, until T0.15). `water_containers` and its foreign key follow in Phase 1.

**As built (T0.7, 30 Nov 2026).** Migration `20261130194818_members_and_invitations`. `members` is as above, with `auth_user_id` a foreign key to the library's `user` that becomes null if the user is deleted, unique indexes on `email` and `auth_user_id`, `status` defaulting to `active`, `time_zone` to `UTC` (settings arrive in T1.7) and `version` to 1. `invitations` is as above, with `invited_by_member_id` cascading from `members`, a unique index on `token_hash`, a partial unique index on `email` where `accepted_at` is null (one open invitation per address), and an index on `invited_by_member_id`. Both tables get their policy entries (system) and matrix cases with T0.8, which builds the policy table.

**As built (T0.8, 30 Nov 2026).** Migration `20261130204415_authorization`. `family_grants` is as above, both member columns cascading, with the unique index on owner and grantee and an index on the grantee. `audit_events` has `id`, and `at` serves as its creation time; `profile_member_id` cascades, `actor_member_id` has no foreign key, and it is indexed on (`profile_member_id`, `at`). `idempotency_keys` is as above, with `member_id` (the member who sent the key) cascading. `water_entries` is as above: `amount_ml` is `REAL`, never rounded; `member_id` cascades; `created_by_member_id` becomes null if that member is removed; `container_id` has no foreign key until `water_containers` exists (T1.12), and the API does not take it yet, so it is always null.

**As built (T0.9, 30 Nov 2026).** Migration `20261130215046_assets`. `assets` is as above, and also versioned (`version`, `updated_at`), since storing the content is an update that names the version it read. `member_id` cascades, and is indexed. `content_type` is null until the content is stored; it is what the bytes were found to be, never what a client sent. `bytes` is an integer and `sha256` lower-case hex, both declared by the client when the row is made. `status` defaults to `pending`. `kind` and `status` are checked by the shared schema (`AssetKind` is `track` or `photo` for now; later phases add theirs). Removing a member removes their rows but not their objects; the sweep of [§9](#9-large-records-in-r2) will.

**As built (T0.13, 1 Dec 2026).** Migration `20261201134900_password_resets`. `password_resets` (`member_id`, `made_by_member_id`, `created_at`) records each reset link the owner or an admin makes ([§5.4](#54-keeping-strangers-out)). A system table: written by the admin route through an admin scope, read by `/me` through a system scope for the actor's own rows only. `member_id` cascades from `members`; `made_by_member_id` becomes null if that member is removed. Indexed on (`member_id`, `created_at`) and on `made_by_member_id`. Rows are never updated or deleted by the app.

**As built (T0.18, 2 Dec 2026).** Migration `20261202005931_drop_family_grants_and_audit_events` drops `family_grants` and `audit_events` with their three indexes, generated from removing them from `schema.ts`. It runs before the new Worker is deployed, under code that never reads either table (T0.15).

### 6.2 Phase 1

| Table | Columns | Policy |
| --- | --- | --- |
| `profiles` | Primary key `member_id`; `birth_date`, `sex` (`female`, `male`; used only by formulas), `height_cm`, `goal_weight_kg`, each of which may be empty; versioned | P |
| `weight_entries` | `member_id`, `local_date`, `weight_kg`, `logged_at`; index on (`member_id`, `local_date`); versioned. Added by the feature spec (T1.1); built by T1.7 | P |
| `member_settings` | Primary key `member_id`; `settings` (JSON: display units, energy unit, date format, first day of week, which nutrients show and in what order, each nutrient's goal direction); versioned | P |
| `foods` | `owner_member_id`, `name`, `brand`, `barcode`, `source` (`custom`, `off`, `usda`), `source_id`, `visibility` (`household`, `private`), `basis_amount`, `basis_unit`, `basis_kind` (`mass`, `volume`, `count`), `energy_kcal`, `protein_g`, `carbs_g`, `fat_g`, `nutrients` (JSON), `notes`; unique on (`owner_member_id`, `source`, `source_id`); index on (`owner_member_id`, `barcode`); versioned | H |
| `food_portions` | `food_id` (cascade), `label`, `factor` (how many of the food's basis one portion is), `is_default`, `sort` | As `foods` |
| `meals` | `owner_member_id`, `name`, `notes`, `visibility`; versioned | H |
| `meal_items` | `meal_id` (cascade), `food_id` or `child_meal_id`, `portion_id` (nullable), `quantity`, `factor`, `sort` | As `meals` |
| `meal_types` | `member_id`, `name`, `system_key` (`breakfast`, `lunch`, `dinner`, `snack`, or null), `default_time` (`HH:MM`), `sort`, `hidden`; versioned | P |
| `diary_entries` | `member_id`, `local_date`, `meal_type_id`, `sort`, `food_id` (nullable, set null on delete), `portion_id` (nullable), `meal_log_id` (groups the rows of one logged meal), `quantity`, `unit_label`, `factor`, `name`, `brand`, `basis` (JSON snapshot: amount, unit and every nutrient per basis), `energy_kcal`, `protein_g`, `carbs_g`, `fat_g` (totals for this entry), `note`, `logged_at`; index on (`member_id`, `local_date`); versioned | P |
| `favorites` | `member_id`, `food_id` or `meal_id`; unique per member and item | P |
| `water_containers` | `member_id`, `name`, `volume_ml`, `hydration_factor` (default 1), `sort`; versioned | P |
| `custom_nutrients` | `member_id`, `name`, `unit`, `sort`; versioned | P |
| `goal_sets` | `member_id`, `effective_from` (a local date), `for_date` (nullable: an override for one day), `energy_kcal`, `macro_mode` (`grams`, `percent`), `protein`, `carbs`, `fat`, `nutrients` (JSON: other nutrient goals), `water_ml`, `preset_id` (nullable); versioned | P |
| `goal_presets` | `member_id`, `name`, and the same goal fields; versioned | P |
| `weekly_goal_plans` | `member_id`, `start_date`, `days` (JSON: seven preset IDs or nulls, Monday first), `active`; versioned | P |
| `calculation_settings` | `member_id`, `effective_from`, `settings` (JSON: BMR formula, activity level, goal mode and its value, safety floor mode and value, body-fat method) | P |

Rules the tables depend on:

- **A food's nutrients are stated once, against its basis**: whatever the label uses, such as 100 g, 250 ml or 1 bar. A portion is a name and a multiple of the basis ("1 packet" of a 100 g basis with factor 1.5). Logging picks the basis unit and an amount, or a portion and a count; either way the entry stores a `factor`. Units convert within a kind (grams and ounces, millilitres and cups). Mass never converts to volume, because the app does not know densities.
- **A diary entry is a snapshot.** It copies the food's name, brand and basis nutrients when it is logged, and stores the four totals as columns so reports can sum them in SQL. Editing or deleting a food never changes what was eaten. Changing an entry's quantity recomputes its totals from its own snapshot.
- **The four macros are columns; every other nutrient is in the JSON.** Nutrient keys come from one list in the shared package ([§7.1](#71-modules)); a custom nutrient's key is `custom:<id>`.
- **A goal is dated.** The goal for a day is the override for that day if there is one, else the active weekly plan's preset for that weekday, else the latest `goal_sets` row whose `effective_from` is on or before it. Calculation settings are dated the same way: a change applies from today, and earlier days keep what they had.
- **Meal types.** Four are made for each new member and can be hidden but not deleted. Deleting a custom one that entries use asks first and offers to move them.
- **A meal may contain another meal**, to a depth of three, and never itself.
- **Provider foods.** Saving a product from a provider makes a food with that `source` and `source_id`; saving the same product again finds the existing one. Looking at provider results saves nothing ([§8](#8-food-providers)).

**As planned by the feature spec (T1.1, 2 Dec 2026).** The [feature spec](feature-spec.md) says how each screen behaves, and where it and this section differ on behaviour, it wins. What it changes here:

- **`weight_entries`** is new (the owner's decision of 2 Dec 2026): the energy formulas need a body weight, and no Phase 1 table held one. A day's target uses the latest weight on or before that day; saving again on the same day replaces that day's weight. Phase 2's measurements build on it.
- **`meal_types.default_time` may be empty.** A meal type with no usual time is never suggested by the clock; a new member's Snack has none.
- **A food's nutrients other than energy may be unknown**, which is not zero. T1.8 decides how `protein_g`, `carbs_g` and `fat_g` hold that, and says so in its "As built" note.
- **A meal's item may outlive its food or inner meal**, as an item that is no longer available: it adds nothing and is skipped when the meal is logged. T1.11 decides how `meal_items` holds that.
- **A new member's goal** is energy calculated, macros by percent (20, 50, 30), and no water goal. `goal_sets.energy_kcal` empty means calculated.
- **No creator is named.** Routes that answer with a household food or meal give another member no name or ID of who made it, only whether it is the caller's own.

**As built (T1.7, T1.8, T1.10, 2 Dec 2026).** Migrations `20261202164750_food_diary_and_profile` (generated) and `20261202164754_foods_search` (custom: the FTS5 table and its three triggers). Where the build differs from the table above:

- **`profiles` is dated, not one row per member.** It has `id`, `member_id` and `effective_from`, and the profile for a day is the latest row on or before it, so a change applies from today and earlier days keep theirs (feature spec §13.1). `PUT /profile` with a version changes that row; without one it makes a new row. The time zone stays on `members.time_zone` (a system table) and is not edited yet.
- **`member_settings` has `id` too**, and the latest row is the one in force. Both changes let the permission matrix make rows by ID like every other table.
- **A food's portions are a JSON list on the food** (`foods.portions`), at most 20, not a `food_portions` table: they are read and written whole with the food, and a child table would have needed a policy kind of its own. A portion is `{ id, name, plural, size, isDefault }`, its size in the basis unit. The basis is `basis_amount`, `basis_unit` (`g`, `ml` or `count`), `basis_label` (what is counted) and `basis_plural` (its plural, added by T1.6).
- **As built (T1.6).** Plurals are stored, not worked out, so a member can correct the guess ("medium" stays "medium"). A food or an entry saved before T1.6 has none: the repositories read it with `pluralOf()`'s guess (`withPlurals()`, `basisWithPlural()`), and nothing stored is rewritten. Migration `foods_basis_plural` adds the one column; portions and snapshots are JSON and needed none.
- **Unknown nutrients.** `energy_kcal` is required. `protein_g`, `carbs_g` and `fat_g` are null when the food does not state them, and every other nutrient is a key of `nutrients` or absent. A diary entry's columns do the same.
- **`favorites` names a food only** (`food_id`, cascading). Meals join it with T1.11.
- **Meal types** are made on a member's first read of the day or the meal types, with a credential that may write: the four built-in ones, once (a partial unique index on (`member_id`, `system_key`)). A read-only credential sees none until then.
- **A diary entry** stores its measure as `unit_label` (a unit, `count`, or `portion` with `portion_id`), its `factor` of the basis, and `basis` as the JSON snapshot of the food (basis, nutrients per basis, portions), so a new amount or measure is worked out from the entry alone. `meal_type_id` has a foreign key with no cascade: a meal type in use is deleted only after its entries move or go, in the same batch.
- **`weight_entries`** is unique on (`member_id`, `local_date`); saving a day again replaces that day's weight, keeping its ID.

**As built (T1.11, 2 Dec 2026).** Migration `20261202201252_meals` (generated). Where the build differs from the table above:

- **A meal's items are a JSON list on the meal** (`meals.items`), at most 50, not a `meal_items` table, for the reason portions are on the food: they are read and written whole with the meal, and a child table would have needed a policy kind of its own. An item is `{ id, kind: "food", foodId, quantity, measure, name }` or `{ id, kind: "meal", mealId, quantity, name }`, the quantity of an inner meal being its servings. `meals` has the household entry foods have (`owner_member_id`, `visibility`), so the policy snapshot gains `meals` as a household table: the rule the owner approved for foods and meals in [§4.2](#42-the-permission-table), not a loosening.
- **An item no longer available** is how the plan's open point is settled: it is found when the meal is read, never written. The meal is read with its inner meals, level by level to the third, and its foods, all through `scope.library()`; an item whose food or meal the library no longer gives (deleted, or made private by another member) comes back with `food` or `meal` null and its name as last saved, adds nothing, and is skipped when the meal is logged. Saving the meal keeps such an item as it was, so the member's own meal is never refused for another member's change; the editor offers to remove it.
- **Deleting a food or a meal** takes it out of its maker's own meals in the same batch (each such meal moves to its next version). Another member's meal is not touched: there it becomes an item no longer available. `GET /foods/:id` adds `inMyMeals`, how many of the member's own meals hold the food, for the delete sheet's sentence.
- **The rules on saving**: an item names a food or a meal the member can see, unless the meal already had it; a food item's measure fits its food; a meal never holds itself, directly or through another (`itself`); and no meal the member can see would then be more than three levels deep, counting the meals above this one as well as those inside it (`depth`). A meal private to another member is out of sight, so reading and logging also stop at the third level and at a meal that holds one above it, giving it as unavailable.
- **Starred meals are `meal_favorites`** (`member_id`, `meal_id` cascading, unique per member and meal), a private table of its own, not a `meal_id` column on `favorites`: making `favorites.food_id` nullable would have rebuilt a table already in production. Routes `PUT, DELETE /meal-favorites/:mealId`.
- **`diary_entries` gains `meal_id`** (set null when the meal is deleted), **`meal_name`** and **`meal_servings`**: what Today needs to show a logged meal as one row under its name, and what Recent needs for the servings last logged. The API gives them as an entry's `meal` (`{ id, name, servings }` or null). Copying a day gives each copied meal group a `meal_log_id` of its own.
- **Logging a meal** (`POST /meals/:id/log` with an `Idempotency-Key`) makes one entry per food item at any depth, each a snapshot of the food as it is now at its amount times the servings (`entryOf()`, shared with logging a food), grouped by one new `meal_log_id`. The entries and the key's answer are one batch; past the day's 200 entries nothing is logged. A food item whose measure no longer fits (its portion was removed) is skipped like an unavailable one, and a meal with nothing left to log is refused (`nothing_to_log`).

**As built (T1.14, 2 Dec 2026).** Migration `20261202205526_goals` (generated): the five tables, each private, in the policy table and the matrix. Every one that decides a day's target is dated like `profiles`: a row says the day it applies from, the one in force on a day is the latest from on or before it, a save with a version changes that row and one without makes a new row with the client's ID, and every read names the day, the client's. Where the build differs from the table above:

- **`goal_sets`** is as above, with `nutrients` a JSON list of `{ key, amount }` in the member's order, and one goal a day for `for_date` (a partial unique index). `energy_kcal` empty is Calculated. `preset_id` has no foreign key, since a preset is a set of versions. The API gives a goal's fields as `values` (`GoalValues`: `energy` Calculated or typed, `macroMode`, `macros`, `others`, `waterMl`), the shape the approved screens take; percentages must add to 100 and each other nutrient appears once. The usual goal is `PUT /goal`, a day's goal `PUT /day-goals/:date` (a second for the same day is answered with the one there, 409), removed by `DELETE`.
- **`goal_presets` keeps dated versions**: `preset_id`, `effective_from` and `deleted` are added, one version a preset a day. The feature spec (§10.3) has editing a preset change the days that use it through the plan from today on, and deleting one send those weekdays back to the usual goal from today, with earlier days keeping theirs; a single row per preset could not keep that. The API names a preset by `id` (its `preset_id`) and a version by `versionId`. At most 20 presets on a day (`LIMITS.goalPresets`).
- **`weekly_goal_plans` keeps dated versions** too (`effective_from` added), so turning the plan off or changing a day leaves earlier days as they were (§10.4). `days` is a JSON object of the seven weekdays, Monday first, each a preset's ID or null, the shape the screens take; each named preset must be the member's on the day the version applies from (`no_preset`).
- **`calculation_settings`** is as above; `settings` is the shared `CalculationSettings` (T1.13), checked on every write and read. There is no body-fat method yet: body fat arrives with measurements in Phase 2. A save on a day the member is under 18, by their profile on that day, is refused with what is not offered (`not_offered`, with `fields`): the shared `settingsNotOffered()`.
- **`custom_nutrients`** is as above. The unit is set when one is made and not changed, since amounts already given in it would mean something else. At most 20 (`LIMITS.customNutrients`). A food or a goal may name only the member's own (`unknown_nutrient`). They are the member's alone (feature spec §13.4): a food read by anyone but its maker comes without its custom amounts, logging another member's food copies none, and a custom nutrient deleted is dropped wherever it is read (the day's entries and totals, goals) while nothing stored is rewritten.
- **The day view** reads all of this in its one batch of reads, as it was on the day: the profile, the latest weight on or before the day, the calculation settings, the usual goal, the day's goal, the plan and the presets' versions, and the custom nutrients. The goal is the day's own, else the plan's preset for that weekday when the plan in force is on and has started and the preset is there that day, else the usual goal in force, else a new member's (`goalFor()`). `goal.energy` is the shared `energyTarget()`'s answer as it is, the breakdown included, and `goal.macros` the macros in grams.

**As built (T1.12, 2 Dec 2026).** Migration `20261202202610_water_containers` (generated). `water_containers` is as the table above, with an index on `member_id`, a private entry in the policy table, and at most 20 a member (`LIMITS.waterContainers`, `too_many`). Where the build differs:

- **`water_entries.container_id` has no foreign key.** SQLite adds one to an existing column only by rebuilding the table, which is in production, and nothing needs it: a deleted container leaves its entries as they were ([feature spec §13.5](feature-spec.md#135-water-containers)), so the column keeps the ID of a container that may since have gone, as `diary_entries.food_id` does once a food is deleted. The repository records it only for one of the member's own containers.
- **Logging with a container**: `POST /water-entries` takes `{ id, localDate, containerId }` in place of `amountMl`, and stores the container's `volume_ml × hydration_factor` as the amount, worked out once, then. Changing or deleting the container later changes no entry. With an amount and a container both, the amount is stored as given and the container recorded if it is still the member's: that is how Undo sends a deleted entry back without the share being applied a second time. A container the member does not have, with no amount, is refused (`no_container`, 422).
- **The day view** gives the member's containers in their order with the water (`water.containers`), for Today's quick-add buttons. The built-in 8 fl oz or 250 ml button of [feature spec §3.6](feature-spec.md#36-water) for a member with no container is the web app's, from their water unit; it is not stored.
- **The daily water goal** is `goal_sets.water_ml`, made with the other goals in T1.14; the day view gives it from then. T1.12 leaves nothing of it to build here.

### 6.3 Food search

One FTS5 table over a food's name and brand, kept in step by triggers, in hand-written migrations (drizzle-kit cannot model them), as Recipeflare does for recipes. Search text from a person never reaches `MATCH` except through a query builder that quotes it. A search covers the profile's own foods and the household's shared ones, own first; recent and favourite foods are ordinary queries, not search.

### 6.4 The day

`GET /api/v1/profiles/:profileId/days/:date` answers with everything the diary screen shows: entries grouped by meal type, water entries and the total, the day's goal and where it came from, the energy target with its breakdown ([§7.2](#72-the-energy-target)), and totals for every nutrient. It is two batches of reads at most. Totals are summed on read; nothing is kept in a totals table to drift.

### 6.5 The API as planned

All under `/api/v1/profiles/:profileId` unless the path starts elsewhere. Each task that builds a route adds its row to an "API as built" table here.

**API as built.**

| Route | Answers | Task |
| --- | --- | --- |
| `GET /api/v1/health` | `{ "status": "ok" }`, with no sign-in | T0.1 |
| Any other path under `/api` | 404 with the shared error body; under `/api/v1`, 401 first to someone not signed in | T0.1, T0.7 |
| `GET /api/v1/me` | The member, how they signed in and whether to ask for a second factor, the profiles they may open (their own and no other, as `{ id, displayName }`), and the reset links made for them in the last 30 days | T0.7, T0.8, T0.15, T0.13 |
| `POST /api/v1/invitations/lookup` | The address and expiry of the open invitation whose token is in the body (`{ token }`), with no sign-in; else 404. `GET /api/v1/invitations/:token` until T0.13 | T0.7, T0.13 |
| `GET /api/v1/install` | `{ firstRun }`: whether nobody has signed up yet, with no sign-in | T0.12 |
| `GET /api/v1/admin/members` | Every member. Owner and admins | T0.7 |
| `PATCH /api/v1/admin/members/:id` | `{ version, role?, status? }`; 409 with the current row on a stale version | T0.7 |
| `POST /api/v1/admin/members/:id/reset-link` | `{ link, expiresAt }`, 201 | T0.7 |
| `GET, POST /api/v1/admin/invitations`, `DELETE /api/v1/admin/invitations/:id` | Open invitations; a new one with its link (201); withdrawing one (204) | T0.7 |
| `GET, POST /api/v1/auth/*` | The sign-in library; sign-up takes an extra `invitation` field | T0.6, T0.7 |
| `GET /api/v1/profiles/:profileId/water-entries?date=` | `{ entries }`, a day's entries in the order logged; `date` is required | T0.8 |
| `POST /api/v1/profiles/:profileId/water-entries` | `{ id, localDate, amountMl }`, or `containerId` in place of the amount (T1.12); 201 with `{ entry }`, 200 with the same entry when sent again, 409 `id_taken` when the ID is another profile's | T0.8 |
| `PATCH /api/v1/profiles/:profileId/water-entries/:id` | `{ version, localDate?, amountMl? }`; 409 `version_conflict` with the current `{ entry }` on a stale version | T0.8 |
| `DELETE /api/v1/profiles/:profileId/water-entries/:id` | 204, also when already gone or not visible | T0.8 |
| `POST /api/v1/profiles/:profileId/assets` | `{ id, kind, bytes, sha256 }`; 201 with a pending `{ asset }`, 200 with the same asset when sent again, 409 `id_taken` when the ID is another profile's. At most 100,000,000 bytes | T0.9 |
| `PUT /api/v1/profiles/:profileId/assets/:id/content` | The file itself as the body, whatever its content type; 200 with the stored `{ asset }`, also when already stored (the body is then not read); 422 `content_mismatch` when the size or SHA-256 differs from what was declared, with nothing stored | T0.9 |
| `GET /api/v1/profiles/:profileId/assets/:id/content` | The bytes, streamed from R2, with the headers of [§9](#9-large-records-in-r2); 409 `not_stored` while the asset is pending | T0.9 |
| `DELETE /api/v1/profiles/:profileId/assets/:id` | 204, also when already gone or not visible; the object goes after the answer | T0.9 |
| Any route under `/api/v1/profiles/:profileId/` | `:profileId` may be `me` or the caller's own ID. 404 for any other profile, whoever the caller is; 403 `forbidden` for a write with a read-only credential | T0.8, T0.15 |
| `GET /profile?date=` | `{ profile }`: the profile in force on that day, or null | T1.7 |
| `PUT /profile` | `{ id, version?, effectiveFrom, birthDate, sex, heightCm, goalWeightKg }`; 201 for a new row, 200 for a change; 409 `version_conflict` with the current `{ profile }` | T1.7 |
| `GET, PUT /settings` | `{ settings, version }`; version 0 before any are saved, when `settings` is the US set. A PUT names the version read; 409 `version_conflict` with the current settings. Checked against the shared schema both ways | T1.7 |
| `GET /weight-entries?from=&to=`, `POST /weight-entries`, `PATCH, DELETE /weight-entries/:id` | One weight a day: a POST for a day that has one replaces it (201), keeping its ID; the same ID again answers 200 | T1.7 |
| `GET /foods?q=&whose=` | `{ foods }`: with `q` of two characters or more, a search of name and brand, the caller's own first; otherwise the library by name. `whose` is `all`, `mine`, `household` or `favourites` | T1.8 |
| `POST /foods` | 201 `{ food }`; 200 with the food already saved when a provider's product (`source`, `sourceId`) is one the caller can see, or the ID is sent again | T1.8 |
| `GET, PUT, DELETE /foods/:id` | A food the caller can see; a PUT by anyone but its maker is 403 `not_yours`; 404 for a food the caller cannot see | T1.8 |
| `GET /foods/recent?today=` | `{ foods: [{ food, last }] }`: foods logged in the 30 days to `today`, most recent first, at most 50 | T1.8 |
| `GET /foods/by-barcode/:code` | `{ foods }`: the caller's own first, then the most recently changed | T1.8 |
| `PUT, DELETE /favorites/:foodId` | 204; a PUT for a food the caller cannot see is 404 | T1.8 |
| `GET /api/v1/providers/foods/search?provider=&q=` | `{ provider, status, foods }`: `off` or `usda`; `status` is `unavailable` when the provider did not answer, has no key, or answered something else. Saves nothing | T1.9 |
| `GET /api/v1/providers/foods/barcode/:code?provider=` | The same, for one barcode (8, 12 or 13 digits); `off` unless asked | T1.9 |
| `GET, PUT /api/v1/admin/providers` | Owner and admins. `{ usdaKey: { state, last4 }, contact, updatedAt }`, never the key; a PUT takes `{ usdaKey?, contact? }`, null removing one | After T1.9 |
| `GET /days/:date` | `{ date, mealTypes, entries, water: { entries, totalMl, containers }, totals, goal: { values, source, energy, macros }, customNutrients }`; the goal and the target since T1.14 | T1.10, T1.14 |
| `POST /days/:date/copy` | `{ from, mealTypeIds? }` with an `Idempotency-Key` (400 without); `{ entries }`, the same when sent again | T1.10 |
| `POST /diary-entries`, `PATCH, DELETE /diary-entries/:id` | `{ id, localDate, mealTypeId, foodId, quantity, measure, note? }`; 422 `bad_measure`, `no_meal_type`, `day_full`; 404 `no_food` | T1.10 |
| `GET, POST /meal-types`, `PATCH, DELETE /meal-types/:id` | A built-in one is 409 `built_in` to rename or delete; one with entries is 409 `in_use` with `entries`, until `?entries=move&to=` or `?entries=delete` | T1.10 |

**As planned.**

| Resource | Routes | Task |
| --- | --- | --- |
| Health, me | `GET /api/v1/health`, `GET /api/v1/me` | T0.1, T0.7 |
| Members and invitations | `GET, PATCH /api/v1/admin/members`, `GET, POST, DELETE /api/v1/admin/invitations`, `POST /api/v1/admin/members/:id/reset-link` | T0.7 |
| Water | `GET, POST /water-entries`, `PATCH, DELETE /water-entries/:id`; `GET, POST /water-containers`, `PATCH, DELETE /water-containers/:id` | T0.8, T1.12 |
| Assets | `POST /assets`, `PUT /assets/:id/content`, `GET /assets/:id/content`, `DELETE /assets/:id` | T0.9 |
| Profile and settings | `GET, PUT /profile`, `GET, PUT /settings`, `GET, POST /weight-entries`, `PATCH, DELETE /weight-entries/:id` | T1.7 |
| Foods | `GET /foods?q=&scope=`, `POST /foods`, `GET, PUT, DELETE /foods/:id`, `GET /foods/recent`, `GET /foods/by-barcode/:code`, `PUT, DELETE /favorites/:itemId` | T1.8 |
| Providers | `GET /api/v1/providers/foods/search?provider=&q=`, `GET /api/v1/providers/foods/barcode/:code` | T1.9 |
| Diary | `GET /days/:date`, `POST /diary-entries`, `PATCH, DELETE /diary-entries/:id`, `POST /days/:date/copy`, meal types CRUD | T1.10 |
| Meals | `GET, POST /meals`, `GET, PUT, DELETE /meals/:id`, `POST /meals/:id/log`. As built: also `GET /meals/recent?today=` and `PUT, DELETE /meal-favorites/:mealId` | T1.11 |
| Goals | `GET /goal?date=`, `PUT /goal`; `GET, PUT, DELETE /day-goals/:date`; `GET /goal-presets?date=`, `PUT /goal-presets/:presetId`, `DELETE /goal-presets/:presetId?date=`; `GET /weekly-plan?date=`, `PUT /weekly-plan`; `GET /calculation-settings?date=`, `PUT /calculation-settings`; `GET, POST /custom-nutrients`, `PATCH, DELETE /custom-nutrients/:id` | T1.14 |

## 7. Shared package and the energy calculations

### 7.1 Modules

`packages/schema` is `@fitnessflare/schema`. The API validates with it, the web app's forms use it, and the two can never disagree about a shape. It has no dependency but Zod and runs in the browser.

| Module | Holds |
| --- | --- |
| `primitives.ts`, `id.ts`, `dates.ts` | IDs, local dates and times, size caps (`LIMITS`), the error body |
| `units.ts` | Conversions within a kind, display formatting, rounding rules |
| `nutrients.ts` | The list of nutrient keys with unit, display name key, default goal direction, and the kcal-per-gram factors |
| `food.ts`, `diary.ts`, `meal.ts`, `water.ts`, `goals.ts`, `profile.ts`, `settings.ts` | The shapes the API takes and gives |
| ~~`permissions.ts`~~ | The permission names and the grant shape, until T0.15 removed them with family sharing |
| `energy.ts` | The energy target, as pure functions ([§7.2](#72-the-energy-target)) |
| `coach.ts` | (T1.1) The coach's line on Today: one finding and, where a food fits, a suggestion from the member's recent foods, as a pure function ([feature spec §3.3](feature-spec.md#33-the-coachs-line)). Built with T1.15; T1.2 draws it from fixtures |
| `api.ts` | Request and response schemas per route |
| `fixtures/` | Invented members, foods, meals and days for tests and mock screens; a separate entry point so they stay out of production bundles |
| `members.ts` | (T0.7) Roles, statuses, the member, `/me`, invitations and the admin routes' bodies |

**As built (T0.7, 30 Nov 2026).** `id.ts` exists with `newId()` (UUIDv7, Recipeflare's) and the `Id` schema, because members needed IDs before T0.4 runs; T0.4 adds the rest of the module. `members.ts` holds the shapes of [§5.4](#54-keeping-strangers-out)'s routes and `INVITATION_FIELD`, the name of the sign-up's extra field.

**As built (T0.8, 30 Nov 2026).** `permissions.ts` exists: the eight permission names as `Permission` and `PERMISSIONS`, `GrantPermissions` (a list, each name once) and `FamilyGrant`. `dates.ts` holds only `LocalDate` (`YYYY-MM-DD`, a real calendar day), and `water.ts` the water entry and its routes' bodies, with `MAX_WATER_ML` (10,000) as a guard against typos until T0.4's `LIMITS`. `ProfileSummary` in `members.ts` gains `permissions`. T0.4 adds the rest of `dates.ts` and `permissions.ts`.

**As built (T0.4, 30 Nov 2026).** The foundations above, finished. Where the build adds to the table or reads it a particular way:

- **`primitives.ts`** holds `LIMITS`: a name (200 characters), a note (2,000), an email address (254), one water entry (10,000 ml) and one asset (100,000,000 bytes). `MAX_WATER_ML` and `MAX_ASSET_BYTES` are gone; their schemas read `LIMITS`. Each cap is a guard against a typo, not a health rule, and later tasks add theirs here. `Timestamp` moved here from `members.ts`, and every schema with an `_at` field uses it. `Name` (trimmed, not empty) and `Note` (trimmed) are for the text members type.
- **`id.ts`** was already whole at T0.7 (`newId()` and `Id`); T0.4 added nothing to it.
- **`dates.ts`** adds `LocalTime` (`HH:MM`, a meal type's usual time), `TimeZone` (an IANA zone the runtime knows), `addDays()`, `daysBetween()`, `weekdayOf()` and `startOfWeek()` with `WEEKDAYS`, Monday first as a weekly plan lists them. They work on the calendar date through UTC arithmetic, so the machine's own zone never changes an answer. `localDateIn(zone, instant)`, the day in a given zone, moved here from the Worker's `scope.ts`, which now imports it; an unknown zone still counts as UTC. `localDateOf(instant)` is the device's own day, what the app will mean by "today"; it reads the local calendar, never `toISOString()`. The test runs every function with the process's time zone set to eight awkward zones in turn (both ends of the clock, Kathmandu's quarter hour, Lord Howe's half-hour summer time, the days the clocks change), and checks the zone really changed.
- **`units.ts`** has the units of four kinds: mass (µg, mg, g, kg, oz, lb, st), volume (ml, l, tsp, tbsp, fl oz, cup), length (mm, cm, m, km, in, ft, mi) and energy (kcal, kJ), each with an exact factor from its definition. **The cup, fluid ounce, teaspoon and tablespoon are US customary measures** (the cup is 236.5882365 ml). The owner chose US measures on 30 Nov 2026 ([Decisions](#decisions)). `STORED_UNITS` names the unit each kind of value is stored in, as [§3](#3-conventions). `convert()` refuses to cross kinds both in its types and at run time. The round-trip tolerance is one part in a billion (`ROUND_TRIP_TOLERANCE`), all of it floating point; the test converts every pair of units in a kind and back. Display rounding is half away from zero (`roundTo()`), to a number of places set per unit, with one more place for values under 10 in most units so 0.4 g of fat does not show as 0; kilocalories and kilojoules are always whole. The test checks that any value a member types at a unit's precision shows back unchanged after being stored. `formatAmount()` gives the number only ("1,234.5"); the unit's symbol is the web app's string. Heights in feet and inches and weights in stones and pounds are split with the smaller unit rounded first, so 5 ft 12 in shows as 6 ft 0 in.
- **`nutrients.ts`** lists 28 built-in nutrients in label order, each with its unit (`kcal`, `g`, `mg` or `ug`), default goal direction (`minimum`, `maximum` or `target`) and a group for the settings screen. The list is this project's own, from the common vocabulary of nutrition labels. **A nutrient's key is its display name key**: `apps/web/src/strings/nutrients.ts` names each one, typed so a missing name fails the typecheck; unit symbols are there too. `COLUMN_NUTRIENTS` are the four kept in columns (energy, protein, carbs, fat); `DEFAULT_SHOWN_NUTRIENTS` adds fibre, sugars and sodium. `NutrientKey` takes a built-in key or `custom:<id>`, and `NutrientAmounts` is the JSON object of amounts, none negative. `KCAL_PER_GRAM` holds the Atwater general factors (protein 4, carbohydrate 4, fat 9, alcohol 7; FAO 2003). Fibre has none, because labels differ on whether it counts within carbohydrate; a food's stated energy is taken as given.
- **`permissions.ts`** was already whole at T0.8: the permission names and the grant shape. T0.4 added nothing to it.
- **Fixtures** are at `@fitnessflare/schema/fixtures` (`src/fixtures/`), an entry point of their own, so the built app holds none; T0.4's check found no fixture in `apps/web/dist`. The first are three invented members (Alex the owner, Robin an admin, Sam in another time zone, all at `example.com`), two family grants, Alex's profiles and `/me`, a day of Alex's water with one glass logged by Robin, and a stored photo. IDs come from `fixtureId(group, n)`, Recipeflare's, and times are fixed. Foods, meals and whole days arrive with the tasks that make their schemas; each validates its fixtures in the `schema` project as T0.4's do.

**As built (T0.15, 1 Dec 2026).** `permissions.ts` and its test are gone: `Permission`, `PERMISSIONS`, `GrantPermissions` and `FamilyGrant`. `ProfileSummary` is `{ id, displayName }`. The fixtures lose the two family grants, `alexProfiles` lists only Alex's own, and the glass of water Robin logged for Alex is Alex's own; fixture ID group 2 (grants) is retired, not reused, so no other fixture's ID moves. `localDateIn()` stays in `dates.ts` for the jobs of Phase 2.

**As built (T1.7 to T1.10, 2 Dec 2026).** `profile.ts` (the profile, `Settings` with `DEFAULT_SETTINGS`, the US set, and weight entries), `food.ts` (foods, the basis, portions, `Measure`, the provider food, and `measureSize()`, `basisFactor()` and `scaleNutrients()`: the arithmetic of an amount, which the Worker uses to snapshot an entry and the web app can use to show one) and `diary.ts` (meal types with `DEFAULT_MEAL_TYPES`, entries, the day, copying). `LIMITS` gains the caps of feature spec §1.6 these tasks use: entries a day (200), portions a food (20), meal types (12), an amount logged (100,000), a basis or portion (100,000), a nutrient per basis (1,000,000), body weight (20 to 500 kg), height (50 to 272 cm), search text (100) and barcode digits (14).

### 7.2 The energy target

The day's calorie target is worked out by one pure function, used by the Worker for the day view and by the web app for the live preview in settings, so the two always agree. Its steps, each of which adds a line to the breakdown the diary shows:

1. **Resting energy** from the chosen formula: Mifflin-St Jeor (the default), revised Harris-Benedict, Katch-McArdle, Cunningham or Oxford (Henry). These are published formulas; each is implemented from its publication and tested against hand-worked cases. The two that need lean mass use a body-fat figure, which arrives with measurements in Phase 2; until a member has one they are offered but say what is missing.
2. **Expenditure**: resting energy times the activity level's multiplier.
3. **Goal mode**: maintain; a percentage up or down (named presets and a custom value); or a weekly weight change, turned into a daily amount with one stated energy-per-kilogram constant.
4. **Safety floor**: by default the higher of resting energy and a fixed minimum by sex. It can be set to a custom value or turned off, and the screen keeps showing the recommendation when it is. When the floor moves the target, the breakdown says so.
5. **Goal source**: a fixed goal a member typed in is used as it is and skips steps 1 to 4; an override for the day or a weekly plan's preset wins over both.
6. **Macros**: from grams as entered, or from percentages of the day's target.

**As planned by the feature spec (T1.1, 2 Dec 2026).** The owner's decisions of 2 Dec 2026 fill in the steps above; the [feature spec's §11](feature-spec.md#11-calculation-settings) has them whole:

- **Weight** comes from `weight_entries`: the latest on or before the day.
- **Activity levels**: five, with the widely published multipliers 1.2, 1.375, 1.55, 1.725 and 1.9, under this project's own names.
- **Goal mode**: Maintain; −10%, −20%, +5%, +10%; a custom −25% to +15%; or a weekly change of up to 1 kg down and 0.5 kg up, at 7,700 kcal per kilogram.
- **Safety floor**: the fixed minimums are 1,200 kcal for female and 1,500 kcal for male, the lower one when no sex is given. T1.13 cites the source it takes them from.
- **Under 18**: Oxford (Henry) only, no loss modes, the floor on and unchangeable, and a typed goal under the floor raised to it. The function takes the member's age on the day, so the server and the screen apply the rule alike.

Left for later plans, with their inputs: measured BMR from devices and adaptive TDEE (Phase 2, needs weight history); exercise earn-back and calorie cycling (Phase 3, needs exercise). The function takes these as optional inputs from the start so that adding them does not change its callers.

**As built (T1.13, 2 Dec 2026).** `packages/schema/src/energy.ts`, with no dependency but Zod, so the Worker and the web app run the same code. `energyTarget(input)` takes the day, the birth date, sex, height, the day's weight, body fat (null until Phase 2) and the member's `CalculationSettings`, and optionally the day's energy as calculated or typed; it reads nothing else and rounds nothing. It answers the member's age on the day, whether they are under 18 and what the under-18 rule held in place of their settings (`held`), the standard floor (shown beside a custom floor or none), the calculation step by step (resting energy with the inputs used, activity, the goal mode with its change in kcal and percent, the floor with what it moved and which figure did it), or why there is none (`missing`, naming each input; `tooYoung` under 10), the typed goal and whether it is under the floor or was raised to it, the target, and `setBy`: the goal mode, the floor or the typed goal. Where the build adds to the steps above:

- **The formulas**, each a function of its own, in kilocalories a day: Mifflin-St Jeor (Mifflin et al., Am J Clin Nutr 1990); the Harris-Benedict equations as revised by Roza and Shizgal (Am J Clin Nutr 1984); Oxford from weight alone (Henry, Public Health Nutr 2005), in the paper's kilocalorie form, its bands 10–18, 18–30, 30–60 and 60 and over, each including its lower age; Katch-McArdle (370 + 21.6 × lean mass); and Cunningham (Am J Clin Nutr 1980: 500 + 22 × lean mass). The coefficients were checked against the publications as reproduced in peer-reviewed tables on PubMed Central, since the publishers' pages could not be reached from the build's network; the tests work each by hand, Oxford at both edges of every band.
- **The fixed minimums** are 1,200 kcal for women and 1,500 for men, as Harvard Health Publishing's "Calorie counting made easy" gives them: not below these without a health professional's supervision. They agree with the spec, which needs no correction. The page itself could not be opened from the build's network; the figures are as widely quoted from it.
- **Under 18** the function holds Oxford, Maintain in place of any loss (a custom or weekly loss included) and the standard floor, whatever was saved, and says which it held; `settingsNotOffered(settings, age)` is what the server refuses a save with (T1.14). A typed goal under the standard floor is raised to it. Under 10 there is no formula target and no floor applies: a typed goal is used as typed, neither raised nor marked under the floor (the owner's decision of 2 Dec 2026, made in T1.15; as first built, it was raised to the adult minimum).
- **The later inputs** (measured resting energy, adaptive expenditure, exercise) are not taken yet. An input taken and ignored would let a caller think it counts; each is added as an optional field when its phase builds it, which changes no caller.
- **`CalculationSettings`** is the shape `calculation_settings` stores (T1.14): formula, activity, mode, the custom percent (−25 to +15), the weekly change (−1 to +0.5 kg), the floor setting and the custom floor. `DEFAULT_CALCULATION_SETTINGS` is a new member's. The web app's names for formulas, activity levels, goal modes and settings now come from here, and its goal rules (`ageOn()`, the under-18 offers, the weekly change, macros from percentages) are the shared ones, so the screens and the server cannot drift.

Adaptive TDEE in particular is to be designed in the Phase 2 plan as this project's own estimator, from the general idea of comparing intake with weight change and tested against the household's own imported history. The reference product's documented thresholds and windows are its design and are not to be reproduced.

## 8. Food providers

Phase 1 has two: Open Food Facts (search and barcode, no key needed) and USDA FoodData Central (search, needs a free key). The rest come in Phase 4.

- A provider is one file in `apps/worker/src/providers/` that exports `search(query)` and `byBarcode(code)`, takes `fetch` as a parameter, and returns foods in this app's shape: a basis, the nutrients it could map to our keys, and portions. What it could not map is left out, not guessed.
- **Looking saves nothing.** Results are shown from the provider's answer. A food is created only when the member logs or saves one, and like any new food it is then visible to the household.
- **Barcode order**: the profile's own foods with that barcode (custom first, then the most recently changed), then Open Food Facts. The screen can then show other providers' matches side by side, per 100 g or 100 ml where the serving is a known mass or volume.
- **Each provider fails alone.** A provider that is down or has no match says so beside the others' results.
- **Manners.** Requests carry an honest user agent naming the app, answers are cached in the Workers cache for a day by query, and T1.9 begins by reading each provider's current terms and rate limits and writing them into this section.
- **Keys** are Worker secrets, per install, never per member in Phase 1.
- Worker tests have no network: the test config answers every outbound request with a 503, and provider tests pass their own `fetch` with synthetic answers. No real provider response is committed.

**As built (T1.9, 2 Dec 2026).** `apps/worker/src/providers/`: `openFoodFacts.ts`, `usda.ts` and `shared.ts`. Each maps a provider's answer to `ProviderFood` and leaves out what it cannot map; an amount in units other than expected (USDA's calcium in grams, say) is left out, not converted on a guess. The routes are `GET /api/v1/providers/foods/search` and `/barcode/:code` ([§6.5](#65-the-api-as-planned)), for any member, reading no profile. Each provider is asked on its own, with an 8-second timeout; a failure, a 5xx, or an answer that is not a list of foods is `status: "unavailable"` and not cached. Answers are kept a day in the Workers cache (`caches.open("providers")`), keyed by provider and lower-cased query. The User-Agent is `FitnessFlare/1.0 (<contact>)`, or the name alone without a contact; without a USDA key, USDA answers unavailable. Both are set in the app (see the next note), not by the deploy. The tests answer with synthetic JSON written for them.

**As built (provider settings, after T1.9, at the owner's request of 2 Dec 2026).** The USDA key and the contact are saved in the app by the owner or an admin, and are not deploy settings (the owner asked that every setting that can live in the app does; `docs/operations.md` says why the rest cannot). Migration `20261202174440_install_settings` adds `install_settings` (`key`, `value`, `updated_by_member_id`, `updated_at`), a system table: written through an admin scope by `PUT /api/v1/admin/providers`, read through an admin scope by `GET /api/v1/admin/providers`, and through a system scope by the provider routes, so `routes/providers.ts` joins `pnpm check:data`'s list for `systemScope(`. The key is sealed with AES-GCM under a key derived from `AUTH_SECRET` by HKDF-SHA-256 (`data/core/install-settings.ts`), and no answer carries it: `GET` gives whether a key is saved (`none`, `app`, or `unreadable` when it was sealed under another `AUTH_SECRET`) and its last four characters. The screen, **More** > **Food providers**, is drawn at `/mock/providers`; the owner approved it at the design gate, and it is connected at `/more/providers` (`ProviderSettingsPage`, through `useProviderSettings()` and `saveProviderSettings()` in `api/admin.ts`), for the owner and admins only, as the household pages are.

What each provider's documentation said, read on 2 Dec 2026 (the openfoodfacts.org sites did not answer from where T1.9 was built, so Open Food Facts' were read from the same pages' source, the `docs/api` folder of github.com/openfoodfacts/openfoodfacts-server, main branch):

- **Open Food Facts.** API v3 is recommended and v2 deprecated but supported; v3.5 changed the nutrition structure and marks it as under development, so the barcode lookup uses v2's `/api/v2/product/{code}`, whose `nutriments` have flat `<nutrient>_100g` fields (grams for anything weighed, sodium included; `energy-kcal` in kcal; alcohol in % vol, so not mapped). Full-text search exists only as the legacy `/cgi/search.pl`; Search-a-licious is still being built, and `/api/v2/search` filters only. **Limits**: 15 product reads and 10 searches a minute per IP address, with global limits answering 503 and a ban for abuse; they ask not to search as someone types, which the screens do not. A search-engine copy of their page gave 100 reads a minute; the source says 15, which is what is written here. They ask for a custom User-Agent, `AppName/Version (ContactEmail)`, and that apps fill in their API usage form. **Terms**: the database is ODbL 1.0, its contents DbCL 1.0, images CC BY-SA 3.0 (none are used), with no warranty of accuracy; attribution follows their terms of use, which could not be read and are for the screens (T1.16) to credit. Caching is not addressed; they recommend a local copy from their exports for heavy use. Workers share egress addresses, so the per-IP limits may be met sooner than one install's traffic would suggest; the day's cache is the guard.
- **USDA FoodData Central.** `GET https://api.nal.usda.gov/fdc/v1/foods/search` with `query`, `pageSize` (at most 200), `dataType`, and the key in `X-Api-Key`. Nutrients are matched by `nutrientId`: energy 1008 (kcal) then 2047 and 2048 (Atwater), protein 1003, fat 1004, carbohydrate 1005 then 1050, fibre 1079, sugars 2000 then 1063, sodium 1093 (mg), saturated fat 1258, cholesterol 1253, potassium 1092, calcium 1087, iron 1089, vitamin C 1162, caffeine 1057, alcohol 1018. Values were per 100 g in the Branded answer read and are stated so for Foundation foods; nothing was found saying so for SR Legacy. There is no barcode parameter: a GTIN is searched as text, and `byBarcode()` keeps only foods whose `gtinUpc` is the barcode, leading zeros aside. **Limits**: 1,000 requests an hour per key (the FDC guide says per IP address, api.data.gov per key); 429 when over. **Terms**: public domain under CC0 1.0; they ask to be cited as "U.S. Department of Agriculture, Agricultural Research Service. FoodData Central, 2019. fdc.nal.usda.gov." **The key needs the owner**: see `docs/operations.md`, Food providers.

## 9. Large records in R2

D1 rows stop at 2 MB, so GPS tracks, intraday heart-rate samples, photos, lab PDFs and exports live in R2 with a row in `assets` saying whose they are. Phase 0 proves the pattern; later phases use it.

- **Private bucket, no public address.** Every byte is served by the Worker, through the authorization layer, to someone holding a scope that may read the asset's row.
- **Keys are derived, never stored**: `assets/<member id>/<asset id>`. A stored object never changes, so it is served as immutable to its owner (since T0.13, asked about again before each use: see below).
- **Upload in two steps.** `POST /assets` makes a `pending` row; `PUT /assets/:id/content` streams the body to R2 without buffering it (a Worker has 128 MB), checks the size and the SHA-256 against what was declared, and marks the row `stored`. A repeat of either step is harmless.
- **What a file is** comes from sniffing its first bytes, never from the request's content type. Only known image types are served inline; nothing from R2 is ever served as HTML or SVG from the app's origin.
- **Delete** removes the row first and the object after answering, with `waitUntil`. A sweep (from Phase 2, when cron exists) removes `pending` rows older than a day and objects with no row.
- **Series** (a GPS track, a day's heart rate) are stored as one compressed object each, in a format the Phase 3 plan chooses; D1 keeps only the summary a list needs.

T0.9's test stores a 5 MB synthetic track, reads it back byte for byte, and runs the asset through the permission matrix as a private table.

**As built (T0.9, 30 Nov 2026).** The design above, built. Where the build adds to it or reads it a particular way:

- **The bucket is behind the data layer, like the database.** The plan put R2 in `src/blobs.ts`; a route holding `BLOBS` could read any member's object by key and skip the authorization layer, so the build holds the bucket to the same four guards as `DB` ([§4.6](#46-how-the-rule-is-enforced)). The `Database` token carries the bucket beside D1, and a scope reaches objects through three helpers in `data/core/scope.ts`: `putObject`, `getObject` and `removeObject`. Each checks the scope's right on the table, as the row helpers do, before touching R2. The key is `<table>/<profile ID>/<row ID>` (so `assets/<member id>/<asset id>`), made by the scope from its own profile, and a row ID that is not an ID is refused. A scope therefore cannot name another profile's object. `src/blobs.ts` keeps what needs no bucket: identifying a file and the headers it is served with.
- **Uploading.** `PUT …/content` streams the request body through a `FixedLengthStream` of the declared size to `R2Bucket.put()`, which needs a stream of known length (R2 Workers API, checked 30 Nov 2026), and passes the declared SHA-256 for R2 to check. The documentation does not say what R2 does with a wrong digest, so the Worker also counts and hashes the bytes as they pass (`crypto.DigestStream`) and deletes an object that turns out wrong. The local simulator refuses a wrong digest itself and stores nothing; a test hands the scope a bucket that ignores the digest, to show the Worker's own check suffices. A `Content-Length` that differs from the declared size is refused before a byte is read. A refused upload leaves the row pending for another try. Nothing is held whole: the 5 MB test sends a stream made a chunk at a time, with no length. An upload is at most 100 MB, the request body limit on the Free and Pro plans.
- **What a file is** is read from its first 16 bytes as they stream past: PNG, JPEG, GIF, WebP, AVIF, HEIC (iPhone photos), PDF, gzip, zip and FIT. Anything else is `application/octet-stream`. HTML and SVG are never recognised, so they are never served as themselves. Only the six image types are `inline`; everything else is an `attachment`. Every answer carries `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `Cache-Control: private, max-age=31536000, immutable` and the digest as its `ETag`.
- **A pending asset's content** answers 409 `not_stored`, not 404: the caller can see the asset, and 404 stays the answer for what they may not.
- **The permission matrix** has a case for `assets`, a private table, so `writer`, `reader` and `otherArea` get 403 and nobody but the owner opens anything. Its update is storing the content, the one change the row takes. The route matrix now fills `:id` with a row seeded in the owner's profile, so a caller who is let in always reaches a real row, and a 404 can only be a refusal. Routes that finish work after answering use `waitUntil`, so the matrix's requests carry an execution context.
- **Not built:** the sweep of pending rows and unowned objects (Phase 2, with cron), a list route (nothing needs one yet; the repository has `listAssets` for the matrix), and range requests.

**As built (T0.13, 1 Dec 2026).** Content is no longer cached as immutable (issue #24). The address is `/profiles/me/assets/<id>/content`, the same for every member, so on a shared phone a copy used without asking could be shown to the next member, and a deleted file would stay readable. It is now served `Cache-Control: private, no-cache` with its ETag (the SHA-256): the phone may keep a copy but asks before each use, so the session and the profile are checked every time. A request whose `If-None-Match` names the content gets 304 with no body, and the object is not read from R2; another member, or a deleted asset, gets 404 as before.

## 10. Web app

- **One origin.** The Worker serves the built app as static assets and the API under `/api/v1`. In development Vite proxies `/api` to `wrangler dev`.
- **Screens and pages.** A screen in `src/pages/<area>/` is given its data as props and fetches nothing. A page is the container that calls the query hooks and hands the screen its data. This is what lets a mock screen be the real screen.
- **Mock screens.** `/mock` lists every screen fed from fixtures, in each of its states (loading, empty, full, error, offline). Nothing in the app links to it. A phase's mockups are reviewed there, on a phone, on staging.
- **Data.** Every request goes through `api()` in `src/api/client.ts` with a schema for the answer. Server state lives in TanStack Query. Query keys begin with the profile ID, so switching profile never shows one person's cached data as another's, and signing out clears the cache.
- **No profile switcher.** Each member sees only their own data (the owner's decision of 1 Dec 2026), so the app always works on the signed-in member's own profile. Query keys still begin with the profile ID, and signing out still clears the cache, so a phone handed to someone else never shows the last person's data.
- **iPhone first.** The household uses iPhones only. Screens are checked in iOS Safari and as an installed app, at 390 px, with the safe areas and the on-screen keyboard in mind.
- **Design.** T0.10 writes `PRODUCT.md` (who it is for, what it must not become) and offers three sketched visual directions; the owner picks one, and it is recorded in `apps/web/DESIGN.md` with tokens in `src/styles/tokens.css`. Components use tokens through Tailwind classes; no hex colour and no `dark:` variant appears in a component. Phone first at 390 px; every link and button at least 44 by 44 CSS pixels; WCAG AA contrast in light and dark, held by a token test.
- **Installable, and readable offline.** A hand-written service worker keeps the app's own files; the query cache is persisted so that today and recent days open without a connection. Phase 1 does not write offline: logging with no connection says so and keeps what was typed. Writing offline arrives with workouts in Phase 3, on the idempotent writes of [§3.1](#31-writes-that-are-safe-to-repeat).
- **Barcode scanning.** The household's phones are iPhones, so it has to work in iOS Safari, which most likely means a WebAssembly reader; T1.17 checks what Safari offers first. Typing the number is the way that always works. The camera is asked for only when the member presses Scan.

**As built (T0.10, 30 Nov 2026).** `PRODUCT.md` is at the repository root, as in Recipeflare, written with the owner: adults and teenagers on iPhones, coach-like and direct about numbers, never a gym-bro app or a dense dashboard. Three directions were sketched as HTML at 390 px in light and dark (`docs/design/t0.10-directions/`), and the owner chose the category standard ([Decisions](#decisions)). Tailwind 4.3.5 (`tailwindcss` and `@tailwindcss/vite`) is installed in `apps/web`. `src/styles/tokens.css` holds the tokens as hex, light in `:root` and dark in `:root[data-theme="dark"]`; T0.11's shell sets `data-theme` from the phone's setting. `src/styles/app.css` clears Tailwind's palette and generates its classes from the tokens. Type is the system face, and on iOS the root size is the text-size setting (`font: -apple-system-body`), so the scale in `rem` follows Dynamic Type; elsewhere the root is 17 px. Space, radius and the 44 px touch size are in pixels, so a small text setting never shrinks a button. `tokens.test.ts` checks the contrast of every text pairing (4.5 to 1) and every meaningful line, bar and ring (3 to 1) in both themes; `theme-classes.test.ts` refuses a colour class the theme lacks, a hex colour or a `dark:` variant in a component. `apps/web/DESIGN.md` records the system.

**As built (T0.11, 1 Dec 2026).** TanStack Router 1.170.46 and `lucide-react` 1.84.0 (ISC) are installed in `apps/web`. TanStack Query is not: no screen fetches anything yet, so it arrives with the first request, in T0.12, as each library arrives with the task that first uses it.

- **Nothing is connected.** The app's address shows a holding page with its name. The shell and the four sign-in screens exist only at `/mock`, drawn from fixtures, until the owner approves them on staging; T0.12 connects them.
- **Layout.** `src/router.tsx` holds the route table; `src/theme/theme.ts` sets `data-theme` from the phone's setting before the first render, and lets the mock harness force either theme (kept on the device under `fitnessflare:theme`). `src/shell/` is the frame: `AppShell` (the bands, the large title with the profile initial, the page, the tab bar), `TabBar`, `ProfileSwitcher`, `PlainFrame` for the screens with no navigation, `nav.ts` and `profileAccess.ts`. `src/ui/` holds the shared components. Screens are in `src/pages/sign-in/` (`SignInScreen`, `AcceptInvitationScreen`) and `src/pages/account/` (`PasskeysScreen`, `TotpSetupScreen`, `MoreScreen`). The words are in `src/strings/` (`shell.ts`, `signIn.ts`, `dates.ts`, and `mock.ts` for the harness alone).
- **Screens take everything as props**, their state included (the step, what is busy, the problem), and keep only what is typed. A link on a screen is a `Target` (`{ to, search }`) handed in by its page or by the harness, drawn with `AppLink`, so the same screen serves both. The router marks the link to the exact address on screen with `aria-current="page"`.
- **Whose profile is open.** As first built, `profileAccess()` and a profile switcher let the shell show someone else's profile, with a band under the header and Log unavailable when read only. On reviewing the mocks the owner dropped family sharing (1 Dec 2026), and they were removed: the shell shows only the signed-in member, whose initial in the header leads to More. The owner's only change on review was this one.
- **The harness.** `/mock` lists the screens; each is at its own address (`/mock/shell/<place>`, `/mock/sign-in`, `/mock/invitation`, `/mock/passkey-prompt`, `/mock/passkeys`, `/mock/authenticator`) with its states under `?scene=`, chosen from the Mock controls at its foot: 49 states in all. Pressing a screen's buttons moves to the state that would follow. The mock files load on demand, so fixtures stay out of the main bundle. `jordanInvitation` joins the shared fixtures.
- **The authenticator app** is usually set up on the same iPhone, so the screen leads with the `otpauth://` link (which opens Passwords or another authenticator app). Below it, at the owner's request, a QR code of the same address for an app on another device, then the setup key to type. The code is drawn by `src/ui/QrCode.tsx` with `uqr` 0.1.3 (MIT), black on white in both themes (the `qr-ink` and `qr-ground` tokens); its test paints the drawn path into pixels and reads it back with `jsqr` (Apache-2.0, a root dev dependency).
- **Tests.** `mock.test.tsx` opens every state of every mock screen and checks it has one large title, its controls, and a 44 px class on every link, button and field; the screens' and the shell's own behaviour have tests beside them. A Playwright pass over every state at 390 px and 820 px, in both themes, found no target under 44 px, no sideways scrolling and no console error; it is not in CI (the end-to-end run arrives with T0.12).
- **Left for T0.12.** The app has no way yet to know that the install is empty, which the owner's own sign-up screen (the "Empty install" state) needs: a small route that says so, with no sign-in, is the likely answer. The reset-password page that reset links open (`/reset-password#<token>`) was not in this task's list and is not drawn. Removing or renaming a passkey, and the password check before turning the authenticator app off, are not drawn either.

**As built (T0.12, 1 Dec 2026).** The owner approved T0.11's screens on staging on 1 Dec 2026, with one change (no family sharing, made in T0.11). TanStack Query 5.108.4 (MIT) and Zod (already the shared package's) are installed in `apps/web`; `@playwright/test` 1.63.0 (Apache-2.0, replacing the bare `playwright` package the spike used) and `@axe-core/playwright` 4.14.1 (MPL-2.0, a development tool only) at the root.

- **Connected.** The app's address leads to `/today`. A signed-in page is drawn inside `SignedInFrame`, which asks `/me` and hands the page its answer; until then the shell shows its loading state, on failure a problem with "Try again", and someone not signed in is sent to `/sign-in`. A sign-in with no member behind it (403 from `/me`) is signed out again and the sign-in screen says why. `/sign-in`, `/invitation#<token>`, `/welcome/passkey` (the prompt after signing up), `/more`, `/more/passkeys` and `/more/authenticator` are the approved screens, each fed by a page (`*Page.tsx`) that talks to the API or the sign-in library. Today, Foods, Log and Goals are the shell with one line saying what arrives in Phase 1; nothing on them reads health data.
- **Requests.** `api()` is Recipeflare's, without its Access redirect. The sign-in library's own routes are reached only through its client (`better-auth/client` with the passkey and two-factor plugins) in `src/api/auth.ts`, whose functions answer a `failure` the screens understand (`cancelled`, `wrong`, `rateLimited`, `forbidden`, `signedOut`, `unavailable`, `unreachable`); no screen reads the library's codes. Signing in, signing up and signing out clear the query cache. The first request after signing up is `/me`, which makes the member.
- **A new passkey** is named for the device it was made on (iPhone, iPad, Mac), so a member with several can tell them apart.
- **Turning the authenticator app off** needs the password, which the approved screen had no place for. The password step takes `purpose: "turn-off"`, with its own line, a red "Turn off" button and "Keep it on"; the mock has it as the "Turning off" state of the authenticator screen, for the owner's review.
- **The reset-password screen** (`ResetPasswordScreen`) is drawn at `/mock/reset-password`, in seven states, and is not connected: no screen is connected before the owner approves its mock. Until it is, a reset link's address shows "There is no page here", and [operations](operations.md) says how to use the link meanwhile. Renaming and removing a passkey are still not drawn.
- **Installing.** `public/manifest.webmanifest` (standalone, opening on `/today`), `icon.svg` and four PNGs drawn from it by `scripts/make-icons.mjs` (192 and 512 px, a maskable 512 px, and the 180 px home screen icon for iOS, square to the edges). The icon is the energy ring, three quarters full, white on the accent teal: new, for the owner's review. `index.html` names the manifest and the icon and colours the bars with each theme's ground. `src/install.test.ts` holds the manifest, the icons and the head to the strings and the tokens.
- **Size.** The first download is 145 kB compressed (it was 103 kB): Zod, which now checks `/me` on the first screen, and TanStack Query. The sign-in library's client (17 kB) loads only with the pages that use it. T1.22 adds the load-time guard.
- **The spike's test page** (`/spike/sign-in`) and `pnpm spike:sign-in` are removed, as planned.

**As built (T0.16, 1 Dec 2026).** The household screens, drawn for the owner's review and connected to nothing (T0.17 connects them):

- **Where.** More gains a "Household" section with one row, "Members and invitations", for the owner and admins only (`MoreScreen` takes an optional `links.household`; the connected More page does not pass it yet). It leads to `HouseholdScreen` (`/mock/household`), which leads to `InviteScreen` (`/mock/invite`) and `MemberScreen` (`/mock/member`). The screens are in `src/pages/household/`, 32 states in all.
- **What each offers follows the admin routes** (§5.4): the owner manages admins and members, an admin members only, nobody themself, and nobody the owner. `roles.ts` says so for the screens (`mayManage()`, `grantableRoles()`, `whyNot()`); a screen offers nothing the server would refuse and says why when it offers nothing. The server still decides.
- **The household** lists every member with their role, "You", and "Sign-in turned off", then the invitations waiting, each with its last day or "Expired", and "Withdraw". Its first line says running the household shows nobody's data.
- **Inviting** takes an address and, for the owner only, member or admin, each with a line saying what it allows. The link then shows with "Share link" (the iPhone's share sheet, where the browser has one) and "Copy link" (`src/ui/ShareLink.tsx`), and the warning that anyone with the link can use it.
- **A member's sign-in**: a reset link, shown the same way; "Make an admin" or "Make a member", for the owner; "Turn off sign-in", which asks first and says their data stays; and "Turn sign-in back on". A member whose sign-in is off gets no reset link until it is back on.
- **The copy button** of the authenticator screen moved to `src/ui/CopyButton.tsx`, unchanged, so both use one.

**As built (T0.17, 1 Dec 2026).** The owner approved T0.16's household screens, the red "Turn off sign-in" included, and T0.12's reset-password screen on 1 Dec 2026. Both are connected:

- **Pages.** `/more/household`, `/more/household/invite` and `/more/household/<member ID>` (`src/pages/household/*Page.tsx`), and `/reset-password#<token>` (`ResetPasswordPage`). More shows the way in to the owner and admins; a member who opens a household address is taken to More (`AdminOnly`), and the admin routes refuse them anyway. The member page finds the member in the household list, since the API has no route for one member.
- **Requests** (`src/api/admin.ts`): the members and the invitations, keyed by the viewer's own ID and asked again each time a page opens, because who has joined changes while the owner waits. An invitation's ID is made once per press, so a request sent twice makes one invitation. A change of role or sign-in names the version the screen showed; on a stale one the screen shows the member as they now stand and says someone changed them first. The reset link sets the password through the sign-in library's client (`resetPassword()` in `src/api/auth.ts`); the library has no way to check a token without spending it, so a link that no longer works is found when saving.
- **Accessibility.** axe found that a member's row had a spoken name ("Alex, Owner") that did not contain what it shows, which confuses voice control; the row is now named by its own text.
- **The end-to-end run** gains `household.spec.ts`, in Chromium and WebKit: the owner signs in, invites a new address from More, the invitee joins on their own connection, the owner makes them a reset link, the link sets a new password that then signs in, and turning their sign-in off keeps them out until it is turned back on; axe checks the household, invite, member and reset screens in both themes on the way. A member is not offered the household. Each test's client address is now picked at random from 198.18.0.0/15: a counter started again when Playwright replaced a worker after a failure, and handed a later test an address the limits had just counted.
- `docs/operations.md` no longer needs its console snippet.

**As built (T0.19, 1 Dec 2026).** The reset notice, drawn for the owner's review and connected to nothing (T0.20 connects it). The T0.13 review found that whoever makes a reset link can sign in as the member, and the owner chose to keep links and make them impossible to hide ([§5.4](#54-keeping-strangers-out)); this is what the member sees:

- **The band.** `AppShell` takes an optional `resetNotice` (who made the newest link, when, the member's time zone, and where "Review" leads) and draws it in the notice colours under the offline band, on every signed-in screen: "Robin made a link to reset your password on 2 Nov 2026.", or "Someone no longer in the household…" when the maker has gone. The day is the member's own (`formatDayIn()`).
- **Password resets** (`PasswordResetsScreen`, `/mock/password-resets`), under More: why a link matters, every link from the last 30 days with who made it and the day and time where the member is (`formatDayTime()`), what to do if they did not ask for one, and "Got it". "Got it" hides the band on that phone only, and the list stays: someone who used a link to sign in as the member could press it too, so it must not hide anything from the member's own phone. The list comes with `/me`, so loading and a failed load are the frame's; "Got it" needs no connection.
- **More** gains a row, "Password resets", with the count from the last 30 days, under Sign-in and security, when `links.passwordResets` names the way there; the connected More page does not pass it yet.
- **Copy that changed on connected screens.** The reset-password screen's "Your passkeys still work" was no longer true after T0.13, which removes them: it now says they were removed and to add a new one. A member's reset link, for the owner and admins, now says it removes the member's passkeys and that the member is shown who made it.

**As built (T0.20, 1 Dec 2026).** The owner approved T0.19's screens on 1 Dec 2026, unchanged, with the band staying until "Got it" is pressed. They are connected:

- **The band.** `SignedInFrame` hands the shell the newest of `/me`'s `passwordResets` unless the member has said "Got it" to it on this phone, so every signed-in screen carries it. "Review" leads to `/more/password-resets`.
- **"Got it"** (`src/shell/resetSeen.ts`) keeps the ID of the newest link in `localStorage`, under a key per member (`fitnessflare:reset-seen:<member ID>`), so one member's "Got it" never hides another's band on a shared phone. A newer link has another ID and brings the band back. Signing out does not clear it. Where storage is unavailable, as in a private window, nothing is kept and the band comes back on the next visit. Nothing is sent to the server: the record is never dismissed.
- **Pages.** `/more/password-resets` (`PasswordResetsPage`), and More's row with the count from `/me`, for every member.
- **The end-to-end run.** `household.spec.ts` now follows the reset link on: the member signs in with the new password, sees the band naming the owner, opens the list (axe in both themes), presses "Got it", and the band stays gone after a reload.

Phase 1's screens, each mocked before it is built: Today (the diary, the calorie card, water); Add food (search, recent, favourites, providers, scan) with the sheet that sets amount and meal; Food editor with portions; Meals; Goals with presets and the weekly plan; Calculation settings with the live breakdown; Settings (units, meal types, nutrients). Phase 0's: sign in, accept an invitation, add a passkey, set up TOTP, and the shell.

## 11. Testing, CI, migrations and deploys

### 11.1 Tests

Three Vitest projects run together from the root, as in Recipeflare:

| Project | Runs in | Covers |
| --- | --- | --- |
| `schema` | Node | Units, nutrients, the energy target against hand-worked cases, every schema against the fixtures |
| `worker` | workerd, through `@cloudflare/vitest-plugin`, reading the root Wrangler file | Repositories on local D1, routes, sign-in, providers with a handed-in `fetch`, the permission matrix |
| `web` | happy-dom with Testing Library | Screens' logic, the API client, the service worker's rules |

- Worker tests apply the real migration files before each test file, so a schema change needs its migration before its tests can pass. Storage is isolated per test file, not per test.
- Test tooling is installed at the workspace root only.
- New behaviour comes with a test. A bug fix comes with a test that fails without it.
- The end-to-end run is Playwright against the built app served by a local Worker with its own empty database: from T0.12 the sign-in story with a virtual authenticator; from T1.22 a full day logged at a phone's size, an axe check of every screen in both themes, and a load-time guard. Because the household is on iPhones, the run uses WebKit as well as Chromium for everything but the passkey story, whose virtual authenticator exists only in Chromium. WebKit on a CI machine is not Safari on a phone; the phone checks in the tasks stay.

### 11.2 CI

GitHub Actions on every pull request and on pushes to `main`: install with a frozen lockfile; lint; typecheck; `pnpm db:check` (the schema and the migrations agree); `pnpm check:data` ([§4.6](#46-how-the-rule-is-enforced)); test; build; a deploy dry run for both configurations; the end-to-end run. A red check blocks merge. A push to `main` then deploys staging.

**As built (T0.2, 30 Nov 2026).** Installed at the root: Vitest 5.1.2, `@cloudflare/vitest-plugin` 1.10.1, happy-dom 21.0.4, `@testing-library/react` 16.3.3 and `@testing-library/dom` 10.4.2. The root `vitest.config.ts` names the three projects, and each has its own config beside its `package.json`, as in Recipeflare. The `worker` project reads the root Wrangler file through `cloudflareTest()`, with remote bindings off and every outbound request answered 503, so tests need no account and no network. Its tests live in `apps/worker/test/` with their own `tsconfig.json` (types from `@cloudflare/vitest-plugin/types`), and `pnpm typecheck` checks them. The first tests: the error body in `schema`, the health route and the 404 for an unknown `/api` path in `worker`, the app's heading from the strings module in `web`. The migrations binding and its setup file arrive with T0.5. T0.5 also adds a fourth project, `scripts`, in Node, for the tests of the repository's own scripts and guards; `pnpm typecheck` checks it too.

The workflow is `.github/workflows/ci.yml`, ported from Recipeflare's, with one job named "Lint, typecheck, test, build". What it runs now: install with a frozen lockfile, lint, typecheck, test, build, and `wrangler deploy --dry-run` for production (`--env=""`) and for staging. The steps the other tasks own are marked in the file where they go: `pnpm db:check` and `pnpm check:data` (T0.5, now added after typecheck, in CI and in the deploy-by-hand workflow), the dry runs through `scripts/deploy.mjs` and the staging deploy job (T0.3), the end-to-end run (T0.12). A red check blocks merge only once `main` requires that job: a ruleset on `main` that requires the status check "Lint, typecheck, test, build" and a pull request, set in the repository's settings.

**As built (T0.12, 1 Dec 2026).** The end-to-end run is `pnpm e2e`, Playwright as Recipeflare runs it: `scripts/e2e-server.mjs` builds the app, applies the migrations to an empty database in `.wrangler/e2e`, and starts `wrangler dev` on port 8799 with the app's own sign-in (an invented origin and secret, no dev provider). Three projects, at a phone's size: `setup`, in Chromium, where the owner makes their account on the empty install through the app; then `chromium` and `webkit` (Playwright's iPhone 15), which depend on it. `passkey.spec.ts` runs in Chromium only, with a virtual authenticator that verifies the person as Face ID does: a new member accepts an invitation, adds a passkey (its relying party is `localhost`), signs out and signs back in with it. `password.spec.ts` runs in both: a member with only a password is reminded, turns the authenticator app on, and signs in with a code and then with a backup code; a wrong password is refused. `accessibility.spec.ts` runs axe over the sign-in screens and the shell in both themes and fails on any serious or critical finding. The run has no retries, since a retry would not start from an empty install. CI installs Chromium and WebKit with their system packages and runs it after the dry runs, keeping `test-results/` when it fails; the job's limit went from 15 to 25 minutes. In this session the Chromium projects passed locally (6 tests, 22 s); WebKit was not installed here, and its first run is CI's.

### 11.3 Migrations

As Recipeflare: forward only; generated by `pnpm db:generate --name <what>` into one folder each; virtual tables, triggers and seed data hand-written with `--custom`; applied by Wrangler by binding name (`DB`, never renamed); never `drizzle-kit push`; a migration must work with the previously deployed code, so dropping or renaming a column takes two releases; generated files are never edited and Biome skips the folder.

**As built (T0.5, 30 Nov 2026).** `drizzle-orm` and `drizzle-kit` are pinned to exactly `1.0.0-rc.6`, still the newest release candidate on npm and the version Recipeflare pins. `apps/worker/drizzle.config.ts` points drizzle-kit at `src/data/core/schema.ts` and writes to `apps/worker/migrations/<timestamp>_<name>/`, a `migration.sql` and a `snapshot.json` per folder, which is the layout `wrangler.jsonc` and the test plugin read. drizzle-kit is used for `generate` and `check` only. Drizzle 1.0 no longer takes the schema when the database is opened, only relations, and none are declared yet.

- **The first migration** is `20261130163444_baseline`, hand-written with `--custom`, and creates no table. Every Phase 0 table belongs to a later task (`members` to T0.7, the rest to T0.8 and T0.9), so T0.5 does not add one early. The migration fixes the folder layout, starts each database's `d1_migrations` record, and gives drizzle-kit the empty snapshot that the first real tables are compared against. It holds `SELECT 1;` and a comment: Wrangler applied a comment-only file locally, but the remote API and the test plugin were not tried with one.
- **Locally**, `pnpm db:migrate:local` applies the migrations to the database `pnpm dev` uses.
- **In tests**, `apps/worker/vitest.config.ts` reads the folder with `readD1Migrations()` and hands it to the tests as the `TEST_MIGRATIONS` binding, and `test/apply-migrations.ts` applies it before each test file, as in Recipeflare. `test/database.test.ts` checks that every folder is applied, in order.
- **On staging**, `scripts/deploy.mjs` applies the migrations before uploading the code, now that the folder has one; the first staging deploy after T0.5 merges is the first to run that step.
- **`pnpm db:check`** is Recipeflare's `check-migrations.mjs`, with a `--config` option so that its test can hand it the real schema plus a table that has no migration.

### 11.4 Environments and deploys

| | Local | Staging | Production |
| --- | --- | --- | --- |
| Worker | `wrangler dev` plus Vite | `fitnessflare-staging` (`env.staging`) | `fitnessflare` (top-level config) |
| D1 and R2 | Simulated on disk | Its own database and bucket | Its own |
| Hostname | `localhost` | A staging hostname | The production hostname |
| Sign-in | Dev provider | The app's own, invitation only | The app's own, invitation only |
| Deployed by | — | GitHub Actions on every merge to `main`, after CI | GitHub Actions, started by hand from `main` |

Both deploys run `scripts/deploy.mjs`, ported from Recipeflare: build, apply migrations, set secrets from the environment, `wrangler deploy` with the hostname passed in.

**Nothing that identifies the household is committed**, because the repository is public: no domain or hostname, no account or resource ID, no email address, no team domain. `wrangler.jsonc` names resources and Wrangler finds them by name. Hostnames, the app's origin, the auth secret and provider keys are GitHub environment secrets, so they are masked in public CI logs. `docs/operations.md` names every setting and gives no values. This covers docs, tests, commit messages and pull requests too.

**As built (T0.3, 30 Nov 2026).** `scripts/deploy.mjs` is Recipeflare's, without its Access, AI and queue settings: it refuses a missing or malformed `APP_HOSTNAME` without printing it, builds, applies migrations when `apps/worker/migrations` has any, passes Worker secrets as a JSON file (the list is empty until T0.6), and deploys with the hostname as a custom domain. Unlike Recipeflare's, every Wrangler command it runs has its output redacted, not only the migrations: IDs, the hostname, and each domain above the hostname, since GitHub masks only a secret's whole value. Production is deployed with `--env ""`, so Wrangler never guesses the environment.

The task's row asks for the databases and buckets, so T0.3 adds both bindings to `wrangler.jsonc`, earlier than the T0.1 note above expected: D1 `DB` (`fitnessflare`, `fitnessflare-staging`) with `migrations_dir` and `migrations_pattern` ready for T0.5's Drizzle folders, and R2 `BLOBS` (`fitnessflare-blobs`, `fitnessflare-staging-blobs`) for T0.9. Neither is used by code yet. Wrangler creates each on the first deploy, as for Recipeflare. The live docs (checked 30 Nov 2026, "Automatic provisioning" in the Wrangler configuration page) say a binding without an ID is created on deploy; they do not say how it behaves under `--env` or for `d1 migrations apply`, which Recipeflare's deploys have shown work. The first staging deploy, on 30 Nov 2026, created `fitnessflare-staging` and `fitnessflare-staging-blobs` by name under `--env staging`, attached the hostname, and left `workers.dev` and previews off; its log showed no hostname, domain or Cloudflare ID.

CI's `deploy-staging` job runs after the checks on every push to `main`, in the `staging` GitHub environment. `.github/workflows/deploy.yml` deploys by hand: staging from any branch, production from `main` only, in the `production` environment, with no required reviewer: starting it is the approval (see [Decisions](#decisions)). `docs/operations.md` lists every setting by name, the token's permissions, the one-time setup, checking a deploy and rolling back.

## 12. Task list

Each task is one pull request, built by Opus unless the last column says otherwise. Size is relative: S is an hour or two of a session, M most of a session, L a full session that may need a second. "Needs owner" marks a dashboard step, a decision or an approval.

Tasks that add a migration merge one at a time. drizzle-kit keeps a snapshot of the whole schema with each migration, so a second branch rebases and generates its migration again before it merges.

### Phase 0 — gate: a passkey sign-in on a deployed address, and the matrix green on two tables

| ID | Task | Acceptance checks | Size | Who |
| --- | --- | --- | --- | --- |
| T0.1 | **Scaffold.** pnpm workspace, TypeScript and Biome config, root Wrangler file, a Worker with a health route, an empty React app, `pnpm dev`; layout as [§2](#2-stack-and-repository-layout), ported from Recipeflare | `pnpm dev` serves the app and `/api/v1/health` on one origin; lint, typecheck and build pass; `CLAUDE.md`'s command table matches reality; every package states `AGPL-3.0-only` | S | Opus |
| T0.2 | **CI.** The workflow in [§11.2](#112-ci), with a first test in each Vitest project | A pull request shows every check; a deliberately failing test blocks merge | S | Opus |
| T0.3 | **Deploy pipeline and environments.** `scripts/deploy.mjs`, the deploy workflow, staging and production Workers with their databases and buckets, `docs/operations.md` | A merge to `main` deploys staging; production deploys by hand with approval; `workers_dev` and preview addresses are off; nothing that identifies the household is in the repository or the logs; the operations note lists each manual step and setting by name | M | Opus; needs owner (API token, GitHub environments and secrets, hostnames) |
| T0.4 | **Shared package foundations.** `primitives`, `id`, `dates`, `units`, `nutrients`, `permissions`, the error body, first fixtures | Unit conversions round-trip within stated tolerance; a local date never shifts across time zones in tests; the nutrient list is exported with units and default directions; fixtures validate | M | Opus |
| T0.5 | **Database foundations and the guard.** Drizzle setup, the migration layout, the test setup that applies migrations, `db:generate` and `db:check`, the `data/core` skeleton holding the only database handle, and the lint rule, types and CI script of [§4.6](#46-how-the-rule-is-enforced) | A first migration applies locally, in tests and on staging; a route file that imports the database handle fails lint, fails typecheck and fails `pnpm check:data`; `db:check` fails on a schema change with no migration | M | Opus |
| T0.6 | **Sign-in spike.** better-auth through the Drizzle adapter in this repository: email and password, passkey, TOTP; API key in a test only. Written up as `docs/spikes/sign-in.md` | The probe's checks ([§5.1](#51-what-the-probe-showed)) pass as Worker tests and as an end-to-end run with a virtual authenticator; the same works on staging, and the owner signs in with an iPhone's passkey in Safari; a password sign-in's CPU time is read from staging's logs; the report names every setting and anything that needed a workaround, and ends with go or no-go. Two sessions at most | M | Opus; needs owner (phone check, the go) |
| T0.7 | **Sign-in and members.** The middleware and its providers ([§5.2](#52-one-middleware-several-ways-in)), `members`, first-member-is-owner, invitations, reset links, the second-factor prompt, rate limits, the same-origin check, `GET /me`, the admin routes | An uninvited address cannot sign up; the first sign-up is the owner and a second at the same moment is not; `/me` says whether a member has a second factor, so the app can ask for one; the dev provider is refused off localhost; a bad session is 401 and never falls through; writes from another origin are refused; sign-in attempts are rate limited | L | Opus |
| T0.8 | **The authorization layer.** [§4](#4-the-authorization-layer) whole: policy table, actor, `openProfile`, scope helpers, route guard, `family_grants`, `audit_events`, `idempotency_keys`, `water_entries` with its repository and routes, and the matrix harness with its three kinds of test | Every row of the cast table in [§4.7](#47-the-permission-matrix) behaves as the policy says for `water_entries`, by repository and by route; a table added to the schema without a policy entry fails a test, as does a route added without a guard; the policy snapshot exists; a family write leaves an audit row in the same batch; a create sent twice makes one row; a stale version answers 409 | L | Opus |
| T0.9 | **Large records in R2.** `assets`, `blobs.ts`, the routes of [§9](#9-large-records-in-r2) | A 5 MB synthetic track uploads and reads back byte for byte without being buffered whole; a wrong size or hash is refused; `assets` passes the matrix as a private table (the `writer` and `reader` get nothing); HTML and SVG are never served inline | M | Opus |
| T0.10 | **Product brief and visual direction.** `PRODUCT.md`; three sketched directions for the shell and one diary screen | The owner picks a direction; it is recorded in `apps/web/DESIGN.md` with tokens; contrast pairings pass the token test in both themes | M | Opus; needs owner |
| T0.11 | **Shell and Phase 0 mock screens.** Navigation, page frame, profile switcher, the `/mock` harness, strings in one place; sign in, accept invitation, add passkey and TOTP setup as mock screens | The shell and each screen render at 390 px and tablet width, in both themes, in every state; the owner approves them on staging | M | Opus; needs owner |
| T0.12 | **Sign-in screens on the real thing.** The approved screens connected; manifest and icons; the end-to-end sign-in story | A new member accepts an invitation, adds a passkey, signs out and back in, on staging from an iPhone; the end-to-end run does the same with a virtual authenticator; axe finds nothing serious on these screens | M | Opus |
| T0.13 | **Authorization review.** A fresh reading of everything under `data/` and `auth/`, the policy and the route list, trying to reach one member's rows as another | Findings are filed as issues, each with a failing test where one can be written; none of severity "data crosses members" is open at the gate | M | Fable |
| T0.14 | **Gate.** The owner signs in with a passkey on the deployed address; CI is green; open decisions 1, 2, 3 and 6 are answered and recorded in [Decisions](#decisions) | Recorded in the pull request that closes the phase | S | Needs owner |
| T0.16 | **Mock: Household** (added 1 Dec 2026, at the owner's request after T0.12). For the owner and admins, under More: the members, the invitations waiting, inviting someone with the link to send, and one member's sign-in (a reset link, their role, turning sign-in off). Mock screens only; the admin routes exist since T0.7 | Every state is at `/mock` on staging; the screens offer only what the admin routes allow each role; the owner approves them on a phone | S | Opus; needs owner |
| T0.17 | **Household and reset-password screens on the real thing.** T0.16's screens and T0.12's reset-password screen connected, once approved | An owner invites a new member and makes a reset link from an iPhone; the link sets a new password; the end-to-end run does both | M | Opus |
| T0.15 | **Remove family sharing from the server** (the owner's decision of 1 Dec 2026; built, [as built](#as-built-t015-1-dec-2026)). `openProfile()` opens only the actor's own profile; `/me` lists only it; grants, their permissions and the family audit rows go, and `family_grants` is dropped by a forward migration in a later release than the code that stops reading it. The matrix keeps every other member, admin included, as an actor who must get nothing. Rewrites §4 and the Phase 1 checks that name grants (T1.8, T1.10). Runs before T0.13, so the review reads the layer as it will stay | Every other member, admins included, gets 404 on every profile route and nothing from every repository, for every table; no route makes a grant; the policy snapshot shows the change and the owner approves it in the pull request | M | Opus; needs owner (the snapshot) |

| T0.18 | **Drop `family_grants` and `audit_events`** (added 1 Dec 2026 by T0.15). A forward migration dropping both tables, generated by removing them from `schema.ts`; with them go their policy entries, their matrix cases, the matrix's `grantHolder` and the `family_grants or audit_events` rule in `pnpm check:data` | T0.15 is on production before this merges, so the code deployed when the migration runs never reads either table; `pnpm db:check` passes; the migration applies on staging and production; the policy snapshot's diff is the two lines going | S | Opus; needs owner (says T0.15 is on production) |
| T0.19 | **Mock: Reset notice** (added 1 Dec 2026, after the T0.13 review). What tells a member that the owner or an admin made a reset link for them: a band across the top of every signed-in screen naming who made the newest link and when, until the member presses "Got it" on that phone; "Password resets" under More, listing every link from the last 30 days, with nothing that removes one. Also corrects the reset-password screen, which said passkeys survive a reset, and tells whoever makes a link that the member is shown it. Mock screens only; `/me` has listed the links since T0.13 | Every state is at `/mock` on staging; the owner approves them | S | Opus; needs owner (approval) |
| T0.20 | **Reset notice on the real thing.** T0.19's band and screen connected, once approved: `/me`'s `passwordResets`, and "Got it" remembered on the phone by the newest link's ID | A member for whom an admin made a link sees the band on every screen until "Got it", sees the list under More, and sees the band again on a phone where they have not pressed it; the end-to-end run does it | S | Opus |
T0.3, T0.4, T0.5 and T0.10 can run side by side once T0.2 is merged. T0.6 needs T0.3 and T0.5. T0.7, T0.8 and T0.9 follow in that order. T0.11 needs T0.10; T0.12 needs T0.7 and T0.11. T0.15 can run beside T0.12, and T0.13 follows T0.15. T0.18 follows T0.15's production deploy, and can run beside T0.13. T0.16 needs T0.12; T0.17 needs the owner's approval of T0.16's screens and of the reset-password screen. T0.20 needs the owner's approval of T0.19's screens.

**As built (T0.14, 2 Dec 2026): the Phase 0 gate is passed.**

- **A passkey sign-in on a deployed address.** The owner signed in with a passkey on an iPhone at the production address on 2 Dec 2026, and it worked as expected. (The spike, T0.6, had done the same on staging.)
- **The matrix green on two tables.** It covers two profile tables, `water_entries` and `assets`, and every system table, `password_resets` included, for every actor in the cast, read-only admins and install owners among them. CI on `main` at the T0.18 merge passed, and so did the staging deploy that followed it.
- **Open decisions 1, 2, 3 and 6** (the build plan's license position, storage shape, sign-in and name) were answered on 30 Nov 2026 and are in [Decisions](#decisions).
- **The authorization review** (T0.13) found two ways for data to cross members. Both are fixed, and so is every other finding (issues #20 to #25); none is open at the gate.
- **Where production stands.** The last production deploy is the code at the T0.13 fixes. T0.18's migration, which drops `family_grants` and `audit_events`, has run on staging and runs on production at its next deploy. Nothing reads either table, so it does not hold the gate.

Phase 1 starts with T1.1, the feature spec, which Fable writes with the owner.

### Phase 1 — gate: a household member logs a full day of food and water on a phone, against goals

| ID | Task | Acceptance checks | Size | Who |
| --- | --- | --- | --- | --- |
| T1.1 | **Feature spec.** `docs/feature-spec.md`: how each Phase 1 screen behaves, from the build plan, the reference product's public feature pages and the owner's answers | Every screen in [§10](#10-web-app) has its states, its rules and its decisions; the questions in [§13](#13-open-questions) that touch Phase 1 are answered in it | M | Fable; needs owner |
| T1.2 | **Mock: Today.** The diary by meal, the calorie card with its breakdown, macros, water | Everything the spec lists is visible at `/mock` on staging, in every state | M | Opus |
| T1.3 | **Mock: Add food.** Search, recent, favourites, provider results, scan, and the sheet that sets amount, portion and meal | As above; a provider that is down and a barcode with several matches are both drawn | M | Opus |
| T1.4 | **Mock: Food editor and meals.** Basis and nutrients, portions, the private switch; a meal's items, a meal inside a meal | As above | M | Opus |
| T1.5 | **Mock: Goals and settings.** Goals, presets, the weekly plan, calculation settings with the live breakdown, units, meal types, nutrients and their directions, first-run profile | As above; the safety floor moving a target is drawn | M | Opus |
| T1.6 | **Design gate.** The owner reviews T1.2 to T1.5 on a phone on staging; changes go back into the spec and the screens | Approval is recorded in the pull request; no screen is connected to data before this | S | Needs owner |
| T1.7 | **Profile and settings.** `profiles`, `member_settings`, `weight_entries` (added by T1.1), their policy entries, matrix cases, repositories and routes | Settings validate against the shared schema on write and on read; a new member's units are the US set; a weight saved twice on one day leaves one; the matrix passes for all three tables | S | Opus |
| T1.8 | **Foods.** `foods`, `food_portions`, `favorites`, the FTS index and its triggers, repository and routes of [§6.5](#65-the-api-as-planned) | Save then load returns an equal food at the size caps and at the minimum; search finds by name and brand, own before the household's, and hostile input never errors; a new food is visible to every member and writable only by its creator; a food marked private is invisible to every other member, the owner of the install and admins included; saving a provider product twice gives one food; the matrix passes | L | Opus |
| T1.9 | **Providers.** Open Food Facts and USDA as [§8](#8-food-providers) | Synthetic answers map to our shape, including missing nutrients, odd units and a product with no serving size; one provider failing does not hide the other; nothing is saved by a search; each provider's terms and limits are written into [§8](#8-food-providers) | M | Opus; needs owner (USDA key) |
| T1.10 | **Diary.** `meal_types`, `diary_entries`, the day view, copy a day, deleting a meal type that is in use | An entry keeps its totals when its food is edited or deleted; changing quantity recomputes from the entry's own snapshot; the day view is at most two batches; copy is one batch and safe to repeat; the matrix passes | L | Opus |
| T1.11 | **Meals.** `meals`, `meal_items`, logging a meal as grouped entries | A meal inside a meal logs every leaf once; a cycle and a fourth level are refused; logging is one batch with an idempotency key; editing a meal leaves logged entries alone; the matrix passes | M | Opus |
| T1.12 | **Water.** `water_containers`; entries finished against containers and the daily goal | A container's hydration factor is applied once, at logging; the matrix passes for containers | S | Opus |
| T1.13 | **The energy target.** `energy.ts` as [§7.2](#72-the-energy-target) | Each formula matches hand-worked cases from its publication, at the edges of every age band; each goal mode, the floor in all three settings and both macro modes are covered; the breakdown names the step that set the final number; the function is pure and runs in the browser | M | Opus |
| T1.14 | **Goals.** `goal_sets`, `goal_presets`, `weekly_goal_plans`, `calculation_settings`, `custom_nutrients`; the day view gains the goal and the target | The goal for a day follows the order in [§6.2](#62-phase-1); a settings change today leaves yesterday's target as it was; a custom nutrient can be given a goal and appears in totals; the matrix passes | M | Opus |
| T1.15 | **Web data layer and Today.** `api()`, query hooks keyed by profile, session handling, error states; the Today screen on real data | Today matches its mock with real data; a session that has ended shows "sign in again" and recovers; signing out and in as another member never shows the last member's data | M | Opus |
| T1.16 | **Add food and logging** on real data | A food is found and logged in a few taps on a phone; the suggested meal follows the time of day; recent and favourites work; a provider result is saved only when logged | L | Opus |
| T1.17 | **Barcode scanning** | A real product scans on an iPhone, in Safari and in the installed app, and lands in the log sheet; other providers' matches can be compared; with no camera permission, typing the number works. The task first checks what iOS Safari offers and records the choice | M | Opus; needs owner (phone check) |
| T1.18 | **Food editor and meals** on real data | A custom food with two portions is created and logged; validation shows on its field; a conflict is shown, not overwritten; leaving with unsaved changes asks | M | Opus |
| T1.19 | **Goals and calculation settings** on real data, and the first-run profile | Changing a setting updates the breakdown at once and matches what the day view then returns; a preset applies; a weekly plan changes Tuesday's goal | M | Opus |
| T1.20 | **Settings**: units, energy unit, meal types, nutrient display and directions, custom nutrients | Switching kilocalories to kilojoules changes every screen and no stored value; a nutrient set to "maximum" reads as a limit on Today | M | Opus |
| T1.21 | **Install and read offline** | Installs on an iPhone from Safari; with no connection the shell, today and recent days open, and logging says it needs a connection and keeps what was typed; a signed-out page is never cached in place of the app | M | Opus |
| T1.22 | **End-to-end run and polish** | The Playwright run logs a full day at a phone's size, in Chromium and WebKit, and is in CI; axe finds nothing serious or critical on any screen in either theme; the load-time guard passes | M | Opus |
| T1.23 | **Authorization review** of everything since T0.13 | As T0.13; every Phase 1 route is in the route table and every table has a matrix case | M | Fable |
| T1.24 | **Gate run.** A household member logs a full day of food and water on production, on a phone, against goals, without opening the old instance | Every workaround is written down as an issue; the gate passes when a day goes in with none | S | Needs owner |

**As built (T1.1, 2 Dec 2026).** [`docs/feature-spec.md`](feature-spec.md) is written. Every screen in [§10](#10-web-app) has its states, rules and decisions there, with the screens §10's list did not name: the log sheet, the entry sheet, scanning, the library, the first-run profile, and each settings screen. The owner answered seven questions for it on 2 Dec 2026, recorded in [Decisions](#decisions). What it leaves as a default is marked "Default" in it and is reviewed drawn, at T1.6. None of [§13](#13-open-questions)'s questions touches Phase 1; the spec's §15 goes through them. The mock tasks draw what the spec lists: T1.2 its §3, T1.3 its §4 to §6, T1.4 its §7 to §9, T1.5 its §10 to §13.

**As built (T1.2, 2 Dec 2026).** Today is drawn at `/mock/today`, with every state of the feature spec's §3.9 and §1.1 as a `?scene=` (32 of them), and All nutrients at `/mock/today/nutrients`. The screen is `apps/web/src/pages/today/`: `TodayScreen` and the cards and sheets it is made of, given everything as props. What it is given is `types.ts`: the day, its meals with each entry's food as a snapshot, water, goals, the member's nutrient settings and units, the coach's finding and the breakdown, every amount in its stored unit. T1.15 fills that shape from the day view; where the day view differs, it maps to this shape or changes it here. `reading.ts` holds the arithmetic, tested on its own: what an entry comes to from its snapshot and a measure (a unit, a portion, or a count food's own basis), totals that leave an unknown nutrient unknown, how an amount reads against its goal and direction (within 5% is on target), the ring, and the water buttons. The coach's finding is a typed value (`CoachFinding`) that the screen words, in the past tense on a day gone by; T1.15's `coach.ts` returns it, and the fixtures' findings were checked by hand against the rules of spec §3.3. The breakdown (`Breakdown`) is drawn as a sheet from the Goal row; T1.13's `energy.ts` gives its numbers, and T1.5 draws the same sheet's lines on calculation settings. Choices made in drawing, for the owner at T1.6: the over ring (full, with the amber arc lapping it and the amount over inside); a meal card's heading in body bold, as in the sketch; "On target" from the coach in ink, not amber; a long title sends the date stepper to the line below, and "Today" sits before the chevrons on any other day; the date opens the phone's picker through an unseen date field over it; "More" on the water card opens the sheet with the other containers and another amount; the Undo band floats above the tab bar as an overlay. A portion's name is not made plural ("2 slice"); the food editor (T1.4) decides how portions are named. Nothing is connected: Today itself still shows its placeholder.

**As built (T1.3, 2 Dec 2026).** Add food is drawn at `/mock/log` (25 states) and scanning at `/mock/scan` (9), from `apps/web/src/pages/log/`: `AddFoodScreen` (where it logs to, the search with Scan, Recent, Favourites and Meals, library results, each provider in its own section), `LogSheet` (the one sheet for every food), `ScanScreen` and `OtherSourcesSheet`, all given everything as props. `types.ts` is what they are given: a `FoodChoice` carries the food as a snapshot (the same `FoodSnapshot` Today's entries keep), its mark (Yours, Household, Private, or the provider for a food not saved yet), whether it is a favourite, its note, its default portion and what was last logged; a `MealChoice` is a meal, whose own sheet is T1.4's. `logging.ts` holds the rules, tested on their own: the meal suggested by the time of day (spec §4.1), the amount the sheet opens with (§5), a source's nutrients per 100 g or 100 ml for comparing (§6), and which numbers are food barcodes and how they are printed. The log sheet reuses Today's arithmetic (`pages/today/reading.ts`), so an amount comes to the same everywhere. A new token pair, `camera` and `on-camera`, is the viewfinder: black in both themes. Choices made in drawing, for the owner at T1.6: where to log is a meal picker and a date field at the top; the search field's label is read by assistive technology and shown as the field's placeholder, the one field that does so; the three lists are a segmented control; a row ends with whose it is, and a star for a favourite; Scan is a button beside the search; a provider that is down says so in its own section with "Try again"; "Save to my foods" sits under Log for a provider's food; Other sources opens over the log sheet. The mock filters its invented library as a name is typed; the real search is T1.8's.

**As built (T1.4, 2 Dec 2026).** The Foods place, a food, the food editor, a meal and the meal editor are drawn at `/mock/foods`, `/mock/food`, `/mock/food-editor`, `/mock/meal` and `/mock/meal-editor` (56 states), from `apps/web/src/pages/foods/`, each given everything as props. `types.ts` is what they are given: a `LibraryFood` is Add food's `FoodChoice` with its barcode, version and how many of the member's meals hold it; a `Meal` holds items, each a food at an amount or a meal at a number of servings, null when no longer available with its name kept; a `FoodDraft` is the editor's fields as typed. `meals.ts` holds the rules, tested on their own: a meal's totals from its items as they are now, the foods it logs (each once, inner meals' included, unavailable ones skipped, at any number of servings), its depth and whether another meal may go inside it (never itself, never past three levels), the energy check, and a typed food read into stored units with each field's problem in the order the editor shows them. A blank nutrient stays unknown, and energy typed in kilojoules is stored in kilocalories unrounded. The portions cap (20) is `PORTIONS_PER_FOOD` there until T1.8 adds it to `LIMITS`. Two shared components: `ui/Segmented.tsx` (Add food's lists now use it too) and `ui/Switch.tsx`. Choices made in drawing, for the owner at T1.6: the library's Foods and Meals and its filter are two segmented controls, with New food or New meal under them; a food or meal opens to its mark and who sees it, then Log and the star, then Edit and Delete or Make my own copy; deleting asks in a sheet that lists what happens; the editor is a column of cards in the spec's order, with More nutrients folded until one is typed; the default portion is a choice on each portion; a meal's items are moved with up and down buttons; a meal that may not go inside another is listed greyed with the reason, not hidden; the private food question is a sheet; a meal's log sheet has ½ and 1 beside the amount.

**As built (T1.5, 2 Dec 2026).** Goals, editing a goal, the weekly plan, calculation settings, the first-run profile, and the five settings under More's new "Food and units" section (Profile, Units, Meal types, Nutrients, Water containers) are drawn at `/mock/goals`, `/mock/goal-editor`, `/mock/weekly-plan`, `/mock/calculation`, `/mock/first-run` and `/mock/settings/...` (77 states), from `apps/web/src/pages/goals/` and `apps/web/src/pages/settings/`, each given everything as props. More shows the new section when its page hands it the links; the mock does. `goals/types.ts` is what they are given: a goal (`GoalValues`: energy Calculated or typed, macros in grams or percent, other nutrients' goals, water), where the day's goal came from, presets, the weekly plan, the profile, body, and calculation settings. `goals.ts` holds the rules that are not drawing, tested on their own: age on a day, what is offered under 18, what each formula needs that the member has not given (body fat always, until Phase 2), percentages into grams at 4, 4 and 9 kcal a gram, a weekly change into a daily one at 7,700 kcal a kilogram, and the ranges of spec §1.6. It works out no resting energy: that is T1.13's `energy.ts`, and the breakdown is given to the calculation screen as a prop, which T1.13's function fills live. The mock's breakdowns are fixed per state; the resting energy figure for a formula other than Mifflin-St Jeor is invented, and says so. Today's breakdown sheet is now `BreakdownLines` inside `BreakdownSheet`, so calculation settings shows the same lines. Shared: `ui/ChoiceList.tsx`, a list of choices each with a line, where one not offered stays listed with why; `goals/BodyFields.tsx`, weight and height typed in the member's units (stones and pounds, feet and inches) and reported in kilograms and centimetres unrounded. Choices made in drawing, for the owner at T1.6: Goals is a column of cards in the spec's order; presets have "Use from today" and a delete on each row; the weight sheet is one field, or two for stones and pounds; the formula, activity and goal mode are lists with a line each, and under 18 every choice stays listed with "Not offered under 18"; the floor is a segmented control, fixed under 18; the first-run profile has the frame with no navigation, sex as three segments, and the target shown after Save; settings screens save with one button at the foot; meal types and containers are reordered with up and down buttons; deleting a meal type with entries offers Hide first, then Move, then Delete them too.

**As built (T1.7 to T1.10, 2 Dec 2026).** Built together in one pull request, at the owner's request, though each is its own task. Their acceptance checks are tests: `test/profile/`, `test/foods/`, `test/providers/` and `test/diary/` in the Worker, with the matrix. T1.9 stops where it needs the owner: the USDA key (`docs/operations.md`, Food providers).

**As built (T1.6, 2 Dec 2026).** The owner reviewed the mock screens of T1.2 to T1.5 on staging and approved them, with every choice listed above for T1.6 as drawn: the over ring, the search field's placeholder, the greyed meals, saving settings with one button, and the rest. They asked for one change: a portion's name, and what a counted basis counts, is made plural for more than one. The plural is stored beside the name ([Decisions](#decisions)): `Portion` and the counted `FoodBasis` gain `plural` in the shared package, `foods` gains `basis_plural`, and an entry's snapshot carries its portions' plurals. `pluralOf()` is the guess (English endings and a short list of irregular words; the ending goes on the word before " of ", a bracket or a comma), and `countedName()` picks the singular for one or less and the plural for more. The food editor shows a Plural field beside each portion's name, and one under a counted basis, filled with the guess until the member types their own; the food screen, Today and Add food read amounts through `countedName()`. A food or an entry saved before this reads with the guess. The feature spec's §8 and its Decisions say the same. The screens of T1.2 to T1.5 may now be connected.

**As built (T1.11, 2 Dec 2026).** Meals, as [§6.2](#62-phase-1)'s note says: `meal.ts` in the shared package (the meal, its items, the requests, logging), `data/repos/meals.ts`, `routes/meals.ts`, the matrix cases for `meals` and `meal_favorites` and their routes. `LIMITS` gains items in a meal (50), a meal's depth (3) and servings (100). The acceptance checks are `test/meals/meals.test.ts`: a meal inside a meal logs every food once, at its amount times the servings, as one group; a cycle, directly or through another meal, and a fourth level, from below or from above, are refused; logging sent twice with one key logs once, and past the day's cap logs nothing; editing a meal leaves logged entries as they were; and the household rule as for foods. Checked against breaking: without the levels above, or with the key's answer emptied, a test fails.

**As built (T1.12, 2 Dec 2026).** Water containers, as [§6.2](#62-phase-1)'s note says: the container's schemas in the shared package's `water.ts`, its repository functions in `data/repos/water.ts`, `waterContainerRoutes` in `routes/water.ts`, the matrix case for `water_containers` and its four routes. The acceptance checks are `test/water/containers.test.ts`: one of a container is logged at its volume times its share, once, also when sent again or sent back by Undo; changing and deleting the container leave its entries as they were; another member's container is refused; the day lists the member's containers in their order; and the cap of 20. Checked against breaking: with the share applied again to an amount sent with a container, a test fails. The water goal is T1.14's.

**As built (T1.13, 2 Dec 2026).** The energy target, as [§7.2](#72-the-energy-target)'s note says: `energy.ts` in the shared package, tested in `energy.test.ts` against hand-worked cases from each publication, Oxford at both edges of every age band from 10, every goal mode and activity level, the floor in its three settings and moved by each of its figures, both macro modes, what is missing, a typed goal, the under-18 rules and the 18th birthday; a test in the web project runs it in the browser's environment. Checked against breaking: with Oxford's band edges moved, or the standard floor taking the lower of its figures, tests fail. The day view gains the target with the goals in T1.14.

**As built (T1.14, 2 Dec 2026).** Goals, as [§6.2](#62-phase-1)'s note says: `goals.ts` in the shared package, `data/repos/goals.ts` and `data/repos/nutrients.ts`, `routes/goals.ts`, the matrix cases for the five tables and their sixteen routes, and the day view's goal. The acceptance checks are `test/goals/goals.test.ts`: a new member's goal; a day's own goal over the plan's preset over the usual goal, and back when it is removed; a preset edited or deleted, and the plan turned off, leaving earlier days as they were; a settings change and a new weight today leaving yesterday's target as it was; a custom nutrient given a goal and appearing in the day's totals, unseen by another member and dropped once deleted; under-18 settings refused; percentages that do not add to 100; and the caps. Checked against breaking: with the plan winning over a day's goal, the settings read without their day, or another member's custom amounts left on a food, a test fails. The web app's goal shape and a new member's goal are the shared ones.

T1.2 to T1.5 can run side by side after T1.1. The server tasks T1.7 to T1.14 have no screens, so they do not wait for the design gate and can run while the mocks are drawn, one at a time because each adds a migration. T1.13 adds none and can run at any point. T1.15 to T1.21 need the gate (T1.6) and the server task each one shows.

## 13. Open questions

Questions 1 to 9 and 12 were answered by the owner on 30 Nov 2026 and are recorded in [Decisions](#decisions); they keep their numbers because the text above refers to them. What remains has the default this plan assumes, so that work can start.

1. **Which license this code carries.** Settled: AGPL-3.0-only.
2. **The name people see, and the hostnames.** Settled: FitnessFlare; a temporary address, then the existing instance's address at the Phase 2 gate.
3. **Cloudflare Access in front, or not.** Settled: the app's own sign-in only.
4. **The Workers plan.** Settled: Workers Paid.
5. **A second factor for password accounts.** Settled: encouraged, not required.
6. **Email.** Settled: none in Phases 0 and 1; looked at again before Phase 4.
7. **Writing offline in Phase 1.** Settled: no; reading only.
8. **Whose foods a new custom food belongs to.** Settled: visible to the household by default, private by choice.
9. **The household's devices and services.** Settled: iPhones; Apple Watch; Recipeflare.
10. **The Phase 2 importer's route** ([conflict 10](#conflicts-with-the-build-plan)). Default: the reference product's own exports first. Answer in the Phase 2 plan.
11. **Drizzle 1.0** is still a release candidate, pinned as Recipeflare pins it. Move both repositories together when it is released.
12. **Passkeys across the change of address.** Settled 30 Nov 2026: a passkey belongs to the app's own host, and members add a passkey again after the move. The owner uses the domain for many things, some with passkeys of their own, so the relying-party ID is never widened to the parent domain.
13. **The Phase 4 gate.** It asks for two providers syncing unattended for a week, and the household uses none of the device providers on the build plan's list. The Phase 4 plan has to propose a gate that can be met with what the household uses; the owner agreed on 30 Nov 2026 to settle it there. See [later-phases.md](later-phases.md#phase-4--sharing-and-sync).
14. **The legal view.** The build plan says to get one before distributing. The repository is public and licensed, so that point has in effect arrived. It is the owner's to arrange, and nothing in Phases 0 and 1 waits for it.
15. **`audit_events` after T0.15.** Nothing writes it once family sharing is gone. Default: T0.18 drops it with `family_grants` (done, 2 Dec 2026). A record of what admins do to members, if the owner wants one, would be a table designed for that, not this one.
