import { STARTING_MOOD_TAGS } from "../checkInSettings";
import type { MindfulKind, SleepStageSpan } from "../checkin";
import { addDays, daysBetween, type LocalDate, weekdayOf } from "../dates";
import type { TransferFile, TransferRow } from "../transfer";

/*
 * Sample data for trying the app by hand: weeks of an invented member's
 * history in this app's CSV format, one list per file, for importing on a
 * development or staging install (`pnpm sample-data` writes the files). It is
 * not the fixtures' Alex, whose few awkward rows are for the importers' tests:
 * this is a plain, believable stretch of days, enough for Trends' weeks and
 * months, the adaptive target's 28 days, and every Check-in history.
 *
 * Every value is made up. A seeded random source makes the same days each time
 * for the same options. Nothing is later than the end day's evening, and a
 * fast or a night that would end after it is left out, so a file made with
 * yesterday as its end imports without a row refused for being in the future.
 */

export type SampleOptions = {
  /** The last day, the member's local date. */
  end: LocalDate;
  /** How many days, ending with `end`. */
  days: number;
  /** The member's time zone, for the moments in the files. */
  timeZone: string;
  seed?: number;
};

/**
 * Every file but `foods`, whose diary rows carry their food for the importer
 * to make, and training's, which the sample history does not write.
 */
export type SampleFile = Exclude<TransferFile, "foods" | "workouts" | "activities" | "exercises">;
export type SampleHistory = { [F in SampleFile]: TransferRow<F>[] };

export const SAMPLE_FILES: readonly SampleFile[] = [
  "diary",
  "water",
  "weight",
  "measurements",
  "sleep",
  "mood",
  "fasts",
  "mindfulness",
];

/** A small, seeded random source, as the adaptive trial's. */
function seeded(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Minutes past midnight as `HH:MM`. */
function clock(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** How far a zone is ahead of UTC at an instant, in milliseconds. */
function zoneOffset(timeZone: string, instant: number): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(instant));
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
    part("second"),
  );
  return local - Math.floor(instant / 1000) * 1000;
}

/** A local day and minutes past its midnight (more than a day's runs into the next) as a UTC moment. */
export function sampleMoment(timeZone: string, date: LocalDate, minutes: number): string {
  const [y, mo, d] = date.split("-").map(Number) as [number, number, number];
  const wall = Date.UTC(y, mo - 1, d, 0, minutes);
  let instant = wall - zoneOffset(timeZone, wall);
  instant = wall - zoneOffset(timeZone, instant);
  return new Date(instant).toISOString();
}

type Dish = {
  food: string;
  amount: number;
  unit: string;
  energy: number;
  protein: number;
  carbs: number;
  fat: number;
  fiber?: number;
  sodium?: number;
};

const BREAKFASTS: Dish[][] = [
  [
    {
      food: "Rolled oats",
      amount: 45,
      unit: "g",
      energy: 170,
      protein: 6,
      carbs: 29,
      fat: 3,
      fiber: 4.5,
    },
    {
      food: "Banana",
      amount: 1,
      unit: "banana",
      energy: 105,
      protein: 1.3,
      carbs: 27,
      fat: 0.4,
      fiber: 3.1,
    },
    {
      food: "Milk, 2%",
      amount: 240,
      unit: "ml",
      energy: 122,
      protein: 8,
      carbs: 12,
      fat: 4.8,
      sodium: 115,
    },
  ],
  [
    {
      food: "Egg, large",
      amount: 2,
      unit: "egg",
      energy: 144,
      protein: 12.6,
      carbs: 0.8,
      fat: 9.6,
      sodium: 142,
    },
    {
      food: "Wholemeal toast",
      amount: 2,
      unit: "slice",
      energy: 160,
      protein: 8,
      carbs: 28,
      fat: 2,
      fiber: 4,
      sodium: 280,
    },
    {
      food: "Orange juice",
      amount: 200,
      unit: "ml",
      energy: 90,
      protein: 1.4,
      carbs: 21,
      fat: 0.4,
    },
  ],
  [
    {
      food: "Greek yogurt, plain",
      amount: 170,
      unit: "g",
      energy: 100,
      protein: 17,
      carbs: 6,
      fat: 0.7,
      sodium: 60,
    },
    {
      food: "Granola",
      amount: 40,
      unit: "g",
      energy: 180,
      protein: 4,
      carbs: 26,
      fat: 7,
      fiber: 3,
    },
    {
      food: "Blueberries",
      amount: 75,
      unit: "g",
      energy: 43,
      protein: 0.6,
      carbs: 11,
      fat: 0.2,
      fiber: 1.8,
    },
  ],
];

