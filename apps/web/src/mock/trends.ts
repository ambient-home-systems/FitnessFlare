import { addDays, convert, daysBetween, type LocalDate } from "@fitnessflare/schema";
import { fixtureId } from "@fitnessflare/schema/fixtures";
import type { SleepStage } from "../pages/check-in/types";
import type { NutrientSetting } from "../pages/today/types";
import type {
  EnergyDay,
  FastRow,
  MeasureChoice,
  MeasureRows,
  MindfulDay,
  MoodDay,
  NutrientDay,
  SleepDay,
  WaterDay,
  WeightDay,
} from "../pages/trends/types";
import { CATEGORIES } from "./checkIn";
import { MOCK_TODAY, NUTRIENT_SETTINGS } from "./today";

/*
 * Alex's invented history for Trends (T2.11): a row a day from June 2024 to
 * the mock's today, so every range has something, "All" runs past two years
 * and is drawn by the month. Made by a seeded generator, so it is the same
 * on every load. None of it is a real person's.
 */

/** The first day Alex logged anything. */
export const FIRST_DAY: LocalDate = "2024-06-03";

/** A small seeded generator (mulberry32), so the mock draws the same days every time. */
function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPAN = daysBetween(FIRST_DAY, MOCK_TODAY) + 1;
const days = (): LocalDate[] => Array.from({ length: SPAN }, (_, i) => addDays(FIRST_DAY, i));
const round = (value: number, step = 1) => Math.round(value / step) * step;

/** How far back from the mock's today a day is. */
const back = (date: LocalDate) => daysBetween(date, MOCK_TODAY);

// Energy and macros: most days logged, the goal lowered a little on 12 Nov 2026.

const GOAL_CHANGED: LocalDate = "2026-11-12";
const MACRO_GOALS = { protein: 140, carbs: 250, fat: 75 };

export const ENERGY: EnergyDay[] = (() => {
  const r = random(11);
  return days().flatMap((date): EnergyDay[] => {
    const logged = r() < (back(date) < 120 ? 0.92 : 0.72);
    const kcal = round(2150 + (r() - 0.5) * 900, 5);
    const share = 0.9 + r() * 0.2;
    if (!logged) return [];
    return [
      {
        date,
        kcal,
        goalKcal: date < GOAL_CHANGED ? 2300 : 2200,
        protein: round((kcal * 0.26 * share) / 4),
        carbs: round((kcal * 0.46) / 4),
        fat: round((kcal * 0.3) / 9),
        macroGoals: MACRO_GOALS,
      },
    ];
  });
})();

// Nutrients: four Alex shows, one of them their own.

const NUTRIENT_KEYS = ["fiber", "sugars", "sodium"] as const;
export const NUTRIENT_OPTIONS: NutrientSetting[] = [
  ...NUTRIENT_KEYS.map((key) => NUTRIENT_SETTINGS.find((n) => n.key === key) as NutrientSetting),
  NUTRIENT_SETTINGS.find((n) => n.group === "custom") as NutrientSetting,
];

const NUTRIENT_SHAPE: Record<string, { mid: number; spread: number; goal: number }> = {
  fiber: { mid: 26, spread: 18, goal: 30 },
  sugars: { mid: 58, spread: 40, goal: 65 },
  sodium: { mid: 2350, spread: 1400, goal: 2300 },
};

export const NUTRIENTS: Record<string, NutrientDay[]> = Object.fromEntries(
  NUTRIENT_OPTIONS.map((nutrient, n) => {
    const shape = NUTRIENT_SHAPE[nutrient.key] ?? { mid: 210, spread: 260, goal: 250 };
    const r = random(20 + n);
    const rows = ENERGY.map((day) => ({
      date: day.date,
      value: Math.max(round(shape.mid + (r() - 0.5) * shape.spread, shape.mid > 500 ? 10 : 1), 0),
      goal: shape.goal,
    }));
    return [nutrient.key, rows];
  }),
);

// Water.

export const WATER: WaterDay[] = (() => {
  const r = random(31);
  return days().flatMap((date): WaterDay[] =>
    r() < 0.85 ? [{ date, ml: round(1500 + r() * 1100, 50), goalMl: 2000 }] : [],
  );
})();

// Weight: a slow drift down over two and a half years, most mornings.

export const GOAL_KG = convert(175, "lb", "kg");

export const WEIGHT: WeightDay[] = (() => {
  const r = random(41);
  return days().flatMap((date, i): WeightDay[] => {
    if (r() > 0.7) return [];
    const pounds = 197 - (i / SPAN) * 15 + Math.sin(i / 40) * 1.2 + (r() - 0.5) * 1.6;
    return [{ date, kg: convert(round(pounds, 0.2), "lb", "kg") }];
  });
})();

// Measurements and vitals: the kinds with anything in a range can be picked.

const GRIP = CATEGORIES[0];
const PUSH_UPS = CATEGORIES[1];
const KNEE = CATEGORIES[2];

export const MEASURE_CHOICES: MeasureChoice[] = [
  { key: "waist", kind: "measurement", measurement: { kind: "builtIn", key: "waist" } },
  { key: "bodyFat", kind: "measurement", measurement: { kind: "builtIn", key: "bodyFat" } },
  ...(GRIP
    ? [
        {
          key: GRIP.id,
          kind: "measurement" as const,
          measurement: { kind: "custom" as const, category: GRIP },
        },
      ]
    : []),
  ...(PUSH_UPS
    ? [
        {
          key: PUSH_UPS.id,
          kind: "measurement" as const,
          measurement: { kind: "custom" as const, category: PUSH_UPS },
        },
      ]
    : []),
  ...(KNEE
    ? [
        {
          key: KNEE.id,
          kind: "measurement" as const,
          measurement: { kind: "custom" as const, category: KNEE },
        },
      ]
    : []),
  { key: "restingHeartRate", kind: "vital", vital: "restingHeartRate" },
  { key: "bloodPressure", kind: "vital", vital: "bloodPressure" },
];

