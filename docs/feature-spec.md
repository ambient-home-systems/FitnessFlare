# FitnessFlare — Feature spec (Phases 1 to 3)

2 Dec 2026. Task T1.1 of the [implementation plan](implementation-plan.md). This document says how each Phase 1 screen behaves: what it shows, its states, its rules, and the decisions behind them. The mock tasks (T1.2 to T1.5) draw from it, the server tasks (T1.7 to T1.14) hold its rules, and the owner's review of the mocks (T1.6) sends its changes back into it.

It was written from the [build plan](build-plan.md), the implementation plan, `PRODUCT.md`, `apps/web/DESIGN.md`, the reference product's public feature pages (read 2 Dec 2026, see [What was read](#what-was-read)), and the owner's answers of 2 Dec 2026.

**Phase 2 begins at [section 17](#17-phase-2-how-this-part-is-read)**, added on 10 Dec 2026 by task T2.2 of the [Phase 2 plan](phase-2-plan.md). Sections 1 to 16 are Phase 1 as it was built and are changed only where a Phase 2 section says so.

**Phase 3 begins at [section 37](#37-phase-3-strength-how-this-part-is-read)**, added on 21 Dec 2026 by task T3.1 of the [Phase 3 plan](phase-3-plan.md): sections 37 to 58 are its first half, strength. **Its second half begins at [section 59](#59-phase-3-activities-and-programs-how-this-part-is-read)**, added on 22 Dec 2026 by task T3.2: sections 59 to 78 are activities, zones, shoes, tests, the run programs, Training in Trends, the energy target, the workout importer and the export. Sections 1 to 36 are changed only where a Phase 3 section says so.

How to read it:

- **Decided** marks something the owner has decided. It is not reopened.
- **Default** marks a choice this spec makes so that work can start. The owner sees each one drawn at the design gate (T1.6) and can change it there. A builder does not change one silently.
- Numbers such as thresholds and caps are this project's own. Where one comes from a publication, the spec says which.
- Words in quotation marks show the voice and what a line must say. The final wording is written in `apps/web/src/strings/` by the task that draws the screen.

## Contents

- [Decisions](#decisions)
- [1. Rules every screen follows](#1-rules-every-screen-follows)
- [2. Where things are](#2-where-things-are)
- [3. Today](#3-today)
- [4. Add food](#4-add-food)
- [5. The log sheet](#5-the-log-sheet)
- [6. Scanning a barcode](#6-scanning-a-barcode)
- [7. Foods: the library](#7-foods-the-library)
- [8. Food editor](#8-food-editor)
- [9. Meals](#9-meals)
- [10. Goals](#10-goals)
- [11. Calculation settings](#11-calculation-settings)
- [12. First-run profile](#12-first-run-profile)
- [13. Settings](#13-settings)
- [14. Not in Phase 1](#14-not-in-phase-1)
- [15. The plan's open questions](#15-the-plans-open-questions)
- [16. What this changes in the plan](#16-what-this-changes-in-the-plan)
- [What was read](#what-was-read)

Phase 2:

- [17. Phase 2: how this part is read](#17-phase-2-how-this-part-is-read)
- [18. Rules every Phase 2 screen follows](#18-rules-every-phase-2-screen-follows)
- [19. Where things are in Phase 2](#19-where-things-are-in-phase-2)
- [20. Check-in on Today](#20-check-in-on-today)
- [21. Weight](#21-weight)
- [22. Measurements](#22-measurements)
- [23. Vitals](#23-vitals)
- [24. Fasting](#24-fasting)
- [25. Mood](#25-mood)
- [26. Mindfulness](#26-mindfulness)
- [27. Sleep](#27-sleep)
- [28. Progress photos](#28-progress-photos)
- [29. Check-in settings](#29-check-in-settings)
- [30. Trends](#30-trends)
- [31. Importing](#31-importing)
- [32. Export](#32-export)
- [33. The adaptive target and a measured resting energy](#33-the-adaptive-target-and-a-measured-resting-energy)
- [34. The gate and the address](#34-the-gate-and-the-address)
- [35. Not in Phase 2](#35-not-in-phase-2)
- [36. What this changes in the Phase 2 plan](#36-what-this-changes-in-the-phase-2-plan)
- [What was read for Phase 2](#what-was-read-for-phase-2)

Phase 3, strength:

- [37. Phase 3, strength: how this part is read](#37-phase-3-strength-how-this-part-is-read)
- [38. Rules every training screen follows](#38-rules-every-training-screen-follows)
- [39. Where Training is](#39-where-training-is)
- [40. Training on Today](#40-training-on-today)
- [41. The exercise library](#41-the-exercise-library)
- [42. Starting a workout](#42-starting-a-workout)
- [43. A workout](#43-a-workout)
- [44. The rest timer](#44-the-rest-timer)
- [45. Suggestions](#45-suggestions)
- [46. Warm-ups and plates](#46-warm-ups-and-plates)
- [47. Records and the estimated maximum](#47-records-and-the-estimated-maximum)
- [48. History](#48-history)
- [49. Routines](#49-routines)
- [50. Plans](#50-plans)
- [51. Timers](#51-timers)
- [52. Guided workouts](#52-guided-workouts)
- [53. Logging with no connection](#53-logging-with-no-connection)
- [54. Training settings](#54-training-settings)
- [55. Exercise library and Credits under More](#55-exercise-library-and-credits-under-more)
- [56. The gate](#56-the-gate)
- [57. Not in this half](#57-not-in-this-half)
- [58. What this changes in the Phase 3 plan](#58-what-this-changes-in-the-phase-3-plan)
- [What was read for Phase 3, strength](#what-was-read-for-phase-3-strength)

Phase 3, activities and programs:

- [59. Phase 3, activities and programs: how this part is read](#59-phase-3-activities-and-programs-how-this-part-is-read)
- [60. Rules every screen of this half follows](#60-rules-every-screen-of-this-half-follows)
- [61. Where things are in this half](#61-where-things-are-in-this-half)
- [62. Activities on Today and in History](#62-activities-on-today-and-in-history)
- [63. An activity from a file](#63-an-activity-from-a-file)
- [64. An activity](#64-an-activity)
- [65. A typed activity](#65-a-typed-activity)
- [66. The track and the map](#66-the-track-and-the-map)
- [67. Heart-rate zones](#67-heart-rate-zones)
- [68. Shoes](#68-shoes)
- [69. Fitness tests](#69-fitness-tests)
- [70. Run programs](#70-run-programs)
- [71. The programs, week by week](#71-the-programs-week-by-week)
- [72. Training in Trends](#72-training-in-trends)
- [73. Exercise in the energy target](#73-exercise-in-the-energy-target)
- [74. Importing and the export](#74-importing-and-the-export)
- [75. Routes and weather](#75-routes-and-weather)
- [76. The gate, second half](#76-the-gate-second-half)
- [77. Not in this half](#77-not-in-this-half)
- [78. What this changes in the Phase 3 plan, second half](#78-what-this-changes-in-the-phase-3-plan-second-half)
- [What was read for Phase 3, activities and programs](#what-was-read-for-phase-3-activities-and-programs)

## Decisions

Made by the owner on 2 Dec 2026 for this spec. They are also recorded in the implementation plan's [Decisions](implementation-plan.md#decisions).

| Decision | Choice | Where it shows |
| --- | --- | --- |
| Where body weight is kept in Phase 1 | Dated weight entries, in a small private table of their own. A day's energy target uses the latest weight on or before that day. Phase 2's Check-in builds its weight history on the same table | [§10.5](#105-body), [§11](#11-calculation-settings), [§12](#12-first-run-profile), [§16](#16-what-this-changes-in-the-plan) |
| Members under 18 | The formula is Oxford (Henry), which has a band for ages 10 to 18. Goal mode offers Maintain and Gain only. The safety floor cannot be turned off or lowered. A fixed calorie goal can still be typed. Nothing is hidden, and the app says why in one plain line. This settles the point `PRODUCT.md` left undecided | [§11.6](#116-members-under-18) |
| The coach's line | Fixed rules pick the one finding that matters most. Where a food would help, the suggestion names one of the member's own recent foods. No suggestion when nothing fits. It never suggests eating less of something already eaten. No AI | [§3.3](#33-the-coachs-line) |
| Goal modes | Maintain; four plain steps: Lose gently (−10%), Lose steadily (−20%), Gain gently (+5%), Gain steadily (+10%); Custom from −25% to +15%; or a weekly weight change of up to 1 kg a week down and 0.5 kg a week up | [§11.3](#113-goal-mode) |
| Units a new member starts with | US: body weight in pounds, height in feet and inches, water in fluid ounces, energy in kilocalories. Each can be changed in Settings, and nothing stored changes | [§13.2](#132-units) |
| Who made a household food | Not shown. A food or meal is marked "Yours" or "Household", and nothing says which other member made it | [§7](#7-foods-the-library) |
| The first-run profile | Offered once after signing up, with "Not now". Logging works without it. Sex can be left out | [§12](#12-first-run-profile) |
| Plural portion names | Decided at the design gate (T1.6): a portion and what a counted basis counts have a plural, stored with the name and guessed by the editor, which the member can correct. One or less reads singular ("½ slice", "1 slice"), more reads plural ("2 slices") | [§5](#5-the-log-sheet), [§8](#8-food-editor) |

At the design gate (T1.6, 2 Dec 2026) the owner approved the drawn screens and kept every "Default" in this spec as drawn; the one change was plural portion names, above.

Decisions made earlier that this spec is built on, all in the implementation plan: each member sees only their own data; a new food or meal is the household's unless its creator marks it private, and only its creator edits it; a diary entry is a snapshot; reading offline only; iPhones only; US customary cups, fluid ounces, teaspoons and tablespoons; English only; no email.

## 1. Rules every screen follows

These hold on every Phase 1 screen and are not repeated under each one.

### 1.1 States

Every screen has these states, each drawn in its mock (`?scene=`):

| State | What the member sees |
| --- | --- |
| Loading | Skeleton shapes where the content will be |
| Empty | A plain sentence in the card where the rows would be, and the action that would fill it |
| Full | The screen with data |
| Error | A card in place of the content: what did not arrive, what to do, "Try again" |
| Offline | The band at the top. What the phone has saved is shown. Every control that writes is turned off, with one line beside it saying it needs a connection |
| Signed out | The band with "Sign in again". What is on screen stays |
| Saving | The button that was pressed says what it is waiting for and cannot be pressed twice |
| Could not save | A notice by the action. What was typed stays |
| Changed elsewhere | When a save names an old version (409): the screen shows the row as it now stands and says it was changed on another device. Nothing is overwritten |

A form with unsaved changes asks before it is left: "Discard changes?" with "Keep editing" and "Discard".

### 1.2 Days

- A day is the member's own calendar day on the phone in their hand (`localDateOf()`). The server never decides what today is.
- Today opens on the phone's today. Opening the app again on a later day shows the new day, not the one left open.
- Any day can be viewed and edited, past or future. Logging to a future day is allowed, for planning.

### 1.3 Numbers and units

- Every amount is stored in its one stored unit and converted only for display, with `convert()` and `formatAmount()`. Nothing is rounded before it is stored.
- Energy is shown in the member's energy unit (kcal or kJ) everywhere, including fields where energy is typed. Changing it changes no stored value.
- Energy is shown whole. Grams are shown as the shared package's display rounding gives them.
- A nutrient a food does not state is **unknown, not zero**. A blank field in the food editor is stored as nothing. A total adds the amounts that are known. A row for one food shows a dash for an unknown amount.

### 1.4 Goals and directions

How an amount is read against its goal depends on the nutrient's direction (`minimum`, `maximum` or `target`), which the member can change per nutrient ([§13.4](#134-nutrients)):

| Direction | Reads as | Reached or kept when | Said in words |
| --- | --- | --- | --- |
| Minimum | Something to reach | Eaten is at or above the goal | "48 g to go", then "Reached" |
| Maximum | A limit | Eaten is at or under the goal | "400 mg under your limit", then "400 mg over your limit" |
| Target | Something to land near | Eaten is within 5% of the goal either way (Default) | "840 kcal left", "On target", "180 kcal over" |

Over and under are always said in words or shape as well as colour. Over a limit is written in the coach's amber, never red: red is for destructive actions only.

### 1.5 Whose things

- Everything on screen is the signed-in member's own, with one exception: household foods and meals.
- A food or meal is marked **Yours** or **Household**. A food the member made and marked private also carries **Private**. No screen says which other member made a household food (Decided).
- A member edits and deletes only what they made. On a household food or meal the action is "Make my own copy", which makes a new one that is theirs.

### 1.6 Size caps

Each is a guard against a typo or an abusive request, not a health rule. The task that builds each adds it to `LIMITS`. All are Defaults.

| Thing | Cap |
| --- | --- |
| Entries on one day | 200 |
| Portions on a food | 20 |
| Items in a meal | 50 |
| Meal types, the four built-in ones included | 12 |
| Goal presets | 20 |
| Water containers | 20 |
| Custom nutrients | 20 |
| An amount logged, in the food's basis | More than 0 and at most 100,000 |
| A body weight | 20 to 500 kg |
| A height | 50 to 272 cm |
| An energy goal | 0 to 20,000 kcal |

## 2. Where things are

The five places of the tab bar, as approved in Phase 0:

| Place | Address | Holds |
| --- | --- | --- |
| Today | `/today`, with `?date=` for another day | The day: energy card, meals, water, nutrients ([§3](#3-today)) |
| Foods | `/foods` | The library: foods and meals, the member's and the household's ([§7](#7-foods-the-library)) |
| Log | `/log`, with `?date=` and `?meal=` | Add food ([§4](#4-add-food)) |
| Goals | `/goals` | The goal, presets, the weekly plan, body, and the way to calculation settings ([§10](#10-goals)) |
| More | `/more` | What Phase 0 put there, and a new section, "Food and units": Profile, Units, Meal types, Nutrients, Water containers ([§13](#13-settings)) |

Screens inside a place have a back link above the title, as Passkeys has inside More. A sheet (the log sheet, an entry, a water amount) rises over the screen it was opened from and returns to it.

## 3. Today

The day at a glance: what is left, then what has been logged. It is the approved sketch (`docs/design/t0.10-directions/c-category-standard.png`) with the parts the sketch did not reach.

From the top: the large title with the date stepper and the member's initial; the energy card; one card per meal type; the water card; the nutrients card; a row of day actions.

### 3.1 The title and the date

- The title is "Today" on today, "Yesterday" and "Tomorrow" on those days, and otherwise the weekday ("Saturday"). The date beside it is always shown ("Sat 28 Nov").
- The chevrons step one day. Pressing the date opens the iPhone's own date picker. On any day but today, a "Today" link returns.

### 3.2 The energy card

- **The ring** shows the energy left: the target minus what was eaten. Inside it, the number and "kcal left" (or kJ).
- **On target** (within 5% of the target, [§1.4](#14-goals-and-directions)): the ring is as full as the food makes it and the words are still "kcal left" until the target is passed.
- **Over**: the ring is full, and a second arc in the coach's amber laps it for the amount over, at most one more turn. Inside, the amount over and "kcal over". The number stays in ink.
- **No target** (no complete profile and no typed goal, [§12](#12-first-run-profile)): no ring. The card shows what was eaten as a plain number, and one line: "Set up your profile or type a goal to see what is left." with the way to each.
- **Beside the ring**, three rows: Goal (the day's energy target), Food (eaten), Water (drunk). Pressing Goal opens "How today's target is worked out" ([§11.5](#115-the-breakdown)).
- **The macro bars**: protein, carbs and fat, each "eaten / goal g". With no goal for a macro, the amount alone and an empty track. A bar never grows past its track; over is said in the words under it ("152 / 140 g").
- **The coach's line** at the foot ([§3.3](#33-the-coachs-line)).

### 3.3 The coach's line

Decided: fixed rules, one finding, and a suggestion from the member's own recent foods when one fits. The rules below are this project's own design, and their thresholds are Defaults. They are one pure function in the shared package (`coach.ts`), given the day and the member's recent foods, so they can be tested without a screen.

The line shows only when the day has a target and at least one entry. It gives **one** finding: the first of these that is true.

| # | When | Finding | Suggestion |
| --- | --- | --- | --- |
| 1 | Energy is over the target by more than 5% | "You are 180 kcal over today's target." | None |
| 2 | A shown nutrient with a goal read as a limit is over it. If several are, the one furthest over as a share of its limit | "Sodium is 400 mg over your limit." | None |
| 3 | At least half the energy target is eaten, and a shown nutrient with a goal read as a minimum is behind: the share of it still to go is more than 10 points larger than the share of energy still to go. Protein is looked at first, then the others in the member's order | "Protein is 48 g behind." | A food, if one fits |
| 4 | None of the above, and energy is within 5% of the target | "You are on target for today." | None |
| 5 | None of the above | No line | |

The suggestion for finding 3:

- It is drawn from foods the member logged in the last 30 days, each at the amount they last logged it.
- A food fits if that amount gives at least a quarter of what is still to go and its energy is no more than what is left.
- Of the foods that fit, the one that gives the most of the nutrient for its energy is named: "Your Greek yoghurt (170 g) has 17 g."
- If none fits, the finding stands alone.

What the line never does: suggest eating less of something already eaten, name a food the member has not logged, comment on a day's worth as a judgement, or use more than one sentence for the finding and one for the suggestion.

On a day before today the finding is in the past tense and there is no suggestion ("You were 180 kcal over the target."). On a day after today there is no line.

### 3.4 Meals

- One card per meal type the member has not hidden, in their order. A hidden meal type with entries on the day still shows on that day.
- The card's header: the meal type's name, its energy for the day, and "+", which opens Add food for that meal and day.
- Each entry is a row: the food's name, the amount as logged under it ("60 g", "1 medium"), and its energy on the right. A brand, when the food has one, follows the amount.
- A logged meal ([§9.3](#93-logging-a-meal)) is one row with the meal's name, "3 items" and its total energy. Pressing it opens its entries under it.
- An empty meal card shows its header alone.
- Pressing an entry opens the entry sheet ([§3.5](#35-the-entry-sheet)).

### 3.5 The entry sheet

For an entry already logged. It shows the food's name and brand and the entry's nutrients, and lets the member change:

- the amount and the unit or portion, with the energy and macros updating as they type;
- the meal type;
- a note on this entry (the entry's own note; it is never the food's note).

Rules:

- An entry is a snapshot. Its numbers come from the food as it was when logged. Changing the amount recomputes from the entry's own snapshot, never from the food as it is now.
- When the food still exists and the member can see it, the sheet links to it. When it has since been edited, deleted or made private, the entry is unchanged and the sheet does not say so.
- "Delete" removes the entry at once, and a band at the foot of the screen offers "Undo" for five seconds. Undo sends the same entry again with its own ID.
- Entries of a logged meal are each edited and deleted the same way. "Delete all" on the meal's row removes the group, with the same Undo.

### 3.6 Water

A card under the meals.

- The total drunk on the day, and the water goal when the member has set one ("36 of 64 fl oz"), with a bar. With no goal, the total alone.
- Quick-add buttons, one per container in the member's order, at most three on the card; the rest are under "More". A button says the container's name and size. Pressing it logs one, at once, and the same Undo band appears.
- A member with no container sees one built-in button: 8 fl oz, or 250 ml when their water unit is metric.
- "Other amount" opens a sheet with one field, in the member's water unit.
- Pressing the total opens the day's water entries, each with its time, amount and container, to change or delete.
- A container that counts as less than all water ([§13.5](#135-water-containers)) adds its counted amount to the total. The factor is applied once, when the entry is logged; changing the container later changes no entry.

Water entries have existed since Phase 0; T1.12 adds containers and the goal.

### 3.7 Nutrients

A card under water, for the nutrients the member has chosen to show beyond energy and the three macros (fibre, sugars and sodium for a new member).

- Each is a row: its name, the amount eaten, and against a goal the words of [§1.4](#14-goals-and-directions) with a bar. With no goal, the amount alone.
- "All nutrients" opens a screen listing every nutrient for the day, the member's custom ones included, in the settings order, each with its amount and goal.
- A day with no entries shows the card with dashes.

### 3.8 Day actions

A row at the foot of the day:

- **Copy from another day.** A sheet: the day to copy from (yesterday first), and which of its meals (all, to begin with). "Copy" adds those entries to the day on screen, with their notes. It adds and never replaces. Water is not copied. Sent twice, it copies once.
- **Goal for this day** opens the goal editor for this one day ([§10.2](#102-editing-a-goal)).

### 3.9 Today's states

Beyond [§1.1](#11-states), Today's mock draws: a new member with nothing logged and no profile; nothing logged, with a target; a full day under the target; on target; over the target; a limit passed; a minimum behind, with and without a suggestion; a day in the past; a day in the future; a logged meal, closed and open; water with no goal, part of the way, and reached; and each energy unit.

## 4. Add food

Opened by the Log button, which suggests a meal from the time of day, or by a meal card's "+", which sets it. The meal and day it will log to are shown at the top and can be changed there.

### 4.1 Which meal is suggested

Each meal type may have a usual time. The suggested meal is the one whose usual time is the latest that is not after now. Before the earliest usual time, it is the earliest. A meal type with no usual time is never suggested. A new member's four meal types: Breakfast 06:00, Lunch 11:00, Dinner 17:00, and Snack with no time (Default). The time is the phone's own.

### 4.2 Before anything is typed

A search field with "Scan" beside it, and under it three lists the member switches between:

| List | Holds |
| --- | --- |
| Recent | Foods and meals the member logged in the last 30 days, the most recent first, each once, with the amount last logged. At most 50 |
| Favourites | Foods and meals the member starred, by name |
| Meals | The member's meals and the household's |

Under them, "New food" opens the food editor ([§8](#8-food-editor)).

- Pressing a row opens the log sheet ([§5](#5-the-log-sheet)), filled with the amount last logged.
- A recent food that has since been deleted, or made private by another member, is not listed.
- Empty lists say what would fill them ("Foods you log will show here.").

### 4.3 Searching

- From two characters, the library is searched as the member types: their own foods first, then the household's. Meals whose names match are listed with them.
- Under the library results, "Search online for 'oat milk'". Online providers are asked only when the member presses it or the keyboard's Search key, never on each keystroke.
- Online results come in a section per provider (Open Food Facts, USDA), each naming its source. Each provider loads and fails alone: one that is down says so in its own section and does not hide the other's results or the library's.
- Each result shows name, brand, and energy for its basis ("per 100 g"). Pressing one opens the log sheet.
- **Looking saves nothing.** A provider's food becomes a food in the library only when the member logs it or presses "Save to my foods". It is then the household's, like any new food, and logging the same product again finds the same food.
- No result anywhere: "Nothing found for 'x'." with "Search online" if not yet done, "Scan", and "New food" with the name filled in.

### 4.4 Add food's states

Beyond [§1.1](#11-states): each list empty and full; searching the library; library results with none; online results loading; one provider down beside one with results; both down; no result anywhere; and offline, where the library on the phone can be searched and logging says it needs a connection.

## 5. The log sheet

One sheet for every food, wherever it was found. It is built to be finished with one thumb.

- **The food**: name, brand, and its mark (Yours, Household, Private, or the provider's name for a food not yet saved). A star makes it a favourite; starring a provider's food saves it first.
- **The amount**: a number field and a unit picker. The picker offers the food's portions, the default one first, then its basis unit and the other units of the same kind:

  | The food's basis | Units offered beside its portions |
  | --- | --- |
  | A mass ("100 g") | g, oz |
  | A volume ("250 ml") | ml, fl oz, cup, tbsp, tsp |
  | A count ("1 bar") | The basis alone |

  Mass never converts to volume: the app does not know densities.
- **First amount**: the amount last logged for this food; else one of its default portion; else its basis amount.
- **What it comes to**: energy, protein, carbs and fat for the amount, updating as it changes, and under them "All nutrients".
- **The meal and the day**, as set in Add food, changeable here.
- **The food's note**, read-only, when it has one. **A note for this entry**, optional.
- **"Log"**. The sheet closes and Today shows the entry. A provider's food is saved and logged by the one press.

Rules: the amount must be more than zero; a field that is wrong says so under itself; a failed save keeps the sheet open with everything typed.

States drawn: a food with portions; a food with only a basis; a count food; a provider's food with nutrients unknown; saving; could not save; offline.

A meal's log sheet is in [§9.3](#93-logging-a-meal).

## 6. Scanning a barcode

T1.17 first checks what iOS Safari offers for reading a barcode and records the choice. The behaviour is the same whichever reader is used.

- The camera is asked for only when the member presses "Scan". The screen shows the camera with a frame, "Type the number" under it, and a way to turn the phone's light on where the browser allows.
- It reads the barcodes found on food: EAN-13, EAN-8, UPC-A and UPC-E. The picture never leaves the phone.
- **Looking the number up**, in this order: the member's own foods with that barcode (those they wrote themselves first, then the most recently changed); then the household's; then Open Food Facts.
- **One match** opens the log sheet.
- **Several of the member's own or the household's** are listed to choose from.
- **"Other sources"** on the log sheet compares the matches from every provider side by side without scanning again: source, name, brand, energy, protein, carbs and fat. Where the serving is a known mass or volume they are compared per 100 g or 100 ml; otherwise each keeps its own basis, labelled. A nutrient a source does not state shows as unknown. Choosing one uses it in the log sheet. Looking saves nothing.
- **No match**: "No food found for 0 12345 67890 5." with "Scan again", "Search by name", and "New food", which opens the editor with the barcode filled in.
- **No camera, or permission refused**: the screen says how to allow it in the iPhone's settings, and "Type the number" works as it always does.

States drawn: asking for the camera; scanning; looking up; one match; several matches; other sources, with one source down; no match; permission refused; offline.

## 7. Foods: the library

The Foods place. A member's foods and meals, and the household's.

- Two lists, **Foods** and **Meals**, switched at the top.
- A search field, and a filter: All, Yours, Household, Favourites.
- Each row: name, brand, energy for its basis, and its mark. No row names another member (Decided).
- Order: by name. With a search, the member's own first, then the household's.
- "New food" and "New meal" at the top of their lists.
- Pressing a row opens the food or the meal: its nutrients, portions and note, with "Log", the star, and either "Edit" and "Delete" (the member's own) or "Make my own copy" (the household's).

Rules:

- **Private.** A food or meal marked private is seen by its creator alone. The owner of the install and admins do not see it.
- **Making a household food private** takes it out of every other member's library, favourites and recent list, and its name out of the maker's household meals as other members see them ([§9.2](#92-the-meal-editor)). Their diary entries are untouched, because an entry is a snapshot; an entry no longer links to it.
- **Deleting a food** asks first and says what happens: "Your diary keeps what you logged. This food leaves 2 of your meals." It is removed from the member's own meals. In another member's meal it becomes an item that is no longer available ([§9.2](#92-the-meal-editor)).
- **Editing a household food** changes it for everyone from then on. Entries already logged do not change.

States drawn, beyond [§1.1](#11-states): a new member's empty library; each filter; a search with no result; a household food opened by a member who did not make it; a private food.

## 8. Food editor

For a new food, the member's own food, or a copy of a household one. One screen, top to bottom:

| Part | Fields | Rules |
| --- | --- | --- |
| What it is | Name; brand (optional); barcode (optional, digits) | A name is required |
| Basis | "Nutrients are for": an amount and a unit. Grams, millilitres, or a thing the member names ("bar", "slice"), with its plural ("bars") | The basis is what the label uses: 100 g, 250 ml, 1 bar. Changing the basis of a saved food asks first, because its portions are stated against it |
| Nutrients | Energy; protein, carbs, fat; then "More nutrients": the member's shown nutrients first, then the rest by group, then their custom nutrients | Energy is required. Every other field may be left blank, and blank means unknown ([§1.3](#13-numbers-and-units)). None may be negative. Energy is typed in the member's energy unit |
| Portions | Each a name, its plural, and how much of the basis it is: "packet" is 150 g of a 100 g basis; "bottle" is 500 ml; for a count basis, "box" is 6 bars. One may be the default. A plural is filled in with a guess ("slice", "slices") until the member types their own, for a name the guess gets wrong ("medium", "medium") | A portion of a mass basis is a mass, of a volume basis a volume. At most 20. Removing a portion leaves entries logged with it as they are |
| Note | Plain text, up to 2,000 characters | Shown read-only on the log sheet. Seen by the household unless the food is private |
| Sharing | "Private": off for a new food | Off means the household sees it ([Decided](implementation-plan.md#decisions)). The line under it says who sees the food either way |

- **The energy check.** When energy and all three macros are typed, and the energy differs from 4 kcal per gram of protein and of carbs and 9 per gram of fat by more than a fifth and by more than 20 kcal, a notice says so: "These macros come to about 310 kcal. Check the label." It never blocks saving: labels round, and fibre and alcohol are counted differently (Default).
- **Saving** shows each problem on its own field and scrolls to the first.
- **A provider's food** opened for editing is saved as the member's food first. It keeps its source, so the same product is not saved twice.
- **"Delete"** is at the foot, for a saved food, and follows [§7](#7-foods-the-library).

States drawn: new and empty; filled, with two portions; a problem on a field; the energy check; changed elsewhere; leaving with unsaved changes; offline.

## 9. Meals

A meal is a named group of foods the member eats together, logged in one go.

### 9.1 A meal

Its name, its note, its items with their amounts, and its totals for energy and macros. The totals are worked out from the items as they are now.

### 9.2 The meal editor

- **Name** (required), **note**, and the **Private** switch, as for a food.
- **Items.** "Add food" opens the same search as Add food, without online providers' unsaved results: an item is a food in the library. Each item has an amount and a unit or portion, set as on the log sheet. Items can be reordered and removed.
- **A meal inside a meal.** "Add meal" lists the meals the member can see. A meal may hold meals to a depth of three and never itself, directly or through another. The editor does not offer a meal that would break either rule, and the server refuses one.
- **A private food in a household meal.** Saving says: "This meal holds a private food. The household will see that the meal holds a food they cannot open." with "Make the meal private" and "Share anyway". In a meal another member made, an item the member cannot open is shown as "No longer available" with no name: its name, amount and nutrients stay its maker's, also when a household food is made private after it went into a household meal (Decided, the owner's decision of 7 Dec 2026, after the T1.23 review).
- **An item that is no longer available** (its food or meal was deleted, or made private by another member) is shown as such, adds nothing to the totals, and is skipped when the meal is logged. The editor offers to remove it.
- **Editing a meal** changes what it logs from then on. Entries already logged do not change.

### 9.3 Logging a meal

The meal's log sheet shows its items and totals, and asks:

- **How much of it**: a number, 1 to begin with. A half logs every item at half its amount.
- **The meal type and the day.**

"Log" adds one entry per food, every food inside an inner meal included, each once. They are logged together or not at all, and a request sent twice logs once. On Today they are one row under the meal's name ([§3.4](#34-meals)).

States drawn: a meal with three foods; a meal holding a meal; the depth refused; an item no longer available; a private food in a household meal; the log sheet at one and at a half; saving; offline.

## 10. Goals

The Goals place. What the member is aiming at, and where each number comes from.

### 10.1 The screen

| Card | Shows |
| --- | --- |
| Today's goal | Energy, the three macros, water, and any other nutrient goals; and one line saying where it comes from: "Your goal since 1 Dec", "From your weekly plan: Training day", or "Set for today only". "Edit" |
| Presets | The member's saved goals by name, each with its energy. "New preset" |
| Weekly plan | Off, or the seven days with the preset each uses. "Edit" |
| Body | The latest weight and its day, with "Update"; the goal weight |
| How the target is worked out | The formula, activity level and goal mode in one line each, leading to calculation settings ([§11](#11-calculation-settings)) |

### 10.2 Editing a goal

- **Energy** is either **Calculated** (the energy target of [§11](#11-calculation-settings), shown with its number) or **a number the member types**, which is used as it is.
- **Macros** in one of two modes:
  - *Grams*: protein, carbs and fat as typed.
  - *Percent*: three shares of the day's energy target that add to 100. The grams they come to are shown beside them, at 4, 4 and 9 kcal per gram.
- **Other nutrients**: a goal for any nutrient, the member's custom ones included. Its direction is the nutrient's own ([§13.4](#134-nutrients)).
- **Water**: an amount for the day, in the member's water unit, or none.
- **From when**: "From today" (the usual), or "Just this day" when opened from a day on Today.

Rules:

- **A goal is dated.** A change applies from the day it names. Earlier days keep the goal they had.
- **Which goal a day uses**: the goal set for that one day if there is one; else the weekly plan's preset for that weekday, when a plan is on; else the latest goal that applies on or before that day.
- **A new member's goal** (Default): energy Calculated; macros by percent, protein 20, carbs 50, fat 30, which sit inside the Acceptable Macronutrient Distribution Ranges of the US Dietary Reference Intakes (Institute of Medicine, 2005); no water goal; no other goals. It is a place to start, and the screen says so.
- When energy is Calculated and the profile is not complete, the goal has no energy number and the screen says what is missing, with the way to add it.

### 10.3 Presets

A preset is a named goal with the same fields ("Training day", "Rest day").

- "Use from today" makes it the member's goal from today.
- Editing a preset changes the days that use it through the weekly plan from today on. A goal that was made from a preset keeps its own numbers.
- Deleting a preset the weekly plan uses asks first. Those weekdays go back to the member's usual goal.

### 10.4 The weekly plan

- Seven days, Monday first, each set to a preset or to "Usual goal".
- A start date, and on or off. A member has one plan.
- While it is on, a day it gives a preset uses that preset. A goal set for one day still wins.
- Turning it off leaves past days as they were.

### 10.5 Body

Decided: weight is kept as dated entries.

- **Weight.** "Update" opens a sheet with one field, in the member's weight unit, for today. Saving again on the same day replaces that day's weight. The energy target for a day uses the latest weight on or before that day, so a new weight never moves an earlier day's target.
- **Goal weight**, optional. It is shown here and used by nothing in Phase 1. The pace is the goal mode's ([§11.3](#113-goal-mode)), not this.
- A weight history, a chart, and changing an earlier day's weight arrive with Check-in in Phase 2, on the same entries.

### 10.6 Goals' states

Beyond [§1.1](#11-states): a new member with no profile; the default goal; a typed energy goal; each macro mode, and percentages that do not add to 100; a goal for one day; presets empty and full; a preset in use being deleted; the weekly plan off, on, and changing Tuesday; and no weight yet.

## 11. Calculation settings

How the Calculated energy target is worked out. It is one pure function in the shared package (`energy.ts`, T1.13), used by the server for the day and by this screen for the live breakdown, so the two always agree. The formulas are published ones, implemented from their publications and tested against hand-worked cases. The steps, names and limits around them are this project's own.

A change here applies from today. Earlier days keep the settings they had.

### 11.1 Resting energy

| Formula | Needs | Notes |
| --- | --- | --- |
| Mifflin-St Jeor | Weight, height, age, sex | The default for a member of 18 or over |
| Revised Harris-Benedict | Weight, height, age, sex | |
| Oxford (Henry) | Weight, age, sex | The only one offered under 18 |
| Katch-McArdle | Weight, body fat | Offered, and says a body-fat figure arrives with measurements in Phase 2 |
| Cunningham | Weight, body fat | The same |

Age is worked out from the birth date on the day in question. A formula whose inputs are missing gives no number and says which input it needs.

### 11.2 Activity level

Resting energy times a multiplier. The five levels and their multipliers are the widely published physical-activity factors; the names and descriptions are this project's own (Default).

| Level | Multiplier | Described as |
| --- | --- | --- |
| Mostly sitting | 1.2 | A desk or school day, little exercise |
| Lightly active | 1.375 | On your feet some of the day, or exercise once or twice a week |
| Active | 1.55 | Exercise three to five days a week |
| Very active | 1.725 | Hard exercise most days |
| Extremely active | 1.9 | A physical job and training as well |

A new member starts at Mostly sitting, and the screen says to choose the level that includes their exercise, because Phase 1 counts exercise nowhere else.

### 11.3 Goal mode

Decided. One of:

| Mode | Change to the day's energy |
| --- | --- |
| Maintain | None |
| Lose gently | −10% |
| Lose steadily | −20% |
| Gain gently | +5% |
| Gain steadily | +10% |
| Custom | A percentage the member types, from −25% to +15% |
| Weekly weight change | A weight a week, in the member's weight unit: up to 1 kg a week down, up to 0.5 kg a week up. Turned into a daily amount at 7,700 kcal per kilogram, divided by 7 |

- Gain steps are smaller than loss steps on purpose.
- 7,700 kcal per kilogram is the long-used rule of thumb for the energy in a kilogram of body weight (Wishnofsky, 1958). The screen calls the result an estimate, not a promise.
- The words are plain ones. "Cut" and "bulk" are not used.

### 11.4 The safety floor

A target that the goal mode would put too low is raised to the floor.

| Setting | The floor |
| --- | --- |
| Standard (the default) | The higher of the member's resting energy and a fixed minimum: 1,200 kcal for female, 1,500 kcal for male |
| Custom | A number the member types. The standard figure stays on screen beside it |
| Off | No floor. The standard figure stays on screen, with a line that very low targets carry health risks |

- When the floor moves the target, the breakdown says so and names which figure did it: "Raised from 1,380 to your resting energy, 1,520."
- A member who gave no sex has the lower fixed minimum.
- A goal the member typed is used as it is. When it is under the standard floor, the goal editor and Today's breakdown say so plainly, and do not change it. Under 18 it is raised ([§11.6](#116-members-under-18)).
- The fixed minimums are the figures commonly given in general dietary guidance. T1.13 cites the source it implements them from, and the spec is corrected if that source gives different figures.

### 11.5 The breakdown

"How today's target is worked out", shown live on this screen and opened from Today's Goal row. Numbered lines, each with its result, and each opening to show the formula and the numbers that went in:

1. Resting energy, with the formula's name and the weight, height and age used.
2. Activity, with the level and multiplier.
3. Goal mode, with the change.
4. Safety floor, only when it moved the target.
5. Today's target.

When the day's goal did not come from the calculation, the breakdown says what set it instead ("You typed this goal", "From your weekly plan: Training day") and still shows the calculation under it for comparison. The line that set the final number is marked.

### 11.6 Members under 18

Decided. For a day on which the member is under 18:

- The formula is Oxford (Henry), using its band for ages 10 to 18. The other formulas are listed and not offered. Under 10 no formula target is given; a goal can be typed.
- Goal mode offers Maintain, Gain gently, Gain steadily, a custom gain, and a weekly gain. The loss modes are listed and not offered.
- The safety floor is Standard and cannot be changed. A typed goal under the floor is raised to it, and the screen says so. Under 10 no floor applies, since its fixed minimum is an adult's, and a typed goal is used as typed (Decided by the owner, 2 Dec 2026).
- One line says why, wherever something is not offered: "Some choices open when you turn 18. Until then the target is set to keep you fuelled while you grow."
- Nothing is hidden, nothing about weight is hidden, and no screen is different otherwise.
- On the member's 18th birthday the choices open. Nothing changes until the member changes it.
- The rule is in the shared function and checked by the server on every save, not only by the screen.

### 11.7 Calculation settings' states

Beyond [§1.1](#11-states): the default; each formula, with one whose input is missing; each goal mode, with the custom and weekly fields at their limits; the floor moving a target, in each of its three settings; a member under 18; a member with no sex given; and a profile not complete.

## 12. First-run profile

Decided: offered once, can be skipped.

After signing up, and after the passkey prompt Phase 0 already shows, one screen: "A few things to work out your energy target."

| Field | Notes |
| --- | --- |
| Birth date | The iPhone's date picker |
| Sex | Female, Male, or "Rather not say". One line under it: "Used only by the energy formulas." |
| Height | In the member's height unit |
| Weight | In the member's weight unit. Becomes the first weight entry, dated today |
| Activity level | The five levels of [§11.2](#112-activity-level) |

- The member's time zone is taken from the phone and saved with the profile.
- "Save" shows the target it comes to, with "How this is worked out", and then Today.
- "Not now" goes to Today. Nothing is asked again; Today's energy card and Goals say how to finish it ([§3.2](#32-the-energy-card)), and their links lead back to this screen, which keeps what is saved and counts the weight already kept when its field is left empty. More, Profile has no weight field, so it cannot finish a target that lacks one (found at the T1.24 gate).
- Any field may be left out. Without a birth date, height or weight, or with "Rather not say", there is no Calculated target until a goal is typed, and the screen says which is missing.
- Everything here can be changed later under More, Profile ([§13.1](#131-profile)) and Goals, Body.

States drawn: empty; filled; the target shown; a field out of range; a member under 18; saving; could not save.

## 13. Settings

Under More, in a section "Food and units". Each is a screen inside More with a back link.

### 13.1 Profile

Birth date, sex, height, and the time zone. Changing one changes the energy target from today, and the screen says so before saving.

### 13.2 Units

Decided: a new member starts with the US set. Each is chosen on its own.

| What | Choices | A new member's |
| --- | --- | --- |
| Body weight | lb; kg; st and lb | lb |
| Height | ft and in; cm | ft and in |
| Water | fl oz; ml; l | fl oz |
| Energy | kcal; kJ | kcal |
| First day of the week | Sunday; Monday | Sunday (Default) |
| Dates | "2 Dec 2026"; "Dec 2, 2026" | "2 Dec 2026", as the Phase 0 screens show them (Default) |

- Food amounts are not a setting: a food is logged in its own basis, its portions, or the other units of the same kind ([§5](#5-the-log-sheet)).
- Changing a unit changes what every screen shows and no stored value. The fluid ounce and the cup are the US customary ones.
- The weekly plan is always listed Monday first; the first day of the week is for calendars and, later, reports.

### 13.3 Meal types

- The list in the member's order, each with its usual time. Reorder, rename a custom one, set or clear the time, hide or show.
- The four built-in ones (Breakfast, Lunch, Dinner, Snack) can be hidden and given a time, and not renamed or deleted.
- "New meal type": a name and an optional usual time.
- **Deleting a custom one.** With no entries, it goes at once. With entries, the screen says how many and offers "Move them to…" another meal type, which keeps every entry and its numbers, or "Delete them too", which says it cannot be undone. Hiding is offered first, as the choice that loses nothing.

### 13.4 Nutrients

- **Shown on Today**: which nutrients, and in what order. Energy and the three macros always show. The rest are listed by group, with a switch each.
- **Direction**, per nutrient: Minimum, Maximum or Target, with one line each saying how Today will read it ([§1.4](#14-goals-and-directions)). "Use the usual" returns a nutrient to its built-in direction.
- **Custom nutrients**: a name and a unit (g, mg or µg). A custom nutrient can be given an amount on any food the member edits, a goal, a direction and a place on Today. They are the member's own: another member does not see them, on a household food or anywhere else.
- Deleting a custom nutrient asks first. It leaves Today, goals and the food editor; amounts already logged are not shown again.

### 13.5 Water containers

- The list in the member's order: name, size in the member's water unit, and what it counts as.
- "Counts as": 100% for water. A lower share is for a drink that should count as less than its volume. It is applied once, when a drink is logged ([§3.6](#36-water)).
- The first three are the quick-add buttons on Today.
- Deleting a container leaves the entries logged with it.

### 13.6 Settings' states

Beyond [§1.1](#11-states), each screen draws: its default for a new member; a change being saved; and for meal types the delete sheet with entries, for nutrients a limit and a custom nutrient, for units kilojoules and the metric set, for containers an empty list.

## 14. Not in Phase 1

Things the reference product's food pages describe, or a member might expect, that Phase 1 does not build. None is a bug in Phase 1.

| Thing | When |
| --- | --- |
| Adaptive energy target from weight history; measured resting energy; body fat and the two formulas that need it | Phase 2 |
| Weight history, charts, reports, trends, exports, CSV import | Phase 2 |
| Exercise, earning energy back, different targets on training and rest days by rule | Phase 3. The weekly plan with presets covers fixed training and rest days now |
| Other food providers; recipes from Recipeflare | Phase 4 |
| Blood alcohol and caffeine estimates | Phase 5 |
| Logging by photo, voice or a picture of a label | Phase 6 |
| Meal plans, allergens, NFC tags, national catalogues, Open Food Facts contribution | Phase 7, or the phase its plan gives it |
| Logging offline | Phase 3, for workouts alone (Decided, 21 Dec 2026: [§53](#53-logging-with-no-connection)) |
| A goal as a band with a lower and an upper number | Not planned. "Target" with its 5% either way stands in for it; the owner can ask for a band at the design gate |
| Suggested goals for individual nutrients from guidelines | Not planned for Phase 1. A member types the goals they want |
| Markdown in notes | Not planned. Notes are plain text |
| Family sharing | Dropped by the owner on 1 Dec 2026 |

## 15. The plan's open questions

The implementation plan's [§13](implementation-plan.md#13-open-questions) asks that its questions touching Phase 1 be answered here.

- Questions 1 to 9 and 12 were settled on 30 Nov 2026. Those that shape Phase 1 are built into this spec: 7 (reading offline only, [§1.1](#11-states)), 8 (the household sees a new food unless it is private, [§7](#7-foods-the-library)) and 9 (iPhones, [§6](#6-scanning-a-barcode)).
- Questions 10, 13 and 14 belong to Phase 2, Phase 4 and the owner. Question 11 (Drizzle 1.0) and 15 (done) change no screen. None touches Phase 1.
- `PRODUCT.md`'s undecided point about teenage members is settled ([§11.6](#116-members-under-18)).
- Two things the plan lists as not verified stay with their tasks, which check before choosing: what iOS Safari offers for reading a barcode (T1.17), and the providers' current terms and limits (T1.9).

## 16. What this changes in the plan

Recorded in the implementation plan in this pull request.

- **A new table, `weight_entries`** (Decided): private, one member's weights by day. Built by T1.7 with its policy entry, matrix case, repository and routes. The energy target takes the weight for a day from it.
- **`meal_types.default_time` may be empty**, so Snack is never suggested by the clock ([§4.1](#41-which-meal-is-suggested)).
- **A food's nutrients other than energy may be unknown** ([§1.3](#13-numbers-and-units)); T1.8 decides how the columns hold that.
- **A meal's item may outlive its food** as an item that is no longer available ([§9.2](#92-the-meal-editor)); T1.11 decides how the row holds that.
- **`coach.ts`** joins the shared package's modules ([§3.3](#33-the-coachs-line)), built with Today (T1.15) and drawn from fixtures in T1.2.
- **The goal modes, the under-18 rule and the activity levels** are given to T1.13.
- **The first-run profile** is drawn in T1.5 and connected in T1.19, as the plan already has it; it now also takes the first weight.

## What was read

The reference product's public feature pages, on its documentation site, on 2 Dec 2026: the feature index; daily calorie goal; meals; nutrition summary; water intake; custom food form; food database manager; food search; goals; searching; calculation settings; nutrient display settings; preferences; user settings. They were read for what the product does. No text, name, threshold of its own design, image or layout was taken from them, its repository was not opened, and the two pages that list its schema were not read.

Where this spec and that product do the same thing, it is because the build plan asks for the same behaviour: a suggested meal by time of day, portions as multiples of a label's basis, barcode sources compared without saving, entries as snapshots, goal directions, presets and a weekly plan, a safety floor. Where the behaviour is a matter of design, this project's own is used and marked: the coach's line, the goal modes and their steps, the limits on a weekly change, the under-18 rule, the activity levels' names, the energy check in the food editor, the 5% reading of "on target", and every cap.

## 17. Phase 2: how this part is read

10 Dec 2026. Task T2.2 of the [Phase 2 plan](phase-2-plan.md). Sections 17 to 36 say how each Phase 2 screen behaves: Check-in, Trends, importing, the export and the adaptive target. The mock tasks (T2.9 to T2.12) draw from them, the server tasks (T2.5 to T2.8, T2.14, T2.16 and T2.17) hold their rules, and the owner's review of the mocks (T2.13) sends its changes back here.

They were written from the Phase 2 plan as amended on 10 Dec 2026 for a fresh start (no history is imported, and the app keeps its address), whose sections 4 to 10 fix what the server holds, from `PRODUCT.md`, `apps/web/DESIGN.md`, sections 1 to 16 above, and the owner's answer of 10 Dec 2026. Where this part and the plan differ on what a server holds, the plan wins and this part is wrong; [§36](#36-what-this-changes-in-the-phase-2-plan) lists what this part adds to the plan.

**Decided**, **Default** and words in quotation marks mean what they mean in Phase 1 (the top of this document). The design gate for these Defaults is T2.13.

### 17.1 Decisions

Made by the owner on 10 Dec 2026. All but the last two are the Phase 2 plan's [section 11](phase-2-plan.md#11-decisions-for-the-owner), approved with the plan; the fresh start came later that day and amended the plan; the last was asked for this spec.

| Decision | Choice | Where it shows |
| --- | --- | --- |
| Where Check-in and Trends live | Check-in is a section of Today, under Water, with a row for each thing the member has turned on: weight on, the rest off. Trends takes Goals' place in the tab bar; Goals moves under More and stays one tap from Today's energy card. Both placements are drawn in T2.9 before anything is connected | [§19](#19-where-things-are-in-phase-2), [§20](#20-check-in-on-today) |
| Vitals with no judgement | No range, colour or warning on a reading. The app is a record | [§18.4](#184-a-record-not-advice), [§23](#23-vitals) |
| Paced breathing | Not in Phase 2. A plain timer and typed sessions | [§26](#26-mindfulness) |
| Charts | This app's own components, drawn as SVG | [§30.3](#303-reading-a-chart) |
| Importing | A member brings in a CSV file of their own, with the mapping from its columns made on screen. A mapping can be saved in the install; this repository names no column of another product's export. Nobody imports for another member | [§31](#31-importing) |
| Imported foods | Private to the member who imported them. They can share one afterwards | [§31.4](#314-review) |
| Photos in the export | Left out unless ticked | [§32](#32-export) |
| The adaptive target under 18 | Not offered | [§33](#33-the-adaptive-target-and-a-measured-resting-energy) |
| A fresh start | No history is brought from the household's old instance, which never worked well enough to hold one. There are no ten sampled dates and no move: the app stays on the address it has. The gate is a week of this app's own use | [§31](#31-importing), [§34](#34-the-gate-and-the-address) |
| Check-in under 18 | Fasting is listed and not offered under 18, with the one plain line. Photos, measurements, vitals, mood, mindfulness and sleep are offered to every member. Body fat estimates stay adults only, as the plan says | [§18.5](#185-members-under-18), [§24](#24-fasting) |

## 18. Rules every Phase 2 screen follows

[Section 1](#1-rules-every-screen-follows) holds on every Phase 2 screen: its states, days, numbers, and whose things. This section adds what Phase 2 needs.

### 18.1 States

Beyond [§1.1](#11-states):

| State | What the member sees |
| --- | --- |
| A job at work | What it is doing and how far it has got ("Reading your file", "Imported 1,200 of 4,212"). The member can leave the screen; the job goes on, and the screen picks it up when they return |
| A job waiting for the member | What it waits for and the button that answers it ("Review your import") |
| A job that failed | What failed in plain words, what was and was not written, and "Try again" where trying again can help |
| Needs a connection | For what is never saved on the phone (Trends, photos, importing, the export): one card saying so, in place of the content |

Deleting a check-in row removes it at once and offers "Undo" for five seconds in the band at the foot, as deleting a diary entry does ([§3.5](#35-the-entry-sheet)). Undo sends the same row again with its own ID. A photo is the exception ([§28](#28-progress-photos)).

### 18.2 Days and times

- A check-in row belongs to a day the phone chose ([§1.2](#12-days)). Opened from Today, a sheet logs to the day on screen.
- A row that has a time takes the phone's time now when it is logged on today, and asks for one on any other day. The time can always be changed.
- A fast and a sleep session are spans between two moments. The member types them as the phone's local times; they are stored as moments and shown in the phone's zone as it is when read. A length is always the time between the two moments, so a night that crosses a clock change is as long as it really was.
- **Nothing in Check-in is logged ahead.** A sheet opened on a day after the phone's today says the day has not come yet and offers nothing to save; a time later than now is refused (Default). The diary's planning rule ([§1.2](#12-days)) stays the diary's. The server cannot know the phone's today, so it refuses only a day more than one day after its own UTC date, which no time zone can reach honestly.

### 18.3 Units

Three settings join Units ([§13.2](#132-units)), each chosen on its own. A new member's are the US set (Decided for Phase 1's units, and carried here).

| What | Choices | A new member's | Stored as |
| --- | --- | --- | --- |
| Tape measurements | in; cm | in | Centimetres |
| Temperature | °F; °C | °F | Celsius |
| Blood glucose | mg/dL; mmol/L | mg/dL | mg/dL |

- Muscle mass and bone mass follow the body weight unit. Height keeps its own.
- Glucose converts at glucose's molar mass, 180.16 g/mol (1 mmol/L is 18.016 mg/dL). T2.4 cites the source it takes the figure from.
- Shown to (Default): a weight, a length, a percentage and a temperature to one decimal place; glucose whole in mg/dL and to one decimal place in mmol/L; heart rate, blood pressure, oxygen saturation, steps and kilocalories whole. Nothing is rounded before it is stored.
- A length of time is shown in hours and minutes ("7 h 40 min"), never as a decimal.
- A custom category's unit is a label. Nothing in it is converted.

### 18.4 A record, not advice

Decided for vitals, and carried by this spec to the whole of Check-in (Default for the rest):

- No reading has a colour, a range, an arrow that means good or bad, or a word like "high", "normal" or "poor". A change is said as a plain number with its sign ("−0.6 lb").
- A fast, a mood, a night's sleep and a photo get no comment, praise or warning. A fast that passes its target says "Target reached", and that is the only such word.
- The coach's line on Today ([§3.3](#33-the-coachs-line)) reads food alone in Phase 2. Nothing in Check-in feeds it.
- There are no streaks, badges or reminders, and the app sends no notification.

### 18.5 Members under 18

For a day on which the member is under 18, beyond [§11.6](#116-members-under-18):

| Thing | Under 18 | By |
| --- | --- | --- |
| Fasting | Listed in Check-in's settings and not offered. A fast cannot be started, typed or imported | Decided, 10 Dec 2026 |
| Body fat estimates | Not offered. The figure can be typed | The plan, §6.1 |
| The adaptive target | Listed and not offered | Decided (the plan's decision 9) |
| A measured resting energy in place of the formula | Listed and not offered: under 18 the formula is fixed ([§11.6](#116-members-under-18)). The reading itself can be logged | Default |
| Everything else in Check-in, Trends, importing and the export | As for anyone | Decided, 10 Dec 2026 |

- Wherever something is not offered, the one line of §11.6 says why. Nothing is hidden, and weight, measurements and photos are not treated differently.
- Each rule is in the shared package and checked by the server on every save, not only by the screen.
- On the member's 18th birthday the choices open. The importer refuses a fast on a day the member was under 18, and says so at review.

### 18.6 Whose things

Everything in Phase 2 is the signed-in member's own. Check-in has no household part. Two things are the install's and hold nobody's data: a saved mapping ([§31.3](#313-mapping)), and the food library's household foods, which an import does not add to (Decided).

### 18.7 Size caps and ranges

Each guards against a typo or an abusive request. None is a health rule, and none is shown as one: a number outside its range says "Check this number", not that it is unhealthy. The task that builds each adds it to `LIMITS`. All are Defaults; those the plan's §5 already names are marked.

| Thing | Cap or range |
| --- | --- |
| Measurement categories, archived ones included | 30 (the plan) |
| Readings of one kind on one day | 50 (the plan) |
| Mood entries on one day | 50 (the plan) |
| Tags on a mood entry; tags in a member's own list; a tag's length | 10 (the plan); 30; 30 characters |
| Sleep sessions ending on one day; stage spans in a session | 10; 500 (the plan) |
| An import file; rows in one import | 25 MB; 200,000 (the plan) |
| Imports a member has that are not finished, failed, cancelled or undone | 1 |
| A tape measurement | 1 to 300 cm |
| Body fat; body water | More than 0 and under 100% |
| Muscle mass; bone mass | 1 to 300 kg; 0.1 to 20 kg |
| A measured resting energy | 300 to 10,000 kcal |
| Steps | 0 to 200,000 |
| Resting heart rate | 20 to 250 beats a minute |
| Blood pressure | Systolic 40 to 300, diastolic 20 to 200, and systolic above diastolic |
| Blood glucose | 10 to 1,000 mg/dL |
| Oxygen saturation | 50 to 100% |
| Body temperature | 25 to 45 °C |
| A custom number; a custom text | Between −1,000,000 and 1,000,000; 200 characters |
| A custom category's unit label | 12 characters |
| A fast; its target | More than 0 and at most 30 days; 1 to 168 hours |
| A mindfulness session | 1 to 1,440 minutes |
| A sleep session | More than 0 and at most 24 hours |
| A note on any check-in row | 2,000 characters, as elsewhere |

## 19. Where things are in Phase 2

Decided: Check-in on Today, Trends in the tab bar, Goals under More. This changes [§2](#2-where-things-are).

| Place | Address | Holds |
| --- | --- | --- |
| Today | `/today` | As before, with the Check-in section under Water ([§20](#20-check-in-on-today)), and a "Goals" link in the energy card's header |
| Check-in's own screens | Under `/check-in/`: `weight`, `measurements/:kind`, `vitals/:kind`, `fasting`, `mood`, `mindfulness`, `sleep`, `photos` | A history for each thing, opened from its sheet or its row. Each has a back link to Today (addresses are a Default) |
| Foods, Log | As before | |
| Trends | `/trends`, a section's table at `/trends/:section` | [§30](#30-trends) |
| More | `/more` | Three new sections. **Goals**: one row to `/goals`, whose screens and addresses do not change. **Check-in**: What to show, Measurement categories, Mood tags ([§29](#29-check-in-settings)). **Your data**: Import, Export ([§31](#31-importing), [§32](#32-export)). Units gains its three settings ([§18.3](#183-units)) |

- **Goals from Today.** The energy card's header gains "Goals" on its right, which opens `/goals`; that is the one tap. The Goal row still opens the breakdown, and "Goal for this day" still opens the goal editor. Inside Goals, back links lead to where the member came from: Today or More.
- **Both placements were drawn** (T2.9), so the owner could choose at the design gate with both in hand. The owner passed the gate on 11 Dec 2026 (T2.13) with the placement above, as decided; the other one (Goals kept in the tab bar, Trends under More, Check-in as one row opening a screen for the day) is not built. T2.18 connects the card on Today; T2.20 puts Trends in the tab bar and Goals under More.

## 20. Check-in on Today

A card under Water and above Nutrients, titled "Check-in". It keeps Today a glance: one row per thing, words and a number, no chart.

### 20.1 The rows

One row for each thing the member has turned on ([§29.1](#291-what-to-show)), in their order. A new member has Weight alone. A row shows its name, what the day holds, and opens its sheet or screen when pressed.

| Row | With nothing on the day | With something |
| --- | --- | --- |
| Weight | "Add", and under it the last weight and its day ("Last: 182.4 lb, Mon 7 Dec") | The day's weight |
| Measurements | "Add" | The names of what was logged ("Waist, body fat"); more than three reads "Waist, hips and 2 more" |
| Vitals | "Add" | The latest reading with its time ("118/76 at 07:40"), and "and 2 more" when there are others |
| Fasting | "Start a fast" | On today, a fast in progress: "13 h 20 min of 16 h". Otherwise the fasts that started on the day: "16 h 40 min" |
| Mood | "Add" | The latest entry's mood word, and the count when more than one ("Good · 2 entries") |
| Mindfulness | "Add" | The day's minutes ("15 min") |
| Sleep | "Add" | The sleep that ended on the day ("7 h 40 min"), and the count when more than one session |
| Photos | "Add" | "1 of 3" |

Rules:

- A row's value is plain ink ([§18.4](#184-a-record-not-advice)).
- A thing that is turned off but has something on the day on screen still shows its row on that day, as a hidden meal type does.
- A fast in progress shows on today's Today whichever day it started on, and counts on. The time gone is to the minute and is worked out from the start time each time the screen is drawn.
- "Set up Check-in" at the foot of the card leads to What to show. It is the only thing on the card when every row is turned off.
- On a day after today the card shows its rows with nothing to add ([§18.2](#182-days-and-times)).
- Under 18 the Fasting row is never shown.
- The card's rows arrive in one answer for the day, apart from Today's own. If it does not arrive, the card alone shows the error state and the rest of Today stands.
- Check-in for today and the six days before is saved on the phone, as Today is. Photos are not.

### 20.2 Check-in's states on Today

Beyond [§1.1](#11-states): a new member's card with Weight alone and nothing logged; Weight logged; every row on and empty; every row on and full; a fast in progress, before and past its target; a turned-off thing with something on the day; the card failing alone; a day in the past; a day in the future; every row turned off; a member under 18; offline, with every "Add" turned off.

## 21. Weight

Built on the weight entries of Phase 1 ([§10.5](#105-body)). Phase 2 adds the history, and changing or removing an earlier day's weight.

- **The sheet**: one field in the member's weight unit, or two for stones and pounds, for the day it was opened on. Saving again on a day replaces that day's weight. "Delete" removes it, with Undo.
- **The history** (`/check-in/weight`): at the top, the weight chart of Trends for the last 90 days ([§30.2](#302-the-sections)), with "See in Trends". Under it every weight, the newest first, grouped by month: the day, the weight, and the change from the entry before it as a plain signed number. Pressing one opens the sheet for that day. "Add for another day" opens the iPhone's date picker, then the sheet.
- **Changing an earlier weight** changes the energy target of the days that used it, which are the days from it until the next weight. The sheet says so in one line before saving on any day but today. This is the rule of §10.5 seen from the other side: a target is worked out, never stored.
- The Body card on Goals keeps "Update", which opens the same sheet for today, and gains "History". The goal weight stays there.
- The first-run profile's weight is the first entry in the history.

States drawn: the sheet empty, filled, with stones and pounds, and out of range; the history with one weight, with many, and empty; changing an earlier day, with its line; changed elsewhere; offline.

## 22. Measurements

### 22.1 The kinds

Built in, each taken once a day. A member turns on the ones they want ([§29.1](#291-what-to-show)).

| Kind | Shown in |
| --- | --- |
| Neck, waist, hips, chest, upper arm, thigh | The tape unit |
| Body fat, body water | Percent |
| Muscle mass, bone mass | The body weight unit |
| Resting energy (measured) | The energy unit |
| Steps | A whole number |

After them come the member's own categories ([§29.2](#292-measurement-categories)).

### 22.2 The sheet

One sheet for the day, listing every kind the member has turned on, each with a field.

- A field holds the day's value when there is one. Under an empty field, the last value and its day ("Last: 34.5 in, 3 Dec").
- "Save" writes every field that changed, together or not at all. A once-a-day kind saved again on a day replaces that day's value.
- Clearing a field that held a value and saving removes that day's reading (Default). The button then reads "Save and remove 1".
- Each kind has "History" beside it. A note can be added to a reading from its history, not from this sheet (Default), which keeps the sheet to one field a row.
- A category taken several times a day shows the day's readings with their times and "Add another".
- Steps are typed. Nothing else uses them in Phase 2: activity is still the level the member chose ([§11.2](#112-activity-level)).

### 22.3 Estimating body fat

Beside the body fat field, "Estimate". It opens a sheet:

- **The method**, one of two, each named by what it uses and where it comes from: "From tape measurements (Hodgdon and Beckett, 1984)" and "From body mass index (Deurenberg, Weststrate and Seidell, 1991)".
- **What goes in**, listed with each value and the day it is from: height and sex from the profile, age on the day, and the latest weight, neck, waist and hips on or before the day, as the method needs. Hips are used for a female member only.
- **Something missing** is named, with the way to add it. With "Rather not say" for sex, neither method is offered and the sheet says both need it.
- A tape measurement or weight more than 30 days older than the day gets one line ("Your waist is from 2 Oct. Measure again for a closer estimate.") and is still used (Default).
- **The result**, to one decimal place, with one line: "An estimate. Methods like this can be several points out." Then "Use as today's body fat", which fills the field; it is saved with the sheet, with its method.
- An estimate is a reading like any other from then on. It is not worked out again when a later measurement changes.
- In the history and in Trends an estimated figure is marked "Estimated" and a typed one is not.
- Under 18 "Estimate" is listed and not offered ([§18.5](#185-members-under-18)).

Once a body fat reading exists, Katch-McArdle and Cunningham ([§11.1](#111-resting-energy)) use the latest on or before the day. The breakdown names the figure and its day. Before one exists they say "Needs a body fat reading", with the way here; that replaces §11.1's note about Phase 2.

### 22.4 A kind's history

`/check-in/measurements/:kind`: the kind's chart for the last 90 days with "See in Trends", then every reading, the newest first: the day, the time when it has one, the value, "Estimated" where it is, and the note. Pressing one opens it to change the value, the note or the day, or delete it. "Add for another day" as for weight. A text category has no chart.

States drawn: the sheet with one kind and with many; a value out of range; a field cleared; the estimate sheet with everything present, with something missing, with an old measurement, with no sex given, and under 18; a custom number, a custom text, and a category taken several times a day; a history full and empty; changed elsewhere; offline.

## 23. Vitals

This project's own short list: resting heart rate, blood pressure, blood glucose, oxygen saturation, body temperature. Each is a reading with a time, several a day.

- **The sheet** lists the vitals the member has turned on. Each has "Add reading" and, under it, the day's readings with their times.
- **A reading**: the value, a time, and a note. Blood pressure is two fields read as one ("118 / 76"), and needs both.
- Pressing a reading opens it to change or delete.
- **No judgement** (Decided): what was typed is shown as typed. No colour, range, average-with-a-verdict or word about the number, here, in the history or in Trends.
- Where vitals are turned on, one line says what the app does with them: "FitnessFlare keeps these readings for you. It does not interpret them." (Default).
- **A vital's history** (`/check-in/vitals/:kind`) is as a measurement's ([§22.4](#224-a-kinds-history)), with each day's readings together.

States drawn: one vital on and empty; several on with a day's readings; adding a blood pressure with one number missing; glucose in each unit; temperature in each unit; a reading on another day asking for its time; a history; offline.

## 24. Fasting

A fast is a start, an end and a target length. One is open at a time. Not offered under 18 (Decided).

### 24.1 Starting

"Start a fast" opens a sheet:

- **Started**: now, or an earlier time. Not a later one.
- **Target**: the member's usual target to begin with (16 hours for a new member, Default); the steps 12, 14, 16, 18, 20 and 24 hours; "Other", in whole hours; or "No target". The steps and the usual target are this project's own.
- "Start". The Fasting row on Today then counts.

Starting while a fast is open is not offered: the row and the screen show the open one. If two phones start at once, the second is told a fast is already under way and shows it.

### 24.2 A fast in progress

Pressing the row opens the fast:

- The time gone, in hours and minutes, and the target ("13 h 20 min of 16 h"), with a plain bar. It is worked out from the start time, so it is right after the phone has slept, and it updates each minute. No seconds are shown (Default).
- When it started, and when the target will be reached ("Reaches 16 h at 11:40").
- Past the target: "16 h 40 min. Target reached at 11:40." The bar is full and the count goes on until the fast is ended.
- **"End fast"**: now, or an earlier time after the start.
- **"Change"**: the start time and the target.
- **"Delete"**, with Undo.

There are no stages, zones, tips or warnings, and nothing is sent to the phone when the target is reached.

### 24.3 History and past fasts

`/check-in/fasting`: every fast, the newest first: the day it started, its length, and its target ("16 h 40 min of 16 h"). No fast is marked as failed or short. Pressing one opens it to change its times, target or note, or delete it. "Add a past fast" takes a start and an end.

Rules: a fast ends after it starts and is at most 30 days long; a fast belongs to the day it started; fasts are not checked against each other for overlap (Default), beyond the one that is open; a note is optional.

States drawn: no fast; the start sheet with each kind of target; in progress, early and near the target; past the target; no target; ending at an earlier time; an end before the start refused; a second start met by the open fast; the history full and empty; under 18, where the settings row says it is not offered; offline, where the count goes on and "End fast" is turned off.

## 25. Mood

An entry is a time, a mood, an energy level, tags and a note. Any may be left out, but not all. Several a day.

- **Mood**, five buttons, each a number with its word: 1 "Very low", 2 "Low", 3 "Okay", 4 "Good", 5 "Very good".
- **Energy**, the same way: 1 "Drained", 2 "Tired", 3 "Steady", 4 "Energetic", 5 "Full of energy".
- The scales, the words and the choice of words over faces are this project's own (Default). A face would add a look the design does not have, and the words have to suit a teenager and an adult alike.
- **Tags**: the member's list, shown as buttons that switch on and off; at most 10 on an entry. A new member's list (Default, this project's own): Work, School, Family, Friends, Exercise, Outdoors, Rest, Travel, Unwell, Stress. "Edit tags" leads to Mood tags ([§29.3](#293-mood-tags)).
- **A note** and **the time** ([§18.2](#182-days-and-times)).
- "Save" with nothing chosen and nothing typed says an entry needs at least one of them.
- Under the form, the day's entries with their times. Pressing one opens it to change or delete.
- An entry keeps its tags as words. Renaming or removing a tag from the list changes no entry.
- **History** (`/check-in/mood`): by day, the newest first, each entry with its time, words, tags and note.

States drawn: empty; only a mood; everything filled; nothing chosen; a day with three entries; ten tags reached; a tag on an entry that is no longer in the list; the history; offline.

## 26. Mindfulness

A session is a length in minutes, a kind (Meditation, Breathing, Other) and a note. Typed in afterwards, or timed.

### 26.1 Typing a session

Minutes, kind, the time it started and a note. The Mindfulness row on Today sums the day's minutes.

### 26.2 The timer

A plain timer (Decided: no paced breathing).

- **Before**: a length, from 5, 10, 15 and 20 minutes or one the member types, or "No set length"; and the kind.
- **Running**: the time gone, and the time left when there is a set length; "Pause" and "End". Nothing else is on the screen.
- The time is worked out from the clock, not counted in ticks, so it is right after the phone has slept. The screen is kept awake while the timer runs where the browser allows it.
- **At the set length** the timer stops itself and the screen says the session is done. A single soft tone plays, made by the app with no sound file, unless the member has turned it off on this screen (Default). T2.19 checks on an iPhone, installed to the home screen, whether the tone plays and whether the screen stays awake; where either does not, the timer says so before it starts instead of failing silently.
- If the phone was locked or the app left past the set length, the session is its set length.
- **"End"** early, or with no set length, makes a session of the time gone, to the nearest minute. Under one minute it asks: "Save 1 minute" or "Discard".
- **Then** the session is shown, filled in, to add a note to and save. Nothing is saved before that.
- A running timer is kept on the phone only. Opening the app again finds it. It is not on the server and not on another device.
- Offline, the timer runs, and the session waits on that screen with what was timed until there is a connection to save it. That is a form kept open, not logging offline.

### 26.3 History

`/check-in/mindfulness`: sessions by day, the newest first, each with its time, length, kind and note; change or delete.

States drawn: typing a session; the timer before, running with and without a set length, paused, and done; ended under a minute; the tone turned off; a timer found again after leaving; could not save; the history; offline.

## 27. Sleep

A session is a bedtime and a wake time, with a note. A nap is a session of its own.

- **The sheet**: bedtime and wake time, each a day and a time, and a note. Opened from a day on Today, the wake day is that day, and the bedtime's day is the day before when its time is later than the wake time. The times begin as those of the member's last session, or 23:00 and 07:00 for a first one (Default).
- The length is shown as the times change ("7 h 40 min").
- **Rules**: the wake time is after the bedtime, not later than now, and at most 24 hours after it. A session belongs to the day the member woke, in the phone's zone.
- A session that overlaps another gets a line saying which ("This overlaps your sleep from 23:10 to 06:50.") and can still be saved (Default).
- **On Today** the row shows the total of the sessions that ended on the day.
- **Time asleep** is the whole span for a typed session. A member does not type time awake or stages (Default).
- **A night with stages**, which only an import brings: its screen shows time asleep and awake, the minutes of light, deep and REM sleep, and the night as a strip of its spans, with the same figures as a table under it. The stages are named in words and by position in the strip, not by colour alone. They cannot be edited; the bedtime, wake time and note can, and changing either time removes the stages, which the sheet says before saving.
- **History** (`/check-in/sleep`): by the day woken, the newest first: bedtime, wake time, length; a day with several sessions lists each and their total.

States drawn: the sheet for a first session and with the last session's times; a nap; a wake time before the bedtime; a session over 24 hours; an overlap; a night with stages and one without; changing the times of a night with stages; a day with two sessions; the history; offline.

## 28. Progress photos

Three poses for a day: front, side and back. The member's alone, always (the plan's §6.6).

- **A day's photos**, opened from the row: three places, each named. An empty one has "Add", which opens the iPhone's own chooser, to take a photo or pick one.
- **Adding**: the photo is sent, with its progress shown, then appears. Sending needs a connection and can be cancelled. A failure leaves the place empty with what went wrong and "Try again". The types taken are JPEG, PNG and HEIC as the iPhone sends it (T2.7's check passed, 10 Dec 2026). The largest is 20 MB, what the image service takes (set by T2.7).
- While the smaller copies are being made, or where the install cannot make them, the photo is shown as it was sent. The member sees no difference but speed.
- **Looking**: pressing a photo opens it across the screen, with "Replace" and "Delete".
- **"Replace"** and **"Delete"** ask first, because the old photo is removed for good: "Delete this photo? It cannot be brought back." There is no Undo here.
- **One line on the screen** says who sees them: "Only you can see your photos. They are left out of an export unless you tick them."
- **All photos** (`/check-in/photos`): the days that have any, the newest first, each with its small copies in pose order.
- **Compare**: a pose, and two days that have it, side by side at the same size, the earlier on the left, each under its date. The days begin as the first and the latest. That is all of comparing (Default): no slider, overlay or outline.
- **Never saved on the phone.** With no connection the places say "Photos need a connection." and nothing is drawn. The count on Today's row is saved; the pictures are not.
- The app offers no way to share or post a photo, and no photo appears on any other screen, in Trends or to any other member, the owner and admins included.
- Offered to every member (Decided, 10 Dec 2026).

States drawn: a day with none, with one of three, with all; sending, with progress; could not send; a type not taken; too large; a photo opened; replace and delete asking; all photos, full and empty; compare with two days, and with only one day to choose; needs a connection.

## 29. Check-in settings

Under More, in the section "Check-in".

### 29.1 What to show

- The eight rows of [§20.1](#201-the-rows), each with a switch, in the member's order, moved with the up and down buttons Phase 1's lists use. A new member has Weight on and the rest off (Decided).
- **Measurements** opens to its kinds, each with a switch, the member's own categories after the built-in ones. Turning Measurements on for the first time turns on Waist and Body fat (Default).
- **Vitals** opens to its five, each with a switch, and the line of [§23](#23-vitals). Turning Vitals on for the first time turns on Resting heart rate and Blood pressure (Default).
- **Fasting** opens to the usual target. Under 18 it is listed, cannot be turned on, and carries the line of [§18.5](#185-members-under-18).
- Turning something off hides its row and deletes nothing. Its history stays reachable from Trends and comes back with the switch.

### 29.2 Measurement categories

The member's own things to measure, at most 30.

- **New**: a name; a unit, which is a label and may be empty; a number or text; once a day or several times a day.
- The unit, the type and how often are set when a category is made and are shown, not changed, afterwards. The name, the order and whether it is archived can change.
- **Archive** takes a category out of the sheet and keeps its readings and history. It can be brought back. It is offered first, as the choice that loses nothing.
- **Delete** asks first: "Its 42 readings will no longer be shown." They are not shown again, as with a deleted custom nutrient ([§13.4](#134-nutrients)).

### 29.3 Mood tags

The member's list, in their order: add, rename, remove, reorder; at most 30. Changing the list changes no entry already logged. "Use the starting list" puts the ten of [§25](#25-mood) back beside the member's own.

### 29.4 Settings' states

Beyond [§1.1](#11-states): a new member's What to show; everything on; Measurements and Vitals opened; Fasting under 18; categories empty, full, at the cap, and one archived; a delete asking; mood tags at the cap.

## 30. Trends

The Trends place: what the member's own numbers have done over a range. One range, one section under another, each chart with its table. It is designed for a phone and is this project's own layout.

### 30.1 The screen and the range

- **The range**, at the top: 7 days, 30 days, 90 days, Year, All, and "Custom", which takes two dates. A named range ends on the phone's today. Trends opens on 30 days (Default), and on the range last used while the app stays open.
- A custom range is at most ten years; "All" starts at the member's first row of any kind.
- **"Compare"**, a switch beside the range ([§30.4](#304-comparing)).
- **The sections**, each a card, in the fixed order of [§30.2](#302-the-sections). A section shows only when the range has something for it. The member does not reorder or hide them (Default); what is not logged is not there.
- **A card**: the section's name; a headline in words and one number; the chart; "Show as table".
- **Nothing in the range**: one card: "Nothing logged in these 30 days.", with the next longer range to try.
- **Changing the range** keeps what is on screen, dimmed, until the new answer arrives. The screen is never blank between two ranges.
- Each section loads and fails alone. One that fails shows the error state in its own card and hides nothing else.
- **Needs a connection.** Trends is not saved on the phone in Phase 2.

### 30.2 The sections

A day with nothing logged is a gap, never a zero, and is left out of every average (Default). An average says how many days it is over.

| Section | Chart | Headline | Notes |
| --- | --- | --- | --- |
| Energy and macros | A bar a day for energy, with that day's goal as a quiet stepped line. Under it, three smaller charts, protein, carbs and fat, each in its fixed colour against its goal | "2,140 kcal a day, over 28 days logged" | In the member's energy unit. The goal line is the goal each day really had. A day with no goal has a bar and no line |
| Nutrients | Bars a day for one nutrient, picked from those the member shows, custom ones included, against its goal | The average, read by the nutrient's direction in the words of [§1.4](#14-goals-and-directions) | The picker remembers the last one chosen while the app stays open |
| Water | A bar a day against that day's goal | The average a day | In the member's water unit |
| Weight | Each weight as a point, and a smoothed line through them. The goal weight as a quiet line when it is set and within the chart | The latest weight, and the change in the smoothed line across the range ("−2.4 lb in 30 days") | The smoothed line at a day with a weight is the mean of the weights in the seven days ending on it (Default, this project's own). The axis fits the weights and does not start at zero. The adaptive target does not use this line ([§33](#33-the-adaptive-target-and-a-measured-resting-energy)) |
| Measurements and vitals | One kind, picked from those with anything in the range: a line with points. A kind taken several times a day: each day's mean as the point, with a bar from that day's lowest to highest. Blood pressure: a bar a day from the mean diastolic to the mean systolic | The latest reading and its day | An estimated body fat is a hollow point, a typed one solid. A text category has a table and no chart. No range band or line of any kind is drawn behind a vital (Decided) |
| Sleep | A bar a day woken, the total of its sessions. A night with stages is stacked by stage | The average a night, over the nights logged | The stages are told apart by pattern and order as well as colour, and are named in the table |
| Mood and energy | Two small charts, one each: the day's mean as a line with points, on a scale of 1 to 5 with the scale's end words at its ends | The average of each, as a number to one decimal place | No word is put on an average |
| Fasting | A bar a fast, with a mark at its target | How many fasts, and their average length | Not shown under 18, where there is nothing to show |
| Mindfulness | A bar a day of minutes | The total, and on how many days | |

**Long ranges** (Default): up to 90 days a bar or point is a day. Beyond that and up to two years it is a week, the mean of that week's logged days, a week beginning on the member's first day of the week ([§13.2](#132-units)); beyond two years it is a month. Weight, measurements and vitals keep every reading as a point up to a year, then the same weeks and months. The server answers a row a day whatever the range; the phone groups them, and the table is always by day.

### 30.3 Reading a chart

The house style is the plan's §7.3, written into `apps/web/DESIGN.md` by T2.11. What it means for behaviour:

- **Under a finger.** Pressing or dragging along a chart marks the nearest day and shows its date and value in the line above the chart, where the headline was. Lifting the finger returns the headline. No box floats over the chart.
- Dragging along a chart does not scroll the page sideways, and dragging up or down on it still scrolls the page.
- **From a keyboard**, the chart takes focus as one thing and the arrow keys move the mark a day at a time.
- **Axes**: at most three lines across, with their values; the first, middle and last dates along the foot.
- **Colour**: the accent for the member's own values, a quiet line for a goal, the three macro colours for the macros and nothing else. Everything a colour says is also said by shape, position or words.
- **Motion**: a chart is drawn at once. Nothing animates in a way that delays reading it, and nothing moves when the phone asks for reduced motion.
- **Spoken**: to a screen reader a chart is one image with a summary in a sentence or two ("Energy, last 30 days. On average 2,140 kilocalories a day over 28 days logged, against a goal of 2,200. Lowest 1,650 on 3 Dec, highest 2,900 on 28 Nov."), followed by "Show as table", which holds every value.
- A summary describes; it does not judge ([§18.4](#184-a-record-not-advice)). Against a goal it uses the words of §1.4 and no others.

### 30.4 Comparing

With "Compare" on, each headline gains the same figure for the range of the same length just before, and the difference: "2,140 kcal a day · 2,230 in the 30 days before · −90".

- The difference is a signed number in plain ink. No arrow or colour says whether it is good.
- The chart does not change: the earlier range is not drawn over it (Default).
- With nothing logged in the earlier range: "Nothing logged in the 30 days before."
- "Compare" is not offered on "All", which has no range before it.

### 30.5 Tables and CSV

"Show as table" opens the section's table (`/trends/:section`, with the same range):

- A row a day, the newest first, with the section's columns; for a section with a picker, the kind picked. A foot row with the averages or totals the headline uses.
- Values are in the member's units, rounded for display.
- **"Download CSV"** saves the section's file for the range, in this app's own format (the plan's §7.4 and §8.1): this app's column names, ISO dates, stored units named in the header, full precision. One line says so: "The file holds exact values in grams, millilitres and kilocalories." Its name says what and when (`fitnessflare-energy-2026-11-11-to-2026-12-10.csv`).
- The download needs a connection. On an iPhone it goes to Files through Safari's own download, which T2.20 checks from the installed app as well.

### 30.6 Trends' states

Beyond [§1.1](#11-states) and [§18.1](#181-states): every section full at 30 days; a member who logs only food and weight; nothing in the range; each range, with weeks at a year and months at "All"; a custom range, and one over ten years refused; a range changing; one section failing beside the others; compare on, and with nothing before; each picker; blood pressure; a kind taken several times a day; estimated and typed body fat together; a night with stages among nights without; a day under a finger; a table, short and long; a text category's table; needs a connection.

## 31. Importing

Under More, Your data, "Import". A member brings a CSV file's rows into their own profile. Nothing is written before they have seen what will be (the plan's §8.3). The steps, the review and undo are this project's own design.

### 31.1 The Import screen

- "Import a file".
- The member's imports, the newest first: the file's name, what it held, when, and where it stands: Reading, Needs your answers, Ready to review, Importing (with how far), Done, Failed, Cancelled, Undone. Pressing one opens it at the step it is on.
- A member has one import at a time that is not finished ([§18.7](#187-size-caps-and-ranges)). While one is open, "Import a file" leads to it. Several files are brought in one after another.

### 31.2 Choosing a file

- **What it holds**: Diary, Water, Weight, Measurements and vitals, Sleep, Mood, Fasts, Mindfulness, or Foods.
- **The file**: one CSV, at most 25 MB, picked with the iPhone's own chooser. Where its first row is this app's own, what it holds is filled in. An export's zip is opened on the phone first and its files imported one at a time (Default).
- "Read file" sends it and starts the job. A file that is not CSV, is empty or is too large is refused there, with which.
- Under 18, Fasts is listed and not offered.

### 31.3 Mapping

Shown when the file is not wholly in this app's format. A file in the format goes straight to review.

- **Columns.** Each of the file's columns is a row: its header, its first three values so the member can tell columns apart (they are the member's own data, shown to them alone), and a picker: one of this app's fields for that kind of file, or "Leave out". A column whose header is one of this app's names or one of the plan's generic words is filled in; every other starts at "Leave out". Matching is by header only.
- **What the kind needs** is said at the top and marked when missing: a date for every kind; for a diary, a food's or a meal's name and energy; for weight, the weight; and so on, from the shared format. "Continue" waits for them.
- **Questions the file cannot answer**, asked only when they arise: the date order when it is unclear ("03/04/2026: 3 April or 4 March?"), the decimal mark, and the unit of each mapped column that has one (weight, lengths, energy, water, glucose, temperature).
- **Meal names** (a diary): each name in the file that is not one of the member's meal types is set to one of theirs or to "New meal type", up to the cap of 12. A name that matches is filled in.
- **A saved mapping.** When the install has any, "Use a saved mapping" lists them by name; choosing one fills the columns and answers. Headers it names that the file lacks are listed, and the rest still apply. The owner and admins also see "Save this mapping for the household", with a name; it keeps the header pairs and the answers and no value from the file. They can rename and delete saved mappings from the same list.
- A diary file with a total for each meal and no foods is imported as one entry a row, named after its meal, and the screen says that is what will happen.

### 31.4 Review

What will be written, before anything is.

- **Counts**: rows of each kind, and the days they span.
- **A sample**: the first ten rows as they will be stored, in the member's units.
- **Rows that cannot be imported**: how many, the first few with the reason for each in plain words (a date that cannot be read, a number out of range, a required value missing, text too long), and "Download these rows", a CSV of them with the reason added.
- **Days that already have something.** "38 of these days already have diary entries here. They will be skipped." with the switch "Add to those days as well". The same rule holds for every kind, by kind: a day that already has a weight, water, a reading of that kind, a mood entry, a sleep session, a fast or a mindfulness session is skipped for that kind unless the switch is on (Default; the plan states it for the diary). With the switch on, a once-a-day value already here is still kept and the file's is skipped, since undo could not put the old one back.
- **A range**: "Only days from" and "to", empty to begin with.
- **Foods** (a diary): "Also make a food for each different food (214)", off to begin with (Default). Imported foods are private (Decided), and the screen says so and that one can be shared afterwards from the food editor. A Foods file makes foods, private the same way.
- **Under 18**: fasts on days the member was under 18 are among the rows that cannot be imported.
- "Import" starts the writing. "Cancel import" ends the job and removes the file; nothing was written.
- A review left for seven days is cancelled and its file removed, and the Import screen says so (Default).

### 31.5 Importing and the result

- **Importing**: how many rows are written of how many. The member can leave. "Stop" ends the job after the rows already written, which stay and can be undone.
- **Done**: how many rows were written, skipped (with why: a day that had something, outside the range) and could not be imported; the first and the last day written, each a link to that day on Today, so the member can set what arrived beside the file (Default). "Undo this import".
- **Failed**: what failed in plain words for each code the job can end with, how many rows had been written, and "Try again", which starts a new import from the same file while the file is kept (seven days) and writes no row twice. "Undo this import" when anything was written.
- Imported rows look like any others everywhere in the app. An imported diary entry is a snapshot and links to a food only where the import made one.

### 31.6 Undo

"Undo this import" asks first: "Remove the 4,212 rows this import added? Rows you have changed since are kept." It runs as a job with its own progress, and ends with how many were removed and how many were kept because they had changed. Foods the import made are removed the same way; diary entries logged from them since are untouched, being snapshots. An undone import is marked Undone and can be imported again from its file while the file is kept.

### 31.7 What a file cannot do

- A cell is text or a number and is never run. Text is stored and shown as text, whatever it begins with.
- A row is one member's: a file has no way to name another member or a household food.
- A file's rows are never in the job's own record, in a log, or in an error shown to anyone but the member.

### 31.8 Importing's states

Beyond [§1.1](#11-states) and [§18.1](#181-states): no imports yet; choosing a file; a file refused; reading; mapping with everything matched, with a needed field missing, with the date question, with meal names, with a saved mapping that lacks two headers, and as the owner saving one; review clean; review with bad rows, with days that already have entries, with a range, and with foods; importing; stopped; done; done with one day; failed before anything was written and after; undo asking, running and done with rows kept; a review that ran out; under 18 with fasts; needs a connection.

## 32. Export

Under More, Your data, "Export". The member's whole profile as one zip (the plan's §7.5).

- **What it holds**, listed on the screen: a CSV for each kind of thing the member has logged, their foods and meals, and their goals and settings. It holds only what is theirs: a household food is in it only if they made it.
- **"Include progress photos"**, off (Decided), with how many there are.
- **"Make export"** starts the job. The screen says it can be left.
- **Ready**: its size, when it was made, and the day it will be removed, seven days on; "Download"; "Delete now", which asks first.
- **One at a time.** Making another replaces the one that is ready, and asks first.
- **Failed**: what failed, and "Try again".
- One line under "Download": "This file holds your data as plain text. Keep it somewhere you trust."
- Nothing is sent anywhere: the app has no email, and the member comes back for the file. Downloading needs a connection and a full sign-in; a read-only sign-in cannot make an export.

States drawn: nothing made; with photos ticked; making; ready; ready with one day left; replace asking; failed; removed after seven days; needs a connection.

## 33. The adaptive target and a measured resting energy

Two additions to calculation settings ([§11](#11-calculation-settings)). The estimate itself is the plan's §9 and this project's own; this section is how it is offered and explained. **It is offered in the app only after T2.16's trial has been shown to the owner** (the owner accepted it on 12 Dec 2026). With no imported history, the trial runs on invented histories made from a known expenditure (the plan's §9); it is looked at again on the owner's own days once there are eight weeks of them, which does not hold the gate. If the trial fails, the first setting stays out and §33.1 is withdrawn. A member who starts fresh gets no estimate for about four weeks, and the screen's count of days and weights ([§33.1](#331-energy-you-use)) is what tells them so.

### 33.1 Energy you use

A new choice above the goal mode, "Energy you use":

| Choice | Means |
| --- | --- |
| From the formula | Resting energy times activity, as in Phase 1. The default |
| From your food and weight | The estimate of the plan's §9, blended with the formula's figure |

- Under the second, what it has to go on, always shown: "Needs 20 logged days and 6 weights across 14 days in the last 28. You have 12 days and 3 weights." With enough: "Using 24 logged days and 9 weights."
- It can be chosen before there is enough. Until there is, the formula's figure is used and the breakdown says so.
- One line says what a logged day is: a day counts when its food comes to at least half of that day's resting energy.
- It is dated like every calculation setting: it applies from today, and earlier days keep what they had.
- The goal mode, the safety floor and a typed goal apply after it exactly as before.
- Under 18 it is listed and not offered (Decided).

### 33.2 The breakdown

With "From your food and weight" chosen, "How today's target is worked out" ([§11.5](#115-the-breakdown)) reads:

1. Resting energy, as before.
2. Activity, giving "The formula's figure".
3. "From your food and weight": the estimate. It opens to show the mean energy logged and over how many days, the weight trend as a change a week in the member's weight unit, and that change turned into energy at 7,700 kcal a kilogram.
4. "Used today": the blend, with how much of it is the estimate as a percentage, and, when it applied, "Held within 25% of the formula's figure."
5. Goal mode.
6. Safety floor, only when it moved the target.
7. Today's target.

With too little to go on, lines 3 and 4 are one line: "Not enough to go on yet. Using the formula's figure.", with what is needed. The screen calls every figure here an estimate. A past day's breakdown uses the 28 days before that day.

### 33.3 A measured resting energy

A switch, "Use my measured resting energy", off by default.

- On, a day uses the latest reading of the resting energy kind ([§22.1](#221-the-kinds)) from the 90 days before it, in place of the formula's. Line 1 of the breakdown then reads "Measured on 2 Nov", with the figure, and still opens to show the formula's for comparison.
- With no reading in those 90 days, the formula is used and line 1 says the measured figure has run out, with the way to add one.
- The switch names the reading it would use now, or says there is none yet and where to add one.
- Under 18 it is listed and not offered (Default, [§18.5](#185-members-under-18)).

### 33.4 States

Beyond [§11.7](#117-calculation-settings-states): the new choice at its default; chosen with too little to go on; chosen with enough; the blend held at 25%; a measured figure in use, run out, and none yet; both together; a member under 18; a past day.

## 34. The gate and the address

**The gate** (the plan's §10, amended for a fresh start) adds no screen. One member checks in for a week on a phone, reads the week back in Trends, brings a file in and undoes it, and takes their data out, with no workaround. What it leans on in this spec:

- Trends' charts agree with their tables, and a day in Trends equals that day on Today ([§30](#30-trends)): both read the same rows, and a table shows every value its chart draws.
- An import's result leads to the days it wrote ([§31.5](#315-importing-and-the-result)), and undo leaves them as they were ([§31.6](#316-undo)).
- The export holds what the member logged ([§32](#32-export)).

There are no ten sampled dates: nothing is compared with another product, and no screen names one.

**The address** does not change (Decided, 10 Dec 2026), so there is no move and nothing for a member to do. If the owner changes it later, each step a member then takes is on a screen Phase 0 built: signing in by password, adding a passkey, installing to the home screen.

## 35. Not in Phase 2

None is a bug in Phase 2.

| Thing | When |
| --- | --- |
| Oral care and symptoms; medication reports | Phase 5 |
| Anything synced from a wearable or a scale; sleep stages from a device | Phase 4, and Apple Health after Phase 7 |
| Exercise, and steps changing the energy target | Phase 3 |
| Paced breathing with patterns | Phase 7 if wanted (Decided) |
| Ranges, colours, warnings or advice on a reading; fasting zones | Not planned (Decided for vitals) |
| Reminders and notifications of any kind | Not planned for Phase 2 |
| Logging check-ins offline | Not built: Phase 3 logs workouts alone with no connection (Decided, 21 Dec 2026) |
| Trends saved on the phone | Not in Phase 2 |
| Typing sleep stages or time awake | Not planned. Stages come only from an import |
| Sharing a photo, or a photo anywhere but its own screens | Not planned |
| A nightly export | Phase 7 |
| Importing a zip whole, or files of other formats | Not planned for Phase 2 |
| Bringing history from the household's old instance | Not built: the owner chose a fresh start on 10 Dec 2026 |
| One member importing for another | Never: each member's data is theirs alone |

## 36. What this changes in the Phase 2 plan

What this part adds to or settles in the [Phase 2 plan](phase-2-plan.md), for the tasks that build it. It is recorded there in this pull request. Nothing here loosens a policy entry or adds a table.

- **Fasting under 18** (Decided) is refused by the server on every write of a fast and by the importer (T2.6, T2.14), from a rule in the shared package.
- **A measured resting energy under 18** is not used (Default); the under-18 rule in `energy.ts` holds it (T2.16).
- **Check-in is not logged ahead** ([§18.2](#182-days-and-times)): the check-in routes refuse a day more than one day after the server's UTC date (T2.5, T2.6, T2.7).
- **Undo after a delete** on check-in rows sends the row again with its own ID, so each create must accept a row that was deleted (T2.5, T2.6).
- **Ranges and caps** of [§18.7](#187-size-caps-and-ranges) join `LIMITS` and `measurements.ts` (T2.4).
- **`member_settings.settings`** also holds the member's mood tags, which measurement and vital kinds are on, and the timer's tone (T2.5, T2.6).
- **The skipped-day rule holds for every kind**, by kind, not only the diary ([§31.4](#314-review)) (T2.14).
- **One unfinished import a member**, and a review left seven days is cancelled by the daily sweep (T2.3, T2.14).
- **Trends answers a row a day**; weeks and months are grouped on the phone ([§30.2](#302-the-sections)), so the plan's routes stand (T2.8, T2.11).
- **Today's energy card gains a "Goals" link** (T2.9), which is the "one tap" of decision 6.
- **Sleep overlap** is said on the screen and not refused by the server (T2.6 is unchanged).

## What was read for Phase 2

No page of the reference product was read for this part. It was written from the Phase 2 plan, which read that product's public feature pages on 10 Dec 2026 and lists them (the feature index; check-in; measurements; reports; importing your data; sharing; calculation settings), and records what it took from them: that these features exist. Its repository was not opened, and the two pages that list its schema were not read.

Everything that is a matter of design in sections 17 to 36 is this project's own and marked where it is a Default: the Check-in card and its rows; the sheets and histories; every range and cap; the estimate sheet for body fat; the vitals list and its one line; the fasting targets and the absence of zones; the mood and energy words and the starting tags; the timer; how sleep is typed; the photo screens and comparing; the layout of Trends, its headlines, smoothing, long ranges, comparing and spoken summaries; the import's steps, review, skipped days and undo; the export screen; and how the adaptive target is offered and explained.

The two body fat methods are named from their publications, as the plan cites them.

## 37. Phase 3, strength: how this part is read

21 Dec 2026. Task T3.1 of the [Phase 3 plan](phase-3-plan.md). Sections 37 to 58 say how each screen of the plan's first half (3A) behaves: the exercise library, a workout and its sheets, routines, plans, timers, guided workouts, logging with no connection, Training on Today and under More, and training settings. The mock tasks (T3.9 to T3.11) draw from them, the shared package and server tasks (T3.4 to T3.8) hold their rules, and the owner's review of the mocks (T3.12) sends its changes back here. The second half (activities, zones, shoes, tests, programs, Training in Trends, the energy target, the workout importer and the export's new files) is T3.2's, and nothing here draws it.

They were written from the Phase 3 plan as approved on 21 Dec 2026, whose sections 4 to 8 fix what the server and the phone hold, from `PRODUCT.md`, `apps/web/DESIGN.md` and sections 1 to 36 above. Where this part and the plan differ on what a server holds, the plan wins and this part is wrong; [§58](#58-what-this-changes-in-the-phase-3-plan) lists what this part adds to the plan.

**Decided**, **Default** and words in quotation marks mean what they mean in Phase 1 (the top of this document). The design gate for these Defaults is T3.12. No new decision was asked of the owner for this part: everything it adds is a Default. **The owner passed that gate on 24 Dec 2026** ([the plan's §13](phase-3-plan.md#13-decisions-for-the-owner)): every screen approved as drawn, the programs to gain options for flexibility and skill level, and the 2024 Compendium's equivalents in [§73.1](#731-what-exercise-comes-to).

### 37.1 Decisions

Made by the owner on 21 Dec 2026, with the plan: its [section 13](phase-3-plan.md#13-decisions-for-the-owner). Those that shape this half:

| Decision | Choice | Where it shows |
| --- | --- | --- |
| Exercise pictures | Free Exercise DB's data is imported without its pictures. An exercise shows licensed pictures where it has them and this project's muscle diagram where it has none | [§41.2](#412-an-exercise) |
| Imported exercises are a catalog | Read by every member, written only by the import. Nobody edits one in the app | [§38.6](#386-whose-things), [§55](#55-exercise-library-and-credits-under-more) |
| Routines and plans | Each member's own. Nothing shares one | [§38.6](#386-whose-things), [§49](#49-routines), [§50](#50-plans) |
| Where Training lives | A Training card on Today, "Workout" beside food in Log, and a Training place under More. The other placement (Training in Foods' place in the tab bar) is drawn beside it in T3.9 before anything is connected | [§39](#39-where-training-is), [§40](#40-training-on-today) |
| No notification from a locked phone | Not in Phase 3. A timer is right when the phone is looked at again | [§44](#44-the-rest-timer), [§51](#51-timers) |
| What works with no connection | Workouts only. Food, water and Check-in need a connection to log, as before | [§53](#53-logging-with-no-connection) |
| Under 18 | Suggestions for the next set are offered at any age | [§38.5](#385-members-under-18) |

## 38. Rules every training screen follows

[Section 1](#1-rules-every-screen-follows) and [section 18](#18-rules-every-phase-2-screen-follows) hold on every training screen. This section adds what training needs, and says where a workout differs from everything built before it.

### 38.1 States

A workout is the one thing in the app that is written with no connection ([§53](#53-logging-with-no-connection)). So on the workout screen and its sheets, the Offline state of [§1.1](#11-states) does not turn a control off, and "Changed elsewhere" does not apply: a workout has no version to name. Beyond §1.1 and [§18.1](#181-states):

| State | What the member sees |
| --- | --- |
| Kept on this phone | A workout, or changes to one, that the server does not have yet: one quiet line saying so, on the workout and wherever it is listed. Nothing is turned off |
| Sending | The same line saying it is being sent. Nothing waits on it |
| Sent | The line goes. Nothing celebrates |
| Not sent, with a reason | For a workout the server refuses for a reason that will not pass: the reason in plain words and what the member can do. Everything typed stays |
| Sign in to send | The session has ended: the band's "Sign in again", and a line that the workout will be sent after |
| Came back different | A notice, once, when what the server holds is not what this phone sent ([§53.4](#534-when-a-workout-comes-back-different)) |
| A timer under way | The time, worked out from the clock, wherever the member returns to it |
| Needs a connection | For what the phone does not hold: making or changing a routine, a plan or an exercise, instructions and pictures never opened, history older than seven days. One line or one card, as §18.1 has it |

Every other training screen (the library, an exercise, routines, plans, history, settings) follows §1.1 unchanged: offline it shows what the phone has saved, with its writing controls turned off.

Removing a set or an exercise from a workout takes it away at once and offers "Undo" for five seconds in the band at the foot, as deleting a diary entry does. Deleting a whole workout, a routine or an exercise of the member's own asks first.

### 38.2 Days and times

- A workout belongs to the day it was started on, by the phone's calendar ([§1.2](#12-days)). One that runs past midnight stays on the day it started.
- **Nothing in training is logged ahead.** A workout cannot be started or typed for a day after the phone's today (Default; the server refuses only a day more than one day after its own UTC date, as it does for Check-in). A plan may put a routine on a future day; that is planning, and the day shows it with nothing to start.
- A workout's length is the time between its start and its end, both moments. While it is open the time gone is worked out from the start each time the screen is drawn, never counted in ticks.
- A set is **planned** until it is ticked, and **done** from the moment it is ticked. Only done sets count, anywhere.

### 38.3 Units

| What | Choices | A new member's | Stored as |
| --- | --- | --- | --- |
| Weights lifted | lb; kg | The pounds or kilograms of the member's body weight unit; pounds for stones and pounds (Default) | Kilograms |
| Distance | mi; km | mi (Default) | Metres |

- Weights lifted is a training setting ([§54](#54-training-settings)), chosen apart from the body weight unit: a member may weigh themselves in stones and lift in kilograms. Distance joins Units ([§13.2](#132-units)) now, because a set can have one, and the second half uses the same setting for a run.
- A weight lifted is shown with as many decimal places as it has, up to two ("225 lb", "102.5 kg", "1.25 kg"). Nothing is rounded before it is stored, so a weight typed in pounds reads back as typed.
- A set's distance has its unit beside the field: metres or kilometres for a member on kilometres, yards or miles for one on miles (Default). It is stored in metres either way.
- A set's time is typed and shown as minutes and seconds ("1:30"), and above an hour as hours, minutes and seconds.
- Volume ([§47](#47-records-and-the-estimated-maximum)) is shown whole, in the unit weights are lifted in.

### 38.4 A record and a suggestion, not a verdict

[§18.4](#184-a-record-not-advice) holds for training. What it means here:

- A set, a workout and a week get no praise and no warning. No workout is called good, hard or short; no day is called missed; nothing counts days in a row on these screens.
- **A record is said, once and quietly**: the word "Record" beside the set and in the workout's summary. Nothing bursts, flashes or plays.
- **A suggestion says what and why, in one line of numbers** ([§45](#45-suggestions)). It is never worded as an order or a judgement, and falling short of one is said as the numbers that were done.
- The level a source gives an exercise ("Beginner") is shown as the source's fact, in the exercise's details, and nothing in the app chooses or hides an exercise by it.
- Nothing here reads how a set felt. The optional effort number ([§43.2](#432-a-set)) is the member's own note: no word is put on it and nothing is worked out from it.
- The coach's line on Today reads food alone, as before. Training does not feed it in this half.
- `PRODUCT.md` holds: no hype, no "beast mode", nothing that assumes the member is an adult or wants to be bigger or smaller.

### 38.5 Members under 18

Everything in this half is offered to every member alike (Decided for suggestions, the plan's decision 11; Default for the rest): the library, workouts, routines, plans, timers, records, the estimated maximum, warm-ups and plates. The one line of [§11.6](#116-members-under-18) is not needed anywhere here. What the second half withholds under 18 is T3.2's to say.

### 38.6 Whose things

- **The catalog is nobody's.** An imported exercise carries no "Yours" or "Household" mark, cannot be edited or deleted by anyone in the app, and names its source instead of a person ([§41.2](#412-an-exercise)).
- **A member's own exercise** follows the food library's rule ([§1.5](#15-whose-things)): the household sees it unless it is marked private, it is marked **Yours** or **Household** (and **Private**), no screen says which other member made it, and on a household exercise the action is "Make my own copy".
- **Everything else is the member's alone** (Decided): their settings for an exercise, their routines, their plan, their workouts, their records. A household exercise shows a member only their own history of it.
- Workouts waiting on a phone are shown only to the member who logged them ([§53.5](#535-signing-out-and-another-member)).

### 38.7 Size caps and ranges

Each guards against a typo or an abusive request, and none is a health rule: a number outside its range says "Check this number", never that it is too much. Those the plan's §5 names are marked; the rest are Defaults, and T3.4 adds each to `LIMITS`.

| Thing | Cap or range |
| --- | --- |
| A member's own exercises, archived ones included | 500 (the plan) |
| Routines; exercises in one; planned sets on an exercise | 100; 30; 20 (the plan) |
| Exercises in a workout; sets in a workout | 40; 400 (the plan) |
| Workouts waiting on one phone | 20 (the plan) |
| Workouts open and not finished | 1 ([§42](#42-starting-a-workout)) |
| A plan's cycle | 1 to 8 weeks (the plan) |
| A weight lifted | 0 to 1,000 kg |
| Weight added to a bodyweight set, or taken off | Up to 500 kg either way |
| Reps in a set | 0 to 1,000 |
| A set's time; a set's distance | 1 second to 24 hours; more than 0 and at most 1,000 km |
| Effort | 1 to 10, whole |
| A rest | 0 seconds to 60 minutes |
| An exercise's weight step | More than 0 and at most 50 kg |
| A bar; a plate; plate sizes owned; pairs of one size | 0 to 100 kg; more than 0 and at most 100 kg; 20; 1 to 20 |
| A workout's length | More than 0 and at most 24 hours |
| A timer: rounds; one span of work or rest; steps; its whole length | 1 to 100; 5 seconds to 60 minutes; 50; 6 hours |
| The instructions of a member's own exercise | 5,000 characters |
| A note on a workout, an exercise in it, a routine, or a member's note on an exercise | 2,000 characters, as elsewhere |

## 39. Where Training is

Decided: the plan's decision 4, placement (a), with (b) drawn beside it at the design gate.

**Changed at the design gate (T3.12, 22 Dec 2026), Decided: placement (b), as each member's choice.** The owner chose Training in Foods' place in the tab bar as the default, and asked that each member may choose, since some may not track food at all. So the tab bar is Today, Training, Log, Trends, More for a member who has not chosen, and Today, Foods, Log, Trends, More for one who chose Foods. The choice is **More** > **Food and training** (`/more/food-and-training`): two choices, Training and Foods, each with a line saying where the other one goes, and Save, as the other settings screens. Whichever place is not in the tab bar is a row under More, in a section of its name with the Food and training row beneath it; a screen of that place marks More in the tab bar. Foods is also reached from Log. The table below still holds, but for where the Training place is reached from: its tab, or its row under More, and the Training card's header on Today. The tab is drawn since the Training place was connected (T3.13).

**Track food (Decided 22 Dec 2026, the owner's answer after the gate; what it hides is a Default, drawn for the owner before it is connected).** Some members may not track food at all, so each member may turn food off. The screen is **More** > **Food and training** (`/more/food-and-training`): a "Track food" switch, on for everyone, above the tab bar's two choices. With it off:

- **Today** draws the Training card, Water and Check-in, and no energy card, meal cards, coach's line, Nutrients or day actions.
- **The tab bar** has Training in Foods' place, and Foods cannot be chosen ("Needs Track food on"). The Log button is named "Log", not "Log food".
- **Log** holds the Workout row (or Resume workout) and a card, "Food tracking is off", with a link to Food and training. No search, lists or scanning.
- **More** has no Foods row; the Food and training row says "Training, no food".
- **Nothing is deleted.** Every entry, food, meal and goal stays; turning food on brings back each screen as it was. Goals, the Food and units settings and Trends' food sections are left as they are (Default).

Drawn at `/mock/settings/food-and-training` (scene "Food off"), `/mock/training/today` (scene "Food off") and `/mock/training/placement` (scenes "B: Log, food off" and "B: More, food off"). The setting is `settings.food` (on by default). The owner approved these mock screens on 22 Dec 2026, and the pages are connected.

| Place | Address | Holds |
| --- | --- | --- |
| Today | `/today` | As before, with the Training card ([§40](#40-training-on-today)) |
| Log | `/log` | As before, with one row above the search field: "Workout", which opens the start sheet ([§42](#42-starting-a-workout)), or "Resume workout" when one is open |
| Training | `/training` | The Training place: "Start a workout" or "Resume"; workouts waiting to be sent, when there are any; then rows to Routines, Plan, History, Exercises, Timers and Training settings. Reached from the Training card's header on Today and from a "Training" row under More |
| Its screens | `/training/workout/:id`; `/training/history`; `/training/exercises`, `/training/exercises/:ref`, `/training/exercises/new`; `/training/routines`, `/training/routines/:id`, `/training/routines/new`; `/training/plan`; `/training/timers`; `/training/waiting`; `/training/settings` | Each has a back link to where the member came from (addresses are a Default) |
| More | `/more` | A new section, **Training**, with its one row. **Credits** (`/more/credits`), for everyone. **Exercise library** (`/more/exercise-library`), for the owner and admins, beside the household screens ([§55](#55-exercise-library-and-credits-under-more)). Units gains Distance ([§38.3](#383-units)) |

- **A workout in progress has a band.** While a workout is open on this phone, every signed-in screen but the workout itself carries a band: "Workout in progress · 24 min" with "Resume" (Default). It is how a member who stepped away to log water finds their way back in one press. It sits with the offline band and the reset notice, and under them when they show.
- **The other placement**, now the default (above), drawn in T3.9 at `/mock/training/placement` as Phase 2's was: Training takes Foods' place in the tab bar and opens `/training`; Foods is reached from Add food and from a row under More. The addresses do not change between the two, so choosing one at the gate changes the tab bar and the rows, not the screens.

## 40. Training on Today

A card titled "Training", under the meal cards and above Water (Default). It keeps Today a glance: at most a few rows, words and numbers, no chart.

| The day | The card shows |
| --- | --- |
| Today, with a routine from the plan and nothing started | The routine's name, "From your plan", and "Start" |
| Today, with no plan or nothing planned | "Start a workout" |
| Today, with a workout open | Its name, the time gone and "Resume". Nothing else is offered to start |
| Any day with finished workouts | A row a workout: its name, its length and its sets ("Upper body · 52 min · 18 sets"), opening it. On today, "Start a workout" stays under them |
| A day in the past with nothing | "Add a workout", which opens one to type ([§48](#48-history)). No word says the day was missed, with a plan or without |
| A day after today | The plan's routine for that day by name, or nothing. Nothing to start ([§38.2](#382-days-and-times)) |

- A workout kept on this phone and not yet sent carries its line on its row ([§53.2](#532-what-a-waiting-workout-says)). It is drawn from the phone's own store, so it shows with no connection too.
- The plan's routine for today is offered until a workout from it is finished on that day. Starting something else does not take it away.
- The card's header has "Training" on its right, which opens the Training place.
- **Turning it off.** "Show Training on Today" is a training setting, on for everyone (Default). Turned off, the card is not drawn, except on a day that has a workout, and while one is open: what was logged is never hidden.
- The second half adds the day's activities to this card; nothing here draws them.
- The card's rows come from their own answer and from the phone's store. If the answer does not arrive, the card alone shows the error state, with whatever the phone holds, and the rest of Today stands.
- Training for today and the six days before is saved on the phone, as Today is.

States drawn, beyond [§1.1](#11-states): a member who has never trained; a planned routine waiting; a workout open; one finished workout, and two; a planned routine beside a finished workout of another name; a workout kept on this phone, sending, and not sent with a reason; a day in the past with and without a workout; a day in the future with and without a planned routine; the card turned off; the card failing alone; offline, where "Start" and "Resume" still work.

## 41. The exercise library

`/training/exercises`. The catalog's exercises and the member's and household's own, in one list.

### 41.1 The list and its search

- **A search field**, and under it three filters, each a sheet of choices: muscle, equipment, and whose (All, Starred, Yours, Household).
- **Searching happens on the phone**, against the short form the phone keeps, so it works with no connection and answers as each letter is typed, from the first. A name matches when it holds every word typed, in any order, whatever the capitals or accents.
- **Order**: by name. With something typed: names that begin with it first, then names that hold it; within each, starred ones first (Default).
- **A row**: the name, the muscle it mainly works, its equipment, a star when starred, and **Yours**, **Household** or **Private** on a member's own. A catalog row has no mark.
- **"New exercise"** at the top ([§41.4](#414-your-own-exercises)).
- **Opened to choose** (from a workout's or a routine's "Add exercise") the same list is a sheet: pressing a row adds it and returns, several can be ticked and added together, and exercises the member used most recently are listed first before anything is typed (Default).
- **An exercise that has left the library** (a catalog one its source dropped, or one archived by its maker) is not listed and not found by searching. Wherever the member already has it, in a workout or a routine, it keeps its name and opens, with one line: "This exercise is no longer in the library." It can still be logged from a routine that holds it.
- **Before the library has been brought in** ([§55](#55-exercise-library-and-credits-under-more)) the list holds only the household's own exercises, with one line: "The exercise library has not been set up yet. The owner or an admin does that under More." Everything else in training works with exercises of the member's own.

### 41.2 An exercise

`/training/exercises/:ref`, from top to bottom:

- **The name**, the star, and its mark where it has one.
- **Its pictures**, one at a time, swiped or stepped with buttons, each with its credit under it. **With no licensed picture, the muscle diagram** (Decided): this project's own drawing of a body, front and back, with the muscles the exercise mainly works filled and those it also works outlined. The same is always said in words under it ("Works: chest. Also: shoulders, triceps."), so the diagram is never the only way to know. The diagram is drawn on the phone from the short form and needs no connection.
- **Instructions**, as numbered steps, unchanged from their source. A member's own exercise shows its text as typed.
- **Details**: equipment, category, what a set records, and the source's level.
- **Where it came from**, for a catalog exercise: the source by name, the license by name, the author where the source names one, and a link to the exercise at its source ("From wger, by A. Author, CC BY-SA 4.0"). Shown for every catalog exercise and picture, whether or not its license asks (Default): it is simpler to read than a rule about which do.
- **Your settings** ([§41.3](#413-your-settings-for-an-exercise)).
- **Your history**: the days the member did it, the newest first, each with its done sets in a line ("185 lb × 8, 8, 7"); and a chart of the best estimated maximum on each day, or for an exercise with no estimate the heaviest set, the most reps or the longest, drawn with Trends' line chart ([§30.3](#303-reading-a-chart)) (Default).
- **Records** ([§47](#47-records-and-the-estimated-maximum)).
- **Actions**: on the member's own, "Edit" and "Delete"; on a household one, "Make my own copy". A catalog exercise has "Make my own copy" too, which copies its name, lists and what a set records, and not its instructions or pictures, which are their author's (Default).

Instructions and pictures are asked for an exercise at a time and kept on the phone once opened. Never opened and with no connection: the name, the diagram, the details and the member's settings are drawn, and one line says "Instructions need a connection." History beyond the phone's seven days says the same in its place.

### 41.3 Your settings for an exercise

The member's own, for any exercise, catalog or not. Each saves on its own and needs a connection.

| Setting | What it does | With nothing chosen |
| --- | --- | --- |
| Star | Lists it first and under "Starred" | Not starred |
| What a set records | Overrides the exercise's own for this member's workouts from then on ([§43.3](#433-what-a-set-records)). Past workouts keep what they recorded | The exercise's own |
| Usual rest | The rest timer's length after a set of it | The member's usual rest ([§54](#54-training-settings)) |
| Weight step | What a suggestion adds, and what its weights round to | 5 lb for a member lifting in pounds, 2.5 kg in kilograms (Default) |
| Note | A private line shown under the exercise's name in a workout ("Seat at 4") | Nothing |

### 41.4 Your own exercises

`/training/exercises/new` and "Edit": a name; what a set records; equipment; category; the muscles it mainly works and those it also works, picked from the list; instructions as plain text; and "Private". No picture can be added in Phase 3, so a member's own exercise always shows the diagram.

- Saving with a name the library already has is allowed, and says so first: "The library has an exercise called this." (Default).
- **Editing a household exercise** changes its name and details for everyone from then on. Workouts already logged keep the name they were logged under.
- **Deleting** asks first and says what happens: "Your workouts keep what you logged. It leaves the library." The exercise is archived, not removed: routines and workouts that name it, the member's and anyone's, keep it as an exercise that is no longer in the library.
- **Making one private** takes it out of every other member's library. Their workouts and routines keep its name, as above.
- The editor follows [§1.1](#11-states): unsaved changes ask before leaving, and a conflict starts it again from the server's version.

### 41.5 The library's states

Beyond [§1.1](#11-states): the list full; a search with results and with none ("Nothing found for 'x'." with "New exercise" and the name filled in); each filter; the list as a chooser, with two ticked; before the library is set up; an exercise with pictures and their credits; one with the muscle diagram; a member's own, a household one and a private one; one no longer in the library; settings being saved; history with a chart, with one day, and empty; instructions needing a connection; the editor new, filled, with a name already taken, changed elsewhere, and at 500 exercises; offline, where the list searches and nothing can be changed.

## 42. Starting a workout

The start sheet, opened by "Start a workout" on Today or in Training and by "Workout" in Log:

- **The plan's routine for today**, first, when there is one.
- **The member's routines**, the most recently used first.
- **"Empty workout"**, which starts with no exercises.
- **"Timer only"**, which opens Timers ([§51](#51-timers)).

Rules:

- **Starting from a routine** copies its exercises, their order, groups and planned sets into the workout, fills each planned set from the suggestion ([§45](#45-suggestions)), and opens the workout. The routine is not changed by anything done in the workout.
- **A workout's name** is its routine's, or for an empty one the part of the day and the word "workout" ("Evening workout") (Default). It can be changed at any time.
- **One workout is open at a time** on a phone (Default). With one open, the start sheet shows it with "Resume", and under it "Finish it and start another", which finishes it as [§43.7](#437-finishing) does first.
- **The workout exists from the first press**: it is kept on the phone at once and sent when it can be ([§53](#53-logging-with-no-connection)). Nothing has to be saved by the member, at any point.
- With no connection the sheet works from what the phone holds. A phone that has never opened Training with a connection says so instead: "Open Training once with a connection, so this phone knows your routines and exercises." ([§53.1](#531-what-works-and-what-does-not)).
- At 20 workouts waiting on the phone, starting is refused with the reason and a link to them ([§53.3](#533-the-waiting-screen)).

States drawn: a planned routine first; routines only; no routines yet, with "Empty workout" and a line on what a routine is for; a workout already open; offline; never opened with a connection; 20 waiting.

## 43. A workout

`/training/workout/:id`. The same screen logs a workout as it happens, shows a finished one, and changes one afterwards ([§48](#48-history)). It is made for one hand, between sets: the next thing to do is always a full-width row, and ticking a set never needs the keyboard.

### 43.1 The screen

- **At the top**: the name, the time gone, and the line of [§53.2](#532-what-a-waiting-workout-says) when the workout is not yet on the server. A menu holds "Rename", "Note", "Guide me" ([§52](#52-guided-workouts)), a timer when the routine has one ([§51](#51-timers)), and "Discard workout".
- **A card an exercise**, in order: its name, which opens the exercise ([§41.2](#412-an-exercise)) as a sheet; the member's note for it; the suggestion's line ([§45](#45-suggestions)); then a row a set; then "Add set". A menu on the card holds "Add warm-ups" and "Plates" ([§46](#46-warm-ups-and-plates)), "Rest", "Note for today", "Superset with…", "Move up", "Move down", "Replace" and "Remove".
- **At the foot**: "Add exercise", which opens the library as a chooser ([§41.1](#411-the-list-and-its-search)), and "Finish".
- **The rest timer**, when one runs, is a band above the foot ([§44](#44-the-rest-timer)).
- The screen can keep the phone awake while a workout is open, where the member has chosen it and the browser allows ([§54](#54-training-settings)).

### 43.2 A set

A row: the set's number or its kind's mark; what was done last time, quiet ("185 lb × 8"); the fields for what it records; and its tick.

- **Kinds**: work, warm-up and drop. A work set is numbered; a warm-up is marked "W" and a drop set "D", and neither takes a number (Default). The kind is changed from the row's own menu, which also holds "Remove".
- **A planned set** shows its planned weight and reps already in its fields, in quiet ink. **Ticking it logs what the row shows**; changing a field first logs the change. So a set done as planned is one press.
- **Ticking** marks the set done at that moment, turns its ink to full, marks a record if it is one ([§47](#47-records-and-the-estimated-maximum)) and starts the rest ([§44](#44-the-rest-timer)). Ticking it again asks nothing and makes it planned again, which takes it out of every count.
- **A done set can be changed** at any time; it stays done.
- A set whose required fields are empty cannot be ticked; the empty field is marked and says what is needed.
- **"Last time"** is the same set of the member's latest finished workout that held this exercise, whichever routine it came from: the first work set against the first work set, a warm-up against the same warm-up. With none, the place is empty.
- **"Add set"** adds a planned work set that repeats the set above it.
- **Effort** is an optional whole number from 1 to 10 on a done set, shown only when the member has turned "Effort on each set" on ([§54](#54-training-settings); off for everyone, Default). It carries no word ([§38.4](#384-a-record-and-a-suggestion-not-a-verdict)).
- Every field has a label a screen reader says with its set ("Set 2, weight, pounds"), and the tick says what it will log.

### 43.3 What a set records

Each exercise records one of five things (the plan's §4.2), copied into the workout when the exercise is added:

| Records | Fields | Notes |
| --- | --- | --- |
| Weight and reps | Weight, reps | A weight of 0 is allowed |
| Reps | Reps | A bodyweight exercise |
| Added or assisted weight, and reps | A switch, "Added" or "Assisted", a weight, and reps | The member never types a minus sign (Default). With no weight it reads as bodyweight alone. Shown as "+20 lb × 8" and "−30 lb × 8", and stored as the plan says |
| Time | Minutes and seconds, with "Start" | "Start" counts the planned time down, or counts up when none is planned, from the clock; at its end, or on "Stop", it fills the field and ticks the set |
| Distance and time | Distance with its unit, and a time | Either can be left empty, not both |

The member's own weight is never added to a bodyweight set, in a volume, a record or anywhere else (Default, the plan's §6.1).

### 43.4 Supersets

- "Superset with…" on an exercise's menu lists the workout's other exercises; choosing one or more puts them in a group. A group's cards sit together under one letter ("A"), with one line saying so, and are moved together.
- In a group the screen walks the exercises in turn: after a set of the first is ticked, the next set to do is the second's, and the rest starts after the last exercise of each round (Default).
- "Leave superset" on any of them takes it out; a group of one is no group.
- A group changes what the screen offers next and nothing else: every set is logged, counted and suggested as it would be alone.

### 43.5 Changing the workout

- Exercises are added, removed, moved and replaced freely, in a workout from a routine too. **"Replace"** opens the chooser and keeps the card's place and its planned sets where the new exercise records the same thing; done sets of the old exercise stay logged under it, on their own card (Default).
- The same exercise can be in a workout twice.
- "Note for today" is a note on this exercise in this workout. The workout's own note is in its menu.
- **"Discard workout"** asks first, and says how many done sets go with it. A discarded workout is deleted, on the phone and, when it had been sent, on the server.
- Nothing here needs a connection ([§53](#53-logging-with-no-connection)).

### 43.6 A workout left open

- Leaving the screen, closing the app or locking the phone changes nothing: the workout is kept as each change is made, and is found again from the band, Today, Log and Training.
- **Opened again more than 12 hours after its last change** (Default), the screen asks before anything else: "Still going?" with "Finish it", which ends the workout at its last done set's time, and "Keep going".
- A workout open on one phone shows on the member's other devices, once sent, as a workout in progress that can be resumed there. Two phones logging the same workout at once is [§53.4](#534-when-a-workout-comes-back-different).

### 43.7 Finishing

- **"Finish"** with planned sets left asks: "3 sets not done." with "Finish without them" and "Keep going". Finishing removes the planned sets; a workout keeps only what was done (Default).
- **With nothing done** it asks instead: "Nothing was logged. Discard this workout?"
- **The summary** then shows: the length; the done sets; the volume; each record made, by exercise; and a note field. Its numbers are worked out on the phone and equal what the server works out from the same sets.
- **"Update the routine"** is offered in the summary when the workout came from a routine and differs from it in its exercises, their order or groups, or the number, kind or planned reps of their sets (Default). It says what would change ("Adds 1 exercise, removes 1 set") and needs a connection; with none it is offered again when the workout is next opened with one. Weights are not part of the question: next time's weights come from what was done ([§45](#45-suggestions)).
- "Done" returns to where the workout was started from. The finished workout is on Today and in History at once, from the phone's store.

### 43.8 The workout's states

Beyond [§1.1](#11-states) and [§38.1](#381-states): an empty workout; one from a routine with every set planned; part way, with done and planned sets; a set of each kind; an exercise of each of the five recordings, the timed one counting; added and assisted weight; a superset of two, mid-round; the suggestion's line in each of its wordings; a record just made; "Last time" present and absent; a field missing on a tick; effort turned on; the card's menu; a replaced exercise; a note; an exercise no longer in the library; at 40 exercises and at 400 sets; left open over 12 hours; finishing with sets left, with nothing done, and the summary with and without records and with "Update the routine"; discarding; kept on this phone, sending, not sent with a reason, sign in to send, and came back different.

## 44. The rest timer

- **It starts when a work or drop set is ticked** (Default), for the exercise's usual rest ([§41.3](#413-your-settings-for-an-exercise)). A warm-up set starts none (Default). "Rest" on the card's menu changes the length for that exercise from then on, when there is a connection, and for this workout when there is not.
- **The band** shows the time left, "+30 s", "−30 s" and "Skip". It stays while the member scrolls, types the next set or opens a sheet.
- **At zero** the band says "Rest over" and then counts the time since, quietly, until the next set is ticked or it is dismissed. One soft tone plays, made by the app, when timers sound ([§54](#54-training-settings)) and the app is on screen.
- **It is worked out from the clock.** Locking the phone or leaving the app loses nothing: on return the band shows the time left, or how long ago the rest ended. Nothing sounds or shows while the phone is locked (Decided: no notification in Phase 3), and the band says so the first time a rest ends unseen: "The timer cannot sound while the phone is locked." (Default).
- Ticking another set starts a new rest in place of the old one. A workout has one rest timer.
- It can be turned off for good ("Start a rest after each set", [§54](#54-training-settings)); "Rest" on a card's menu still starts one by hand.
- It is kept on the phone only, with the workout, under the member's ID.

States drawn: running; with time added; at zero; over by a minute; found again after the phone was locked, before and after its end; the line about a locked phone; the tone turned off; turned off for good.

## 45. Suggestions

What to lift next, by this project's own rules (the plan's §6.4), each with its reason. **A suggestion fills a planned set and never writes anything else**: it does not change a routine, and the member changes the set freely.

- **Where it shows**: as the planned weight and reps of each work set, and as one line under the exercise's name saying why.
- **The rule** belongs to an exercise in a routine ([§49](#49-routines)): none; add when done; or reps, then weight. An exercise in an empty workout, or one added part way, has no rule.
- **What it reads**: the member's latest finished workouts that held the exercise, work sets only.

| Case | The planned set | The line |
| --- | --- | --- |
| Never logged | The routine's starting weight and reps, or empty | "Nothing logged for this yet." |
| No rule | Last time's same set | "Same as last time." |
| Add when done, and every work set reached its planned reps last time | Last time's weight plus the step | "All 3 sets reached 8 last time: up 5 lb." |
| Add when done, and a set fell short | Last time's weight, the planned reps | "8, 7 and 6 of 8 last time: same weight." |
| Reps, then weight, inside the range | Last time's weight and reps | "Working from 8 to 12 reps: the weight goes up when every set reaches 12." |
| Reps, then weight, and every work set reached the top | The weight plus the step, the bottom of the range | "All 3 sets reached 12: up 5 lb, back to 8." |
| Short two workouts running | The same weight again | "Short of 8 twice running: same weight again." |
| Short three workouts running | A tenth less, rounded to the step | "Short of 8 three times running: down to 165 lb." |

- The lines are shown in the member's unit, and are whole sentences in `strings/`, one a case, never assembled from parts.
- Every number in the rules (the two and the three workouts, the tenth, the steps) is a named constant and a Default.
- A suggestion is worked out on the phone, from what the phone was given when the workout was opened, so it is there with no connection. For an exercise the phone holds no last workout of, added with no connection, the line says "Last time needs a connection." and the set is empty.
- Warm-up and drop sets are not suggested: they repeat last time's.
- Nothing is suggested in a workout typed for an earlier day.

## 46. Warm-ups and plates

### 46.1 Warm-ups

"Add warm-ups" on an exercise's menu, for an exercise that records weight and reps and whose first work set has a weight, planned or done.

- It adds warm-up sets above the first work set by this project's own rule (Default): **half** of that set's weight for 8 reps, **70%** for 5, and **85%** for 2, each rounded to a weight the member's plates can make ([§46.2](#462-plates)), or to the exercise's step where it is not lifted on a bar. The three shares and their reps are named constants.
- Two that round to the same weight are one set, and one that would round to less than the bar is the bar alone.
- They are planned sets like any other: changed, removed or ignored, and ticked one press each.
- Pressed again, it replaces the warm-ups not yet done and leaves done ones alone.
- A warm-up set counts toward nothing: no volume, no record, no suggestion.

### 46.2 Plates

"Plates" on an exercise's menu, and on the weight field of a set, for an exercise whose equipment is a bar (Default: a barbell or an EZ bar, by this project's equipment list). It opens a sheet for that set's weight, worked out on the phone by the shared package's one function.

- **It shows** the bar, then the plates for one side, the heaviest first, in words and as a row of plates drawn to scale in one quiet colour: "Each side: 45, 25, 10."
- **A weight the member's plates cannot make** shows the nearest weight they can, under or over, and by how much: "You can make 182.5 lb, 2.5 lb under." with "Use 182.5 lb", which sets the set's weight. When one under and one over are equally near, the lower is shown (Default).
- A weight lighter than the bar says so and shows the bar alone.
- **The bar and plates are the member's own** ([§54](#54-training-settings)), in the unit they lift in. A link on the sheet leads there. The sheet's bar can be changed for this once, for a lighter bar.
- A member who lifts in one unit with plates marked in the other chooses the plates' unit in settings; the sheet then names plates in their own unit and the total in both (Default).

States drawn: warm-ups offered, added, replaced, and with two rounding to one; not offered on a bodyweight exercise; a weight made exactly; one that cannot be made, under and over; lighter than the bar; another bar chosen; no plates set up yet, where the sheet uses the usual set and says so.

## 47. Records and the estimated maximum

- **The estimated one-rep maximum** is given for a done work or drop set of 1 to 12 reps of an exercise that records weight and reps, by the formula the member has chosen ([§54](#54-training-settings)), Epley's unless changed. It is always called "estimated", and it names its formula where it is explained. A set of more than 12 reps has none, and the screen says why once: "Estimates are given for sets of 1 to 12 reps." No estimate is made from added or assisted weight (Default).
- **Records for an exercise**, on its screen, each with the day it was made, which opens that workout:

| What the exercise records | Its records |
| --- | --- |
| Weight and reps | The heaviest weight; the best estimated maximum; the most reps at each weight lifted, as a short table; the most volume in one workout |
| Reps | The most reps in a set; the most reps in one workout |
| Added or assisted weight, and reps | The most weight added; the most reps at each weight added, and with none; the least assistance for a set, shown only while nothing has been done unassisted |
| Time | The longest |
| Distance and time | The longest distance; the longest time |

- **Volume** is weight times reps, summed over done work and drop sets. A set with weight added counts the weight added; an assisted or plain bodyweight set counts nothing toward it (Default). A workout's summary says "Volume" with its number and, when the workout has sets that do not count, one line saying so.
- **Records are worked out when read**, from done work and drop sets that are not deleted. Changing or removing a set changes the records with it; a record is never a stored thing that can go stale.
- **In a workout** a set is marked "Record" as it is ticked when it beats the bests the phone was given when the workout was opened, or an earlier set of the same workout: the heaviest weight, the best estimate, or the most reps at that weight. One set carries one mark, with what it is a record of under it. The most volume is marked in the summary alone. It works with no connection. An exercise with no history marks nothing: a first time is not a record (Default).
- A record marked on the phone and then not borne out by the server (another device had a better set waiting) simply loses its mark when the workout is next read. Nothing is said.
- No record is praised beyond its one word ([§38.4](#384-a-record-and-a-suggestion-not-a-verdict)).

States drawn: an exercise's records of each of the five kinds; an exercise with none; a set marked for weight, for the estimate and for reps; a set of 15 reps with its line; the summary with three records; each formula.

## 48. History

`/training/history`: the member's workouts by day, the newest first, each with its name, length, sets and volume. The second half adds activities to the same list. The last seven days are on the phone; older ones need a connection and load a month at a time as the list is scrolled (Default).

- **A finished workout** opens on the workout screen ([§43](#43-a-workout)), read as a record: its exercises and done sets, its records marked, its note, its length and volume, and the routine it came from by name.
- **"Edit"** turns the same screen back into the logging one, without the rest timer, the suggestions and the clock: sets are changed, added and removed, and a set added is done as it is added. The start time and the length can be typed. It works with no connection for a workout the phone holds, and is sent as any change is ([§53](#53-logging-with-no-connection)).
- **"Delete"** asks first: "Delete this workout and its 18 sets? This cannot be undone." Its records and its part in every sum go with it.
- **"Add a workout"**, here and on a past day's Training card, opens an empty workout or one from a routine for a day the member picks, today or earlier: a start time, a length, and sets typed in, each done as it is typed. Nothing is suggested and no timer runs.
- **"Do it again"** on a finished workout starts a new one today with the same exercises and sets, planned (Default).
- **"Save as a routine"** on a finished workout opens the routine editor filled from it ([§49](#49-routines)); it needs a connection.

States drawn: the list full, with one workout, and empty ("Workouts you finish will show here."); a waiting workout in the list; older days loading, and needing a connection; a finished workout; editing one; a set removed with Undo; deleting; adding one to an earlier day.

## 49. Routines

A routine is a saved workout to start from, the member's own (Decided). `/training/routines` lists them by name, each with its exercises counted and when it was last used; "New routine" at the top. Making or changing one needs a connection.

- **A routine opened** shows its exercises and planned sets, with "Start", "Edit", "Duplicate" and "Delete".
- **The editor**: a name and a note; then the exercises in order, added from the chooser. For each:
  - its **planned sets**, a row each: a kind, and reps, or a time or distance where the exercise records those. A work set may carry a **starting weight**, used only until the exercise has been logged once (Default);
  - its **rule** ([§45](#45-suggestions)): "No suggestion", "Add weight when every set is done", or "Add reps, then weight", which asks for the range of reps (from 1 to 100, the bottom under the top). One line under each choice says what it will do. A new exercise in a routine has "Add weight when every set is done" where it records weight and reps, and no rule otherwise (Default);
  - **"Superset with…"**, as in a workout;
  - "Move up", "Move down" and "Remove". Order is changed with these buttons, which work for every member; dragging a row is offered as well where the browser gives it (Default).
- **A timer** can be put on the routine ([§51](#51-timers)).
- **Deleting** asks first and says what stays: "Workouts you did from it stay in your history." A routine on the plan says that too: "It is on your plan on Mondays and Thursdays, and will leave it."
- **An exercise no longer in the library** stays in the routine with its line ([§41.1](#411-the-list-and-its-search)) and can still be started. The editor offers "Replace" on it.
- The editor follows [§1.1](#11-states): unsaved changes ask before leaving; a conflict starts it again from the server's version.
- A routine is never changed by a workout, except by "Update the routine", which the member presses ([§43.7](#437-finishing)).

States drawn: no routines, with one line on what a routine is for and "New routine"; a list; a routine opened; the editor new and filled; each rule, with the range asked; a superset; a starting weight; an exercise no longer in the library; at 30 exercises, at 20 sets and at 100 routines; deleting one that is on the plan; changed elsewhere; leaving with changes; offline, where routines are read and started and not changed.

## 50. Plans

`/training/plan`. A plan puts routines on days of the week, the member's own (Decided). One plan is in force at a time.

- **The screen** shows the plan in force: its name, "Week 2 of 4" when its cycle is longer than a week, and each week as seven rows, Monday first as the weekly goal plan is ([§13.2](#132-units)), each with a routine's name or "Nothing". Today's row is marked.
- **The editor**: a name; how many weeks the cycle has, from 1 to 8; for each week and weekday, a routine or nothing, at most one a day (Default); the day it starts, today unless changed, today or later; and an optional last day. "Copy week 1 to every week" fills a longer cycle (Default).
- **Weeks are counted from the day the plan starts**, seven days at a time: a plan started on a Wednesday has its week 1 from that Wednesday to the next Tuesday. After the last week the cycle begins again.
- **Changing the plan** saves it as a new plan from today; the days before keep nothing and need nothing, since a plan only ever offered. **"Stop this plan"** ends it yesterday, after asking.
- **Today** offers the day's routine ([§40](#40-training-on-today)). A planned routine not done is simply not done: nothing moves to another day, nothing is carried, and no screen says it was missed (the plan's §6.5).
- A routine deleted after it was planned leaves its days as "Nothing", and the plan screen says so once: "A routine on this plan was deleted."
- Making or changing a plan needs a connection. The plan in force is on the phone, so Today offers its routine with none.

States drawn: no plan, with one line on what a plan is for and "Make a plan"; a one-week plan; a four-week plan in its second week; the editor with each cycle length; a start date ahead, where the screen says when it begins; a plan with an end; a deleted routine; changed elsewhere; stopping; offline.

## 51. Timers

`/training/timers`, and from a routine that has one. Timers of fixed kinds, named in plain words, each worked out from the clock (the plan's §8).

| Kind | Set up with | Runs as | Its result |
| --- | --- | --- | --- |
| Intervals | Work, rest, and a number of rounds | Work, then rest, round after round | The rounds finished |
| Every minute | A number of minutes, and optionally a longer round than a minute | A round starts at each minute | The rounds finished |
| As many rounds as possible | A length of time | One countdown | Rounds, and reps into the next round, typed at the end |
| For time | Optionally a cap | A stopwatch, with "Finish" | The time, or with the cap reached, "Capped" and the reps done, typed |
| Steps | A list of steps, each with a name and a time | Each step in turn | The steps finished |

- **Before**: the kind and its numbers, with the whole length said under them ("8 rounds: 24 min"). The last timer set up of each kind is remembered on the phone.
- **A lead-in** of ten seconds counts down before the first round (Default), with "Skip".
- **Running**: the time left in this span, large; what the span is ("Work", "Rest", the step's name) in words, never by colour alone; the round ("3 of 8"); and what comes next. "Pause" and "End". Nothing else is on the screen, and the screen is kept awake where the member has chosen it and the browser allows.
- **Sound**: one tone at each change of span and a longer one at the end, when timers sound and the app is on screen ([§54](#54-training-settings)). The tone is opened by the press that starts the timer, as the mindfulness timer's is.
- **From the clock.** The timer's state at any moment is worked out from when it started and the time it spent paused, never counted in ticks. After a locked phone, another app or a closed app it shows the round it has truly reached; if it ended meanwhile it shows the end, and when: "Ended at 18:42." Nothing sounds while the phone is locked (Decided), and the Before screen says so in one line.
- **Paused**, the time stands still, and the pause is taken off when it is resumed. A timer left paused stays paused.
- **"End"** early asks, and keeps what was finished as the result.
- **At the end** the result is shown, with the fields the kind asks for, and a note. **"Log it"** makes a workout of the timed kind for today with its name, its length and its result; "Done" logs nothing (Default). A timed workout is listed in History and on Today like any other, with its result in place of sets ("12 rounds + 5").
- **With a routine.** A routine may carry one timer's shape ([§49](#49-routines)). Starting such a routine opens its workout with the timer above the exercises: the sets can be ticked as usual while it runs, no rest timer starts, and finishing the workout keeps the timer's result with it.
- One timer runs at a time on a phone. A running timer is kept on the phone only, under the member's ID, and is found again from the band of [§39](#39-where-training-is), which then names the timer.
- Timers run with no connection, and a timed workout waits to be sent like any other.

States drawn: each kind before, running and finished; the lead-in; work and rest; paused; found again mid-round after leaving; ended while away; ended early; each result form; logged, and on Today; a routine's timer above its exercises; the tone turned off; offline.

## 52. Guided workouts

"Guide me" in a workout's menu. The same workout, shown one step at a time; nothing of its own is saved, and it is this project's own design (the plan's §8).

- **One exercise at a time**: its picture, or the muscle diagram; its first instruction, with "More" for the rest; the member's note for it.
- **The set to do**: its kind, and its weight and reps, large, which can be changed in place. Under it, last time's.
- **"Done"**, full width, at the foot. It ticks the set, exactly as the list does.
- **Then the rest**: the countdown, large, with "+30 s" and "Skip", and what comes next ("Next: set 3 of 3" or the next exercise's name). At zero it moves on by itself and the tone plays as [§44](#44-the-rest-timer) says. A warm-up moves on with no rest.
- **A timed set** has "Start" in place of "Done", counts down, and ticks itself at zero.
- **A superset** is walked in turn, with the rest after each round.
- **Where it is** is worked out from the workout: the first set not done. So leaving and returning, or closing the app, finds the same place, and a set ticked in the list is done here too.
- "Skip set" and "Skip exercise" move on and leave the sets planned. "Back to the list" returns to the list at the same exercise.
- **After the last set** it says the sets are done and offers "Finish" ([§43.7](#437-finishing)) and "Back to the list".
- It does not speak (not in Phase 3). Pictures never opened are not there with no connection; the diagram is.

States drawn: an exercise with a picture and one with the diagram; a work set; a warm-up; a timed set counting; resting; a superset; the instruction opened; a set changed in place; skipped; the last set done; found again after leaving; offline.

## 53. Logging with no connection

The plan's §7 says what the phone holds and how a workout reaches the server. This section says what the member sees. The rule over all of it: **a workout is never lost and never doubled, and the member never has to think about sending it.**

### 53.1 What works, and what does not

- **With no connection**: starting a workout, empty, from a routine or from the plan; everything on the workout screen; adding an exercise from the library; the rest timer, suggestions, warm-ups, plates and records; timers and the guide; finishing; changing or deleting a workout of the last seven days; reading the library, the member's routines and plan, and those seven days.
- **Needing a connection**, each saying so in its place: making or changing a routine, a plan, an exercise or a setting; "Update the routine"; instructions and pictures not yet opened; history and records beyond what the phone holds; the library's import. Food, water and Check-in are as they were (Decided).
- **A phone that has never opened Training with a connection** cannot start a workout without one and says so ([§42](#42-starting-a-workout)).
- The offline band shows as everywhere. On training's screens it reads differently, once: "No connection. Workouts are kept on this phone and sent later." (Default).

### 53.2 What a waiting workout says

One quiet line, in the same words wherever the workout appears: under its name on the workout screen, on its row on Today, in History and in Training.

| The workout | The line | What the member can do |
| --- | --- | --- |
| Has changes the server does not have, and there is no connection | "Kept on this phone. It will be sent when there is a connection." | Nothing is needed |
| Is being sent | "Sending…" | Nothing |
| Is on the server | No line | |
| Could not be sent just now (the server did not answer, or answered with a fault of its own) | The first line. It is tried again by itself | Nothing is needed |
| The session has ended | "Sign in again to send this workout." | The band's "Sign in again"; it is sent after, with no other press |
| Was refused for a reason that will not pass | "Not sent:" and the reason, in plain words: more exercises or sets than a workout can hold; a day the server will not take, which means the phone's date is wrong | Change the workout, which sends it again; or "Discard" |

- The line is never red and never a warning sign: a workout on the phone is safe, and the words say so. A refused workout uses the notice style of "Could not save".
- **Sending needs no press.** It happens while the app is open: on each change with a connection, when the connection returns, when the app is opened or comes back to the screen, and every half minute while something waits (the plan's §7.4).
- A workout is sent as it is logged, set by set, when there is a connection; it does not wait for "Finish".
- With a connection and nothing wrong, a member never sees any of this beyond a moment of "Sending…", which is not drawn at all when the answer comes within a second (Default).

### 53.3 The waiting screen

`/training/waiting`, from the row in Training ("2 workouts waiting to be sent") and from the line on any waiting workout. The row is not there when nothing waits.

- A row a workout: its name, its day, its sets, and its line. Pressing it opens the workout.
- **"Send now"** tries at once. It is there for a member who wants to see it happen; nothing depends on it.
- **"Discard"** on a workout asks first and says exactly what goes: "This workout and its 18 sets are only on this phone. Discard them?" The app never discards one by itself, at any age or count.
- **At 20 waiting** nothing new can be started, and the screen says why and what helps: a connection, or signing in.
- **Where the phone will not promise to keep its storage** (T3.3 finds out what an iPhone answers), the screen says so in one line, once: "This phone may clear what a website keeps if the app is not opened for a long time. Open the app with a connection to send these." (Default, and dropped if T3.3 finds it is not true of the installed app.)

### 53.4 When a workout comes back different

The server keeps the newest change to each set and each row (the plan's §7.3). So what comes back can differ from what this phone sent, when the member used two devices.

- **A set changed on another device**, later than here: the screen shows the set as the server holds it, and a notice says so once on the workout: "Some sets were changed on another device. This shows what was saved." No question is asked, and nothing is overwritten.
- **Two devices changed the same set from the same start**: the first to arrive is kept. The other device shows the kept set, with the same notice.
- **The workout was deleted on another device**: the screen says so, with "Put it back", which restores it with this phone's sets, and "Let it go". It is asked because a workout is too much to lose to a slip on another phone (Default).
- **A set removed on another device** is gone here, with the same notice as a changed one.
- A record's mark and the summary's numbers are worked out again from what came back.
- None of this can make a set twice: a set is one row with one ID, wherever it was typed.

### 53.5 Signing out and another member

- **Signing out with workouts waiting** sends them first. If that cannot be done, it asks: "2 workouts are only on this phone. They stay here and are sent when you sign in again." with "Sign out anyway" and "Stay signed in". Signing out removes nothing.
- **Another member signing in on the same phone** sees nothing of them, on any screen, and is told nothing: no count, no row, no line. They are shown again only to the member who logged them, signed in again.
- A waiting workout is never sent under another member's session.
- Signing out still needs a connection, as before.

### 53.6 States

Drawn in T3.10, each on the workout, on Today and on the waiting screen where it shows: no connection with nothing waiting; a workout kept on this phone, mid-workout and finished; sending; sent; could not be sent and waiting to be tried again; sign in to send; refused for each reason; came back different; deleted on another device; the waiting screen with one, with several, and at 20; discarding; the line about storage; signing out with workouts waiting; another member signed in, seeing nothing; a phone that has never opened Training with a connection.

## 54. Training settings

`/training/settings`. The member's own; each saves on its own and needs a connection. All are Defaults.

| Setting | Choices | A new member's |
| --- | --- | --- |
| Weights lifted | lb; kg | From the body weight unit ([§38.3](#383-units)) |
| The bar | A weight | 45 lb, or 20 kg |
| Plates | The sizes owned, each a switch, in pounds or kilograms; and optionally how many pairs of a size, where there are few | Pounds: 45, 35, 25, 10, 5 and 2.5. Kilograms: 25, 20, 15, 10, 5, 2.5 and 1.25. As many pairs as a weight needs |
| Usual rest | A time | 2 minutes |
| Start a rest after each set | On; off | On |
| Estimated maximum | Epley; Brzycki, each with one line saying what it is and that both are estimates | Epley |
| Effort on each set | On; off | Off |
| Keep the screen awake in a workout | On; off | On |
| Timers sound | On; off | On |
| Show Training on Today | On; off | On |

- The bar and plates listed for a new member are the common commercial sizes, which are facts about gym equipment, not a design. A member adds a size of their own ("1 kg") and removes any.
- Changing "Weights lifted" changes what every screen shows and no stored weight. It also offers, once, to switch the plates and bar to the usual set of the new unit.
- A weight step is each exercise's own ([§41.3](#413-your-settings-for-an-exercise)).
- T3.14 and T3.15 check on an iPhone, installed to the home screen, whether the tone plays and the screen stays awake; where either does not, the setting says so beside its switch instead of failing silently, as the mindfulness timer does.
- The heart-rate zones join this screen in the second half.

States drawn: a new member's, in pounds and in kilograms; plates with a size added and one with two pairs; each formula's line; a switch being saved; a setting that this phone cannot honour; offline.

## 55. Exercise library and Credits under More

### 55.1 Exercise library

`/more/exercise-library`, for the owner and admins. It brings the catalog into the install and brings it up to date (the plan's §4.4). Other members do not see the row.

- **A card a source**: its name; what it gives (words, or words and pictures); its license in a line, with a link to the source's own statement; when it was last brought in, and how many exercises and pictures it gave.
- **"Bring in the library"** the first time, **"Update"** after. It says first what will happen: that exercises and their licensed pictures are fetched from the sources named into this install, that it takes some minutes, and that it changes nothing any member has logged.
- **At work** it is a job, with the states of [§18.1](#181-states): what it is doing and how far ("Reading exercises: 600 of 870", "Fetching pictures: 120 of 410"). The screen can be left.
- **The result**: exercises added, updated, and no longer at their source; pictures added; and what was left out and why, counted: an exercise or picture whose license is not one this app takes, a picture that was not an image. Nothing left out is an error.
- **A failure** says what failed and what was kept, with "Try again", which goes on from the stage that failed.
- One import runs at a time. A member who is no longer an admin when a stage runs has their import stopped, and the screen says so.
- The app says nothing about any member here, and the import reads nothing of any member's.

### 55.2 Credits

`/more/credits`, for every member: each source the library was brought in from, with its license by name and link, what it gave, and that each exercise and picture names its own author and license on its own screen. With nothing brought in it says so. It also names, in one line each, anything else the app shows under a license that asks to be named.

States drawn: before anything is brought in; at work, on exercises and on pictures; a result with things left out; a failure; an update with exercises no longer at their source; Credits with two sources and with none; a member who is not an admin, for whom the row is not there.

## 56. The gate

The gate is the plan's §12 and adds no screen. What its parts lean on in this half:

- **Part 1, a planned strength workout.** Today offers the plan's routine ([§40](#40-training-on-today)); a set is one press ([§43.2](#432-a-set)); a superset and a warm-up are logged as themselves ([§43.4](#434-supersets), [§46.1](#461-warm-ups)); the records and the volume shown are worked out from done sets alone by rules a person can follow by hand ([§47](#47-records-and-the-estimated-maximum)). Trends' Strength section is the second half's.
- **Part 3, every library exercise.** Every exercise shows its instructions, and its pictures or the diagram, and its source ([§41.2](#412-an-exercise)).
- **Part 4, a workout with no connection.** Everything in [§53](#53-logging-with-no-connection): started from a routine, logged, the app closed and opened part way, finished, and sent with no press.

## 57. Not in this half

None is a bug in 3A.

| Thing | When |
| --- | --- |
| Activities from a file or typed, tracks, zones, shoes, fitness tests, run programs | The second half (T3.2) |
| Training in Trends; training in the energy target; a workout's energy | The second half |
| Importing a workout file; workouts in the export | The second half |
| A notification or a sound from a locked phone | Not in Phase 3 (Decided); Phase 5 plans Web Push |
| Spoken instructions in a guided workout | Not in Phase 3 |
| Pictures or video on a member's own exercise | Not in Phase 3 |
| Sharing a routine or a plan with the household | Not built (Decided). It can be given later |
| Logging food, water or Check-in with no connection | Not built (Decided) |
| Making or changing a routine, a plan or an exercise with no connection | Not built: only a workout is written that way |
| Suggestions that read effort, soreness or sleep, or that swap one exercise for another | Not planned (the plan's §6.4) |
| Streaks, badges, a count of days in a row, a missed day | Not planned ([§38.4](#384-a-record-and-a-suggestion-not-a-verdict)) |
| A member's own weight counted into a bodyweight set | Not built (Default); the owner can ask for it at the design gate |
| A watch, recording with the phone's GPS, Apple Health | With the iOS app, after Phase 7 |

## 58. What this changes in the Phase 3 plan

What this part adds to or settles in the [Phase 3 plan](phase-3-plan.md), for the tasks that build it. It is recorded there in this pull request. Nothing here loosens a policy entry, adds a table or adds a column.

- **Ranges and caps** of [§38.7](#387-size-caps-and-ranges) join `LIMITS` and `training.ts` (T3.4).
- **A distance unit** (miles or kilometres) joins the member's units, and a weight unit for lifting joins `training` in the settings ([§38.3](#383-units)) (T3.4).
- **`member_settings.settings.training`** also holds, each defaulted: whether a rest starts after each set, whether effort is asked, whether Training shows on Today, the plates' own unit, and for each plate size an optional count of pairs ([§54](#54-training-settings)) (T3.4, T3.6).
- **The numbers of the rules** are settled as Defaults: warm-ups at 50%, 70% and 85% for 8, 5 and 2 reps ([§46.1](#461-warm-ups)); a step of 5 lb or 2.5 kg unless the exercise has its own; the plate calculator answering the lower of two equally near weights; a tenth less rounded to the step ([§45](#45-suggestions)) (T3.4).
- **A suggestion carries which case it is**, so that the screen can say its line from `strings/` as one sentence ([§45](#45-suggestions)): `progression.ts` answers a case and its numbers, not words (T3.4).
- **Volume** counts weight added to a bodyweight set and nothing for an assisted or plain one; **no estimated maximum** is made from added weight; **a first time is not a record** ([§47](#47-records-and-the-estimated-maximum)) (T3.4, T3.7).
- **A routine's planned set** holds its kind and its reps, time or distance, and a work set may hold a starting weight; **the rule** is on the routine's exercise with its range of reps ([§49](#49-routines)) (T3.4, T3.6). These are inside the `items` JSON the plan already has.
- **Finishing removes planned sets** ([§43.7](#437-finishing)): they are sent as deleted rows, as any removed set is (T3.8).
- **One workout open at a time on a phone** is the phone's rule, not the server's: the server does not refuse a second (T3.8).
- **"Put it back"** on a workout deleted elsewhere is a write with a higher `rev` and no deletion, which the plan's §7.3 already allows (T3.7, T3.8).
- **A past workout's sets** are done at the workout's start time when they have no time of their own ([§48](#48-history)) (T3.7).
- **A member's "Make my own copy" of a catalog exercise** copies no instructions and no pictures ([§41.2](#412-an-exercise)) (T3.6, T3.13).
- **The band for a workout in progress** is drawn by the shell from the phone's store ([§39](#39-where-training-is)) (T3.9; connected by T3.15, beside the band for a timer).
- **Addresses** are those of [§39](#39-where-training-is), the same under either placement of decision 4 (T3.9).
- **Earlier sections.** "Logging offline" in [§14](#14-not-in-phase-1) and "Logging check-ins offline" in [§35](#35-not-in-phase-2) now say what the owner decided on 21 Dec 2026: workouts alone.

## What was read for Phase 3, strength

The reference product's public feature pages, on its documentation site, on 21 Dec 2026, beyond those the Phase 3 plan read and lists: its pages on bodyweight exercises, the plate calculator, progression, warm-up sets, workout effort, and the exercise page of its diary. They were read for what the product does. No text, name, threshold of its own design, image or layout was taken from them, its repository was not opened, and the two pages that list its schema were not read.

Where this part and that product do the same thing, it is because the build plan asks for the same behaviour, or because it is how lifting is written down everywhere: sets of weight and reps, a planned set logged with one press, the last workout's set shown beside this one, warm-up and drop sets kept out of the counts, supersets, a rest timer, plates worked out for a side from the plates owned, an estimated maximum by a published formula. Where the behaviour is a matter of design, this project's own is used and marked where it is a Default, and where that product documents a choice of its own this part was written without it: the member's own weight is not counted into a bodyweight set, and added or assisted weight is chosen with a switch; the warm-up shares and reps; the three rules for the next set, their cases and every number in them, from the plan; the nearest weight the plates can make, shown as one answer; effort as a bare optional number on a set that nothing reads; the muscle diagram and the credits; the Training card, the band for a workout in progress and the Training place; routines with a starting weight; plans counted from their start day with nothing ever missed; the timers' set-up and results; the guide; every line a waiting workout says, the waiting screen, and what happens when a workout comes back different; and every range and cap.

The two one-rep formulas are named from their publications, as the plan cites them, and the common bar and plate sizes are facts about equipment.

## 59. Phase 3, activities and programs: how this part is read

22 Dec 2026. Task T3.2 of the [Phase 3 plan](phase-3-plan.md). Sections 59 to 78 say how each screen of the plan's second half (3B) behaves: activities from a file and typed, the track and the map, heart-rate zones, shoes, fitness tests, the run programs and their content, Training in Trends, exercise in the energy target, the workout importer, the export's new files, and routes and weather as the owner decided them. The shared package and server tasks (T3.16 to T3.20) hold their rules, the mock tasks (T3.21, T3.22) draw from them, and the owner's review of the mocks (T3.23) sends its changes back here.

They were written from the Phase 3 plan as approved on 21 Dec 2026, whose sections 9 to 11 fix what the server holds, from `PRODUCT.md`, `apps/web/DESIGN.md`, and sections 1 to 58 above as built and as changed at the first design gate (T3.12). Where this part and the plan differ on what a server holds, the plan wins and this part is wrong; [§78](#78-what-this-changes-in-the-phase-3-plan-second-half) lists what this part adds to the plan.

**Decided**, **Default** and words in quotation marks mean what they mean in Phase 1 (the top of this document). The design gate for these Defaults is T3.23, where the owner also reads the programs of [§71](#71-the-programs-week-by-week). No new decision was asked of the owner for this part: everything it adds is a Default.

### 59.1 Decisions

Made by the owner on 21 Dec 2026, with the plan ([its section 13](phase-3-plan.md#13-decisions-for-the-owner)), and on 22 Dec 2026 at the first design gate. Those that shape this half:

| Decision | Choice | Where it shows |
| --- | --- | --- |
| Files read | FIT and GPX. TCX is not read | [§63](#63-an-activity-from-a-file) |
| A map under a track | None at first: a track is drawn as a line with its marks and profile. A map appears when the install has its own tiles file. No public tile server | [§66](#66-the-track-and-the-map) |
| A routing server | None until the owner names one. Route generation is not shown, and nothing of it is drawn | [§75.1](#751-routes) |
| Weather | Built, and off until the owner or an admin turns it on for the install | [§75.2](#752-weather) |
| Under 18 | The programs, fitness tests and zones are offered at any age. The weekday shift is not offered under 18. Earning energy back is offered, since it only raises a day's target | [§60.5](#605-members-under-18) |
| Earning energy back with the adaptive figure | Not offered together | [§73.2](#732-earning-it-back) |
| What works with no connection | Workouts only. An activity is added with a connection | [§60.1](#601-states) |
| Where Training is | In the tab bar by default, as each member's choice (22 Dec 2026). A member may turn food off | [§61](#61-where-things-are-in-this-half), [§72](#72-training-in-trends) |

## 60. Rules every screen of this half follows

[Section 1](#1-rules-every-screen-follows), [section 18](#18-rules-every-phase-2-screen-follows) and [section 38](#38-rules-every-training-screen-follows) hold. This section adds what activities and programs need.

### 60.1 States

An activity is not a workout: it is written with a connection, like food and Check-in (Decided). So every screen of this half follows [§1.1](#11-states) unchanged: offline it shows what the phone has saved, with its writing controls turned off. Beyond §1.1 and [§18.1](#181-states):

| State | What the member sees |
| --- | --- |
| Reading a file | A file sent and being read: its name and "Reading…". The screen can be left; the file is found again under "To review" |
| To review | A file read and not yet saved: what it holds, waiting for the member's "Save" ([§63.3](#633-review)) |
| Could not be read | The file's name and the reason, in plain words, with "Remove" |
| No track | An activity typed, or from a file with no places: its numbers, and no line |
| The track needs a connection | The summary, splits and zones are on the phone; the line and its charts are not ([§66](#66-the-track-and-the-map)) |
| Zones not set up | Heart rate is drawn, and one line offers to set zones up ([§67](#67-heart-rate-zones)) |

What the phone saves, beyond 3A's: the summaries of the activities of today and the six days before, the member's shoes, their zones (with their settings), and the program they are on with its progress. **A track is never saved on the phone**, in the query cache, the service worker or anywhere else (the plan's §9.3).

Deleting an activity, a pair of shoes or a test result asks first. Marking a program session done or not done asks nothing and is undone by pressing again.

### 60.2 Days and times

- **An activity belongs to the day it started**, in the member's time zone ([§13.1](#131-profile)). A file's times are moments; the day is worked out from the start and shown at review, where it can be changed.
- **Nothing is logged ahead**, as in [§38.2](#382-days-and-times). A file whose start is after now is refused with that reason: the device's clock was wrong.
- **Two times.** An activity's **time** is the time spent moving; its **elapsed time** runs from start to end, pauses included. From a FIT file both are the device's own. A GPX file has no pauses marked, so its moving time is the elapsed time less every gap of more than 30 seconds between two points (Default, a named constant). A typed activity has one time, which is both.
- **Pace and speed** are worked out from the distance and the moving time, when read, and are never stored.
- A program's weeks are the program's own, counted in sessions, and not weeks of the calendar ([§70.3](#703-when-a-session-falls)).

### 60.3 Units

No new setting: everything follows the member's distance unit ([§38.3](#383-units)) and the units of Phases 1 and 2.

| What | A member on miles | A member on kilometres | Stored as |
| --- | --- | --- | --- |
| Distance | mi, to two decimals ("3.11 mi") | km, to two decimals | Metres |
| Pace, for a run, a walk and a hike | Minutes and seconds a mile ("9:42 /mi") | A kilometre ("6:02 /km") | Not stored |
| Speed, for a ride and "other" | mph, to one decimal | km/h | Not stored |
| Pace, for a swim | A hundred yards ("2:05 /100 yd") | A hundred metres | Not stored |
| Climb and elevation | Feet, whole | Metres, whole | Metres |
| Splits | A row a mile | A row a kilometre | Both, worked out when the file is read |
| Heart rate | Beats a minute, whole | The same | Beats a minute |
| Cadence | Steps a minute for a run, a walk and a hike; turns a minute for a ride | The same | As the file gives it, a minute |
| Power | Watts, whole | The same | Watts |
| Wind ([§75.2](#752-weather)) | mph | km/h | Metres a second |

- Which of pace or speed a sport shows, and tying feet to miles, are Defaults.
- A time is shown as minutes and seconds, and above an hour as hours, minutes and seconds ("1:04:32").
- Energy is in the member's energy unit; a temperature in their Check-in temperature unit.

### 60.4 A record, not advice

[§18.4](#184-a-record-not-advice) and [§38.4](#384-a-record-and-a-suggestion-not-a-verdict) hold. What they mean here:

- **An activity is never graded.** No run is called good, slow, easy or hard; no pace is coloured; nothing compares one activity with another but the member's own charts.
- **Zones are numbered, never named** (the plan's §9.5). No zone is called fat-burning, hard or best, no zone has a warning colour, and no time in a zone is called too much or too little.
- **A fitness test's result is a number with its date.** Nothing ranks it, no table of norms is shown, and the one estimate made from a test is called an estimate, with its source ([§69](#69-fitness-tests)).
- **A program is general**, and says so on its own screen in one plain paragraph ([§70.1](#701-the-list-and-a-program)). It is the one place in the app that says what to do next; it never says a session was missed, late or behind, and a session waits for the member as long as it takes.
- **Shoes past their target** are said once, plainly, as a distance. Nothing says to replace them.
- **Energy from exercise is an estimate** unless the member's device gave it or they typed it, and the screen says which of the three it is, every time.
- No predicted race time, no "fitness", "form", "load" or "readiness" figure is made (the plan's §11.1). The coach's line on Today still reads food alone.

### 60.5 Members under 18

Decided (the plan's decision 11), unless marked:

- Activities, zones, shoes, fitness tests and the programs are offered to every member alike.
- **Earning energy back** is offered: it can only raise a day's target.
- **The weekday shift is listed and not offered** ([§73.3](#733-different-days-of-the-week)), with the one line of [§11.6](#116-members-under-18).
- **The estimate of maximal oxygen uptake** from the 12-minute run is not shown for a day on which the member is under 18; the distance is kept and drawn like any result (the plan's §9.6: the estimate is for adults).
- **The maximum heart rate estimated from age** was worked out from adults. Under 18 it is still given, with one line saying so and that a typed or tested figure is better (Default).

### 60.6 Whose things

Everything in this half is the member's alone: their activities, files and tracks, zones, shoes, test results, program and progress. Nothing here is the household's, and no screen shows where another member ran. A track is where a member lives: it is served to its member only, is in no saved copy, and leaves the app only in an export the member asked to hold tracks ([§74.3](#743-the-export)). The programs' content is the app's own, the same for everyone.

### 60.7 Size caps and ranges

As in [§38.7](#387-size-caps-and-ranges): each guards against a typo or a hostile file, none is a health rule, and a typed number outside its range says "Check this number". Those the plan's §5 names are marked; the rest are Defaults, and T3.16 adds each to `LIMITS`.

| Thing | Cap or range |
| --- | --- |
| An activity file | 4 MB (the plan, as T3.3 measured) |
| Files read and waiting for review | 10 (the plan) |
| Points in a stored track; in its display copy; laps | 100,000; 2,000; 500 (the plan) |
| A typed activity's time | 1 second to 48 hours |
| A typed distance | More than 0 and at most 1,000 km |
| A typed climb | 0 to 20,000 m |
| Heart rate, typed or in a file | 20 to 250 beats a minute, as the resting heart rate kind |
| Cadence; power, in a file | 0 to 300 a minute; 0 to 3,000 W |
| A place in a file | A latitude from −90 to 90 and a longitude from −180 to 180; an elevation from −500 to 9,000 m |
| An activity's energy, typed | 0 to 20,000 kcal, as elsewhere |
| A typed maximum heart rate; a typed resting one | 100 to 250; 20 to 120 |
| A zone's bound | Each above the one below it, inside 20 to 250 |
| Pairs of shoes, retired ones included | 50 (the plan) |
| A pair's distance at the start; its target | 0 to 20,000 km; more than 0 and at most 20,000 km |
| Results of one fitness test | 1,000 |
| A 12-minute run's distance; a 5 km time; push-ups; a tested maximum | 100 to 6,000 m; 10 minutes to 2 hours; 0 to 1,000; a weight lifted, as §38.7 |
| A weekday's shift | −25% to +25%, whole, the seven summing to zero (the plan) |
| Programs a member is on | 1 (the plan) |

## 61. Where things are in this half

Training's place and tab are [§39](#39-where-training-is)'s, as the first design gate left them. This half adds:

| Place | Address | Holds |
| --- | --- | --- |
| Today | `/today` | The Training card gains the day's activities, files to review, and the program's next session ([§62](#62-activities-on-today-and-in-history)) |
| Log | `/log` | A second row beside "Workout": "Activity", which opens the add sheet ([§63.1](#631-adding-one)). It is there with food on or off |
| Training | `/training` | New rows: **Programs**, **Shoes**, **Fitness tests**. History now holds activities too. "To review" shows when files wait |
| Activities | `/training/activities/new` (choosing files, or typing one); `/training/activities/review/:jobId`; `/training/activities/:id`; `/training/activities/:id/edit` | [§63](#63-an-activity-from-a-file) to [§65](#65-a-typed-activity) |
| Zones | `/training/settings/zones` | From a row in Training settings ([§67](#67-heart-rate-zones)) |
| Shoes | `/training/shoes`, `/training/shoes/new`, `/training/shoes/:id` | [§68](#68-shoes) |
| Fitness tests | `/training/tests`, `/training/tests/:kind` | [§69](#69-fitness-tests) |
| Programs | `/training/programs`, `/training/programs/:key`, `/training/programs/:key/session/:session` | [§70](#70-run-programs) |
| Trends | `/trends` | Four new sections ([§72](#72-training-in-trends)) |
| Calculation settings | `/goals/calculation` | "Exercise" and "Different days of the week" ([§73](#73-exercise-in-the-energy-target)) |
| More | `/more` | Import and Export gain training's files ([§74](#74-importing-and-the-export)). For the owner and admins, beside the household screens: **Weather** (`/more/weather`) and **Map** (`/more/map`) |

Addresses are a Default. Each screen has a back link to where the member came from, as 3A's have.

## 62. Activities on Today and in History

**The Training card** ([§40](#40-training-on-today)) gains rows. It stays a glance: words and numbers, no line and no chart.

| The day has | The card shows |
| --- | --- |
| An activity | A row: its name, its distance and its time ("Morning run · 3.11 mi · 31:04"), opening it. With no distance, the name and the time |
| A file being read, or read and waiting | One row, "1 activity to review", opening it, or the list when there are several. On today only, whatever day the file is of |
| A program in progress, with its next session falling on this day or waiting from an earlier one | A row: the program's name, the week and session ("First 5K · Week 3, session 2"), and the session's length, opening the session ([§70.2](#702-a-session)). It is there until the session is done or skipped |
| A session done that day | The same row, marked done, beside the activity that did it when there is one |

- Workouts and activities are listed together in the order they started.
- **"Add"** on the card, on today and on a day in the past, offers "Workout" (the start sheet, or "Add a workout" on a past day, as before) and "Activity" ([§63.1](#631-adding-one)). On today, 3A's "Start a workout" stays as it is, with "Add activity" beside it (Default).
- "Show Training on Today" ([§54](#54-training-settings)) hides the card as before, and never on a day that has an activity, a file to review or a session due.
- The strength plan's routine and the program's session are two rows, each its own. Neither knows of the other.

**History** (`/training/history`, [§48](#48-history)) lists workouts and activities together, by day, the newest first, an activity with its sport, distance, time and pace or speed. Above the list, three choices: All, Workouts, Activities (Default). "Add" offers both. Files to review are listed first, under "To review", until each is saved or removed.

States drawn, beyond [§40](#40-training-on-today)'s: a day with a run; a run and a workout; a typed walk with no distance; one file being read; two to review; a session due today; a session waiting from three days ago, with no word about the days; a session done by an activity; History with both kinds, with each choice, and with a file to review; offline, where the rows are read and "Add activity" says it needs a connection.

## 63. An activity from a file

The plan's §9.2 says what the server does with a file. This section says what the member sees.

### 63.1 Adding one

"Activity" in Log, "Add activity" on Today and "Add" in History open one sheet with two choices: **"From a file"** and **"Type one"** ([§65](#65-a-typed-activity)).

- **"From a file"** opens the iPhone's own chooser, for one file or several. A file is taken when it is FIT or GPX by its first bytes, whatever its name, and at most 4 MB.
- **Refused on the phone**, before anything is sent, each with which: not a FIT or GPX file; empty; over 4 MB ("Files up to 4 MB can be read. That is more than a day of recording."); more files than there is room for among the ten that may wait.
- One line under the button says where such a file comes from, without naming a product: "A watch or a recording app can save or share an activity as a FIT or GPX file." (Default.)
- Each file is sent in two steps with its progress, as a photo is, and read by its own job.

### 63.2 Reading

- A file is usually read in a few seconds. The sheet shows each file's name with "Sending…", "Reading…" and then "Ready to review", and the member can leave at any point: nothing depends on the screen staying open.
- **The same file twice** is not read again. It answers the activity already there: "You already have this activity." with a link to it. A file that waits for review answers that review.
- **A file that cannot be read** says why, in plain words for each reason the job can end with:

| Reason | The line |
| --- | --- |
| Nothing usable in it | "This file has no activity this app can read." |
| A route with no times | "This file is a planned route, not a recorded activity. It has no times." |
| A FIT file of another kind (settings, a course, a workout plan) | "This FIT file is not a recorded activity." |
| Its start is after now | "This file says it starts in the future. Check the clock of the device that made it." |
| Damaged | "This file is damaged and could not be read." |
| The server failed | The usual error, with "Try again", which reads the same file |

- **What is distrusted** (the plan's §9.2): a point outside the world, a time that goes backwards, and a heart rate, cadence, power or elevation outside its range are left out and counted. Review says so only when there were any: "38 points were left out because their place, time or heart rate could not be right."
- A recording of more than 100,000 points is thinned evenly and review says so: "This is a long recording. One point in three was kept."
- A file that holds several activities in one recording is read as one, with the sport of its longest part, and review says so (Default).

### 63.3 Review

What will be saved, before it is. One screen an activity.

- **The line of the track**, small, so the member can tell it is the run they mean; or "No track in this file."
- **What the file says**, not changed here: the distance, the time and the elapsed time, the climb, the average and highest heart rate, and the energy where the device gave one.
- **What the member can change**: the name (the file's own where it has one, otherwise the part of the day and the sport, "Morning run", Default); the sport, guessed from the file's own word for it and never from the speed, "Other" when the file does not say; the day and the start time; shoes ([§68](#68-shoes)), filled with the usual pair for the sport; a note.
- **A program session**, when the member is on a program and the activity is a run, a walk or a hike: "This was Week 3, session 2." It is ticked when the activity's day is on or after the day that session falls on, and not ticked otherwise (Default). The app does not check the activity against the session's steps.
- **"Save"** writes the activity and opens it. **"Remove"** asks, then cancels the job and removes the file; nothing was written.
- With several files, "Save" leads to the next one, and "Save all" at the top saves each as it stands (Default).
- A review left for seven days is cancelled and its file removed (the plan's T3.28), and History says so once: "A file you did not review was removed."

### 63.4 States

Beyond [§60.1](#601-states): the sheet; choosing; each refusal on the phone; sending and reading, one file and three; ready; the same file again; each reason a file cannot be read; review with a track and heart rate, with no heart rate, with no track, with points left out, thinned, with the sport not known, with shoes and with none set up, with a program session ticked and not; saving; removing; ten waiting; a review that ran out; needs a connection.

## 64. An activity

`/training/activities/:id`, from top to bottom. A part is drawn only when the activity has it; nothing says "none" for a thing a file did not record.

- **The name**, the sport, the day and the start time.
- **Three numbers, large**: the distance, the time, and the pace or speed ([§60.3](#603-units)).
- **The rest, as a short list**: elapsed time when it differs from the time; climb and descent; average and highest heart rate; average cadence; average power; energy, with which it is ("From your device", "Estimated", "You typed this", [§73.1](#731-what-exercise-comes-to)).
- **The track** ([§66](#66-the-track-and-the-map)), with the elevation profile under it.
- **Heart rate**, as a line over the activity's time, with Trends' line chart and its rules ([§30.3](#303-reading-a-chart)).
- **Time in zones**: five rows, zone 1 to zone 5, each with its bounds in beats a minute, its time and its share of the time that had a heart rate, and a quiet bar. Time under zone 1 is one more line, "Below zone 1". One line says which zones these are: "Your zones on 3 Nov, when this was added." with **"Work out again with today's zones"** when the member's zones have changed since ([§67.3](#673-an-activitys-time-in-zones)).
- **Splits**: a row a mile or a kilometre, by the member's unit: its number, its time, its climb, its average heart rate. The last, shorter one says its distance. A split's time is its pace, so no pace column repeats it.
- **Laps**, when the device marked two or more: a row each with its distance, time and average heart rate.
- **Shoes**, the pair by name, opening it.
- **Weather**, one line, when the install has it on and it was asked for this activity ([§75.2](#752-weather)).
- **The program session** it did, by name, opening the program; and **the test** it is a result of ([§69](#69-fitness-tests)).
- **The note.**
- **Actions**: "Edit" and "Delete". "Use as a test result" and "Use for a program session" where either fits and is not already so.

Rules:

- **Under a finger.** Pressing or dragging along the elevation profile or the heart-rate chart marks that moment on both charts and on the line of the track, and shows its distance, time, elevation and heart rate in the line above, as [§30.3](#303-reading-a-chart) has it (Default).
- **What a file said is not edited** (Default): the distance, the times, the climb and the heart rate of an activity from a file are the file's. "Edit" changes its name, sport, day and start time, shoes, note, and its energy ("Use my own figure", and "Back to the estimate" or "Back to your device's figure"). Changing the sport works the estimate out again where the energy is an estimate.
- **"Delete"** asks first and says what goes with it: "Delete this run? Its track and its file are deleted too. This cannot be undone." It also says, when true, that a program session will be marked not done, and that a test result made from it will be removed. The pair of shoes loses its distance, and every sum in Trends loses the activity.
- **With no connection** the screen shows what the phone holds for the last seven days: the numbers, splits, laps and zones. In place of the line and its charts: "The track needs a connection."
- To a screen reader the track is one image with a sentence ("Track of a 3.11 mile run, 142 feet of climb."), and each chart has its summary and its table, as Trends' do. The splits are a real table.

States drawn: a run with everything; a ride, with speed; a swim; a walk with no heart rate; an activity from a file with no places; a typed one ([§65](#65-a-typed-activity)); one lap, and five; zones not set up; zones changed since, with the offer, and being worked out again; a moment under a finger; energy of each of the three kinds; weather shown; a program session and a test named; editing; deleting, with each thing its question can say; the track failing alone, beside the numbers; offline.

## 65. A typed activity

"Type one" in the add sheet, and "Edit" on a typed activity. One screen, saved with a connection.

| Field | Notes |
| --- | --- |
| Sport | Run, Walk, Hike, Ride, Swim, Other. Nothing is chosen to begin with |
| Day and start time | Today and now less the time typed, unless changed. Today or earlier |
| Time | Hours, minutes and seconds. Needed |
| Distance | In the member's unit. May be left empty (Default): a walk or a swim is often timed and not measured |
| Name | The part of the day and the sport unless typed |
| Average heart rate; climb | Optional |
| Energy | Empty, which means the estimate ([§73.1](#731-what-exercise-comes-to)); or the member's own figure |
| Shoes | The usual pair for the sport, for a run, a walk or a hike |
| Note | |

- The pace or speed is shown under the distance as it is typed.
- A typed activity has no track, no splits, no laps and no time in zones, and its screen draws none of them.
- Everything on it can be edited afterwards, and it is deleted as any activity is.
- It can do a program session and be a 5 km test result ([§69](#69-fitness-tests)), since both need only its numbers.

States drawn: empty; filled, with the pace shown; no distance; a number out of range; a day ahead refused; editing; changed elsewhere; leaving with changes; offline.

## 66. The track and the map

### 66.1 The line

Decided (the plan's decision 6): a track is always drawn on its own, by this app's own SVG, from the display copy of at most 2,000 points.

- **True to shape**: north is up, and east and north are scaled alike at the track's own latitude, so a square mile is a square. The line fits its card with a margin.
- **Marks**: the start and the end, told apart by shape and named ("Start", "End"); a small numbered mark at each whole mile or kilometre; a scale bar. No streets, names or background: without a map the line says how far and what shape, and not where.
- **A pause in the recording** is drawn as a break joined by a dashed line (Default).
- **The elevation profile** under it: elevation against distance, with Trends' chart frame, the axis fitting the track's own range.
- An out-and-back draws one line over itself; nothing is done about it (Default).
- The line is drawn in the accent, the marks in ink, in both themes; nothing is said by colour alone.

### 66.2 The map

A map goes under the line only when the install has its own tiles file (Decided). Nothing is fetched from anywhere but the app's own address: no public tile server, no fonts, no style from elsewhere.

- **For members**: where the track lies inside the file's area, the same card shows the map under the line, drawn in the app's quiet colours with roads, water, green places and names, and it can be pinched and dragged. "Line only" and "Map" switch between the two (Default), and the line alone stays the first thing drawn. A track outside the file's area, or partly outside, is drawn as the line alone.
- The map's library is loaded only when a map is shown (the plan's §9.4). If it fails to load or the phone cannot draw it, the line stays and one quiet line says the map could not be shown.
- **The credit** the tiles' data asks for is shown on the map, always, and on Credits ([§55.2](#552-credits)).
- **For the owner and admins**, More > **Map** (`/more/map`): whether the install has a tiles file; when it has, its size, the area it covers in words and as a small outline, and the credit line, which they can correct; a switch, "Show the map on activities", on once a file is found. With no file, the screen says what a tiles file is, that it is made once for the household's region and put in the install's storage outside the app, and points to `docs/operations.md` for the steps. A region's file is far larger than the app can send, so the app has no upload for it (Default).
- The screen says what the choice means in one line: "The map is drawn from a file this install holds. Nothing about where anyone ran leaves the app."

States drawn: a loop; an out-and-back; a track with a pause; a short walk, where no mile mark fits; the line with a moment marked; the profile flat and hilly; the map under a track, and "Line only"; a track outside the map's area; the map failing; Map under More with no file, with a file, and for a member who is not an admin, for whom the row is not there.

## 67. Heart-rate zones

`/training/settings/zones`, from a row in Training settings that says what is set ("5 zones, from a maximum of 180", or "Not set up"). Five zones, the member's own, by this project's reading of three published methods (the plan's §9.5). Saved with a connection.

### 67.1 Setting them up

| Choice | Asks for | Notes |
| --- | --- | --- |
| **A share of your maximum** | A maximum heart rate | The default method |
| **A share of your reserve** | A maximum and a resting heart rate | Karvonen's method: a bound is the resting rate plus a share of the difference between the two |
| **My own zones** | The lowest beat of each of the five zones | Each above the one before |

- **The maximum** is one of: typed; **tested**, the latest measured maximum of [§69](#69-fitness-tests), named with its day; or **estimated from age**, by Tanaka, Monahan and Seals' formula (2001): 208 less 0.7 times the member's age in years, worked out on the day. The screen always says which is in use ("Estimated from your age: 180"), and an estimate is called one. A new member starts on the estimate (Default); with no birth date there is no estimate, and the zones are not set up until a maximum is typed.
- **The resting rate** is the member's latest resting heart rate from Check-in ([§23](#23-vitals)), named with its day, or a typed one. With neither, the reserve method cannot be chosen and says what it needs.
- **The shares** are the widely published tenths: zone 1 from 50% to 60%, zone 2 to 70%, zone 3 to 80%, zone 4 to 90%, zone 5 to 100%. They are not changed on this screen; a member who wants other bounds types their own (Default).
- **The table under the choices** shows the five zones in beats a minute as they will be, changing as anything is typed. A worked case, for the tests: a maximum of 180 gives 90, 108, 126, 144 and 162 as the lowest beat of zones 1 to 5; with a resting rate of 60, the reserve method gives 120, 132, 144, 156 and 168.
- A bound is rounded to a whole beat, half up. A heart rate equal to a bound is in the higher zone. A heart rate above the maximum is in zone 5, and one below zone 1 is in no zone (Defaults).

### 67.2 What the screen does not say

No zone has a name, a purpose or a colour that warns ([§60.4](#604-a-record-not-advice)). One line under the title says what zones are for here: "Zones sort an activity's heart rate into five bands, so you can see where the time went." Nothing says which zone to train in, and no program names one.

### 67.3 An activity's time in zones

- **Worked out when the activity is added, and kept** (the plan's §9.5), from the stored track at up to a point a second: the time after each point goes to the zone of that point's heart rate, up to the next point or a pause. Time with no heart rate is counted nowhere.
- **The zones used are kept with it**, their bounds and the day, so an old activity still says "Zone 3: 126 to 143" as it was.
- **Changing the zones changes no past activity.** The zones screen says so when zones are saved: "New activities will use these. Activities you have already added keep the zones they had."
- **"Work out again with today's zones"** on an activity ([§64](#64-an-activity)) reads it again from its file, as a job, and replaces its time in zones and the zones kept with it. Nothing else about the activity changes. There is no way to do this for every activity at once in Phase 3 (Default).
- **With zones not set up** an activity is saved with none, and offers them once zones exist.
- A typed activity has no time in zones.

States drawn: not set up, with no birth date; the estimate from age; a typed maximum; a tested one; the reserve method with a resting rate from Check-in, typed, and missing; own zones, and a bound out of order; the line shown under 18; saving, with its line about past activities; offline.

## 68. Shoes

`/training/shoes`. Distance counted on a pair, so the member knows how far it has gone.

- **The list**: pairs in use, the most recently used first, each with its name and its distance, and its target when it has one ("Blue trail pair · 312 of 500 mi"). Retired pairs follow under their own heading. "New pair" at the top.
- **A pair** (`/training/shoes/new`, `/training/shoes/:id`): a name; the day it was first used; the distance already on it at that day, 0 unless typed; a target distance, empty unless typed (Default: the app suggests none); and "Usual pair for", none or one of Run, Walk and Hike. One pair is the usual one for a sport: choosing a second moves it, and says so.
- **Its distance** is its starting distance plus the distance of every activity that names it, worked out when read. Its screen lists those activities, the newest first.
- **On an activity**, a pair is picked at review and in "Edit", for a run, a walk or a hike, from pairs in use; the usual pair for the sport is filled in. A ride, a swim and "other" offer no shoes (Default).
- **Past its target**, said once and plainly, on its row, on its screen, and in the shoes picker: "Past its 500 mi target by 12 mi." Nothing else happens: no band, nothing on Today, no word about replacing it ([§60.4](#604-a-record-not-advice)).
- **"Retire"** asks for the day, today unless changed. A retired pair is offered on no new activity, keeps its activities and its distance, and can be brought back with "Use again".
- **"Delete"** asks first: "Delete this pair? Its 41 activities stay, with no shoes named." It is for a pair made by mistake; retiring is for one worn out.
- An activity with no distance adds nothing to a pair.

States drawn: no pairs, with one line on what this is for and "New pair"; one pair; several, with one past its target and two retired; a pair's screen with its activities; the editor new and filled; the usual pair moved; retiring; bringing back; deleting; at 50 pairs; changed elsewhere; offline.

## 69. Fitness tests

`/training/tests`. A short list of this project's own choosing, each from a published or plainly described protocol (the plan's §9.6). A result is a number the member types, or an activity they mark as the test.

| Test | The result | From an activity | What else is shown |
| --- | --- | --- | --- |
| **12-minute run** (Cooper, 1968) | The distance covered in 12 minutes | The distance the track had reached 12 minutes after its start. Needs a track of 12 minutes or more | For a day on which the member is 18 or over, an **estimated** maximal oxygen uptake: the distance in metres less 504.9, divided by 44.73, in millilitres a kilogram a minute, to one decimal. 2,400 m gives 42.4 |
| **5 km time** | The time to cover 5 km | The moving time at which the track reached 5 km. A typed activity of 5 km gives its time | Its pace |
| **Push-ups** | The most in one go, a whole number | | |
| **One-rep maximum** | A weight lifted once, for one exercise the member picks from the library | | The exercise's screen shows the latest beside its estimated maximum ([§47](#47-records-and-the-estimated-maximum)): "Tested: 225 lb on 3 Nov." |
| **Maximum heart rate** | The highest heart rate reached in an all-out effort, typed | The activity's highest heart rate | The zones can use the latest ([§67.1](#671-setting-them-up)) |

- **The list** shows each test with its latest result and day, or "Not tried yet".
- **A test's screen** (`/training/tests/:kind`): how it is done, in a few plain steps written for this app; "Add a result"; the results over time as Trends' line chart with points; and every result as a list, the newest first, each opening to be changed or deleted. The one-rep maximum has a picker for the exercise, and its chart and list are that exercise's.
- **"Add a result"** asks for the day, today or earlier, the number, and a note; or "Use an activity", which lists the member's activities that fit (a run or a walk with what the test needs) and works the number out. The same is offered from the activity ([§64](#64-an-activity)).
- **A result from an activity** names the activity and opens it. Deleting the activity removes the result, after saying so.
- **Nothing is graded** ([§60.4](#604-a-record-not-advice)): no norms, no age groups, no "good". The estimate from the 12-minute run is the one figure worked out, always called estimated, with its source named once on the test's screen and one line that it describes adults.
- **A tested one-rep maximum is not a record** of the member's sets: it is in no workout, no volume and no suggestion, and it does not change the estimated maximum, which is still worked out from sets (Default).
- **A test is hard effort**, and each screen says so in the same one line, of the kind the programs carry: "This is general information, not advice for your body. An all-out effort is not for everyone: if you are unsure, ask someone who knows your health." (Default.)
- Results are added and changed with a connection.

States drawn: the list with nothing tried, and with results; each test's screen empty, with one result, and with many; the estimate shown, and not shown under 18 with its line; adding a typed result; using an activity, with the number worked out, and with no activity that fits; a track shorter than the test needs; the one-rep maximum's picker; the tested line on an exercise's screen; deleting; changed elsewhere; offline.

## 70. Run programs

`/training/programs`. Multi-week programs written for this project (the plan's §9.7), as data in the shared package: four, written out in [§71](#71-the-programs-week-by-week), each of which a member fits to their own level and week ([§70.6](#706-fitting-a-program-to-you)). A member is on one at a time (Decided, the plan).

### 70.1 The list and a program

- **The list**: each program's name, one line on who it is for, and its length at three days a week, the gentlest first. The one in progress is first, with where the member is. With none in progress, **"Which one fits"** sits above them in four plain lines: not yet walking briskly for 30 minutes, Walking start; walking but not running yet, First 5K; running for 30 minutes, 5K to 10K or Steady running; and any of them can begin at a later week (Default).
- **A program opened** (`/training/programs/:key`): what it is and who it is for; where to begin ("You can walk briskly for 30 minutes."); **every week and every session written out**, so the member reads the whole of it before starting; and the paragraph every program carries: "This is a general program, written for no one in particular. It is not advice for your body or for any condition. Go at your own speed, repeat a week whenever you like, and stop if something hurts."
- **The words for effort**, said once on the screen and used the same way in every session: "Walk" is a brisk walk; "Run" and "Easy" are running at a speed at which you could talk in full sentences; "Steady" is a little quicker, a speed at which you could say a few words at a time. No pace, heart rate or zone is given for any step (Default).
- **"Start"** asks, in one sheet, for **the week to begin at** and **two or three days a week** ([§70.6](#706-fitting-a-program-to-you)), then the day to begin, today unless changed, and **that many weekdays**. One line, not a rule: "A day between sessions leaves room to recover." Any days can be chosen.
- **With another program in progress**, "Start" asks first: "You are on First 5K, week 3. Stop it and start this one?"

### 70.2 A session

`/training/programs/:key/session/:session`, from Today's row or the program's screen.

- **Its steps**, in order, each with its kind and its time or distance ("Run 3 min", "Walk 2 min"), a repeated group written once with its count ("5 times: run 3 min, walk 2 min"), and the whole length under them.
- **"Start with the timer"** runs the steps on 3A's Steps timer ([§51](#51-timers)): the step's name large, the time left, what comes next, a tone at each change. It is offered for a session whose steps are all by time. A session with a step by distance offers the stopwatch instead.
- **When the timer ends** it asks what a program needs and no more: "Done" marks the session done, and "Add it as an activity" opens a typed run or walk filled with the day, the start and the time, for the distance to be added ([§65](#65-a-typed-activity)); that activity then does the session. A member who also recorded the run on a watch brings the file in later and ticks the session at review ([§63.3](#633-review)), and the tick is replaced by the activity (Default).
- **Without the timer**: "Mark as done", for today or an earlier day; "Use an activity", which lists the member's runs, walks and hikes that do no session yet; and "Skip", which moves on and leaves the session marked skipped.
- **A done session** shows the day it was done and its activity, and "Not done", which takes the mark away. The activity stays an activity.
- The app never checks what was done against the steps. A session is done because the member says so.

### 70.3 When a session falls

This project's own rule, in the shared package, so the phone and the server agree.

- Sessions are done **in order**. The next session is the first one neither done nor skipped.
- **The first session falls on** the first of the member's three weekdays on or after the day the program starts. **Each later session falls on** the first of those weekdays after the day the session before it was done or skipped.
- **A session waits.** From the day it falls on, Today offers it every day until it is done or skipped. When it is done late, the sessions after it move with it: nothing is doubled up, and nothing is dropped (the plan's §9.7).
- **It can be done early**: the next session can be marked done, or run, on any day from the program's screen.
- **"Repeat this week"** on the program's screen marks the sessions of the week the member is in as not done, so the week begins again (Default). Nothing counts how many times.
- **"Week 3, session 2"** is the program's week. The screen says "about 10 weeks" of a program's length and promises no end date.
- **No word for late.** No screen says missed, behind, overdue or days late, and nothing counts sessions in a row ([§60.4](#604-a-record-not-advice)).
- A member who changes their weekdays changes when the next session falls and nothing before it.

### 70.4 The end, and stopping

- **After the last session** the program's screen says so in one plain line ("You have done every session of First 5K.") and offers the programs that follow on from it, by name. Nothing bursts or plays.
- **"Stop this program"** asks first and says what stays: "Your activities stay. The program's place is kept under Earlier programs."
- **Earlier programs** are listed under the list, each with its days and how many sessions were done. One can be started again, from its first session.
- A program in progress is on the phone, so Today shows its session and the timer runs with no connection. Marking a session done needs one, and says so; a session run on the timer with no connection keeps its result on the timer's end screen until there is one (Default).

### 70.5 States

Beyond [§60.1](#601-states): the list with none in progress, with which one fits, and with one; each of the four programs read through; starting, with the week to begin at, the days a week and the weekdays; starting at a later week on two days; starting with another in progress; a session with repeats, and one by distance; the timer running a session, on a walk step and a run step; the timer's end with both choices; marked done by hand, by an activity, and skipped; not done again; a session waiting from an earlier day; done early; repeating a week; a week just done; begun at a later week, with sessions passed over and one opened; moving to another week, back and forward; the last session done; stopping; earlier programs; weekdays changed, to two days; offline.

### 70.6 Fitting a program to you

Added on 24 Dec 2026 at the owner's ask at the design gate (T3.23): "give some options for user flexibility and skill level". Every choice here is a **Default**; the owner approved them on the mock screens on 24 Dec 2026. None of it changes a program's sessions or their order; it changes where a member begins, how fast the sessions come, and lets them move.

- **A gentler program.** Walking start ([§71.0](#710-walking-start)) is added below First 5K for someone not yet walking briskly for 30 minutes, which is where First 5K begins. It leads on to First 5K.
- **Where to begin.** Starting asks for the week to begin at: every week but the last, each with what it asks in one line, its longest run ("Runs of up to 4 min"), its longest walk in a program of walks, or its distance. Week 1 is chosen unless changed and says "where most begin". The sheet says: "Choose the first week that would not be easy for you. The weeks before it are passed over, not counted." The app does not test the member or suggest a week from their activities.
- **Passed over.** A session before the week begun at is marked *passed*, on the day the program starts. It is neither done nor skipped: "4 of 21 sessions done" counts only the sessions from the week begun at. Its row says "Passed over", and its screen says how to go back to it. The program's card says "You began at week 4. Weeks 1 to 3 are passed over." The first session after them falls as a program's first does ([§70.3](#703-when-a-session-falls)): on the first weekday on or after the start.
- **Two or three days a week.** Starting asks "Days a week": three (unless changed) or two. Two keeps every session and its order and spreads them out; the sheet says how long that makes it ("The same sessions, spread out: about 12 weeks"), counted from the week begun at. The weekdays asked for follow the number. "Change days" on the program's screen offers the same two choices, so a member can drop to two in a busy month and go back. Four or more days, and a session added to a week, are not offered: the programs build up by session, and a third session a week is what they are written for.
- **A week just done.** When the next session opens a week and the week before it was the member's own, the program's card says what the new week asks and offers to do the last one again: "Week 3 is done. Week 4: runs of up to 4 min. If week 3 felt hard, do it again before going on." with "Repeat week 3". It stays until the next session is marked, and asks nothing; going on is doing the next session. Otherwise "Repeat this week" is where it was.
- **Move to another week.** On the program's screen, under Change days: every week with what it asks, the member's own marked "You are here", and what the move will do, before it is done. Back: "Weeks 2 and 3 begin again" (their marks are taken away, like a longer Repeat this week). Forward: "Weeks 3 and 4 are passed over" (every session before the chosen week not yet marked is passed, on the day of the move). Activities stay activities. The next session then falls on the first weekday on or after that day.
- **Repeat this week** never goes back into weeks passed over.
- **Effort is the member's own.** The words for effort ([§70.1](#701-the-list-and-a-program)) are by how a run feels, not by pace, so the same program fits a slow and a quick runner. Walking for a minute is part of every running program, said on its screen.

What this changes in the shared package and the server is in the plan's §9.7, As written (24 Dec 2026). No table changes: the new mark is a kind in `done`, and the days are the `weekdays` list.

## 71. The programs, week by week

Written fresh for this project on 22 Dec 2026, from nothing but the common practice of building up slowly: run and walk in turns, lengthen the runs a little each week, never add much in one week, and put a lighter week before asking for more. No other program's weeks, numbers or words were used. **The owner reads these at the design gate (T3.23) before they ship**, and any number here is theirs to change. Every session is a Default.

Each program has three sessions a week, which a member may spread over two days a week ([§70.6](#706-fitting-a-program-to-you)). Times are minutes. The words for effort are [§70.1](#701-the-list-and-a-program)'s.

### 71.0 Walking start

Added 24 Dec 2026 ([§70.6](#706-fitting-a-program-to-you)), a Default for the owner to read. **For** someone who wants to walk more, before running or instead of it. **Begin when** you can walk for 10 minutes. **About 4 weeks**, 12 sessions, each one brisk walk.

| Week | Session 1 | Session 2 | Session 3 |
| --- | --- | --- | --- |
| 1 | Walk 10 | Walk 12 | Walk 15 |
| 2 | Walk 15 | Walk 15 | Walk 20 |
| 3 | Walk 20 | Walk 20 | Walk 25 |
| 4 | Walk 25 | Walk 25 | Walk 30 |

It ends at 30 minutes of brisk walking, where First 5K begins. **After it**: First 5K. It can be started again, as often as the member likes.

### 71.1 First 5K

**For** someone who does not run yet. **Begin when** you can walk briskly for 30 minutes. **About 10 weeks**, 30 sessions of 34 to 40 minutes.

Every session begins with a 5-minute walk and ends with a 5-minute walk; between them are the steps below. In weeks 1 to 8 the three sessions of a week are the same.

| Week | Between the walks | Running | Whole session |
| --- | --- | --- | --- |
| 1 | 10 times: run 1, walk 1½ | 10 | 35 |
| 2 | 6 times: run 2, walk 2 | 12 | 34 |
| 3 | 5 times: run 3, walk 2 | 15 | 35 |
| 4 | 4 times: run 4, walk 2 | 16 | 34 |
| 5 | 4 times: run 5, walk 2 | 20 | 38 |
| 6 | 3 times: run 7, walk 2 | 21 | 37 |
| 7 | 3 times: run 8, walk 2 | 24 | 40 |
| 8 | 2 times: run 13, walk 2 | 26 | 40 |
| 9, sessions 1 and 2 | Run 15, walk 2, run 12 | 27 | 39 |
| 9, session 3 | Run 20, walk 2, run 8 | 28 | 40 |
| 10, session 1 | Run 25 | 25 | 35 |
| 10, session 2 | Run 28 | 28 | 38 |
| 10, session 3 | Run 30 | 30 | 40 |

The program ends at 30 minutes of running without a walk. For some people that is 5 km and for others it is less; its screen says so, and that the distance follows from running regularly, not from running faster. **After it**: 5K to 10K, or Steady running.

### 71.2 5K to 10K

**For** someone who runs 5 km, or 30 minutes without a walk. **About 8 weeks**, 24 sessions: 23 of 25 to 60 minutes, and a last one of 10 km. Each week has an easy run, a run with steady parts, and a longer easy run. Weeks 4 and 8 are lighter on purpose.

| Week | Session 1 | Session 2 | Session 3 |
| --- | --- | --- | --- |
| 1 | Easy 30 | Easy 10; 3 times: steady 3, easy 2; easy 10 (35) | Easy 35 |
| 2 | Easy 30 | Easy 10; 4 times: steady 3, easy 2; easy 10 (40) | Easy 40 |
| 3 | Easy 30 | Easy 10; 3 times: steady 5, easy 3; easy 6 (40) | Easy 45 |
| 4 | Easy 25 | Easy 30 | Easy 40 |
| 5 | Easy 35 | Easy 10; 4 times: steady 5, easy 2; easy 7 (45) | Easy 50 |
| 6 | Easy 35 | Easy 10; 2 times: steady 10, easy 3; easy 9 (45) | Easy 55 |
| 7 | Easy 35 | Easy 10; steady 20; easy 10 (40) | Easy 60 |
| 8 | Easy 30 | Easy 25 | Easy, 10 km |

The last session is by distance, 10 km, shown in the member's unit ("6.21 mi"). Walking for a minute at any point in any session is part of the program, and its screen says so. **After it**: Steady running.

### 71.3 Steady running

**For** someone who runs 25 minutes without a walk and wants running to be a regular thing, with no race in mind. **About 8 weeks**, 24 sessions of 25 to 50 minutes, all easy. Weeks 4 and 8 are lighter. It can be started again when it ends, as often as the member likes.

| Week | Session 1 | Session 2 | Session 3 |
| --- | --- | --- | --- |
| 1 | Easy 25 | Easy 25 | Easy 30 |
| 2 | Easy 25 | Easy 30 | Easy 35 |
| 3 | Easy 30 | Easy 30 | Easy 40 |
| 4 | Easy 25 | Easy 25 | Easy 30 |
| 5 | Easy 30 | Easy 30 | Easy 40 |
| 6 | Easy 30 | Easy 35 | Easy 45 |
| 7 | Easy 30 | Easy 35 | Easy 50 |
| 8 | Easy 30 | Easy 30 | Easy 40 |

### 71.4 What a program is, as data

For T3.16 (and the options of [§70.6](#706-fitting-a-program-to-you), 24 Dec 2026): a program is a key, a name, its lines of text by key in `strings/`, and its weeks; a week is its sessions; a session is a list of steps, a step one of four kinds (walk, run, easy, steady) by seconds or by metres, with a repeated group held as a group and its count. A session's key is its week and its number, which is what an enrolment's progress names. A test holds that every session of the four programs has the length this section's tables give, and that every session by time fits the Steps timer's caps ([§38.7](#387-size-caps-and-ranges)): the longest, week 1 of First 5K, is 22 steps.

## 72. Training in Trends

Four new sections of [§30](#30-trends), each with its chart, headline, table and CSV, and each following §30's rules: the range, Compare, a day under a finger, the spoken summary, loading and failing alone. A section shows only when the range has something for it.

**Order** (Default): the four sit together. For a member whose tab is Training ([§39](#39-where-training-is)) they come first, above Energy and macros; for a member who keeps Foods there, they follow Mindfulness.

| Section | Chart | Headline | Notes |
| --- | --- | --- | --- |
| **Training days** | The strip of days: one small square a day, in rows of a week, filled on a day with a finished workout or an activity. Past 90 days, a bar a week of the days trained, 0 to 7 | "3.2 days a week, over 30 days" | Here alone a day with nothing is not a gap: it is a day not trained, and it counts in the average. No day is called missed or a rest day. The table's foot gives the days trained, the weeks with at least one, and the most weeks in a row with at least one, as plain numbers (the plan's §11.1) |
| **Strength** | Three charts. A bar a week of volume, with the week's workouts and work sets in the line above under a finger. For one exercise the member picks: its best estimated maximum on each day it was done, as a line with points, and its heaviest set as a second, quieter line. Work sets a muscle: a list of muscles, the most first, each with its sets a week and a quiet bar | "2.5 workouts a week · 41 work sets a week" | Always by week, whatever the range, and by month past two years (Default): a day of lifting is not compared with a day of none. The picker lists exercises done in the range, and remembers the last one while the app stays open. A set counts for each muscle its exercise mainly works, and not for those it also works (Default). Only done work and drop sets count, as in [§47](#47-records-and-the-estimated-maximum) |
| **Distance**, named by the sport picked ("Running") | A bar a week of distance. Under it, each activity's pace as a point, or speed for a ride, with the faster end at the top and the axis saying so. Under that, each activity's average heart rate as a point, on the same dates, for activities that have one | "12.4 mi a week, over 4 weeks · longest 6.2 mi on 14 Dec" | The picker lists the sports with anything in the range and opens on Running, or the sport with the most (Default). Pace and heart rate sit one above the other so the two are read together; no line is fitted through either and no figure is made from the pair |
| **Heart-rate zones** | A bar a week, stacked by zone, of time | "5 h 10 min with heart rate, over 30 days" | The zones are told apart by order and by step of one hue, never by a warning colour, and named in the table. Each activity counts with the zones it kept ([§67.3](#673-an-activitys-time-in-zones)). Time below zone 1 is in the table and not the chart |

- **The strip of days** to a screen reader is one image with its sentence ("Training days, last 30 days. 14 days with training, 3.2 a week.") and its table, as every chart is.
- **Tables** (`/trends/:section`): a row a day, the newest first: for Training days, the workouts and activities of the day by count and their time; for Strength, workouts, work sets and volume, and the picked exercise's best; for Distance, a row an activity; for zones, the time in each.
- **CSV**: Strength downloads the `workouts` file for the range, Distance and zones the `activities` file, and Training days offers both (Default).
- **Compare** gives each headline for the range before, as [§30.4](#304-comparing) does.
- **Energy and macros'** goal line follows the day's target as [§73](#73-exercise-in-the-energy-target) now works it out, as it follows the adaptive figure.
- A deleted workout, exercise, set or activity is in none of it.
- Nothing is predicted and no score is made ([§60.4](#604-a-record-not-advice)).

States drawn, beyond [§30.6](#306-trends-states): each section full at 30 days; the strip at 7, 30 and 90 days and as weekly bars at a year; a member who only lifts, and one who only runs; Strength with each picker and an exercise done once; Distance for a run, a ride (speed) and a walk with no heart rate; zones with activities under two sets of zones; the four first, and the four last; each table; compare on; one section failing beside the others.

## 73. Exercise in the energy target

Two new calculation settings ([§11](#11-calculation-settings)), both this project's own design (the plan's §11.2), both off for everyone until chosen, and both dated like every calculation setting: a change applies from today.

### 73.1 What exercise comes to

- **A day's exercise energy** is the sum of its activities' and its finished workouts' energy.
- **An activity's energy** is one of three, and the screen always says which: **"From your device"**, the file's own figure, used as it is; **"You typed this"**; or **"Estimated"**.
- **The estimate**, for an activity with no figure and for every workout: the time in hours, times the member's weight in kilograms, times the activity's metabolic equivalent less one. The "less one" is what resting would have used in that time, at the one kilocalorie a kilogram an hour a metabolic equivalent stands for, so the energy target does not count rest twice. A 70 kg member's 30-minute run: (7.5 − 1) × 70 × 0.5 = 227.5 kcal.
- **The weight** is the member's latest on or before the day, as the energy target uses. With no weight there is no estimate, and the screen says what it needs.
- **The time** is an activity's moving time, and a workout's length.
- **The equivalents**, from the 2024 Adult Compendium of Physical Activities (Herrmann and others), one a sport (**Decided** 24 Dec 2026: the owner chose the 2024 edition over the 2011 one at the design gate, T3.23):

| What | Equivalent | The Compendium's entry |
| --- | --- | --- |
| Run | 7.5 | 12020, jogging, general, self-selected pace |
| Walk | 3.8 | 17190, walking, 2.8 to 3.4 mph, level, moderate pace, firm surface |
| Hike | 6.0 | 17080, hiking, cross country |
| Ride | 7.0 | 01014, bicycling, general |
| Swim | 6.0 | 18310, swimming, leisurely, not lap swimming, general |
| A strength workout | 3.5 | 02054, resistance training, multiple exercises |
| A timed workout | 7.5 | 02040, circuit training, vigorous |
| Other | None | No estimate: the member types a figure, or it counts nothing |

  All seven were read on 24 Dec 2026 from the Compendium's own list of 2024 adult activities and its tracking guide, both on pacompendium.com. Against the 2011 figures this section first gave, running rose from 7.0 to 7.5, walking from 3.5 to 3.8, cycling moved from 01015 at 7.5 to 01014 at 7.0 (01015 is now an easy pace, at 4.3), and the timed workout fell from 8.0 to 7.5; hiking, swimming and strength are unchanged ([the plan's §9.8](phase-3-plan.md#98-as-built-the-shared-package-t316)). One figure a sport is plainly rough: a fast run uses more than a slow one. The screen calls it an estimate, and a member who wants better types their device's figure.
- **A workout's estimate** is shown as one quiet line in its summary and on its screen ("Estimated energy: 180 kcal"), worked out when read and never stored.
- No energy is taken off a day and nothing is "burned": the words are "energy used in exercise".

### 73.2 Earning it back

A new choice in calculation settings, **"Exercise"**:

| Choice | Means |
| --- | --- |
| Do not add exercise | The default. The day's target is as before |
| Add half | The target is raised by half of the day's exercise energy |
| Add all | By all of it |

- **It applies to the calculated target alone**: after the goal mode and before the safety floor (the plan). A day whose goal the member typed, or that comes from a preset on the weekly plan, is not changed, and the breakdown says so in a line (Default).
- **The breakdown** ([§11.5](#115-the-breakdown)) gains a line after the goal mode: "Exercise: +105 kcal (half of 210)", which opens to list the day's activities and workouts with the energy of each and which kind it is. With nothing logged yet the line reads "Exercise: nothing logged yet today."
- **The target moves during the day** as training is logged, and Today's energy card says why in a quiet line: "Includes 105 kcal for exercise." Macro goals in grams follow the target as they always do.
- **Not twice** (the plan's conflict 10). Choosing "Add half" or "Add all" shows, once, before it is saved: "Your activity level should now describe your day outside training. It is set to Active." with the activity level's picker open beside it. Nothing is changed for the member.
- **Not with the adaptive figure** (Decided). With "From your food and weight" chosen ([§33.1](#331-energy-you-use)), "Exercise" is listed and not offered, with the reason: "Your target is already worked out from what you eat and weigh, which includes your training." Choosing the adaptive figure while exercise is being added says the same and sets "Exercise" back to "Do not add exercise" in the same save.
- **Under 18** it is offered (Decided).
- **A past day** uses the setting it had and the training it holds now: changing or deleting a workout or an activity changes that day's target, as changing its food changes its total.

### 73.3 Different days of the week

A new part of calculation settings, **"Different days of the week"**, off until used.

- **Seven rows**, Monday first, each a whole percentage from −25 to +25. A weekday's calculated target is moved by its percentage.
- **They must sum to zero**, so the week's total is unchanged. The screen shows the sum as it is typed ("These add up to +5%. They need to add up to 0."), and Save waits.
- **A helper** fills them (Default): "Higher on these days" takes the days and a percentage, and spreads the opposite evenly over the others, rounding so the sum is zero.
- **Where it applies**: after the goal mode and exercise, before the safety floor. **The floor still holds on every day**; when it raises a lowered day the week comes to more than before, and the screen says so.
- **The breakdown** gains a line on a day it moves: "Wednesday: +10%".
- **A typed goal, or a day from the weekly plan's presets, is not shifted.** The weekly plan ([§10.4](#104-the-weekly-plan)) is for members who want different goals by hand; this is for those who want the calculated one moved.
- **Under 18 it is listed and not offered** (Decided), since it lowers some days.
- It works with the adaptive figure: it moves days and adds nothing.

### 73.4 States

Beyond [§11.7](#117-calculation-settings-states) and [§33.4](#334-states): "Exercise" at its default; half and all, with the breakdown's line open; the line about the activity level; a day with nothing logged yet; a day with a device's figure, an estimate and a typed one together; no weight; a typed goal, not changed; the adaptive figure chosen, with "Exercise" not offered; the weekday rows empty, filled by the helper, not summing to zero, and with the floor raising a day; under 18; Today's card with its line; a past day.

## 74. Importing and the export

Phase 2's importer ([§31](#31-importing)) and export ([§32](#32-export)), with training's files (the plan's §11.3). Nothing about their steps changes but what is said here.

### 74.1 The files

"What it holds" ([§31.2](#312-choosing-a-file)) gains three, each a file of this app's own format, which T3.16 defines:

| File | A row is | Notes |
| --- | --- | --- |
| **Workouts** | A set: its day, its workout, its exercise, its place in order and kind, weight, reps, time, distance, effort, a note | Rows with the same day and workout are one workout |
| **Activities** | An activity's summary | No track comes in this way: an imported row is a typed activity. A track comes from its own file ([§63](#63-an-activity-from-a-file)) |
| **Exercises** | One of the member's own exercises | As Foods are imported |

### 74.2 A workout file from elsewhere

A set a row, through the member's own mapping (the plan's conflict 9: no other product's column is named in this repository).

- **What it needs**: a date; an exercise's name; and at least one of weight, reps, time and distance. Without a column for the workout, a day's rows are one workout, named for the day (Default). Without one for order, the file's own order is kept.
- **Questions the file cannot answer**, beside §31.3's: the unit of the weight column and of the distance column.
- **Kinds of set.** When a column is matched to the set's kind, each word the file uses is set to Work, Warm-up or Drop, as meal names are set to meal types; with no such column every set is a work set.
- **Exercise names**, one new step before review. Each different name in the file is a row:
  - a name the library holds exactly, whatever the capitals or accents, is filled in, a member's own exercise before a catalog one;
  - **every other name is asked about and never guessed**: the member picks an exercise from the chooser ([§41.1](#411-the-list-and-its-search)), or "Make my own", or "Leave these rows out";
  - "Make my own" makes an exercise of the member's with that name and what its rows record. It is **private**, as imported foods are, and the screen says it can be shared afterwards from its editor (Default);
  - a name matched to an exercise whose sets record something else (reps typed for a timed exercise) is said, and those rows are among the ones that cannot be imported;
  - "Continue" waits until every name has an answer. With many names, "Make my own for all the rest" answers what is left (Default).
- **Review** counts workouts, sets and days. "Days that already have something" is by workout: a day that already has a workout is skipped unless the switch is on.
- **Rows that cannot be imported** gain: a workout past 40 exercises or 400 sets, whole; a set with nothing in it.
- **What is written**: finished workouts, every set done, on their days, with a length only where the file gave one. They count in history, records, suggestions and Trends like any other. No rest timer, no "Record" notice and nothing on Today's card but their rows.
- **Undo** removes the workouts the import wrote and the member has not changed since, and exercises it made that nothing else uses.

### 74.3 The export

- **New files**, always in the zip when there is anything for them: workouts, activities and the member's own exercises as CSV; and with the settings, as JSON: routines, plans, training settings and zones, shoes, fitness test results, and the program in progress with what was done.
- **"Include tracks"**, a second switch under "Include progress photos", off (Decided, the plan), with how many there are and one line: "A track shows where you were. Leave this off unless you want them." Ticked, the zip holds `tracks/`, one GPX file an activity, named by its day and name, written by this app from the stored track.
- The files as first sent are not in the export; the GPX holds what the app kept.
- An export brought into an empty profile reads equal, workouts and activities included (the plan's T3.26); tracks come back only by adding their files one at a time.

States drawn, beyond [§31.8](#318-importings-states) and [§32](#32-export)'s: choosing Workouts; mapping with the weight's unit asked; the kinds of set; exercise names all matched, with three to answer, with one made the member's own, with one left out, with a mismatch, and "all the rest"; review of a workout file with a day that already has one; done; undo with a changed workout kept; the export with tracks unticked and ticked.

## 75. Routes and weather

Neither is part of the gate (the plan's §10).

### 75.1 Routes

Decided: no routing server is named, so route generation is not shown anywhere: no row, no button, no setting, and nothing is asked of any service. **This spec draws no screen for it**, and T3.21 and T3.22 mock none. If the owner names a server, its screens are specified in a section of their own before T3.27 builds them.

### 75.2 Weather

Decided: built, and off until the owner or an admin turns it on. With it off nothing is shown and nothing is asked of anyone.

- **More > Weather** (`/more/weather`), for the owner and admins: one switch, "Show weather on activities", and under it exactly what turning it on does: "When someone adds an activity with a track, this install asks Open-Meteo, a weather service, for the weather at that hour, at the activity's start rounded to about a kilometre. The service is told the place and the hour, and nothing about who asked." Its credit is shown here, on each line of weather, and on Credits.
- **Each member can leave it off for themselves**: "Weather on my activities" in Training settings, shown only when the install has it on, on unless changed (Default).
- **On an activity**: one line, asked once when the activity is added and kept with it: the temperature, the wind in a word and a speed, and the sky in a word ("54 °F · light wind, 6 mph · cloudy"). The words are this app's own short list, for the service's codes. The server asks, never the phone (the plan's §10.2).
- **Not filled in afterwards**: an activity added while weather was off, typed, or with no track has none, and nothing says it is missing (Default). Nor has one that started more than 90 days before it was added, which the service's forecast address does not answer for (T3.27, Default).
- **If the service does not answer**, the activity is saved without it, and it is not asked again.
- **A forecast for a program session**: with weather on, a session's screen ([§70.2](#702-a-session)) shows the next six hours as a short row, asked when the screen is opened with a connection, for the start of the member's latest activity with a track, rounded the same way. With no such activity there is none. It is not on Today (Default).
- Nothing reads the weather: no pace is adjusted and no advice is given from it.
- T3.27 reads the service's terms as they are then and records them in the plan before any of this is turned on; if they do not allow it, this section is withdrawn. **Read on 25 Dec 2026** (the plan's §2): free for non-commercial use under a daily limit, its data under CC BY 4.0 with credit; they allow this section.

States drawn: Weather under More off and on; a member's own switch; an activity with its line, and without; a session with its forecast; the service not answering; a member who is not an admin, for whom the row is not there.

## 76. The gate, second half

The gate is the plan's §12 and adds no screen. What its parts lean on in this half:

- **Part 1, a planned strength workout.** "Trends' Strength section shows the week": its bar for that week holds the workout's volume and its work sets, equal to the workout's own summary, since both count done work and drop sets alone ([§72](#72-training-in-trends), [§47](#47-records-and-the-estimated-maximum)).
- **Part 2, an imported run.** The distance, time and average heart rate shown are the device's own figures from the file, not worked out again here ([§63.3](#633-review), [§60.2](#602-days-and-times)), so they equal the watch's own app to the rounding of [§60.3](#603-units). Its track is drawn with no map needed ([§66.1](#661-the-line)); its splits and time in zones are on its screen ([§64](#64-an-activity)), which means zones are set up first ([§67](#67-heart-rate-zones)); and Trends' Distance section has it ([§72](#72-training-in-trends)). Which app gets the file off the watch is the owner's to choose and is named nowhere in the app.

Programs, shoes, tests, the energy settings, weather and the workout importer are not part of the gate.

## 77. Not in this half

None is a bug in 3B.

| Thing | When |
| --- | --- |
| Recording an activity with the phone's GPS; anything on a watch; Apple Health | With the iOS app, after Phase 7 |
| Activities synced from a service | Phase 4 |
| TCX files, and any file but FIT and GPX | Not read (Decided) |
| Route generation | Not shown until the owner names a server (Decided); Phase 7's scope walk otherwise |
| A map from a public tile server | Not built (Decided) |
| Adding an activity with no connection | Not built (Decided): workouts alone |
| Correcting a file's distance or time; trimming or joining tracks | Not built (Default); the owner can ask for it at the design gate |
| Working zones out again for every activity at once | Not in Phase 3 |
| Pace zones, a race plan, a predicted race time, a "fitness" or "load" figure | Not planned (the plan's §1 and §11.1) |
| Named zones, or advice on which zone to train in | Not planned ([§60.4](#604-a-record-not-advice)) |
| Norms or grades for a fitness test | Not planned |
| Programs for anything but running; a program a member writes | Not in Phase 3 |
| A program that changes itself from how a session went | Not planned (the plan's conflict 7) |
| Spoken steps in a session; a tone from a locked phone | Not in Phase 3 (Decided) |
| Sharing an activity, a track or a program's progress with the household | Never: each member's data is theirs alone |
| An assistant that reviews training | Phase 6 |
| Steps changing the energy target | Phase 4, with what counts them |

## 78. What this changes in the Phase 3 plan, second half

What this part adds to or settles in the [Phase 3 plan](phase-3-plan.md), for the tasks that build it. It is recorded there in this pull request. Nothing here loosens a policy entry or adds a table. It asks for one column and two changes to columns on tables not yet built, and raises one question of the authorization rules, each marked.

- **Ranges and caps** of [§60.7](#607-size-caps-and-ranges) join `LIMITS` (T3.16).
- **Display rules** of [§60.3](#603-units): pace or speed by sport, feet with miles; no new unit setting (T3.16, T3.21).
- **Reading a file** (T3.16, T3.17): a FIT file's own summary is used as it is; a GPX file's moving time leaves out gaps of more than 30 seconds; a file of several activities is read as one; a file that starts after now is refused; the reasons of [§63.2](#632-reading) are the job's failure codes.
- **`activities.distance_m` may be empty** for a typed activity ([§65](#65-a-typed-activity)) (T3.17). *A change to a planned column.*
- **`activities.zone_seconds`** holds, beside the five times, the time below zone 1, the bounds used and the day they were the member's ([§67.3](#673-an-activitys-time-in-zones)) (T3.16, T3.17). Inside the JSON the plan already has.
- **Zones** join `settings.training`: the method; where the maximum comes from (typed, tested, estimated from age) and a typed one; where the resting rate comes from and a typed one; own bounds. A bound rounds half up, a rate on a bound is in the higher zone, above the maximum is zone 5, below zone 1 is no zone (T3.16).
- **"Work out again with today's zones"** is a job that reads the kept file again and replaces `zone_seconds` alone (T3.17).
- **Shoes**: one usual pair a sport, moved by choosing another; a pair offered for a run, a walk and a hike (T3.17).
- **`fitness_tests` gains `exercise_ref`**, empty but for a one-rep maximum ([§69](#69-fitness-tests)) (T3.18). *A column the plan's table lacks.* A result made from an activity goes when the activity is deleted.
- **`program_enrolments.done`** holds for each session one of: an activity, a tick, or skipped, each with its day; `weekdays` holds exactly three ([§70](#70-run-programs)). When a session falls is one function in `programs.ts`, used by the phone and the server (T3.16, T3.18). "Repeat this week" clears a week's marks.
- **The programs** are [§71](#71-the-programs-week-by-week)'s, with four kinds of step and the test of §71.4 (T3.16). A session's timer is 3A's Steps timer, and its end offers a typed activity (T3.25).
- **Exercise energy** ([§73.1](#731-what-exercise-comes-to)): the equivalents of its table, each checked against the publication by T3.16; time times weight times the equivalent less one; a device's figure used as it is; "other" with no estimate; a workout's energy worked out when read, with no column (T3.16, T3.20).
- **The energy target** ([§73.2](#732-earning-it-back), [§73.3](#733-different-days-of-the-week)): exercise and the weekday shift apply to the calculated target alone, in the order goal mode, exercise, shift, floor; choosing the adaptive figure sets `exercise` to `none` in the same save (T3.20).
- **Trends** ([§72](#72-training-in-trends)): the four sections' order follows the member's tab; Strength is grouped by week; a set counts for the muscles its exercise mainly works; Training days counts a day with nothing; Training days offers two downloads; five zone colours as steps of one hue join the tokens with their contrast pairings (T3.19, T3.22).
- **Importing** ([§74.2](#742-a-workout-file-from-elsewhere)): the exercise-name step and the kinds-of-set question join the mapping's answers; an exercise the import makes is private; imported workouts are finished with every set done. Undo cannot remove a workout's rows, which are never removed: it writes them as deleted with a higher `rev`, through `upsertNewer()` (T3.26).
- **The export** ([§74.3](#743-the-export)): shoes, test results and the program's progress are exported with routines and plans (T3.26).
- **What the phone keeps** ([§60.1](#601-states)): seven days of activity summaries, shoes, and the program with its progress, each the member's own under their profile ID; never a track. `CACHE_VERSION` is raised by the task that adds them (T3.24, T3.25).
- **The map's tiles file** ([§66.2](#662-the-map)) is put in the install's bucket outside the app, by steps T3.24 writes into `docs/operations.md`; its style and fonts are served from the app's own address. *A question of the authorization rules, for the owner to see in T3.24's pull request:* the file is nobody's, as the catalog's pictures are, and is read by every signed-in member, so it needs its own named exception to the rule that R2 is reached through a scope's own rows. T3.24 proposes it and does not build it before the owner has seen it.
- **Weather** ([§75.2](#752-weather)): an install setting and a member's own switch in `settings.training`; the forecast's place is the start of the member's latest tracked activity, rounded (T3.27).
- **Routes**: no screen is specified, and T3.21 and T3.22 mock none ([§75.1](#751-routes)).
- **Earlier sections.** [§40](#40-training-on-today), [§48](#48-history) and [§54](#54-training-settings) said the second half would add activities to the card and the list, and zones to the settings: [§62](#62-activities-on-today-and-in-history) and [§67](#67-heart-rate-zones) are where.

## What was read for Phase 3, activities and programs

No page of the reference product was read for this part. It was written from the Phase 3 plan, which read that product's public feature pages on 21 Dec 2026 and lists them, and records what it took from them: that these features exist. Its repository was not opened, and the two pages that list its schema were not read.

Everything that is a matter of design in sections 59 to 78 is this project's own and marked where it is a Default: the add sheet, reading and review; what a file's own figures are trusted for and what is left out; the activity's screen, the line of the track and its marks; how zones are set up, kept with an activity and worked out again; shoes and their one plain line; the list of fitness tests and how an activity gives a result; the programs' screens, the rule for when a session falls, and every week, session and number of the three programs, written on 22 Dec 2026 for this project; the four Trends sections and the strip of days; one metabolic equivalent a sport and the "less one" rule, the three choices for earning energy back, and the weekday shift with its helper; the exercise-name step of the importer; the tracks switch of the export; the weather's line, words and switches; and every range and cap.

Formulas and figures are named from their publications, as the plan cites them: Karvonen, Kentala and Mustala (1957) for the reserve; Tanaka, Monahan and Seals (2001) for the maximum heart rate from age; Cooper (1968) for the 12-minute run; Ainsworth and others (2011) for the metabolic equivalents. On 22 Dec 2026 this session searched for each and found Tanaka's formula on its PubMed record, six of the seven equivalents on copies of the Compendium's table, and Cooper's and Karvonen's only as others restate them; the publishers' own files were outside what the session could reach. T3.16 checks each against its source before using it, as the plan already requires, and corrects this spec where a source differs.