const LUNCHES: Dish[][] = [
  [
    {
      food: "Turkey sandwich",
      amount: 1,
      unit: "sandwich",
      energy: 430,
      protein: 30,
      carbs: 44,
      fat: 14,
      fiber: 5,
      sodium: 1100,
    },
    {
      food: "Apple",
      amount: 1,
      unit: "apple",
      energy: 95,
      protein: 0.5,
      carbs: 25,
      fat: 0.3,
      fiber: 4.4,
    },
  ],
  [
    {
      food: "Chicken salad bowl",
      amount: 1,
      unit: "bowl",
      energy: 520,
      protein: 38,
      carbs: 30,
      fat: 26,
      fiber: 7,
      sodium: 900,
    },
  ],
  [
    {
      food: "Lentil soup",
      amount: 400,
      unit: "ml",
      energy: 280,
      protein: 18,
      carbs: 42,
      fat: 4,
      fiber: 14,
      sodium: 950,
    },
    {
      food: "Crusty roll",
      amount: 1,
      unit: "roll",
      energy: 150,
      protein: 5,
      carbs: 29,
      fat: 1.5,
      sodium: 300,
    },
  ],
];

const DINNERS: Dish[][] = [
  [
    {
      food: "Chicken stir fry",
      amount: 1,
      unit: "plate",
      energy: 560,
      protein: 42,
      carbs: 48,
      fat: 20,
      fiber: 6,
      sodium: 1200,
    },
    {
      food: "Jasmine rice, cooked",
      amount: 150,
      unit: "g",
      energy: 195,
      protein: 4,
      carbs: 42,
      fat: 0.4,
    },
  ],
  [
    {
      food: "Salmon fillet, baked",
      amount: 150,
      unit: "g",
      energy: 310,
      protein: 33,
      carbs: 0,
      fat: 19,
      sodium: 90,
    },
    {
      food: "Roast potatoes",
      amount: 200,
      unit: "g",
      energy: 260,
      protein: 5,
      carbs: 40,
      fat: 9,
      fiber: 4,
    },
    {
      food: "Green beans",
      amount: 100,
      unit: "g",
      energy: 35,
      protein: 2,
      carbs: 7,
      fat: 0.2,
      fiber: 3.4,
    },
  ],
  [
    {
      food: "Spaghetti bolognese",
      amount: 1,
      unit: "plate",
      energy: 650,
      protein: 34,
      carbs: 78,
      fat: 21,
      fiber: 7,
      sodium: 1050,
    },
  ],
  [
    {
      food: "Bean chilli",
      amount: 1,
      unit: "bowl",
      energy: 420,
      protein: 22,
      carbs: 58,
      fat: 10,
      fiber: 18,
      sodium: 980,
    },
    {
      food: "Cheddar, grated",
      amount: 30,
      unit: "g",
      energy: 120,
      protein: 7.5,
      carbs: 0.4,
      fat: 10,
      sodium: 190,
    },
  ],
];

const SNACKS: Dish[] = [
  {
    food: "Almonds",
    amount: 28,
    unit: "g",
    energy: 164,
    protein: 6,
    carbs: 6,
    fat: 14,
    fiber: 3.5,
  },
  {
    food: "Dark chocolate",
    amount: 2,
    unit: "square",
    energy: 110,
    protein: 1.5,
    carbs: 9,
    fat: 8,
    fiber: 2,
  },
  {
    food: "Apple",
    amount: 1,
    unit: "apple",
    energy: 95,
    protein: 0.5,
    carbs: 25,
    fat: 0.3,
    fiber: 4.4,
  },
  { food: "Rice cakes", amount: 2, unit: "cake", energy: 70, protein: 1.5, carbs: 15, fat: 0.5 },
  {
    food: "Latte, whole milk",
    amount: 350,
    unit: "ml",
    energy: 190,
    protein: 10,
    carbs: 15,
    fat: 10,
    sodium: 140,
  },
  {
    food: "Peanut butter on toast",
    amount: 1,
    unit: "slice",
    energy: 270,
    protein: 10,
    carbs: 20,
    fat: 17,
    fiber: 3,
    sodium: 290,
  },
  {
    food: "Trail mix",
    amount: 40,
    unit: "g",
    energy: 200,
    protein: 5,
    carbs: 18,
    fat: 13,
    fiber: 2,
  },
];

