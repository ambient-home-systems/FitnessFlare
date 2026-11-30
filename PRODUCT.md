# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

One household: adults and teenagers, each with their own sign-in and their own profile. Each person logs their own food, water and (later) training. Goals differ from person to person: some are managing weight, some are tracking health or training.

Everyone uses an iPhone. The app is used in iOS Safari and, mostly, installed to the home screen. Desktop use is possible but is not what the app is designed around.

Family sharing lets one member see, and with the right permission log in, another member's profile: a parent checking or filling in a teenager's day, or two adults sharing a diary. Looking at someone else's profile never changes who is signed in, and is often read-only.

## Product Purpose

FitnessFlare is the household's own fitness tracker. It replaces the reference product the household runs today with an independent app on the household's own Cloudflare account, and aims at near feature parity with it over eight phases.

Phase 1 replaces daily food logging: a member logs a full day of food and water on a phone, against their goals. Later phases add check-ins (weight, measurements, sleep, mood), training (strength, runs, offline workout logging), sync with other services, health modules (medications, symptoms, labs, cycle), reports and AI logging.

Success for Phase 1: every member logs their day on their phone in place of the old app, quickly enough that they keep doing it.

## Positioning

It belongs to the household and runs on the household's own account; it is not a service with someone else's servers or accounts. One sign-in per person, with family sharing built in from the first table, so a household can look after each other's days without sharing a login.

## Operating Context

- Logging happens at or around meals, on a phone, often one-handed and in a hurry: searching a food, scanning a barcode, picking a recent or favourite item, setting an amount.
- Before eating, a member glances at what is left of the day's energy and macros.
- A member switches to another member's profile to check or fill in their day, with whatever permission the grant carries.
- The connection can drop. In Phase 1 the app reads offline (today and recent days) but logging needs a connection, and says so while keeping what was typed. Logging offline arrives with workouts in Phase 3.
- Later: logging sets in a gym, often offline; weighing in in the morning; checking a run on the phone after it syncs.

## Capabilities and Constraints

- Phase 1: foods with portions, provider search (Open Food Facts, USDA) and barcode scanning; custom foods and meals, shared with the household unless marked private; meal types; favourites and recent foods; the diary for a day with its nutrition totals; water with containers; goals with presets, weekly plans, and a formula-based energy target (BMR, activity level, goal mode, safety floor); display units and energy units; custom nutrients.
- Every screen works at 390 px first. Two columns are not a Phase 1 goal.
- Every screen handles loading, empty, error, offline, and someone else's profile read-only.
- English only, with every string in one place so a translation could be added later.
- Values are stored in one unit each and converted only for display; a member chooses their units, including kilocalories or kilojoules.
- Terms the app uses: member, profile, family sharing, Today, diary, entry, meal type, food, portion, meal, favourite, recent, water, container, goal, preset, weekly plan, energy target, macros, nutrients.
- One household per install. Sign-up is by invitation only; the first person on an empty install is the owner.
- Undecided: whether teenage members get different defaults (for example, no weight-loss goal modes, or weight hidden by default). The safety floor on the energy target applies to everyone.

## Brand Commitments

- Name: FitnessFlare.
- The word Cloudflare and Cloudflare's flare shapes stay out of the name, the icon and the logo.
- The reference product is a behavioural reference only: nothing of its code, schema, UI text, images or translations is copied.
- Voice is coach-like and direct about numbers: being over or under a goal is said plainly, and nudges are welcome. It is a coach, not a judge: it never shames, and it never uses diet-marketing language.
- It must not become a gym-bro app: no aggressive dark-neon styling, flames, "beast mode" or hype copy.
- It must not become a dense dashboard: Today reads at a glance on a phone, not as a wall of charts and tiles.
- Teenagers use it too, so nothing in its look or words should assume an adult audience.
- The visual direction is the category standard, played straight: the familiar food-tracker layout at full fidelity, chosen by the owner on 30 Nov 2026 over two directions of the app's own. Convention is the commitment; no irony and no smuggled quirk. Apple Health and Fitness are the products it sits alongside, and their finish is the bar. The system is recorded in `apps/web/DESIGN.md`.

## Evidence on Hand

- The shared package's fixtures (`@fitnessflare/schema/fixtures`, from T0.4) hold invented people and a day of water; foods, meals and whole days arrive with their tasks. Mock screens use invented foods, amounts and people, and say so.
- No logo or icon exists yet.
- No photographs of food or of household members are in the repository, and none may be committed.
- Do not invent testimonials, user counts, ratings, or results ("lost 5 kg").

## Product Principles

1. The phone at a meal comes first. If a choice makes logging faster one-handed on an iPhone, it wins over one that only looks good on a desk.
2. Today at a glance. What is left of the day, and what has been logged, reads without scrolling or decoding.
3. Plain numbers, coach's voice. The app tells a member where they stand and what would help, directly and without judgement.
4. Each person's data is theirs. Whose profile is on screen is always obvious, and someone else's is visibly read-only when it is.
5. One family, many goals. Nothing assumes everyone is losing weight, or is an adult.

## Accessibility & Inclusion

- WCAG 2.1 AA contrast in light and dark.
- Touch targets at least 44 by 44 CSS pixels.
- Text follows the iOS text-size setting (Dynamic Type through the browser) up to 200%.
- Everything works from a keyboard, with a visible focus ring.
- Motion is reduced when the device asks for it.
- Colour is never the only signal: over and under a goal are said in words or shape as well.
- Safe areas and the on-screen keyboard are respected, in Safari and as an installed app.
