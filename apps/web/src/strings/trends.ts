/**
 * Trends (feature spec §30): the range, the sections, the headlines, what a
 * chart says to a screen reader, and the tables. A summary describes and
 * never judges (§18.4): against a goal it uses the words of §1.4 and no
 * others.
 */

const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const WEEKDAY = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const MONTH = new Intl.DateTimeFormat("en-GB", {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_LONG = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const at = (date: string) => new Date(`${date}T00:00:00Z`);

/** How many days, said as a range is: "30 days", "1 day". */
const days = (n: number) => (n === 1 ? "1 day" : `${n.toLocaleString("en-US")} days`);

export const trendsStrings = {
  title: "Trends",
  ranges: {
    "7": ["7D", "7 days"],
    "30": ["30D", "30 days"],
    "90": ["90D", "90 days"],
    year: ["Year", "Year"],
    all: ["All", "All"],
    custom: ["Custom", "Custom range"],
  } as Record<string, readonly [shown: string, spoken: string]>,
  rangeLabel: "Range",
  /** The range in words, under the control. */
  rangeLine: (from: string, to: string) => `${from} to ${to}`,
  compare: "Compare",
  compareHint: (before: string) => `Each headline gains the same figure for ${before}.`,
  compareAll: "All has no range before it to compare with.",
  custom: {
    from: "From",
    to: "To",
    show: "Show",
    tooLong: "A range is at most ten years. Choose a later first day.",
    order: "The last day is before the first. Check the dates.",
    ahead: "The last day has not come yet. Choose today or earlier.",
  },
  /** How a range is said in a summary or a comparison. */
  rangeWords: (n: number, named: boolean) => (named ? `the last ${days(n)}` : `these ${days(n)}`),
  beforeWords: (n: number) => `the ${days(n)} before`,
  nothing: (n: number) => `Nothing logged in these ${days(n)}.`,
  nothingHint: "What you log on Today and in Check-in shows here.",
  tryLonger: (range: string) => `Try ${range}`,
  changing: "Loading the new range…",
  offline: {
    title: "Trends needs a connection",
    body: "Trends is not saved on this phone. It shows again once you are online.",
  },
  sectionFailed: (name: string) => `${name} did not load`,
  sectionFailedBody: "Check the connection and try again.",
  sectionLoading: (name: string) => `Loading ${name.toLowerCase()}…`,
  showTable: "Show as table",
  showTableLabel: (name: string) => `Show as table: ${name}`,

  sections: {
    energy: "Energy and macros",
    nutrients: "Nutrients",
    water: "Water",
    weight: "Weight",
    measurements: "Measurements and vitals",
    sleep: "Sleep",
    mood: "Mood and energy",
    fasting: "Fasting",
    mindfulness: "Mindfulness",
  },
  pickNutrient: "Nutrient",
  pickMeasure: "Measurement or vital",

  // Headlines (§30.2): a number, its unit, and words.
  aDay: (logged: number) => `a day, over ${days(logged)} logged`,
  aNight: (logged: number) =>
    `a night, over ${logged === 1 ? "1 night" : `${logged} nights`} logged`,
  latestOn: (day: string) => `latest, on ${day}`,
  weightWords: (day: string, change: string | null, n: number) =>
    change === null ? `latest, on ${day}` : `latest, on ${day} · ${change} in ${days(n)}`,
  mindfulWords: (logged: number) => `in all, on ${days(logged)}`,
  fastsUnit: (count: number) => (count === 1 ? "fast" : "fasts"),
  fastWords: (average: string) => `${average} on average`,
  reached: "Target reached",
  hours: (n: string) => `${n} h`,
  minutes: (n: string) => `${n} min`,
  moodWords: (logged: number) => `on average, over ${days(logged)} logged`,
  goalReading: (reading: string) => reading,
  /** With Compare on (§30.4): the same figure before, and the difference as a plain signed number. */
  compareLine: (before: string, range: string, difference: string) =>
    `${before} in ${range} · ${difference}`,
  compareNothing: (range: string) => `Nothing logged in ${range}.`,
  signed: (sign: "+" | "−" | "", amount: string) => `${sign}${amount}`,

  // The value under a finger (§30.3).
  dayOf: (date: string) => WEEKDAY.format(at(date)),
  weekOf: (date: string) => `Week of ${DAY.format(at(date))}`,
  monthOf: (date: string) => MONTH_LONG.format(at(date)),
  nothingOn: (when: string) => `Nothing logged · ${when}`,
  markWords: (when: string, extra: string | null) => (extra ? `${when} · ${extra}` : when),
  goalOf: (goal: string) => `goal ${goal}`,
  targetOf: (target: string) => `target ${target}`,
  meanOf: (n: number) => `mean of ${days(n)}`,
  rangeOf: (low: string, high: string) => `${low} to ${high}`,
  readingsOf: (n: number) => (n === 1 ? "1 reading" : `${n} readings`),
  estimated: "estimated",
  stagesOf: (parts: string) => parts,
  stagePart: (stage: string, length: string) => `${stage} ${length}`,

  // Dates along a chart's foot.
  footDay: (date: string) => DAY.format(at(date)),
  footMonth: (date: string) => MONTH.format(at(date)),

  // What a chart says to a screen reader (§30.3): one image, a sentence or two, then the table.
  summary: {
    average: (name: string, range: string, average: string, logged: number, goal: string | null) =>
      `${name}, ${range}. On average ${average} a day over ${days(logged)} logged${goal ? `, against a goal of ${goal}` : ""}.`,
    extremes: (low: string, lowOn: string, high: string, highOn: string) =>
      `Lowest ${low} on ${lowOn}, highest ${high} on ${highOn}.`,
    latest: (name: string, range: string, latest: string, on: string, count: number) =>
      `${name}, ${range}. ${count === 1 ? "1 reading" : `${count} readings`}; the latest ${latest} on ${on}.`,
    weightChange: (change: string) => `The smoothed line changed by ${change}.`,
    pair: (name: string, range: string, count: number, latest: string, on: string) =>
      `${name}, ${range}. Readings on ${days(count)}; the latest ${latest} on ${on}.`,
    sleep: (range: string, average: string, logged: number, staged: number) =>
      `Sleep, ${range}. On average ${average} a night over ${logged === 1 ? "1 night" : `${logged} nights`} logged${staged > 0 ? `, ${staged} of them with stages` : ""}.`,
    scale: (name: string, range: string, average: string, logged: number) =>
      `${name}, ${range}, on a scale of 1 to 5. On average ${average} over ${days(logged)} logged.`,
    fasting: (range: string, count: number, average: string, reached: number) =>
      `Fasting, ${range}. ${count === 1 ? "1 fast" : `${count} fasts`}, ${average} on average; ${reached} reached their target.`,
    mindful: (range: string, total: string, logged: number) =>
      `Mindfulness, ${range}. ${total} in all, on ${days(logged)}.`,
    tableFollows: "Every value is in the table that follows.",
  },

  // The scale's end words (§30.2), at the ends of mood's and energy's axes.
  scaleLow: "Very low",
  scaleHigh: "Very good",
  stagesKey: "Sleep stages, from the foot of each bar",
  noStages: "No stages",

  table: {
    title: (name: string) => name,
    back: "Trends",
    subtitle: (kind: string | null, range: string) => (kind ? `${kind} · ${range}` : range),
    scroll: (name: string) => `${name} table, scrolls sideways`,
    caption: (name: string, range: string) => `${name}, ${range}, a row a day, the newest first`,
    date: "Date",
    average: "Average",
    total: "Total",
    goal: "Goal",
    value: "Value",
    low: "Lowest",
    high: "Highest",
    readings: "Readings",
    systolic: "Systolic",
    diastolic: "Diastolic",
    asleep: "Asleep",
    stages: "Stages",
    mood: "Mood",
    energy: "Energy",
    length: "Length",
    target: "Target",
    minutes: "Minutes",
    text: "Written",
    smoothed: "Smoothed",
    change: "Change",

    empty: "Nothing in this range.",
    download: "Download CSV",
    downloadLine: "The file holds exact values in grams, millilitres and kilocalories.",
    downloadOffline: "Downloading needs a connection.",
    downloadFailed: "The file did not download. Check the connection and try again.",
    downloading: "Preparing the file…",
    failed: { title: "The table did not load", body: "Check the connection and try again." },
    loading: "Loading the table…",
    none: "—",
    noneSpoken: "None",
    estimatedMark: (value: string) => `${value} (estimated)`,
    textHint: "A text category has a table and no chart.",
  },
};
