import { activityMockScenes, activityMockScreens } from "./mockActivities";
import { alertsMockScenes, alertsMockScreens } from "./mockAlerts";
import { programsMockScenes, programsMockScreens } from "./mockPrograms";
import { workoutMockScenes, workoutMockScreens } from "./mockWorkout";

/**
 * The words of the mock harness at /mock: for reviewing the screens on a
 * phone, not part of the app. Loaded only with the mock screens.
 */
export const mockStrings = {
  index: {
    title: "Mock screens",
    intro:
      "The real screens, drawn from invented people and data. Nothing here signs in or saves anything. Each screen has its states under Mock controls at its foot.",
    theme: "Theme",
    /** The three theme choices: follow the device, or force one. */
    themeDevice: "Device",
    themeLight: "Light",
    themeDark: "Dark",
    phase0: "Phase 0",
    phase1: "Phase 1",
    phase2: "Phase 2",
    phase3: "Phase 3",
  },
  /** Words only the timers' mock needs: the routine its panel is drawn for. */
  timers: {
    routine: "Conditioning",
    routineNote:
      "On the phone this panel sits above the workout's exercises, which are ticked as usual while it runs. The workout screen is T3.10's.",
    bandNote:
      "Any screen but the timer's own: the band names the timer kept on this phone, and Open leads back to it.",
  },
  screens: {
    ...workoutMockScreens,
    ...programsMockScreens,
    ...alertsMockScreens,
    ...activityMockScreens,
    timers: {
      name: "Timers",
      detail:
        "Each kind before, running and finished: the lead-in, work and rest, paused, found again, ended while away or early, each result, logged, and a routine's timer. New in T3.11, for review.",
    },
    trainingSettings: {
      name: "Training settings",
      detail:
        "Weights lifted, the bar and plates, the usual rest, the estimated maximum, and the switches: a new member's in pounds and kilograms, saving, a phone that cannot. New in T3.11, for review.",
    },
    today: {
      name: "Today",
      detail:
        "The day: what is left, the meals, water and nutrients, and the sheets they open. New in T1.2, for review.",
    },
    providers: {
      name: "Food providers, under More",
      detail:
        "For the owner and admins: the USDA key, saved in the app and never shown again, and the contact for Open Food Facts. New, for review.",
    },
    log: {
      name: "Add food",
      detail:
        "Recent, favourites and meals; searching the library and online; and the log sheet. New in T1.3, for review.",
    },
    scan: {
      name: "Scan a barcode",
      detail:
        "The camera, typing the number, one match, several, other sources, and no match. New in T1.3.",
    },
    foods: {
      name: "Foods",
      detail: "The library: foods and meals, the filters and the search. New in T1.4, for review.",
    },
    food: {
      name: "A food",
      detail:
        "One food opened: its nutrients and portions, and what the member may do with it. New in T1.4.",
    },
    foodEditor: {
      name: "Food editor",
      detail:
        "A new food, or one being changed: basis, nutrients, portions, note, private. New in T1.4.",
    },
    meal: {
      name: "A meal",
      detail: "One meal opened, and logging it: whole, or a half. New in T1.4.",
    },
    mealEditor: {
      name: "Meal editor",
      detail:
        "Its items, a meal inside a meal, and a private food in a household meal. New in T1.4.",
    },
    goals: {
      name: "Goals",
      detail:
        "Today's goal and where it comes from, presets, the weekly plan, body, and the way to calculation settings. New in T1.5, for review.",
    },
    goalEditor: {
      name: "Edit a goal",
      detail:
        "Energy calculated or typed, macros in grams or percent, other nutrients, water, and from when. New in T1.5.",
    },
    weeklyPlan: {
      name: "Weekly plan",
      detail: "On or off, a start date, and a preset or the usual goal for each day. New in T1.5.",
    },
    calculation: {
      name: "Calculation settings",
      detail: "Formula, activity, goal mode and safety floor, with the breakdown. New in T1.5.",
    },
    firstRun: {
      name: "First-run profile",
      detail: "Offered once after signing up, with Not now. New in T1.5.",
    },
    profileSettings: {
      name: "Profile, under More",
      detail: "Birth date, sex, height and time zone. New in T1.5.",
    },
    unitsSettings: {
      name: "Units, under More",
      detail:
        "Body weight, height, water, energy, the week and dates; tape, temperature and glucose added in T2.10. New in T1.5.",
    },
    mealTypesSettings: {
      name: "Meal types, under More",
      detail: "Order, usual times, hidden, new ones, and deleting one with entries. New in T1.5.",
    },
    nutrientSettings: {
      name: "Nutrients, under More",
      detail: "Shown on Today, how each is read, and the member's own. New in T1.5.",
    },
    containersSettings: {
      name: "Water containers, under More",
      detail: "Name, size and what each counts as. New in T1.5.",
    },
    allNutrients: {
      name: "All nutrients",
      detail: "Every nutrient for the day, from Today's nutrients card. New in T1.2.",
    },
    shell: {
      name: "The shell",
      detail:
        "The frame every signed-in screen sits in: the large title, the member's initial, the bands, and the tab bar.",
    },
    more: {
      name: "More",
      detail:
        "Who is signed in, the way to passkeys and the authenticator app, the household for the owner and admins, and signing out.",
    },
    signIn: {
      name: "Sign in",
      detail:
        "Passkey first, then email and password, then a code for an account with an authenticator app.",
    },
    invitation: {
      name: "Accept an invitation",
      detail:
        "What an invitation link opens, and setting up the owner's account on an empty install.",
    },
    passkeyPrompt: {
      name: "Add a passkey, after signing up",
      detail: "Asked once, straight after a new account is made; it can be put off.",
    },
    passkeys: {
      name: "Passkeys, under More",
      detail:
        "The member's passkeys, adding another, and the reminder for a password-only account.",
    },
    authenticator: {
      name: "Authenticator app",
      detail:
        "Setting up TOTP: the password, the setup key and a first code, the backup codes; and turning it off.",
    },
    household: {
      name: "Household",
      detail:
        "For the owner and admins, under More: the members, the invitations waiting, and the way to invite someone. New in T0.16, for review.",
    },
    invite: {
      name: "Invite someone",
      detail: "An address and a role, then the link to send, with the share sheet. New in T0.16.",
    },
    member: {
      name: "A member's sign-in",
      detail: "A reset link, their role, and turning their sign-in off or on. New in T0.16.",
    },
    passwordResets: {
      name: "Password resets, under More",
      detail:
        "The reset links someone made for the member, and the band that tells them. New in T0.19, for review.",
    },
    resetPassword: {
      name: "Choose a new password",
      detail:
        "What a reset link opens. New in T0.12, for review: not connected until it is approved.",
    },
    checkIn: {
      name: "Check-in on Today",
      detail:
        "The Check-in card under Water, in every state, with Trends in Goals' place and Goals in the energy card. New in T2.9, for review.",
    },
    checkInSheets: {
      name: "Weight, measurements and vitals",
      detail:
        "The sheets Check-in's rows open, estimating body fat, and a vital reading. New in T2.9.",
    },
    checkInHistory: {
      name: "A history",
      detail:
        "Weight, a measurement, a category or a vital: the last 90 days and every value. New in T2.9.",
    },
    placement: {
      name: "Where Check-in and Trends live",
      detail:
        "Both placements of decision 6, side by side: Trends in the tab bar, or Trends under More and Check-in as its own screen. New in T2.9.",
    },
    whatToShow: {
      name: "What to show, under More",
      detail:
        "The eight Check-in rows, their order, and what Measurements, Vitals and Fasting open to. New in T2.9.",
    },
    fasting: {
      name: "Fasting",
      detail:
        "Starting a fast, a fast under way and past its target, ending and changing it, and every fast. New in T2.10.",
    },
    mood: {
      name: "Mood",
      detail:
        "Mood and energy in words, tags, a note and the time; a day's entries and every entry. New in T2.10.",
    },
    mindfulness: {
      name: "Mindfulness",
      detail:
        "A session typed in, the plain timer from start to save, and every session. New in T2.10.",
    },
    sleep: {
      name: "Sleep",
      detail:
        "The sleep sheet, a night with stages and one without, and every sleep by the day woken. New in T2.10.",
    },
    photos: {
      name: "Progress photos",
      detail:
        "A day's three poses, sending, a photo opened, all photos and comparing two days. New in T2.10.",
    },
    moodTags: {
      name: "Mood tags, under More",
      detail:
        "The member's tags: rename, reorder, remove, the starting list, at the cap. New in T2.10.",
    },
    trends: {
      name: "Trends",
      detail:
        "The range, Compare, and every section with its chart: under a finger, weeks and months, a picker, a section failing, nothing logged. New in T2.11, for review.",
    },
    trendsTable: {
      name: "A Trends table",
      detail: "Show as table: a row a day, the foot row, and Download CSV. New in T2.11.",
    },
    imports: {
      name: "Import, under More",
      detail:
        "The member's imports, where each stands, and Import a file, which leads to an open one. New in T2.12, for review.",
    },
    importFile: {
      name: "Import: choosing a file",
      detail:
        "What the file holds and the file: this app's own format, refused files, sending, reading, under 18. New in T2.12.",
    },
    importMapping: {
      name: "Import: matching columns",
      detail:
        "Each column with its first values, what the kind needs, the questions a file cannot answer, meal names and saved mappings. New in T2.12.",
    },
    importReview: {
      name: "Import: review",
      detail:
        "Counts, a sample, rows that cannot be imported, days that already have something, a range and foods. New in T2.12.",
    },
    importJob: {
      name: "Import: progress and result",
      detail: "Writing, Stop, done, failed, and undo with its own progress. New in T2.12.",
    },
    importTraining: {
      name: "Import: workouts and activities",
      detail:
        "A workout file step by step: its units and kinds of set, its exercise names matched or answered, review, done and undo; an activities file's review. New in T3.26, for review.",
    },
    export: {
      name: "Export, under More",
      detail:
        "The whole profile as one zip: photos ticked or not, making, ready, replacing, deleting, failed. New in T2.12, for review.",
    },
    adaptive: {
      name: "Calculation: energy you use",
      detail:
        "From your food and weight, and a measured resting energy, with the breakdown in each state. New in T2.12; connected in T2.21 after T2.16's trial.",
    },
    categories: {
      name: "Measurement categories, under More",
      detail:
        "The member's own things to measure: new, archived, at the cap, and deleting. New in T2.9.",
    },
    training: {
      name: "Training",
      detail:
        "The Training place: start or resume a workout, workouts waiting to be sent, and the rows to the rest. New in T3.9, for review.",
    },
    exercises: {
      name: "Exercises",
      detail:
        "The library: searching on the phone, the three filters, choosing several for a routine, and before it is set up. New in T3.9.",
    },
    exercise: {
      name: "An exercise",
      detail:
        "Pictures with their credits, or the muscle diagram; instructions, details, where it came from, and your settings. New in T3.9.",
    },
    exerciseEditor: {
      name: "Exercise editor",
      detail:
        "An exercise of your own, new or changed: a name the library has, private, at 500. New in T3.9.",
    },
    routines: {
      name: "Routines",
      detail: "None yet, a list, and at 100. New in T3.9.",
    },
    routine: {
      name: "A routine",
      detail:
        "Opened: its exercises and planned sets, a timer, an exercise gone from the library, deleting one on the plan. New in T3.9.",
    },
    routineEditor: {
      name: "Routine editor",
      detail:
        "Planned sets, starting weights, each suggestion rule, supersets, moving, replacing, and the caps. New in T3.9.",
    },
    plan: {
      name: "Plan",
      detail:
        "None, one week, four weeks in the second, starting later, ending, a deleted routine, stopping. New in T3.9.",
    },
    planEditor: {
      name: "Plan editor",
      detail:
        "A routine or nothing on each weekday of each week, the cycle's length, and its dates. New in T3.9.",
    },
    exerciseLibrary: {
      name: "Exercise library, under More",
      detail:
        "For the owner and admins: bringing the library in, its progress, the result with what was left out, a failure. New in T3.9.",
    },
    credits: {
      name: "Credits, under More",
      detail: "The sources the library came from, with their licenses. New in T3.9.",
    },
    foodAndTraining: {
      name: "Food and training, under More",
      detail:
        "Each member chooses whether to track food, and Training or Foods beside Today in the tab bar; Training unless they choose. The owner's words at the design gate. New in T3.12.",
    },
    trainingPlacement: {
      name: "Where Training lives",
      detail:
        "Both placements of decision 4: Training under More with a row in Log, or Training in Foods' place in the tab bar; and the band while a workout is open. New in T3.9.",
    },
  },
  controls: {
    title: "Mock controls",
    intro: "Not part of the screen. Choose a state to see it.",
    states: "States",
    all: "All mock screens",
  },
  placeholder: {
    today: "Today is drawn on its own mock screen, listed under Phase 1 on the index (T1.2).",
    foods:
      "Foods, the food editor and meals are drawn on their own mock screens, listed under Phase 1 on the index (T1.4).",
    log: "Add food and scanning are drawn on their own mock screens, listed under Phase 1 on the index (T1.3).",
    goals:
      "Goals, calculation settings and the first-run profile are drawn on their own mock screens, listed under Phase 1 on the index (T1.5).",
  },
  scenes: {
    ...workoutMockScenes,
    ...programsMockScenes,
    ...alertsMockScenes,
    ...activityMockScenes,
    timers: {
      list: [
        "The kinds",
        "The five kinds, each with its line; Intervals remembers its last set-up.",
      ],
      "before-intervals": [
        "Intervals, before",
        "40 s work, 20 s rest, 8 rounds, and the whole length under them.",
      ],
      "before-every-minute": ["Every minute, before", "10 rounds of a minute."],
      "before-as-many-rounds": ["As many rounds, before", "12 minutes on the clock."],
      "before-for-time": ["For time, before", "A stopwatch with a cap of 20 minutes."],
      "before-steps": [
        "Steps, before",
        "Three steps, each with a name and a time, and Add a step.",
      ],
      "before-range": [
        "Out of range",
        "Start pressed with a 2 s rest and 0 rounds: each field says what to check.",
      ],
      "sound-off": [
        "Sound off",
        "Timers do not sound: the screen says so, with the way to the setting.",
      ],
      cannot: [
        "On a phone that cannot",
        "The tone and keeping the screen awake do not work here, said before Start.",
      ],
      "lead-in": ["Lead-in", "Ten seconds before the first round, with Skip."],
      work: [
        "Work",
        "Intervals, round 3 of 8, work, with what comes next. It runs: watch it change.",
      ],
      rest: ["Rest", "Round 3 of 8, resting, said in words, not by colour."],
      paused: ["Paused", "The time stands still, with Resume."],
      "every-minute": ["Every minute, running", "Round 2 of 10, the time left in this minute."],
      "as-many-rounds": ["As many rounds, running", "One countdown: 6:40 left of 12 minutes."],
      "for-time": ["For time, running", "The stopwatch at 8:05, the cap under it, and Finish."],
      steps: ["Steps, running", "Step 2 of 3, by its name, and the next step."],
      "found-again": [
        "Found again",
        "The app was left mid-round and opened again: the round it truly reached.",
      ],
      "end-early": ["End asks", "End pressed: what was finished is kept."],
      "ended-away": [
        "Ended while away",
        "The timer ended while the app was closed: the end, and when.",
      ],
      "ended-early": [
        "Ended early",
        "Intervals ended in round 5: 4 rounds finished, which can be changed.",
      ],
      "result-intervals": ["Intervals, done", "8 rounds finished, a note, Log it and Done."],
      "result-every-minute": ["Every minute, done", "10 rounds finished."],
      "result-as-many-rounds": ["As many rounds, done", "Rounds and reps into the next, typed."],
      "result-range": ["A result out of range", "Log it pressed with nothing typed."],
      "result-for-time": ["For time, done", "Finished at 14:32: the time."],
      "result-capped": [
        "Capped",
        "The 20 minute cap was reached: Capped, and the reps done, typed.",
      ],
      "result-steps": ["Steps, done", "3 steps finished."],
      logged: ["Logged", "A timed workout for today, as Today and History list it: 12 rounds + 5."],
      "logged-offline": [
        "Logged, no connection",
        "The same, kept on this phone until it can be sent.",
      ],
      routine: [
        "With a routine",
        "The panel the workout screen draws above its exercises (T3.10 places it).",
      ],
      "routine-done": [
        "With a routine, ended",
        "The panel at its end: the result kept with the workout, its numbers typed in place. New in T3.15.",
      ],
      band: [
        "The band",
        "A timer kept on this phone, named on every other screen with Open. New in T3.15.",
      ],
      offline: ["Offline", "No connection: a timer still starts, runs and logs."],
    },
    trainingSettings: {
      pounds: [
        "A new member's, pounds",
        "Lifting in pounds: a 45 lb bar, the usual plates, 2 minutes' rest, Epley.",
      ],
      kilograms: [
        "A new member's, kilograms",
        "Lifting in kilograms: a 20 kg bar and the usual kilogram plates.",
      ],
      plates: ["Plates", "The usual pound sizes, each a switch, as many pairs as needed."],
      "plates-own": [
        "Plates, changed",
        "Kilograms, with a 1 kg size added and two pairs of 25 kg.",
      ],
      brzycki: ["Brzycki chosen", "Each formula with its line, Brzycki chosen."],
      offer: [
        "Unit changed",
        "Weights lifted moved to kilograms: switching the plates and bar is offered once.",
      ],
      saving: ["Saving", "Timers sound turned off and being saved."],
      saved: ["Saved", "The same, saved."],
      failed: ["Not saved", "The save failed: the switch says so."],
      cannot: [
        "A phone that cannot",
        "This phone cannot keep the screen awake or sound in the background: said beside each switch.",
      ],
      offline: ["Offline", "No connection: every setting is turned off."],
      loading: ["Loading", "While the settings arrive."],
      error: ["Error", "The settings did not load."],
    },
    today: {
      midday: [
        "Midday, behind",
        "Monday at lunchtime, as the approved sketch shows it: breakfast and lunch logged, dinner to come. Protein is behind, and the coach names a recent food that fits. The tea states no energy, so its row shows a dash.",
      ],
      full: [
        "Full day, under",
        "The whole day logged, under the target. Dinner is a logged meal, shown closed. Nothing is far enough off for the coach to say anything.",
      ],
      "meal-open": [
        "Logged meal open",
        "The stir-fry pressed open: its three items, and Delete all.",
      ],
      loading: ["Loading", "While the day arrives."],
      "new-member": [
        "New member",
        "Nothing logged and no profile: no target, so no ring. The US units and the built-in water button.",
      ],
      empty: [
        "Nothing logged",
        "A target, and nothing logged yet: the meal cards are their headers alone.",
      ],
      "on-target": ["On target", "Within 5% of the target: the coach says so."],
      over: [
        "Over",
        "Over the target: the ring is full and an amber arc laps it, and the number inside is the amount over.",
      ],
      limit: [
        "Limit passed",
        "Sodium is over its limit: the coach says so, and the row reads it in words.",
      ],
      "behind-no-suggestion": [
        "Behind, no suggestion",
        "Protein is behind, and none of Alex's recent foods would give enough of it.",
      ],
      past: [
        "A day before",
        "Sunday, over the target: the title is Yesterday and the coach speaks in the past tense.",
      ],
      future: ["A day after", "Tuesday, with breakfast planned: no coach on a day to come."],
      weekday: ["Further back", "Friday: the title is the weekday, and Today leads back."],
      "water-no-goal": [
        "Water, no goal",
        "No water goal, and two containers: the total alone and Other amount.",
      ],
      "water-reached": ["Water reached", "The water goal is reached."],
      kilojoules: [
        "Kilojoules",
        "Energy in kJ and water in ml: every number follows, nothing stored changes.",
      ],
      error: ["Error", "The day did not load."],
      offline: [
        "Offline",
        "No connection: the day the phone saved, and water and copying say they need a connection.",
      ],
      "signed-out": [
        "Signed out",
        "A request found the session had ended. The day stays on screen.",
      ],
      entry: [
        "Entry sheet",
        "An entry pressed: its amount, unit, meal and note, with what it comes to.",
      ],
      "entry-saving": ["Entry saving", "Save pressed and waiting."],
      "entry-failed": ["Entry not saved", "The save failed: what was typed stays."],
      "entry-conflict": [
        "Entry changed elsewhere",
        "The save named an old version (409): the sheet shows the entry as it now stands.",
      ],
      "entry-discard": [
        "Discard changes?",
        "The sheet was closed with a change unsaved: it asks first.",
      ],
      deleted: [
        "Deleted, with Undo",
        "An entry was deleted: the band at the foot offers Undo for five seconds.",
      ],
      "water-added": ["Water added", "A glass was added from its button: the same Undo band."],
      "water-other": ["Other amount", "More pressed: the fourth container, and another amount."],
      "water-entries": ["The day's water", "The total pressed: each drink, to change or delete."],
      copy: ["Copy from another day", "Yesterday first, with every meal ticked."],
      breakdown: [
        "Target worked out",
        "The Goal row pressed: how today's target is worked out. The goal mode set it.",
      ],
      "breakdown-floor": [
        "Floor raised it",
        "Mostly sitting and losing steadily: the safety floor raised the target to resting energy.",
      ],
      "breakdown-typed": [
        "A typed goal",
        "Alex typed 2,000 kcal: that sets the target, and the calculation follows for comparison.",
      ],
    },
    providers: {
      set: [
        "Key saved",
        "A key saved in the app, shown only by its last four characters, and a contact.",
      ],
      none: ["No key", "Nothing saved: searching online asks Open Food Facts only."],
      unreadable: [
        "Key unreadable",
        "The install's sign-in secret changed since the key was saved: enter it again.",
      ],
      saving: ["Saving", "Save pressed and waiting."],
      saved: ["Saved", "The key is saved; the field is empty again."],
      failed: ["Not saved", "The save failed: what was typed stays."],
      loading: ["Loading", "While the settings arrive."],
      error: ["Error", "The settings did not load."],
      offline: ["Offline", "No connection: nothing can change."],
    },
    log: {
      recent: [
        "Recent",
        "Monday at lunchtime, from the Log button: Lunch suggested, and the foods Alex logged lately with the amount each time.",
      ],
      loading: ["Loading", "While the lists arrive."],
      favourites: ["Favourites", "The foods Alex starred."],
      meals: ["Meals", "Alex's meals and the household's; a private one says so."],
      "empty-recent": ["Nothing recent", "A new member: nothing logged in the last 30 days."],
      "empty-favourites": ["No favourites", "Nothing starred yet."],
      error: ["Error", "The lists did not load."],
      searching: ["Searching", "Two letters typed: the library is being searched."],
      library: [
        "Library results",
        "“oat”: Alex's own first, then the household's, and a meal. Search online under them.",
      ],
      "library-none": [
        "None in the library",
        "“oat milk barista”: nothing in the library yet; online not asked.",
      ],
      "online-loading": ["Asking online", "Search online pressed: both providers are asked."],
      online: ["Online results", "Each provider in its own section, naming its source."],
      "provider-down": [
        "One provider down",
        "USDA did not answer; Open Food Facts' results and the library's stay.",
      ],
      "both-down": ["Both down", "Neither provider answered."],
      nothing: ["Nothing found", "Nothing anywhere: Scan, and New food with the name filled in."],
      offline: [
        "Offline",
        "No connection: the library on the phone is searched, online is off, and logging says it needs a connection.",
      ],
      "signed-out": ["Signed out", "A request found the session had ended."],
      "sheet-portions": [
        "Sheet: portions",
        "Banana: it opens at what was last logged, one medium.",
      ],
      "sheet-basis": [
        "Sheet: basis only",
        "Mixed nuts, with no portions and never logged: it opens at 100 g.",
      ],
      "sheet-count": [
        "Sheet: a count",
        "Rough oatcakes, counted: an oatcake or a pack. A private food.",
      ],
      "sheet-note": [
        "Sheet: food's note",
        "Oat milk: the household's note on the food, and the glass as the default portion.",
      ],
      "sheet-provider": [
        "Sheet: a provider's food",
        "From Open Food Facts, with nutrients it does not state, and Save to my foods.",
      ],
      "sheet-logging": ["Sheet: logging", "Log pressed and waiting."],
      "sheet-failed": ["Sheet: not logged", "The log failed: what was typed stays."],
      "sheet-offline": ["Sheet: offline", "No connection: Log is off and says why."],
    },
    scan: {
      scanning: ["Scanning", "The camera is on, with the frame and the light."],
      asking: [
        "Asking for the camera",
        "Scan pressed: the iPhone asks before the camera turns on.",
      ],
      looking: ["Looking up", "A barcode was read and is being looked up."],
      "one-match": [
        "One match",
        "The household's oat milk has it: the log sheet opens, with Other sources.",
      ],
      "other-sources": [
        "Other sources",
        "The household's food beside Open Food Facts', per 100 ml; USDA did not answer.",
      ],
      several: ["Several matches", "Two of the library's foods have the barcode: choose one."],
      "not-found": ["No match", "Nobody has 0 12345 67890 5."],
      refused: [
        "Camera refused",
        "The camera is not allowed: how to allow it, and typing still works.",
      ],
      offline: ["Offline", "Your own foods are looked up; Open Food Facts waits."],
    },
    foods: {
      foods: ["Foods", "Alex's foods and the household's, by name, with whose each is."],
      meals: ["Meals", "Alex's meals and the household's; a private one says so."],
      loading: ["Loading", "While the library arrives."],
      empty: ["New member", "Nobody has made a food yet."],
      yours: ["Yours", "The filter on Yours: Alex's own, the private one included."],
      household: ["Household", "The filter on Household: what others made and shared."],
      favourites: ["Favourites", "The filter on Favourites."],
      "search-none": ["No match", "A search that finds nothing."],
      error: ["Error", "The library did not load."],
      offline: ["Offline", "No connection: what the phone saved."],
    },
    food: {
      own: ["Alex's own", "Porridge oats: Alex made it, so Edit and Delete. It has a barcode."],
      household: [
        "A household food",
        "Banana, made by someone else: Make my own copy, and nothing says who made it.",
      ],
      private: ["A private food", "Rough oatcakes: seen by Alex alone."],
      note: ["With a note", "Oat milk, the household's: its note and its default portion."],
      log: ["Log", "Log pressed: the log sheet over it."],
      delete: [
        "Delete?",
        "Delete pressed: it says the diary keeps what was logged, and which meals it leaves.",
      ],
      deleting: ["Deleting", "Delete confirmed and waiting."],
      loading: ["Loading", "While the food arrives."],
      error: ["Error", "The food did not load."],
      gone: ["Gone", "Deleted, or made private by its maker, since the list was loaded."],
      offline: ["Offline", "No connection: Log, the star, Edit and Delete wait."],
    },
    foodEditor: {
      new: ["New", "A new food: empty, with the basis at 100 g."],
      filled: ["Filled", "Porridge oats being changed, with two portions."],
      count: ["A counted food", "Rough oatcakes: a basis of 1 oatcake, and a pack of 10."],
      problems: ["Problems", "Save pressed with no name, no energy and a portion with no size."],
      "energy-check": [
        "Energy check",
        "The macros come to far more than the energy typed: a notice, and Save still works.",
      ],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed: what was typed stays."],
      conflict: [
        "Changed elsewhere",
        "Changed on another device (409): it shows as it now stands.",
      ],
      discard: ["Discard changes?", "Leaving with changes unsaved: it asks first."],
      offline: ["Offline", "No connection: Save waits and says why."],
    },
    meal: {
      foods: ["Three foods", "Chicken stir-fry: three foods, the totals worked out from them."],
      nested: ["A meal in a meal", "Sunday brunch holds Overnight oats and a coffee."],
      unavailable: [
        "Item gone",
        "Work lunchbox: a granola bar that is no longer available adds nothing and is skipped.",
      ],
      household: ["A household meal", "Overnight oats, made by someone else: Make my own copy."],
      hidden: [
        "Not theirs to see",
        "Someone else's household meal holding a food Alex cannot open: no name, adds nothing (T1.23).",
      ],
      "log-one": ["Log, whole", "Log pressed: one of it."],
      "log-half": ["Log, a half", "A half: every item at half its amount."],
      "log-nested": [
        "Log a meal in a meal",
        "Every food inside the inner meal is logged, each once.",
      ],
      logging: ["Logging", "Log pressed and waiting."],
      "log-failed": ["Not logged", "The log failed, and nothing was added."],
      "log-offline": ["Log offline", "No connection: Log waits."],
      delete: ["Delete?", "Delete pressed: the diary keeps what was logged."],
      loading: ["Loading", "While the meal arrives."],
      error: ["Error", "The meal did not load."],
      gone: ["Gone", "Deleted, or made private by its maker."],
    },
    mealEditor: {
      edit: ["Editing", "Chicken stir-fry: its items, each with its amount, moved and removed."],
      new: ["New", "A new meal, empty."],
      "add-food": ["Add food", "Add food pressed: the library's foods, searched by name."],
      "add-meal": [
        "Add meal, depth refused",
        "Add meal pressed on the Snack plate: Brunch for two would make it four deep, so it is not offered.",
      ],
      itself: [
        "Add meal, itself refused",
        "Editing Sunday brunch: Brunch for two holds it, so it is not offered.",
      ],
      unavailable: [
        "Item gone",
        "Work lunchbox: the granola bar is no longer available, with Remove.",
      ],
      "private-food": [
        "Private food",
        "Saving the household's Snack plate, which holds Alex's private oatcakes: it asks first.",
      ],
      problems: ["No name", "Save pressed with no name."],
      saving: ["Saving", "Save pressed and waiting."],
      discard: ["Discard changes?", "Leaving with changes unsaved."],
      offline: ["Offline", "No connection: Save waits."],
    },
    goals: {
      usual: [
        "Usual goal",
        "Alex's goal since 1 Nov: energy calculated, macros in grams, limits, water; two presets; the plan off.",
      ],
      "new-member": [
        "New member",
        "No profile: no energy target, and the way to add what is missing. The goal a new member starts with.",
      ],
      typed: ["Typed energy", "Alex typed 2,000 kcal."],
      day: ["Set for today", "A goal set for this one day."],
      weekly: ["Weekly plan on", "Monday's goal comes from the plan: Training day."],
      "no-presets": ["No presets", "Nothing saved under a name yet."],
      "delete-preset": [
        "Delete a preset in use",
        "Deleting Rest day, which the plan uses on three days.",
      ],
      "no-weight": ["No weight", "No weight yet."],
      weight: ["Update weight", "Update pressed: today's weight, in pounds."],
      loading: ["Loading", "While the goals arrive."],
      error: ["Error", "The goals did not load."],
      offline: ["Offline", "No connection: what the phone saved, and nothing changes."],
    },
    goalEditor: {
      usual: [
        "Grams",
        "Alex's goal: energy calculated, macros in grams, three other goals, water.",
      ],
      default: [
        "A new member's",
        "Calculated, and 20, 50 and 30 percent, with the grams they come to.",
      ],
      typed: ["Typed energy", "2,000 kcal typed."],
      "under-floor": [
        "Under the floor",
        "1,400 kcal typed, under the safety floor: said, and used as typed.",
      ],
      "not-100": ["Not 100%", "Percentages that come to 95."],
      "no-profile": ["No profile", "Calculated, with nothing to calculate from."],
      day: ["For one day", "Opened from Today: Just this day is offered."],
      preset: ["A preset", "Training day, with its name."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed: what was typed stays."],
      discard: ["Discard changes?", "Leaving with changes unsaved."],
      offline: ["Offline", "No connection: Save waits."],
    },
    weeklyPlan: {
      on: ["On", "Training on Monday, Wednesday and Friday; Rest on Tuesday, Thursday and Sunday."],
      off: ["Off", "Every day uses the usual goal."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed."],
      offline: ["Offline", "No connection: Save waits."],
    },
    calculation: {
      default: ["Alex's", "Mifflin-St Jeor, lightly active, losing gently, the standard floor."],
      harris: [
        "Revised Harris-Benedict",
        "Another formula chosen. The mock's breakdown stays Mifflin-St Jeor's; T1.13 works it out live.",
      ],
      katch: [
        "Katch-McArdle",
        "A formula whose input is missing: body fat arrives in Phase 2. No number.",
      ],
      custom: ["Custom", "A custom change of −15%."],
      "custom-out": ["Custom, out of range", "−30% typed: the range is said."],
      weekly: ["Weekly change", "1 lb a week down, with the daily estimate."],
      "weekly-limit": ["Weekly, at the limit", "1 kg a week down, the most allowed."],
      floor: [
        "Floor raised it",
        "Mostly sitting and losing steadily: the standard floor raised the target to resting energy.",
      ],
      "floor-custom": ["Custom floor", "A floor Alex typed, with the standard figure beside it."],
      "floor-off": ["Floor off", "No floor, with the standard figure and the warning."],
      "under-18": [
        "Under 18",
        "Sam, 15: Oxford (Henry) alone, no losing, the floor fixed, and the line that says why.",
      ],
      "no-sex": [
        "No sex given",
        "The formulas that need it say so, and the lower minimum is used.",
      ],
      incomplete: ["Profile not complete", "No height: no number until it is added."],
      saving: ["Saving", "Save pressed and waiting."],
      offline: ["Offline", "No connection: Save waits."],
    },
    firstRun: {
      empty: ["Empty", "Straight after signing up: nothing filled in."],
      filled: ["Filled", "Everything given."],
      target: ["Target shown", "Saved: the target it comes to, and how it is worked out."],
      how: ["How it is worked out", "How this is worked out pressed: the breakdown Today shows."],
      missing: [
        "Something left out",
        "Saved without a height: no Calculated target yet, and the screen says which.",
      ],
      "out-of-range": ["Out of range", "Save pressed with a height of 9 ft."],
      "under-18": ["Under 18", "A birth date in 2011: the line that says why some choices wait."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed: what was typed stays."],
    },
    profileSettings: {
      saved: ["As saved", "Alex's profile."],
      changed: ["Changed", "Height changed: it says the target changes from today."],
      empty: ["Nothing given", "A member who pressed Not now."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed."],
      offline: ["Offline", "No connection: Save waits."],
    },
    unitsSettings: {
      us: [
        "A new member's",
        "The US set: pounds, feet and inches, fluid ounces, kilocalories; inches, °F and mg/dL.",
      ],
      metric: [
        "Metric and kJ",
        "Kilograms, centimetres, millilitres and kilojoules; centimetres, °C and mmol/L.",
      ],
      saving: ["Saving", "Save pressed and waiting."],
      offline: ["Offline", "No connection: Save waits."],
    },
    mealTypesSettings: {
      list: ["The list", "The four built in, a custom one with a time, and a hidden one."],
      "delete-entries": [
        "Delete one with entries",
        "Pre-workout has 14 entries: hide it, move them, or delete them too.",
      ],
      "delete-empty": ["Delete an empty one", "Supper has no entries: it goes at once."],
      saving: ["Saving", "Save pressed and waiting."],
      offline: ["Offline", "No connection: Save waits."],
    },
    nutrientSettings: {
      default: [
        "A new member's",
        "Fibre, sugars and sodium shown; each nutrient's usual direction; Alex's Omega-3.",
      ],
      "delete-custom": ["Delete Omega-3", "Deleting a nutrient of Alex's own asks first."],
      saving: ["Saving", "Save pressed and waiting."],
      offline: ["Offline", "No connection: Save waits."],
    },
    containersSettings: {
      list: ["Four containers", "The first three are Today's buttons; a mug of tea counts as 90%."],
      empty: ["None", "No containers: Today offers the built-in 8 fl oz."],
      metric: ["Millilitres", "The same list in millilitres."],
      saving: ["Saving", "Save pressed and waiting."],
      offline: ["Offline", "No connection: Save waits."],
    },
    allNutrients: {
      full: [
        "Midday",
        "Monday at lunchtime: every nutrient, grouped, with Alex's own Omega-3 last.",
      ],
      empty: ["Nothing logged", "Nothing logged yet: dashes, and the goals."],
      loading: ["Loading", "While the day arrives."],
      error: ["Error", "The day did not load."],
      offline: ["Offline", "No connection: what the phone saved."],
    },
    shell: {
      own: ["Signed in", "Alex, signed in, on their own data: the only data anyone sees."],
      loading: [
        "Loading",
        "Before /me has answered: the profile initial and the page are placeholders.",
      ],
      error: ["Error", "/me did not answer: the page says so and offers to try again."],
      offline: ["Offline", "No connection: the band says what is shown is what the phone saved."],
      "signed-out": [
        "Signed out",
        "A request found the session had ended. What is on screen stays, and the band offers to sign in again.",
      ],
      reset: [
        "Reset link made",
        "Sam, signed in: Robin made a reset link for them. The band stays on every screen until Sam presses Got it on this phone. New in T0.19.",
      ],
      "sign-out-offline": [
        "Sign out, offline",
        "More: Sign out pressed with no connection. The member stays signed in, and More says so (T1.23).",
      ],
      "sign-out-failed": [
        "Sign out failed",
        "More: the server did not end the session. The member stays signed in (T1.23).",
      ],
      "sign-out-waiting": [
        "Sign out, workouts waiting",
        "More: Sign out pressed with 2 workouts that could not be sent first. Asked before signing out; nothing is removed (T3.8, feature spec §53.5).",
      ],
    },
    signIn: {
      ready: ["Ready", "As the screen first opens."],
      "passkey-waiting": ["Passkey waiting", "Safari is showing the passkey sheet."],
      "passkey-cancelled": [
        "Passkey cancelled",
        "The passkey sheet was closed without signing in.",
      ],
      "password-waiting": ["Password waiting", "The email and password are being checked."],
      "wrong-password": ["Wrong password", "The email and password did not match."],
      "rate-limited": ["Too many tries", "The rate limit in front of sign-in answered 429."],
      "not-allowed": [
        "Not a member",
        "A sign-in the library knows, with no member behind it, or one turned off.",
      ],
      unavailable: ["Unavailable", "The sign-in routes answered 503."],
      offline: ["Offline", "No connection: nothing can be pressed until it is back."],
      code: ["Code", "The password was right, and the account has an authenticator app."],
      "code-wrong": ["Wrong code", "The code from the app did not match."],
      "backup-code": ["Backup code", "Signing in with a backup code in place of the app."],
    },
    invitation: {
      open: ["Open", "An open invitation, for jordan@example.com."],
      checking: ["Checking", "While the invitation is looked up."],
      creating: ["Creating", "The account is being made."],
      problems: ["Problems", "Create account pressed with no name and a short password."],
      "create-failed": [
        "Create failed",
        "The sign-up was refused for a reason that is not one field.",
      ],
      invalid: ["Unusable", "The link is expired, used, or replaced (404)."],
      "check-failed": ["Check failed", "The lookup did not answer."],
      offline: ["Offline", "No connection: the account cannot be made until it is back."],
      "first-run": [
        "Empty install",
        "Nobody has signed up yet: the first account is the owner's, and needs no invitation.",
      ],
    },
    passkeyPrompt: {
      ask: ["Ask", "Straight after the account is made."],
      waiting: ["Waiting", "Safari is showing the Face ID or Touch ID sheet."],
      cancelled: ["Cancelled", "The sheet was closed without adding a passkey."],
      unsupported: ["Not supported", "The browser cannot make passkeys."],
      added: ["Added", "A passkey was added."],
      offline: ["Offline", "No connection."],
    },
    passkeys: {
      one: ["One passkey", "Alex has one passkey."],
      none: [
        "None, with reminder",
        "A member who signs in with only a password: the reminder shows.",
      ],
      loading: ["Loading", "While the passkeys are listed."],
      failed: ["Error", "The list did not load."],
      waiting: ["Waiting", "Adding another: Safari is showing its sheet."],
      cancelled: ["Cancelled", "The sheet was closed without adding a passkey."],
      offline: ["Offline", "No connection: the list is what the phone saved, and adding waits."],
    },
    authenticator: {
      password: ["Password", "The library asks for the password before setting up."],
      "wrong-password": ["Wrong password", "The password did not match."],
      setup: [
        "Setup key",
        "The link to Passwords, the QR code for another device, the setup key, and the first code.",
      ],
      "code-wrong": ["Wrong code", "The first code did not match."],
      backup: ["Backup codes", "The app is on: the ten backup codes, shown once."],
      on: ["On", "What the screen shows once the app is set up."],
      "turn-off": [
        "Turning off",
        "Turn off was pressed: the password again, before the app is turned off (T0.12).",
      ],
      offline: ["Offline", "No connection."],
    },
    household: {
      owner: ["Owner", "Alex, the owner: three members, one turned off, and two invitations."],
      admin: ["Admin", "Robin, an admin, sees the same list."],
      loading: ["Loading", "While the members and invitations are listed."],
      "no-invitations": ["No invitations", "Nobody is waiting to join."],
      withdrawing: ["Withdrawing", "Withdraw was pressed on Jordan's invitation."],
      "withdraw-failed": ["Withdraw failed", "The invitation could not be withdrawn."],
      failed: ["Error", "The list did not load."],
      offline: [
        "Offline",
        "No connection: the list is what the phone saved, and nothing can change.",
      ],
    },
    invite: {
      owner: ["Owner", "The owner chooses member or admin."],
      admin: ["Admin", "An admin can invite members only."],
      problems: ["Problems", "Make pressed with an address that is not one."],
      creating: ["Making", "The invitation is being made."],
      "already-member": ["Already a member", "The address belongs to a member (409)."],
      failed: ["Failed", "The invitation could not be made."],
      made: ["Made", "The link to send, with Share and Copy."],
      offline: ["Offline", "No connection."],
    },
    member: {
      ready: ["A member", "Sam, seen by the owner: a reset link, make an admin, turn off."],
      "by-admin": [
        "Seen by an admin",
        "Robin looks at Sam: no role change, since only the owner can.",
      ],
      "making-link": ["Making a link", "Make a reset link was pressed."],
      "link-made": ["Link made", "The reset link to send, with Share and Copy."],
      "confirm-off": ["Turn off?", "Turn off sign-in was pressed: the screen asks first."],
      "turning-off": ["Turning off", "Confirmed, and waiting."],
      "turned-off": ["Turned off", "Casey's sign-in is off; it can be turned back on."],
      conflict: ["Changed meanwhile", "Someone else changed this member first (409)."],
      "no-password": ["No password", "A reset link for a member with no password (409)."],
      admin: ["An admin, by the owner", "Robin, seen by Alex: make a member, or turn off."],
      peer: ["An admin, by an admin", "Nothing to offer, and the screen says why."],
      self: ["Yourself", "Alex looks at their own row."],
      loading: ["Loading", "While the member is fetched."],
      failed: ["Error", "The member did not load."],
      gone: ["Gone", "The member is no longer in the household."],
      offline: ["Offline", "No connection."],
    },
    passwordResets: {
      one: [
        "One link",
        "Robin made a reset link for Sam, and Sam has not yet pressed Got it on this phone.",
      ],
      several: ["Two links", "Robin's, and an older one by someone no longer in the household."],
      seen: ["Got it pressed", "The band is hidden on this phone; the list stays for 30 days."],
      none: ["None", "Nobody has made a reset link for Sam in the last 30 days."],
      offline: [
        "Offline",
        "No connection: the list is what the phone saved, and Got it still works.",
      ],
    },
    resetPassword: {
      ready: ["Ready", "A reset link has just been opened."],
      problems: ["Problems", "Save pressed with a password that is too short."],
      saving: ["Saving", "The new password is being saved."],
      failed: ["Failed", "The library did not save it, for a reason that is not the link."],
      saved: [
        "Saved",
        "The password is changed; every other device is signed out and the passkeys are gone.",
      ],
      invalid: ["Unusable", "The link is expired, used, or replaced."],
      offline: ["Offline", "No connection: nothing can be saved until it is back."],
    },
    fasting: {
      start: ["Start a fast", "The start sheet on Today: now, and Alex's usual 16 h target."],
      "start-earlier": ["Started earlier", "Begun at 20:30 last night, typed as a local time."],
      "start-other": ["Other target", "A target typed in whole hours: 36 h."],
      "start-none": ["No target", "A fast with no target: it counts, with no bar."],
      "start-later": [
        "Later than now",
        "A start time after now is refused: nothing in Check-in is logged ahead.",
      ],
      already: [
        "Already under way",
        "Start pressed with a fast open, as from a second phone: the open one is shown.",
      ],
      "in-progress": ["Under way", "13 h 20 min of 16 h, worked out from the start time."],
      near: ["Near the target", "15 h 50 min of 16 h: it reaches 16 h at 12:50."],
      "past-target": [
        "Past the target",
        "16 h 40 min: target reached at 12:00, and the count goes on.",
      ],
      "no-target": ["No target", "The time gone alone, and no bar."],
      end: ["End fast", "Ending now: its length is shown before it is saved."],
      "end-earlier": ["Ended earlier", "Ending at 11:30, after the start and before now."],
      "end-before-start": ["End before start", "An end before the fast began is refused."],
      change: ["Change", "The start time, the target and a note."],
      history: [
        "Every fast",
        "The newest first, each with its length and target; one short of it, and none marked failed.",
      ],
      "history-empty": ["No fasts", "Nothing yet, and Add a past fast."],
      "add-past": ["Add a past fast", "A start and an end, typed afterwards."],
      "history-error": [
        "Did not load",
        "The fasts did not arrive: the screen says so and offers to try again.",
      ],
      "under-18": ["Under 18", "Sam: fasting is listed and not offered, with the one line."],
      offline: ["Offline", "The count goes on; End fast and Change are turned off."],
    },
    mood: {
      empty: ["Empty", "The mood sheet on today, with no entries yet."],
      "mood-only": ["Only a mood", "Good chosen, nothing else: that is enough to save."],
      everything: ["Everything", "Mood, energy, two tags and a note."],
      nothing: ["Nothing chosen", "Save pressed with nothing: an entry needs at least one part."],
      three: ["Three entries", "A new entry, with the day's three under the form."],
      opened: [
        "An entry opened",
        "The 12:20 entry carries Gym, a tag since renamed: it keeps the word.",
      ],
      "tags-cap": ["Ten tags", "Ten tags on one entry: the rest are turned off."],
      "other-day": ["Another day", "Saturday: the time is asked for."],
      history: [
        "Every entry",
        "By day, the newest first, each with its time, words, tags and note.",
      ],
      "history-empty": ["No entries", "Nothing logged yet."],
      offline: ["Offline", "No connection: Save is turned off."],
    },
    moodTags: {
      list: ["Alex's tags", "Ten tags, one of Alex's own, in Alex's order."],
      starting: ["A new member's", "The ten FitnessFlare starts with."],
      empty: ["None", "Every tag removed: add one or use the starting list."],
      "at-cap": ["At the cap", "Thirty tags: adding is turned off until one is removed."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed: the list stays as changed."],
      offline: ["Offline", "No connection: Save waits."],
    },
    mindfulness: {
      typing: ["Typing a session", "The sheet on today, with the day's two sessions under it."],
      opened: ["A session opened", "The 12:00 breathing session, to change or delete."],
      range: ["Out of range", "Zero minutes: a session is 1 to 1,440."],
      "other-day": ["Another day", "Saturday: the start time is asked for, and no timer."],
      timer: ["Timer, before", "A length of 10 minutes, the kind, and the tone."],
      "timer-cannot": [
        "Timer, on a phone that cannot",
        "Where the tone or keeping the screen awake does not work, the timer says so first.",
      ],
      "tone-off": ["Tone off", "No sound: the screen alone says when it is done."],
      running: ["Running", "4:12 gone and 5:48 left of 10 minutes: Pause and End, nothing else."],
      "running-open": ["No set length", "7:40 gone, and no time left shown."],
      paused: ["Paused", "Stopped at 4:12, with Resume."],
      "found-again": [
        "Found again",
        "The app was left and opened again: the timer was still running.",
      ],
      done: ["Done", "10 minutes reached: the session filled in, to add a note and save."],
      short: ["Under a minute", "Ended at 0:40: save 1 minute or discard."],
      "save-failed": ["Could not save", "The save failed: the session is still here."],
      waiting: ["Waiting to save", "No connection: the timed session waits on this screen."],
      history: ["Every session", "By day, the newest first, each with its time, length and kind."],
      "history-empty": ["No sessions", "Nothing logged yet."],
      offline: ["Offline", "No connection: the sheet's Save is turned off."],
    },
    sleep: {
      first: ["A first sleep", "The sheet on today, starting at 23:00 and 07:00."],
      "last-times": ["Last session's times", "Starting at 23:10 and 06:50, as the last session."],
      nap: ["A nap", "11:30 to 12:10 today: a session of its own."],
      "wake-before": ["Wake before bed", "A wake time before the bedtime is refused."],
      "too-long": ["Over 24 hours", "A day typed wrong: a sleep is at most 24 hours."],
      overlap: [
        "An overlap",
        "It overlaps last night's sleep: it says which, and can still be saved.",
      ],
      "night-stages": [
        "A night with stages",
        "From an import: time asleep and awake, each stage's minutes, the strip and its table.",
      ],
      "night-plain": ["A night without", "Typed: its times, its length and Change."],
      "change-stages": [
        "Changing a night with stages",
        "Bedtime moved: the sheet says the stages will be removed.",
      ],
      "two-sessions": ["A day with two", "Sunday's nap opened, with the night before it listed."],
      history: [
        "Every sleep",
        "By the day woken, the newest first; Sunday's two sessions with their total.",
      ],
      "history-empty": ["No sleep", "Nothing logged yet."],
      offline: ["Offline", "No connection: Save is turned off."],
    },
    photos: {
      none: ["None", "A day with no photos: three places, each with Add."],
      one: ["One of three", "Front added; side and back still empty."],
      all: ["All three", "Front, side and back."],
      sending: ["Sending", "The side photo at 45%, with Cancel."],
      "send-failed": [
        "Could not send",
        "The place is empty again, with what went wrong and Try again.",
      ],
      "wrong-type": [
        "A type not taken",
        "A file that is not a photo: the place says which kinds are taken.",
      ],
      "too-large": ["Too large", "A photo over the size limit."],
      opened: ["A photo opened", "Across the screen, with Replace and Delete."],
      "replace-ask": ["Replace, asking", "The old photo cannot be brought back, so it asks first."],
      "delete-ask": ["Delete, asking", "No Undo here: it asks first."],
      "all-photos": [
        "All photos",
        "The days with photos, the newest first, small copies in pose order.",
      ],
      "all-empty": ["No photos", "Nothing yet."],
      compare: ["Compare", "Front, the first day and the latest, side by side at the same size."],
      "compare-one": ["Only one day", "One day has the pose: nothing to compare yet."],
      offline: [
        "Offline",
        "Photos are never saved on the phone: one card says they need a connection.",
      ],
    },
    checkIn: {
      usual: [
        "Usual day",
        "Alex's rows as most days start: weight, measurements and vitals, nothing logged yet. Weight shows the last one and its day.",
      ],
      "new-member": ["New member", "Weight alone, as a new member starts, and no weight yet."],
      "weight-logged": ["Weight logged", "This morning's weight is in; the rest still say Add."],
      "all-empty": ["Everything on, empty", "All eight rows turned on, and nothing on the day."],
      "all-full": [
        "Everything on, full",
        "Something in every row: four measurements read as two and 2 more, vitals as the latest with its time, a fast under way.",
      ],
      "fast-early": [
        "Fast under way",
        "A fast begun last night: 13 h 20 min of 16 h, counted from its start.",
      ],
      "fast-past": [
        "Fast past its target",
        "16 h 40 min of 16 h. No praise or warning, the number alone.",
      ],
      "turned-off": [
        "Turned off, with a reading",
        "Vitals is turned off, but the day has two readings, so its row still shows.",
      ],
      "card-failed": [
        "Check-in failed",
        "Check-in did not arrive: the card alone says so, and the rest of Today stands.",
      ],
      past: ["A day before", "Yesterday: last night's fast as its length, two sleeps, one mood."],
      future: ["A day after", "Tomorrow: the rows, with nothing to add."],
      "all-off": ["Everything off", "Nothing turned on: the card holds Set up Check-in alone."],
      "under-18": [
        "Under 18",
        "Sam's rows: Fasting is turned on in an old setting but never shown under 18.",
      ],
      offline: ["Offline", "No connection: the saved rows, and every Add turned off."],
      deleted: [
        "Deleted, with Undo",
        "A weight was deleted: the band at the foot offers Undo for five seconds.",
      ],
    },
    checkInSheets: {
      weight: ["Weight", "The weight sheet on today, empty, in pounds."],
      "weight-filled": [
        "Weight, filled",
        "Opened on today's weight: Save replaces it, Delete removes it.",
      ],
      "weight-stones": ["Stones and pounds", "Two fields for a member who weighs in stones."],
      "weight-range": [
        "Out of range",
        "A typo: the field says to check the number, not that it is unhealthy.",
      ],
      "weight-earlier": [
        "An earlier day",
        "Last Sunday's weight: one line says it changes the target of the days after it.",
      ],
      "weight-conflict": [
        "Changed elsewhere",
        "Saved on another phone first: the sheet shows what was saved there.",
      ],
      "weight-future": ["A day to come", "Opened on tomorrow: nothing can be added."],
      "measures-one": ["Measurements, one", "Waist alone, with the last value under the field."],
      "measures-many": [
        "Measurements, many",
        "Eight kinds, some logged today, in the member's units.",
      ],
      "measures-range": ["Out of range", "A waist typed as 3.65 in: check this number."],
      "measures-cleared": [
        "A field cleared",
        "Today's waist cleared: Save reads Save and remove 1.",
      ],
      "measures-custom": [
        "Own categories",
        "A number in kg, push-ups taken several times a day with Add another, and a text one.",
      ],
      "measures-estimated": [
        "Estimate used",
        "The estimate fills body fat, marked Estimated, to save with the rest.",
      ],
      "measures-metric": [
        "Metric",
        "Centimetres, kilograms and kilojoules: nothing stored changes.",
      ],
      estimate: [
        "Estimate, from the tape",
        "Everything present: height and sex from the profile, the latest weight, neck and waist with their days, and the result.",
      ],
      "estimate-bmi": ["Estimate, from BMI", "The other method: height, weight and age."],
      "estimate-missing": [
        "Something missing",
        "No neck measurement: named, with the way to add it.",
      ],
      "estimate-old": [
        "An old measurement",
        "The waist is from October: one line says so, and it is still used.",
      ],
      "estimate-no-sex": [
        "No sex given",
        "Rather not say: neither method is offered, and the sheet says why.",
      ],
      "estimate-under-18": ["Under 18", "Estimates are not offered; the figure can be typed."],
      "vitals-one": [
        "Vitals, one on",
        "Resting heart rate alone, nothing on the day, and the one line about readings.",
      ],
      "vitals-several": ["Vitals, several", "Four on, with the day's readings and their times."],
      "vital-new": ["A new reading", "Blood pressure on today: the time starts at now."],
      "vital-bp-missing": ["One number missing", "Blood pressure with the bottom number left out."],
      "vital-open": ["A reading opened", "To change or delete, with its note."],
      "vital-glucose-mmol": ["Glucose in mmol/L", "A member who reads glucose in mmol/L."],
      "vital-temp-c": ["Temperature in °C", "Body temperature in Celsius."],
      "vital-other-day": ["Another day", "A reading on Saturday: the time is asked for."],
      offline: ["Offline", "The weight sheet with no connection: saving waits."],
    },
    checkInHistory: {
      weight: ["Weight", "Three months of weights by month, each with its plain change."],
      "weight-one": ["One weight", "A single weight: the chart starts with the second."],
      "weight-empty": ["No weights", "Nothing logged yet."],
      waist: ["Waist", "Every two weeks, with a note on one."],
      "body-fat": ["Body fat", "Two typed, one marked Estimated."],
      grip: ["A number category", "Grip strength in its own unit, a label."],
      knee: ["A text category", "Words, so no chart."],
      "push-ups": ["Several a day", "Push-ups with their times."],
      "blood-pressure": ["Blood pressure", "Each day's readings together, as typed."],
      "measure-empty": ["Empty", "Chest, never measured."],
      loading: ["Loading", "While the history arrives."],
      error: ["Error", "The history did not load."],
      offline: ["Offline", "The saved history: Trends and adding need a connection."],
    },
    placement: {
      "a-today": [
        "A: Today",
        "The recommended placement: Check-in as a card under Water, Trends in the tab bar, and Goals in the energy card's header.",
      ],
      "a-more": ["A: More", "Goals moves under More, beside Check-in's settings and Your data."],
      "b-today": [
        "B: Today",
        "The other placement: the tab bar as it is, and Check-in as one row under Water.",
      ],
      "b-check-in": ["B: Check-in", "The row opens Check-in for the day, holding the same rows."],
      "b-more": ["B: More", "Trends is a screen under More, with Check-in's settings."],
    },
    whatToShow: {
      "new-member": ["New member", "Weight on, the rest off."],
      "everything-on": ["Everything on", "All eight on, in Alex's own order."],
      measurements: [
        "Measurements opened",
        "The twelve built-in kinds, then Alex's own categories.",
      ],
      vitals: ["Vitals opened", "The five, and the line about readings."],
      fasting: ["Fasting opened", "The usual target."],
      "under-18": ["Under 18", "Fasting is listed, cannot be turned on, and says why."],
      "fasting-under-18": ["Fasting, under 18", "What Fasting opens to for Sam."],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed: the switches stay as set."],
      offline: ["Offline", "No connection: nothing can be changed."],
    },
    trends: {
      full: [
        "30 days",
        "Every section, from Alex's invented days: the range ends on the mock's today.",
      ],
      "7-days": ["7 days", "A bar a day; fasts and readings as they fall."],
      "90-days": ["90 days", "Still a bar a day, at its thinnest."],
      year: [
        "Year",
        "Bars by the week, beginning on Sunday; weight and readings still a point a day.",
      ],
      all: ["All", "From Alex's first day, past two years: by the month. Compare is not offered."],
      custom: ["Custom", "Two dates chosen: 1 Sep to today."],
      "custom-too-long": [
        "Over ten years",
        "A custom range of more than ten years is refused and says why.",
      ],
      changing: [
        "Changing range",
        "90 days pressed: the 30 days stay on screen, dimmed, until the answer comes.",
      ],
      compare: [
        "Compare",
        "Each headline gains the 30 days before and the difference, a plain signed number.",
      ],
      "compare-nothing": [
        "Compare, nothing before",
        "Alex's first 30 days: nothing logged before them.",
      ],
      "food-weight": [
        "Food and weight only",
        "A member who logs only food and weight: four sections.",
      ],
      nothing: [
        "Nothing logged",
        "Nothing in the range: one card, and the next longer range to try.",
      ],
      nutrient: [
        "A limit picked",
        "Sodium under Nutrients: its average read against the limit in words.",
      ],
      "measure-bp": ["Blood pressure", "A bar a day from the mean diastolic to the mean systolic."],
      "measure-several": [
        "Several a day",
        "Resting heart rate: each day's mean, with a bar from its lowest to highest.",
      ],
      "measure-body-fat": [
        "Body fat",
        "Estimated readings hollow, typed ones solid, over 90 days.",
      ],
      "measure-text": ["A text category", "Knee: a table and no chart."],
      marked: [
        "Under a finger",
        "24 Nov marked on every chart: its date and value in the line above.",
      ],
      metric: ["Metric", "kJ, ml, kg, cm, °C and mmol/L, and weeks beginning on Monday."],
      "section-failed": ["A section failed", "Sleep and Mood did not load; the rest show."],
      loading: ["Loading", "Each section on its way."],
      offline: [
        "Offline",
        "Trends is not saved on the phone: one card says it needs a connection.",
      ],
    },
    trendsTable: {
      energy: [
        "Energy, 30 days",
        "Energy, goal and the macros, a row a day, the averages at the foot.",
      ],
      short: ["Water, 7 days", "A short table."],
      long: ["Energy, 90 days", "A long table: every day, never grouped."],
      weight: ["Weight", "Each weight and its smoothed value; the change at the foot."],
      "measure-several": [
        "Several a day",
        "Resting heart rate: mean, lowest, highest and readings.",
      ],
      text: ["A text category", "Knee: what was written each day."],
      sleep: ["Sleep", "Time asleep, and the stages where a night has them."],
      mood: ["Mood and energy", "Each day's means."],
      fasting: ["Fasting", "Each fast's length and target."],
      mindfulness: ["Mindfulness", "Minutes a day, the total at the foot."],
      nutrient: ["A nutrient", "Fibre against its goal."],
      downloading: ["Downloading", "Download CSV pressed and waiting."],
      loading: ["Loading", "While the table arrives."],
      failed: ["Error", "The table did not load."],
      offline: ["Offline", "Downloading needs a connection."],
    },
    imports: {
      list: [
        "Imports",
        "Four of Alex's imports: done, undone, failed, and one cancelled because its review was left seven days.",
      ],
      none: ["None yet", "No imports: Import a file, and the empty list."],
      open: [
        "One open",
        "An import ready to review is at the top, and Import a file leads to it: one at a time.",
      ],
      importing: ["Importing", "An import at work, with how far it has got."],
      loading: ["Loading", "While the list arrives."],
      error: ["Error", "The list did not load."],
      offline: ["Offline", "Importing needs a connection: one card says so."],
    },
    importFile: {
      choosing: ["Choosing", "Nothing chosen yet: Read file waits for a file."],
      chosen: [
        "File chosen",
        "A file of Alex's own, not in this app's format: they choose what it holds.",
      ],
      "own-format": [
        "This app's format",
        "A weight file this app exported: what it holds is filled in.",
      ],
      "not-csv": ["Not CSV", "A spreadsheet file chosen: refused, with why."],
      empty: ["Empty", "An empty file: refused."],
      "too-large": ["Too large", "A 31 MB file: refused, with the cap."],
      sending: ["Sending", "Read file pressed: the file on its way."],
      reading: ["Reading", "The job reading the file. Alex can leave."],
      "under-18": ["Under 18", "Sam: Fasts is listed and not offered, with the one line."],
      offline: ["Offline", "One card says importing needs a connection."],
    },
    importMapping: {
      matched: [
        "All matched",
        "A weight file whose headers are this app's generic words: every column filled in.",
      ],
      missing: [
        "Something missing",
        "A diary file with no column matched to Energy: it is marked, and Continue says what is needed.",
      ],
      "date-question": [
        "The date question",
        "03/04/2026 reads two ways, and the weight column's unit is not known.",
      ],
      "meal-names": [
        "Meal names",
        "A diary with Brunch and Supper, which Alex does not have: one of theirs, or New meal type.",
      ],
      "saved-mapping": [
        "A saved mapping",
        "Using the household's saved mapping, which names two headers this file lacks.",
      ],
      "owner-saving": [
        "The owner saves one",
        "As the owner: Save this mapping for the household, and the saved list with rename and delete. The other states are drawn as a member sees them.",
      ],
      "totals-only": [
        "Totals only",
        "A diary with a total for each meal and no foods: one entry a row, named after its meal.",
      ],
      continuing: ["Continuing", "Continue pressed: the rows being read."],
      failed: ["Error", "The answers could not be sent."],
      offline: ["Offline", "One card says importing needs a connection."],
    },
    importReview: {
      clean: [
        "Clean",
        "A weight file: every row can be imported, and nothing is here on those days.",
      ],
      "bad-rows": [
        "Bad rows",
        "Twelve rows cannot be imported, the first five with why, and Download these rows.",
      ],
      existing: [
        "Days with entries",
        "A diary: 38 days already have entries here and will be skipped, with the switch to add to them.",
      ],
      range: ["A range", "Only days from 1 Sep to 30 Sep, with how many rows that keeps."],
      foods: [
        "Making foods",
        "A diary with 214 different foods: Also make a food for each, turned on, and that they are private.",
      ],
      "under-18": [
        "Under 18",
        "Sam's fasts file: fasts on days under 18 are among the rows that cannot be imported.",
      ],
      nothing: ["Nothing to import", "Every row is bad: Import is turned off."],
      starting: ["Starting", "Import pressed."],
      failed: ["Error", "The import could not start."],
      offline: ["Offline", "One card says importing needs a connection."],
    },
    importJob: {
      importing: ["Importing", "1,200 of 4,212 rows written, with Stop."],
      stopping: ["Stopping", "Stop pressed: the rows already written stay."],
      done: [
        "Done",
        "4,170 written, 30 skipped for days that had entries, 12 that could not be; the first and last day, and Undo.",
      ],
      "one-day": ["Done, one day", "A file of one day: a single link to it."],
      stopped: ["Stopped", "Stopped after 1,200 rows, which stay and can be undone."],
      "failed-before": [
        "Failed, nothing written",
        "The file could not be read past its start: nothing written, and Try again.",
      ],
      "failed-after": [
        "Failed, some written",
        "Something went wrong on our side after 2,400 rows: Try again, and Undo for what was written.",
      ],
      "undo-asking": ["Undo asks", "Remove the 4,170 rows? Rows changed since are kept."],
      undoing: ["Undoing", "Undo running, with its own progress."],
      undone: [
        "Undone, some kept",
        "4,161 removed, 9 kept because Alex changed them; Import it again.",
      ],
      cancelled: ["Cancelled", "Cancelled at review: nothing was written."],
      offline: ["Offline", "One card says importing needs a connection."],
    },
    export: {
      none: ["Nothing made", "What it holds, photos off, and Make export."],
      photos: ["Photos ticked", "Include progress photos turned on, with how many."],
      making: ["Making", "The job at work. Alex can leave."],
      ready: [
        "Ready",
        "Its size, when it was made, the day it is removed, Download and Delete now.",
      ],
      "last-day": ["One day left", "Removed tomorrow."],
      "replace-asking": [
        "Replace asks",
        "Make a new export, with one ready: the ready one is removed, so it asks first.",
      ],
      "delete-asking": ["Delete asks", "Delete now pressed: it asks first."],
      failed: ["Failed", "With photos, the file grew too large: what failed, and Try again."],
      removed: ["Removed", "The last export was removed seven days after it was made."],
      "read-only": ["Read-only", "A read-only sign-in: it cannot make or download an export."],
      "press-failed": ["Not sent", "Make export pressed with the connection dropping: it says so."],
      loading: ["Loading", "While the export's state arrives."],
      offline: ["Offline", "One card says the export needs a connection."],
      tracks: [
        "Tracks ticked",
        "Include tracks turned on, with how many and the line on where you were. New in T3.26.",
      ],
      "tracks-making": [
        "Making, with tracks",
        "The job at work, with photos and tracks. New in T3.26.",
      ],
    },
    importTraining: {
      choose: [
        "Choosing Workouts",
        "Workouts, Activities and Your exercises offered under what the file holds.",
      ],
      mapping: [
        "Mapping",
        "A workout file's columns, the weight's and the distance's units asked, and two words for a kind of set.",
      ],
      "names-found": ["Names: all found", "Every exercise name found by name; Continue."],
      "names-asking": [
        "Names: three to answer",
        "Three found by name, three to answer, and Make my own for all the rest.",
      ],
      "names-answered": [
        "Names: answered",
        "One chosen from the library, one made own, and one chosen that its rows do not fit, which it says.",
      ],
      "names-rest": [
        "Names: all the rest",
        "One left out, and the others made own with Make my own for all the rest.",
      ],
      review: [
        "Review",
        "24 workouts and 360 sets, two days that already have a workout, and rows that cannot be imported.",
      ],
      activities: ["Activities review", "62 activities, brought in as typed ones."],
      done: ["Done", "Sets written, a day skipped, and three exercises made yours."],
      "undo-asking": [
        "Undo asks",
        "A changed workout is kept whole; the exercises it made go unless something uses them.",
      ],
      undone: ["Undone, one kept", "Sets removed, and a workout kept because Alex changed it."],
    },
    adaptive: {
      formula: [
        "At its default",
        "Energy you use: From the formula. The measured switch off. The breakdown as in Phase 1.",
      ],
      "not-enough": [
        "Too little to go on",
        "From your food and weight chosen with 12 days and 3 weights: the formula's figure is used, and the breakdown says so.",
      ],
      enough: ["Enough", "24 logged days and 9 weights: the estimate, and the blend used today."],
      held: [
        "Held at 25%",
        "The estimate is far below the formula's figure, so the blend is held within 25% of it.",
      ],
      measured: [
        "Measured in use",
        "A resting energy measured on 2 Nov takes the formula's place; it opens to show the formula's.",
      ],
      "ran-out": [
        "Measured ran out",
        "The latest reading is more than 90 days old: the formula is used, and the way to add one.",
      ],
      "none-yet": ["No measured yet", "The switch on, with no reading: the formula is used."],
      both: ["Both", "A measured resting energy and the estimate together."],
      "under-18": ["Under 18", "Sam: both are listed and not offered, with the one line."],
      "past-day": [
        "A past day",
        "The breakdown on Today for Thu 3 Dec: the estimate from the 28 days before that day.",
      ],
    },
    categories: {
      list: ["Categories", "Three of Alex's own, and one archived."],
      empty: ["None yet", "No categories."],
      "at-cap": [
        "At the cap",
        "Thirty, archived ones included: New category is turned off and says why.",
      ],
      new: ["New category", "Name, unit label, number or text, how often."],
      "delete-ask": [
        "Delete asks",
        "Its 42 readings will no longer be shown; Archive instead is offered first.",
      ],
      "delete-archived": ["Delete an archived one", "Already archived: Delete or Cancel."],
      saving: ["Saving", "A new category being added."],
      loading: ["Loading", "While the list arrives."],
      error: ["Error", "The list did not load."],
      offline: ["Offline", "No connection: nothing can be changed."],
    },
    training: {
      start: ["Nothing open", "No plan for today: Start a workout, and the rows."],
      plan: [
        "Plan's routine",
        "Today's routine from the plan first, and an empty workout under it.",
      ],
      open: [
        "A workout open",
        "Resume, and the band, which shows here because this is not the workout.",
      ],
      waiting: ["Waiting to send", "Two workouts kept on this phone, with their row."],
      "to-review": [
        "Files to review",
        "Two activity files read and waiting, with their row (T3.21).",
      ],
      offline: [
        "Offline",
        "Starting and the rows still work; what they open says what needs a connection.",
      ],
    },
    exercises: {
      all: [
        "All",
        "The library by name: the catalog's with no mark, and the household's own with theirs.",
      ],
      search: [
        "Search",
        "“squat”: names that begin with it first, then those that hold it, starred first.",
      ],
      accents: ["Accents", "“plie” finds “Plié squat”: capitals and accents do not matter."],
      "search-none": ["Nothing found", "With “New exercise” and the name filled in."],
      filtered: ["Filtered", "Chest, from any equipment."],
      "filter-sheet": ["A filter open", "The muscle filter's sheet."],
      starred: ["Starred", "Whose: Starred."],
      chooser: ["Choosing", "Opened from a routine: used lately first, two ticked."],
      "not-set-up": [
        "Not set up",
        "Before the library is brought in: only the household's own, and the line.",
      ],
      loading: ["Loading", "Skeleton rows."],
      failed: ["Failed", "The list did not arrive."],
      offline: ["Offline", "Searching works; New exercise is off."],
    },
    exercise: {
      pictures: [
        "Pictures",
        "Back squat from wger: two pictures, each with its credit; Alex's rest and note.",
      ],
      diagram: [
        "Muscle diagram",
        "Bench press, with no licensed picture: the diagram, and the same in words.",
      ],
      yours: ["Yours", "Alex's own, which the household sees: Edit and Delete."],
      household: ["Household", "Someone else's: Make my own copy. Nobody is named."],
      private: ["Private", "Alex's own, private, with no instructions."],
      retired: [
        "No longer in the library",
        "Its source dropped it: it still opens, with the line.",
      ],
      saving: ["Saving a setting", "A setting saves as it changes."],
      saved: ["Saved", "The setting saved."],
      "settings-failed": ["Setting not saved", "It did not save."],
      offline: [
        "Offline, never opened",
        "Drawn from the phone: instructions need a connection; settings are off.",
      ],
      delete: ["Deleting", "Asking first, and saying what stays."],
      loading: ["Loading", "Skeletons."],
      failed: ["Failed", "It did not arrive."],
      gone: ["Gone", "Deleted, or made private by its maker."],
    },
    exerciseEditor: {
      new: ["New", "Empty."],
      named: ["From a search", "The name typed in the search filled in."],
      edit: ["Editing", "Alex's own: changing a household exercise says it changes for everyone."],
      taken: ["Name taken", "“Bench press”: allowed, and said first."],
      conflict: ["Changed elsewhere", "Started again from the server's version."],
      failed: ["Not saved", "The save failed."],
      "at-cap": ["At 500", "No more can be made."],
      leaving: ["Leaving with changes", "Asks before losing them."],
      offline: ["Offline", "Saving is off."],
    },
    routines: {
      list: ["A list", "Three routines: one is a timer."],
      empty: ["None yet", "What a routine is for, and New routine."],
      "at-cap": ["At 100", "New routine is off, and says why."],
      offline: ["Offline", "Read and started, not made."],
      loading: ["Loading", "Skeleton rows."],
      failed: ["Failed", "They did not arrive."],
    },
    routine: {
      opened: [
        "Opened",
        "Strength day A: a warm-up, work sets with starting weights, a drop set, a superset, each rule.",
      ],
      timer: ["A timer", "Intervals: a routine that is its timer."],
      retired: [
        "Exercise gone",
        "Strength day B holds an exercise no longer in the library; it still starts.",
      ],
      delete: ["Deleting one on the plan", "Says it leaves the plan on Mondays and Thursdays."],
      offline: ["Offline", "Start works; the rest is off."],
    },
    routineEditor: {
      filled: ["Editing", "Strength day A: sets, starting weights, the rules, the superset A."],
      new: ["New", "No exercises yet."],
      range: ["Range problem", "Add reps, then weight, with the bottom over the top."],
      retired: [
        "Exercise gone",
        "Strength day B, with Replace on the exercise no longer in the library.",
      ],
      chooser: ["Adding exercises", "The chooser over the editor."],
      "at-30": ["At 30 exercises", "Add exercise gives way to the line."],
      "at-20": ["At 20 sets", "Add a set gives way to the line."],
      conflict: ["Changed elsewhere", "Started again from the server's version."],
      leaving: ["Leaving with changes", "Asks before losing them."],
      offline: ["Offline", "Saving is off."],
    },
    plan: {
      "one-week": ["One week", "Strength day A on Mondays and Thursdays; today marked."],
      "four-weeks": ["Four weeks", "Week 2 of 4, with its today marked."],
      none: ["No plan", "What a plan is for, and Make a plan."],
      ahead: ["Starting later", "Says when it begins; no today is marked."],
      ending: ["With an end", "Its last day."],
      deleted: ["Routine deleted", "Its days have nothing, said once."],
      stopping: ["Stopping", "Asks first."],
      offline: ["Offline", "Shown from the phone; changing is off."],
      loading: ["Loading", "Skeletons."],
      failed: ["Failed", "It did not arrive."],
    },
    planEditor: {
      "four-weeks": ["Four weeks", "Changing the plan: from today, with an end."],
      new: ["New", "One week, starting today."],
      "no-routines": ["No routines", "Says there are none to put on it."],
      conflict: ["Changed elsewhere", "Started again from the server's version."],
      leaving: ["Leaving with changes", "Asks before losing them."],
      offline: ["Offline", "Saving is off."],
    },
    exerciseLibrary: {
      before: ["Before", "Nothing brought in yet."],
      confirming: ["Asking first", "Says what will happen before it starts."],
      reading: ["Reading exercises", "600 of 1,683."],
      pictures: ["Fetching pictures", "120 of 410."],
      done: ["Done", "What was added, and what was left out and why."],
      update: ["An update", "Some exercises no longer at their source."],
      failed: ["Failed", "Says what failed and what was kept, with Try again."],
      stopped: ["Stopped", "Its starter is no longer an admin."],
      offline: ["Offline", "Bringing in is off."],
    },
    credits: {
      two: ["Two sources", "Both brought in, with their licenses."],
      none: ["None", "Nothing brought in yet."],
      map: [
        "With a map",
        "The install shows a map: its credit line under Also in the app. New in T3.24.",
      ],
    },
    foodAndTraining: {
      training: ["Training", "A member who has not chosen: Training beside Today."],
      foods: ["Foods", "A member who chose Foods: Foods beside Today, Training under More."],
      "no-food": [
        "Food off",
        "A member who does not track food: Training beside Today, Foods not offered, and Log says “Log”.",
      ],
      saving: ["Saving", "Save pressed and waiting."],
      failed: ["Not saved", "The save failed."],
      offline: ["Offline", "No connection: Save waits."],
    },
    trainingPlacement: {
      "a-log": ["A: Log", "The recommended placement: Workout above the search in Log."],
      "a-log-open": ["A: Log, a workout open", "Resume workout, and the band."],
      "a-more": [
        "A: More",
        "Training as a row under More; Exercise library for the owner; Credits for all.",
      ],
      "a-member": ["A: More, a member", "A member who is not an admin: no Exercise library row."],
      "a-band": [
        "A: the band elsewhere",
        "Any other screen, here Routines, carries the band while a workout is open; Resume leads back.",
      ],
      "b-training": [
        "B: Training tab",
        "The other placement: Training in Foods' place in the tab bar.",
      ],
      "b-log": ["B: Log", "Workout, and Foods, whose tab Training takes."],
      "b-more": ["B: More", "Foods as a row under More."],
      "b-log-no-food": [
        "B: Log, food off",
        "A member who does not track food: Workout, and where to turn food on. New at T3.12.",
      ],
      "b-more-no-food": [
        "B: More, food off",
        "No Foods row; Food and training says so. New at T3.12.",
      ],
    },
  },
} as const;
