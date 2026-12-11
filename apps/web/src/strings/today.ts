/**
 * The words of Today (T1.2, feature spec §3): the title and the date, the
 * energy card and the coach's line, the meal cards, water, nutrients, the day
 * actions, and the sheets they open. Numbers arrive already formatted, each
 * with its unit's symbol from `unitSymbols`.
 */

/** The weekday, as the title shows it on a day that is not today, yesterday or tomorrow. */
const WEEKDAY = new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: "UTC" });
/** The date beside the title, as the approved sketch shows it: "Mon 30 Nov". */
const SHORT_DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const LONG_DAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const TIME = (timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });

const atNoon = (date: string) => new Date(`${date}T12:00:00Z`);

export const todayStrings = {
  titles: { today: "Today", yesterday: "Yesterday", tomorrow: "Tomorrow" },
  weekday: (date: string) => WEEKDAY.format(atNoon(date)),
  shortDay: (date: string) => SHORT_DAY.format(atNoon(date)),
  longDay: (date: string) => LONG_DAY.format(atNoon(date)),
  time: (at: string, timeZone: string) => TIME(timeZone).format(new Date(at)),
  previousDay: "Previous day",
  nextDay: "Next day",
  chooseDay: (day: string) => `Choose a day. Showing ${day}`,
  backToToday: "Today",
  backToTodayLabel: "Go back to today",

  loadFailed: {
    title: "This day did not load",
    body: "Your diary for this day did not arrive. Check the connection and try again.",
  },
  loading: "Loading the day",

  /** A number with its unit's symbol: "60 g", "1,410 kcal". */
  amount: (value: string, symbol: string) => `${value} ${symbol}`,
  /** An amount logged in one of the food's portions or a count food's own basis: "1 slice", "2 wraps". */
  portion: (quantity: string, name: string) => `${quantity} ${name}`,
  /** A portion in the unit picker, with what it weighs: "medium (118 g)". */
  portionWithSize: (name: string, size: string) => `${name} (${size})`,
  /** What a row shows for an amount the food does not state. */
  unknown: "—",
  unknownLabel: "Not known",

  energy: {
    label: "Energy",
    left: (symbol: string) => `${symbol} left`,
    over: (symbol: string) => `${symbol} over`,
    eaten: (symbol: string) => `${symbol} eaten`,
    goal: "Goal",
    food: "Food",
    water: "Water",
    /** The Goal row is a button that opens the breakdown. */
    /** Read after the Goal row's words: what pressing it does. */
    goalHint: (symbol: string) => ` ${symbol}. How today's target is worked out`,
    noTarget: "Set up your profile or type a goal to see what is left.",
    setUpProfile: "Set up your profile",
    typeGoal: "Type a goal",
    macros: "Macros",
    /** Under a macro bar: "92 / 140 g". */
    macroOf: (eaten: string, goal: string, symbol: string) => `${eaten} / ${goal} ${symbol}`,
    macroAlone: (name: string, eaten: string) => `${name}: ${eaten}`,
    macroLabel: (name: string, eaten: string, goal: string) => `${name}: ${eaten} of ${goal}`,
  },

  /** The coach's line (feature spec §3.3): one finding, in the past tense on a day gone by. */
  coach: {
    label: "Coach",
    energyOver: (amount: string) => `You are ${amount} over today's target.`,
    energyOverPast: (amount: string) => `You were ${amount} over the target.`,
    limitOver: (name: string, amount: string) => `${name} is ${amount} over your limit.`,
    limitOverPast: (name: string, amount: string) => `${name} was ${amount} over your limit.`,
    behind: (name: string, amount: string) => `${name} is ${amount} behind.`,
    behindPast: (name: string, amount: string) => `${name} was ${amount} behind.`,
    onTarget: "You are on target for today.",
    onTargetPast: "You were on target.",
    suggestion: (food: string, amount: string, gives: string) =>
      `Your ${food} (${amount}) has ${gives}.`,
  },

  /** How an amount reads against its goal (feature spec §1.4). */
  reading: {
    toGo: (amount: string) => `${amount} to go`,
    reached: "Reached",
    underLimit: (amount: string) => `${amount} under your limit`,
    atLimit: "At your limit",
    overLimit: (amount: string) => `${amount} over your limit`,
    left: (amount: string) => `${amount} left`,
    onTarget: "On target",
    overTarget: (amount: string) => `${amount} over`,
  },

  meals: {
    add: (meal: string) => `Add food to ${meal}`,
    energy: (amount: string) => amount,
    /** Under a diary row, when the food has a brand: "1 wrap, Corner Deli". */
    amountWithBrand: (amount: string, brand: string) => `${amount}, ${brand}`,
    items: (count: number) => (count === 1 ? "1 item" : `${count} items`),
    deleteAll: "Delete all",
    deleteAllOf: (meal: string) => `Delete all of ${meal}`,
  },

  water: {
    title: "Water",
    of: (drunk: string, goal: string) => `${drunk} of ${goal}`,
    reached: "Reached",
    add: (name: string, size: string) => `${name} ${size}`,
    /** Read before a quick-add button's words, and after the built-in one's. */
    addPrefix: "Add ",
    ofWater: " of water",
    other: "Other amount",
    more: "More",
    entries: "The day's water",
    showEntries: ". Show the day's water",
    needsConnection: "Adding water needs a connection.",
  },

  waterSheet: {
    title: "Add water",
    editTitle: "Change water",
    containers: "Your other containers",
    amount: (symbol: string) => `Amount (${symbol})`,
    add: "Add",
    adding: "Adding…",
    save: "Save",
    tooSmall: "Type an amount more than 0.",
    none: "No water is logged on this day.",
    delete: "Delete",
    deleteLabel: (time: string, amount: string) => `Delete ${amount} at ${time}`,
    counted: (container: string, share: string) => `${container}, counts as ${share}`,
    plain: "Water",
  },

  nutrients: {
    title: "Nutrients",
    all: "All nutrients",
    allTitle: "All nutrients",
    goal: (amount: string) => `Goal ${amount}`,
    groups: {
      energy: "Energy and macros",
      macro: "Energy and macros",
      fat: "Fats",
      carb: "Carbohydrates",
      mineral: "Minerals",
      vitamin: "Vitamins",
      other: "Other",
      custom: "Your nutrients",
    },
    noEntries: "Nothing is logged on this day yet.",
  },

  actions: {
    title: "This day",
    copy: "Copy from another day",
    goal: "Goal for this day",
    copyNeedsConnection: "Copying needs a connection.",
  },

  entry: {
    amount: "Amount",
    unit: "Unit",
    meal: "Meal",
    note: "Note on this entry",
    noteHint: "Only on this entry, not on the food.",
    comesTo: "What it comes to",
    allNutrients: "All nutrients",
    openFood: "Open the food",
    save: "Save",
    saving: "Saving…",
    delete: "Delete",
    tooSmall: "Type an amount more than 0.",
    tooLarge: "That is more than 100,000. Check the amount.",
    failed: "This entry could not be saved. What you typed is still here; try again.",
    conflict:
      "This entry was changed on another device. It now shows as it stands there, and nothing was overwritten.",
    needsConnection: "Changing an entry needs a connection.",
    discard: {
      title: "Discard changes?",
      keep: "Keep editing",
      discard: "Discard",
    },
  },

  undo: {
    entry: (food: string) => `${food} deleted.`,
    meal: (meal: string) => `${meal} deleted.`,
    water: (amount: string) => `${amount} of water added.`,
    action: "Undo",
  },

  copy: {
    title: "Copy from another day",
    intro:
      "Adds the entries to this day, with their notes. Nothing here is replaced, and water is not copied.",
    from: "Copy from",
    meals: "Meals",
    mealRow: (count: number, energy: string) =>
      count === 1 ? `1 entry, ${energy}` : `${count} entries, ${energy}`,
    empty: "Nothing is logged on that day.",
    copy: "Copy",
    copying: "Copying…",
    failed: "The entries could not be copied. Try again.",
  },

  /** "How today's target is worked out" (feature spec §11.5). */
  breakdown: {
    title: "How today's target is worked out",
    sets: "Sets today's target",
    source: {
      typed: "You typed this goal.",
      weekly: (preset: string) => `From your weekly plan: ${preset}.`,
      day: "You set a goal for this day only.",
    },
    comparison: "The calculation, for comparison",
    steps: {
      resting: "Resting energy",
      activity: "Activity",
      goal: "Goal mode",
      floor: "Safety floor",
      target: "Today's target",
      calculated: "What the calculation comes to",
    },
    formulas: {
      mifflin: "Mifflin-St Jeor",
      harris: "Revised Harris-Benedict",
      oxford: "Oxford (Henry)",
      katch: "Katch-McArdle",
      cunningham: "Cunningham",
    },
    restingDetail: (formula: string, weight: string, height: string | null, age: number | null) =>
      age === null
        ? `${formula}, from your weight (${weight}) and body fat.`
        : height
          ? `${formula}, from your weight (${weight}), height (${height}) and age (${age}).`
          : `${formula}, from your weight (${weight}) and age (${age}).`,
    levels: {
      sitting: "Mostly sitting",
      light: "Lightly active",
      active: "Active",
      very: "Very active",
      extreme: "Extremely active",
    },
    activityDetail: (level: string, multiplier: string, resting: string) =>
      `${level}: your resting energy, ${resting}, times ${multiplier}.`,
    modes: {
      maintain: "Maintain",
      loseGently: "Lose gently",
      loseSteadily: "Lose steadily",
      gainGently: "Gain gently",
      gainSteadily: "Gain steadily",
      custom: "Custom",
      weekly: "Weekly weight change",
    },
    goalDetail: (mode: string, change: string) => `${mode}: ${change} of your daily energy.`,
    noChange: "Maintain: no change.",
    floorDetail: {
      resting: (from: string, to: string) => `Raised from ${from} to your resting energy, ${to}.`,
      minimum: (from: string, to: string) => `Raised from ${from} to the minimum, ${to}.`,
      custom: (from: string, to: string) => `Raised from ${from} to your own floor, ${to}.`,
    },
    feetInches: (feet: number, inches: number) => `${feet} ft ${inches} in`,
    stonesPounds: (stones: number, pounds: number) => `${stones} st ${pounds} lb`,
    percent: (value: string) => `${value}%`,
    show: (step: string) => `Show how ${step} is worked out`,
    adaptive: {
      formulaFigure: "The formula's figure",
      estimate: "From your food and weight",
      estimateDetail: (
        before: string,
        days: number,
        mean: string,
        trend: string,
        trendEnergy: string,
      ) =>
        `An estimate. Over the 28 days before ${before}: ${mean} logged on average across ${days} days, and a weight trend of ${trend} a week, which is ${trendEnergy} a day at 7,700 kcal a kilogram.`,
      used: "Used today",
      usedDetail: (share: string) =>
        `An estimate: ${share} from your food and weight, the rest from the formula.`,
      held: "Held within 25% of the formula's figure.",
      notEnough: "Not enough to go on yet. Using the formula's figure.",
      notEnoughDetail: (days: number, weights: number) =>
        `Needs 20 logged days and 6 weights across 14 days in the last 28. You have ${days} ${days === 1 ? "day" : "days"} and ${weights} ${weights === 1 ? "weight" : "weights"}.`,
      measuredOn: (day: string) => `Measured on ${day}`,
      measuredDetail: (formula: string, figure: string) =>
        `Your measured resting energy is used in place of the formula. ${formula} would give ${figure}.`,
      ranOut: (day: string) =>
        `Your measured figure from ${day} is more than 90 days old, so the formula is used. Log a new one in Check-in, under Measurements.`,
      noneYet:
        "You have no measured figure yet, so the formula is used. Log one in Check-in, under Measurements.",
    },
  },

  allNutrients: {
    title: "All nutrients",
    back: "Today",
  },
} as const;
