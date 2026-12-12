import {
  ADAPTIVE_WINDOW_DAYS,
  type AdaptiveEstimate,
  type AdaptiveWindow,
  adaptiveEstimate,
} from "../adaptive";
import { addDays, type LocalDate } from "../dates";

// Invented histories for the adaptive target's trial (T2.16, Phase 2 plan
// §9). There is no real history to try it on, and a real one never says what
// the member actually used, so each history here is made from an
// expenditure that is known: a body that uses `expenditure` kcal a day,
// eats `eaten(day)`, and so changes weight by the difference over 7,700 kcal
// a kilogram. What the member logs and what the scale says are then made
// from that, with the faults each history is about. The trial sets the
// estimate beside the known figure, week by week.

/** Energy per kilogram, as `energy.ts` has it. */
const KCAL_PER_KG = 7700;

/** The first day of every history. */
export const TRIAL_START: LocalDate = "2026-01-05";
/** Days in every history: sixteen weeks. */
export const TRIAL_DAYS = 112;

/** A small, seeded random source, so a history is the same every time it is made. */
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

/** An invented member's history, and the expenditure it was made from. */
export type TrialHistory = {
  key: string;
  /** What it is about, in a sentence. */
  title: string;
  /** The energy the body used each day: the figure the estimate is after. */
  expenditure: number;
  /** The formula's figure (resting energy times activity) for this member: off by design. */
  formula: number;
  /** Resting energy, which a logged day is measured against. */
  resting: number;
  window: AdaptiveWindow;
  /** The true weight each day, for the chart. */
  trueKg: number[];
};

type Faults = {
  /** What the body ate on day `d`. */
  eaten: (d: number) => number;
  /** How far the scale wanders either way, in kilograms. */
  scaleKg?: number;
  /** The day-to-day wobble of water weight, in kilograms either way. */
  waterKg?: number;
  /** The share of days not logged at all. */
  missedDays?: number;
  /** The share of logged days logged at only half what was eaten. */
  halfLogged?: number;
  /** Weigh-ins: every day, or on this share of days. */
  weighShare?: number;
};

function makeHistory(
  key: string,
  title: string,
  seed: number,
  body: { expenditure: number; formula: number; resting: number; startKg: number },
  faults: Faults,
): TrialHistory {
  const random = seeded(seed);
  const days: { date: LocalDate; kcal: number }[] = [];
  const weights: { date: LocalDate; kg: number }[] = [];
  const trueKg: number[] = [];
  let kg = body.startKg;
  for (let d = 0; d < TRIAL_DAYS; d++) {
    const date = addDays(TRIAL_START, d);
    trueKg.push(kg);
    const eaten = faults.eaten(d);
    if (random() >= (faults.missedDays ?? 0)) {
      const half = random() < (faults.halfLogged ?? 0);
      days.push({ date, kcal: half ? eaten / 2 : eaten });
    }
    if (random() < (faults.weighShare ?? 0.6)) {
      const wobble = (random() * 2 - 1) * (faults.waterKg ?? 0.3);
      const scale = (random() * 2 - 1) * (faults.scaleKg ?? 0);
      weights.push({ date, kg: Math.round((kg + wobble + scale) * 10) / 10 });
    }
    kg += (eaten - body.expenditure) / KCAL_PER_KG;
  }
  return { key, title, ...body, window: { days, weights }, trueKg };
}

/** The histories of the plan's §9, each from a known expenditure. */
export function trialHistories(): TrialHistory[] {
  const steady = (kcal: number) => () => kcal;
  return [
    makeHistory(
      "steady",
      "A steady weight: eats what they use",
      1,
      { expenditure: 2400, formula: 2200, resting: 1700, startKg: 80 },
      { eaten: steady(2400) },
    ),
    makeHistory(
      "loss",
      "A steady loss: 500 kcal a day under",
      2,
      { expenditure: 2500, formula: 2750, resting: 1750, startKg: 95 },
      { eaten: steady(2000) },
    ),
    makeHistory(
      "gain",
      "A gain: 400 kcal a day over",
      3,
      { expenditure: 2300, formula: 2100, resting: 1550, startKg: 62 },
      { eaten: steady(2700) },
    ),
    makeHistory(
      "change",
      "A change of course halfway: losing, then gaining",
      4,
      { expenditure: 2500, formula: 2300, resting: 1700, startKg: 85 },
      { eaten: (d) => (d < TRIAL_DAYS / 2 ? 2000 : 2900) },
    ),
    makeHistory(
      "scale",
      "A scale that wanders a kilogram either way",
      5,
      { expenditure: 2400, formula: 2400, resting: 1700, startKg: 82 },
      { eaten: steady(2100), scaleKg: 1 },
    ),
    makeHistory(
      "missed",
      "Days missed: a third not logged, weighed twice a week",
      6,
      { expenditure: 2200, formula: 2000, resting: 1500, startKg: 70 },
      { eaten: steady(1900), missedDays: 1 / 3, weighShare: 2 / 7 },
    ),
    makeHistory(
      "half",
      "Days half logged: one day in five logged at half",
      7,
      { expenditure: 2600, formula: 2500, resting: 1800, startKg: 90 },
      { eaten: steady(2300), halfLogged: 1 / 5 },
    ),
  ];
}

/** One week of the trial: the estimate on that day beside what it was after. */
export type TrialWeek = {
  /** Weeks from the start: the estimate reads the weeks before. */
  week: number;
  date: LocalDate;
  expenditure: number;
  formula: number;
  estimate: AdaptiveEstimate;
  /** The figure used: the formula's while there is too little to go on. */
  used: number;
};

/** The trial of one history: the estimate at the end of each week, from week four. */
export function runTrial(history: TrialHistory): TrialWeek[] {
  const weeks: TrialWeek[] = [];
  for (let week = ADAPTIVE_WINDOW_DAYS / 7; week <= TRIAL_DAYS / 7; week++) {
    const date = addDays(TRIAL_START, week * 7);
    const estimate = adaptiveEstimate(date, history.window, history.formula, history.resting);
    weeks.push({
      week,
      date,
      expenditure: history.expenditure,
      formula: history.formula,
      estimate,
      used: estimate.kind === "estimate" ? estimate.usedKcal : history.formula,
    });
  }
  return weeks;
}