const NOTES = ["Busy day", "Slept badly", "Good walk at lunch", "Felt calm", "Long day at work"];

const round1 = (value: number) => Math.round(value * 10) / 10;

/** An invented member's days, `days` of them ending with `end`, in this app's CSV format. */
export function sampleHistory(options: SampleOptions): SampleHistory {
  const { end, days, timeZone } = options;
  const random = seeded(options.seed ?? 20_261_221);
  const between = (low: number, high: number) => low + random() * (high - low);
  const whole = (low: number, high: number) => Math.floor(between(low, high + 1));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
  const at = (date: LocalDate, minutes: number) => sampleMoment(timeZone, date, minutes);
  const start = addDays(end, 1 - days);

  const out: SampleHistory = {
    diary: [],
    water: [],
    weight: [],
    measurements: [],
    sleep: [],
    mood: [],
    fasts: [],
    mindfulness: [],
  };

  // A body losing about a third of a kilogram a week, as a modest deficit does.
  let weight = 74.6;
  let waist = 84.5;

  for (let i = 0; i < days; i++) {
    const date = addDays(start, i);
    const weekday = weekdayOf(date);
    const weekend = weekday === "saturday" || weekday === "sunday";
    // A fasting day: breakfast is skipped and the fast that began the evening before ends at noon.
    const fastEnds = weekday === "tuesday" || weekday === "friday";

    const log = (meal: string, dish: Dish, minutes: number) => {
      const scale = dish.unit === "g" || dish.unit === "ml" ? between(0.9, 1.15) : 1;
      const amount = Math.round(dish.amount * scale);
      const factor = amount / dish.amount;
      const nutrients: TransferRow<"diary">["nutrients"] = {
        energy: Math.round(dish.energy * factor),
        protein: round1(dish.protein * factor),
        carbs: round1(dish.carbs * factor),
        fat: round1(dish.fat * factor),
      };
      if (dish.fiber !== undefined) nutrients.fiber = round1(dish.fiber * factor);
      if (dish.sodium !== undefined) nutrients.sodium = Math.round(dish.sodium * factor);
      out.diary.push({
        date,
        meal,
        food: dish.food,
        brand: null,
        amount,
        unit: dish.unit,
        foodId: null,
        fromMeal: null,
        mealServings: null,
        loggedAt: at(date, minutes),
        note: null,
        nutrients,
      });
    };

    if (!fastEnds) {
      for (const dish of pick(BREAKFASTS)) log("Breakfast", dish, whole(7 * 60, 8 * 60 + 30));
    }
    for (const dish of pick(LUNCHES)) log("Lunch", dish, whole(12 * 60, 13 * 60 + 30));
    for (const dish of pick(DINNERS)) log("Dinner", dish, whole(18 * 60, 19 * 60 + 45));
    const snacks = (weekend ? whole(2, 4) : whole(1, 3)) + (fastEnds ? 1 : 0);
    for (let s = 0; s < snacks; s++) log("Snack", pick(SNACKS), whole(15 * 60, 21 * 60));

    // Water: a few glasses and bottles through the day.
    const drinks = whole(4, 7);
    for (let d = 0; d < drinks; d++) {
      out.water.push({
        date,
        amountMl: pick([250, 250, 330, 500]),
        loggedAt: at(date, 8 * 60 + Math.round((d / drinks) * 12 * 60) + whole(0, 40)),
      });
    }

    // Weight, most mornings, with the scale's day-to-day wobble.
    weight -= 0.045;
    if (random() < 0.85) {
      out.weight.push({ date, weightKg: round1(weight + between(-0.5, 0.5)) });
    }

    // Activity: steps every day, a resting heart rate most days.
    out.measurements.push(
      reading(date, null, "steps", whole(weekend ? 4000 : 6500, weekend ? 14000 : 11000)),
    );
    if (random() < 0.8) {
      out.measurements.push(reading(date, null, "restingHeartRate", whole(56, 64)));
    }
    // Blood pressure twice a week, in the morning.
    if (weekday === "monday" || weekday === "thursday") {
      out.measurements.push({
        ...reading(date, clock(whole(7 * 60, 8 * 60)), "bloodPressure", whole(112, 126)),
        value2: whole(70, 82),
      });
    }
    // The tape and the scale's body fat, on Sundays.
    if (weekday === "sunday") {
      waist -= 0.3;
      out.measurements.push(reading(date, null, "waist", round1(waist + between(-0.4, 0.4))));
      out.measurements.push(reading(date, null, "hips", round1(between(99, 100.5))));
      out.measurements.push(
        reading(date, null, "bodyFat", round1(24 - i * 0.03 + between(-0.6, 0.6))),
      );
    }

    // The night that ended this morning.
    const bed = whole(22 * 60 + 15, 23 * 60 + 50) - 24 * 60;
    const wake = whole(6 * 60, 7 * 60 + 30) + (weekend ? 45 : 0);
    out.sleep.push(night(date, bed, wake, i % 2 === 0));

    // Mood and energy, most evenings.
    if (random() < 0.85) {
      const tags = [...STARTING_MOOD_TAGS].filter(() => random() < 0.2).slice(0, 3);
      out.mood.push({
        date,
        time: clock(whole(19 * 60, 22 * 60)),
        mood: whole(2, 5),
        energy: whole(2, 5),
        tags: tags.length > 0 ? tags : null,
        note: random() < 0.25 ? pick(NOTES) : null,
      });
    }

    // Mindfulness, three or four times a week.
    if (random() < 0.5) {
      out.mindfulness.push({
        date,
        time: clock(whole(6 * 60 + 30, 7 * 60 + 30)),
        minutes: pick([5, 10, 10, 15, 20]),
        kind: pick<MindfulKind>(["meditation", "meditation", "breathing", "other"]),
        note: null,
      });
    }

    // A 16-hour fast the evening before a fasting day, when it ends within the range.
    const next = addDays(date, 1);
    const nextDay = weekdayOf(next);
    if ((nextDay === "tuesday" || nextDay === "friday") && daysBetween(next, end) >= 0) {
      const begin = 20 * 60 + whole(0, 20);
      out.fasts.push({
        date,
        startedAt: at(date, begin),
        endedAt: at(date, begin + 16 * 60 + whole(-30, 45)),
        targetHours: 16,
        note: null,
      });
    }
  }

  return out;

  /** A once-a-day reading of a built-in kind, in its stored unit. */
  function reading(
    date: LocalDate,
    time: string | null,
    kind: NonNullable<TransferRow<"measurements">["kind"]>,
    value: number,
  ): TransferRow<"measurements"> {
    return {
      date,
      time,
      kind,
      category: null,
      unit: null,
      value,
      value2: null,
      text: null,
      method: null,
      note: null,
    };
  }

  /** A night from `bed` minutes past the wake day's midnight (negative: the evening before) to `wake`. */
  function night(
    date: LocalDate,
    bed: number,
    wake: number,
    staged: boolean,
  ): TransferRow<"sleep"> {
    const length = wake - bed;
    const startedAt = at(date, bed);
    const endedAt = at(date, wake);
    if (!staged) {
      const awake = whole(10, 35);
      return {
        date,
        startedAt,
        endedAt,
        asleepMinutes: length - awake,
        awakeMinutes: awake,
        lightMinutes: null,
        deepMinutes: null,
        remMinutes: null,
        stages: null,
        note: null,
      };
    }
    // Cycles of about 90 minutes: light, deep early in the night, REM longer later, a short waking now and then.
    const stages: SleepStageSpan[] = [];
    const total = { awake: 0, light: 0, deep: 0, rem: 0 };
    let minute = 0;
    const span = (stage: SleepStageSpan["stage"], minutes: number) => {
      const taken = Math.min(minutes, length - minute);
      if (taken <= 0) return;
      stages.push({ stage, startedAt: at(date, bed + minute), minutes: taken });
      total[stage] += taken;
      minute += taken;
    };
    span("awake", whole(5, 15));
    for (let cycle = 0; minute < length; cycle++) {
      const late = cycle / 5;
      span("light", whole(35, 50));
      span("deep", Math.round(whole(20, 40) * (1 - late * 0.7)) + 5);
      span("light", whole(10, 20));
      span("rem", Math.round(whole(10, 20) + late * 25));
      if (random() < 0.3) span("awake", whole(2, 8));
    }
    return {
      date,
      startedAt,
      endedAt,
      asleepMinutes: total.light + total.deep + total.rem,
      awakeMinutes: total.awake,
      lightMinutes: total.light,
      deepMinutes: total.deep,
      remMinutes: total.rem,
      stages,
      note: null,
    };
  }
}
