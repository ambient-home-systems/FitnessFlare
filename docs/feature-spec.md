# FitnessFlare — Feature spec (Phase 1)

2 Dec 2026. Task T1.1 of the [implementation plan](implementation-plan.md). This document says how each Phase 1 screen behaves: what it shows, its states, its rules, and the decisions behind them. The mock tasks (T1.2 to T1.5) draw from it, the server tasks (T1.7 to T1.14) hold its rules, and the owner's review of the mocks (T1.6) sends its changes back into it.

It was written from the [build plan](build-plan.md), the implementation plan, `PRODUCT.md`, `apps/web/DESIGN.md`, the reference product's public feature pages (read 2 Dec 2026, see [What was read](#what-was-read)), and the owner's answers of 2 Dec 2026.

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