/** Every few days a reading, the value from `value`; several a day from `several`. */
function readings(
  seed: number,
  every: number,
  value: (i: number, r: () => number) => number,
  several = 1,
  estimated?: (i: number) => boolean,
): Extract<MeasureRows, { shape: "line" }>["days"] {
  const r = random(seed);
  return days().flatMap((date, i) => {
    if (i % every !== 0 && r() > 0.15) return [];
    const count = several > 1 ? 1 + Math.floor(r() * several) : 1;
    const values = Array.from({ length: count }, () => value(i, r));
    return [
      {
        date,
        mean: values.reduce((a, b) => a + b, 0) / count,
        low: Math.min(...values),
        high: Math.max(...values),
        count,
        estimated: estimated?.(i),
      },
    ];
  });
}

const inches = (n: number) => convert(n, "in", "cm");

export const MEASURES: Record<string, MeasureRows> = {
  waist: {
    shape: "line",
    days: readings(51, 7, (i, r) => inches(round(40 - (i / SPAN) * 3.5 + (r() - 0.5) * 0.5, 0.25))),
  },
  bodyFat: {
    shape: "line",
    days: readings(
      52,
      7,
      (i, r) => round(26 - (i / SPAN) * 4.5 + (r() - 0.5), 0.1),
      1,
      (i) => i % 14 === 0,
    ),
  },
  ...(GRIP
    ? {
        [GRIP.id]: {
          shape: "line" as const,
          days: readings(53, 10, (_i, r) => round(44 + r() * 5, 0.5)),
        },
      }
    : {}),
  ...(PUSH_UPS
    ? {
        [PUSH_UPS.id]: {
          shape: "line" as const,
          days: readings(54, 2, (i, r) => round(18 + (i / SPAN) * 12 + r() * 8), 3),
        },
      }
    : {}),
  ...(KNEE
    ? {
        [KNEE.id]: {
          shape: "text" as const,
          days: days()
            .filter((_d, i) => i % 9 === 0)
            .map((date, n) => ({
              date,
              texts: [
                ["Stiff after the run", "Fine", "A little sore on the stairs"][n % 3] as string,
              ],
            })),
        },
      }
    : {}),
  restingHeartRate: {
    shape: "line",
    days: readings(55, 1, (i, r) => round(64 - (i / SPAN) * 6 + (r() - 0.5) * 8), 3),
  },
  bloodPressure: {
    shape: "pair",
    days: (() => {
      const r = random(56);
      return days().flatMap((date, i) => {
        if (i % 3 !== 0) return [];
        const count = 1 + Math.floor(r() * 2);
        return [
          {
            date,
            systolic: round(122 - (i / SPAN) * 6 + (r() - 0.5) * 10),
            diastolic: round(79 - (i / SPAN) * 3 + (r() - 0.5) * 6),
            count,
          },
        ];
      });
    })(),
  },
};

// Sleep: most nights, with stages on some recent nights that came from an import.

export const SLEEP: SleepDay[] = (() => {
  const r = random(61);
  return days().flatMap((date): SleepDay[] => {
    if (r() > 0.88) return [];
    const minutes = round(380 + r() * 120, 5);
    const staged = back(date) < 24 && back(date) % 3 !== 1;
    const stages: Record<SleepStage, number> | null = staged
      ? {
          deep: round(minutes * (0.15 + r() * 0.06)),
          rem: round(minutes * (0.2 + r() * 0.05)),
          light: 0,
          awake: round(15 + r() * 30),
        }
      : null;
    if (stages) stages.light = minutes - stages.deep - stages.rem;
    return [{ date, minutes, stages }];
  });
})();

// Mood and energy, on 1 to 5.

export const MOOD: MoodDay[] = (() => {
  const r = random(71);
  return days().flatMap((date): MoodDay[] => {
    if (r() > 0.6) return [];
    const level = () => round(1 + r() * 4, 0.5);
    return [{ date, mood: level(), energy: r() < 0.85 ? level() : null }];
  });
})();

// Fasting: one every few days, most with a 16-hour target.

export const FASTS: FastRow[] = (() => {
  const r = random(81);
  return days().flatMap((date, i): FastRow[] => {
    if (i % 3 !== 0 || r() > 0.8) return [];
    return [
      {
        id: fixtureId(0x90, i + 1),
        date,
        minutes: round(13 * 60 + r() * 6 * 60, 5),
        targetMinutes: r() < 0.85 ? 16 * 60 : null,
      },
    ];
  });
})();

// Mindfulness: minutes on about half the days.

export const MINDFUL: MindfulDay[] = (() => {
  const r = random(91);
  return days().flatMap((date): MindfulDay[] =>
    r() < 0.5 ? [{ date, minutes: round(5 + r() * 20) }] : [],
  );
})();

/** The rows of a series from one day to another. */
export function between<T extends { date: LocalDate }>(
  rows: T[],
  from: LocalDate,
  to: LocalDate,
): T[] {
  return rows.filter((row) => row.date >= from && row.date <= to);
}
