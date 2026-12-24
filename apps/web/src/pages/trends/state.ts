import { ExerciseRef, LocalDate, Sport } from "@fitnessflare/schema";
import { RANGES, type TrendRange } from "./types";

/*
 * Where Trends is (T2.20): the range, Compare, and what each picker shows.
 * It is the address's (`/trends?range=…`), so a link can open Trends on a
 * range or a kind, and it is remembered while the app stays open, so
 * Trends opens on the range last used (feature spec §30.1) and the pickers
 * on the last one chosen (§30.2). It is remembered for one member: another
 * signing in on the phone starts afresh.
 */

export type TrendsState = {
  range: TrendRange;
  /** A custom range's days. */
  from?: LocalDate;
  to?: LocalDate;
  compare: boolean;
  /** The nutrient picked, by its key. */
  nutrient?: string;
  /** The measurement or vital picked, by the key the Check-in histories use. */
  measure?: string;
  /** Distance's sport and Strength's exercise (T3.25). */
  sport?: string;
  exercise?: string;
};

/** Trends opens on 30 days (§30.1, Default). */
export const FIRST_STATE: TrendsState = { range: "30", compare: false };

/** What `/trends` and a table's address hold, as strings. */
export type TrendsSearch = Partial<
  Record<
    "range" | "from" | "to" | "compare" | "nutrient" | "measure" | "sport" | "exercise",
    string
  >
>;

/** A value as text. The router reads `?range=7`, typed by hand, as the number 7. */
const text = (value: unknown) =>
  typeof value === "number"
    ? String(value)
    : typeof value === "string" && value !== ""
      ? value
      : undefined;

/** The address's values, each kept only if it is one Trends can read. */
export function validateTrendsSearch(raw: Record<string, unknown>): TrendsSearch {
  const range = text(raw.range);
  const from = LocalDate.safeParse(raw.from);
  const to = LocalDate.safeParse(raw.to);
  const compare = raw.compare === "1" || raw.compare === 1 || raw.compare === true;
  const nutrient = text(raw.nutrient);
  const measure = text(raw.measure);
  const sport = text(raw.sport);
  const exercise = text(raw.exercise);
  return {
    ...(range && (RANGES as readonly string[]).includes(range) ? { range } : {}),
    ...(from.success ? { from: from.data } : {}),
    ...(to.success ? { to: to.data } : {}),
    ...(compare ? { compare: "1" } : {}),
    ...(nutrient ? { nutrient } : {}),
    ...(measure ? { measure } : {}),
    ...(sport && Sport.safeParse(sport).success ? { sport } : {}),
    ...(exercise && ExerciseRef.safeParse(exercise).success ? { exercise } : {}),
  };
}

/** The state as an address's search values, the reverse of `stateOf()`. */
export function searchOf(state: TrendsState): Record<string, string> {
  return {
    range: state.range,
    ...(state.range === "custom" && state.from && state.to
      ? { from: state.from, to: state.to }
      : {}),
    ...(state.compare ? { compare: "1" } : {}),
    ...(state.nutrient ? { nutrient: state.nutrient } : {}),
    ...(state.measure ? { measure: state.measure } : {}),
    ...(state.sport ? { sport: state.sport } : {}),
    ...(state.exercise ? { exercise: state.exercise } : {}),
  };
}

let remembered: { memberId: string; state: TrendsState } | null = null;

/**
 * Where Trends is: what the address says, over what was last used by this
 * member while the app stayed open, over 30 days. An address that names a
 * range names the whole of it; one that names only a kind (from a history's
 * "See in Trends") keeps the remembered range.
 */
export function stateOf(memberId: string, search: TrendsSearch): TrendsState {
  const last = remembered?.memberId === memberId ? remembered.state : FIRST_STATE;
  const range = search.range as TrendRange | undefined;
  return {
    range: range ?? last.range,
    ...(range
      ? { from: search.from as LocalDate | undefined, to: search.to as LocalDate | undefined }
      : { from: last.from, to: last.to }),
    compare: range ? search.compare === "1" : search.compare === "1" || last.compare,
    nutrient: search.nutrient ?? last.nutrient,
    measure: search.measure ?? last.measure,
    sport: search.sport ?? last.sport,
    exercise: search.exercise ?? last.exercise,
  };
}

export function remember(memberId: string, state: TrendsState) {
  remembered = { memberId, state };
}

/** Forgets what was used, as a test starts afresh. */
export function forgetTrendsState() {
  remembered = null;
}
