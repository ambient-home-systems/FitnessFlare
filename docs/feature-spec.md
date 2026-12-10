# FitnessFlare — Feature spec (Phases 1 and 2)

2 Dec 2026. Task T1.1 of the [implementation plan](implementation-plan.md). This document says how each Phase 1 screen behaves: what it shows, its states, its rules, and the decisions behind them. The mock tasks (T1.2 to T1.5) draw from it, the server tasks (T1.7 to T1.14) hold its rules, and the owner's review of the mocks (T1.6) sends its changes back into it.

It was written from the [build plan](build-plan.md), the implementation plan, `PRODUCT.md`, `apps/web/DESIGN.md`, the reference product's public feature pages (read 2 Dec 2026, see [What was read](#what-was-read)), and the owner's answers of 2 Dec 2026.

**Phase 2 begins at [section 17](#17-phase-2-how-this-part-is-read)**, added on 10 Dec 2026 by task T2.2 of the [Phase 2 plan](phase-2-plan.md). Sections 1 to 16 are Phase 1 as it was built and are changed only where a Phase 2 section says so.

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
| Logging offline | Phase 3 |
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
- **Both placements are drawn** (T2.9), so the owner chooses at the design gate with both in hand. The other one: the tab bar stays as it is with Goals in it, Trends is a screen under More, and Check-in is one row on Today, under Water, that opens a Check-in screen for the day holding the same rows. Nothing is connected until one is approved, and this section is corrected to the one that is.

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
- **Adding**: the photo is sent, with its progress shown, then appears. Sending needs a connection and can be cancelled. A failure leaves the place empty with what went wrong and "Try again". The types taken are JPEG, PNG and, if T2.7's check on staging passes, HEIC as the iPhone sends it; if it does not pass, the chooser asks the phone for JPEG. The largest size is T2.7's to set, at or under what the image service takes.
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

Two additions to calculation settings ([§11](#11-calculation-settings)). The estimate itself is the plan's §9 and this project's own; this section is how it is offered and explained. **It is offered in the app only after T2.16's trial has been shown to the owner.** With no imported history, the trial runs on invented histories made from a known expenditure (the plan's §9); it is looked at again on the owner's own days once there are eight weeks of them, which does not hold the gate. If the trial fails, the first setting stays out and §33.1 is withdrawn. A member who starts fresh gets no estimate for about four weeks, and the screen's count of days and weights ([§33.1](#331-energy-you-use)) is what tells them so.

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
| Logging check-ins offline | Phase 3, with logging offline |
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
