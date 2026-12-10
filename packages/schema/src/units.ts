import { z } from "zod";

/*
 * Units (implementation plan §3). Every value is stored in one unit and
 * converted only for display: food mass in grams, body weight in kilograms,
 * volume in millilitres, length in centimetres, distance in metres, energy in
 * kilocalories. Nothing is rounded before it is stored; rounding happens here,
 * on the way to the screen.
 *
 * Units convert within a kind and never across: mass never becomes volume,
 * because the app does not know densities.
 *
 * The cup, the fluid ounce, the teaspoon and the tablespoon are US customary
 * measures. The words a screen shows for a unit (its symbol) are the web
 * app's strings, not this module's.
 */

type UnitDefinition = {
  readonly kind: "mass" | "volume" | "length" | "energy";
  /** How many of the kind's base unit (g, ml, cm, kcal) one of this unit is. Exact by definition. */
  readonly factor: number;
  /** Decimal places shown. */
  readonly decimals: number;
  /** Decimal places shown for a value under 10 either way, so 0.4 g of fat does not read as 0. */
  readonly smallDecimals: number;
};

const KJ_PER_KCAL = 4.184;

/**
 * Every unit, with its factor. Sources: the international yard and pound
 * agreement of 1959 (the pound is 0.45359237 kg exactly, the inch 2.54 cm),
 * the US customary gallon of 231 cubic inches (so the fluid ounce is
 * 29.5735295625 ml), and the thermochemical calorie (4.184 J), which food
 * labels use.
 */
const UNITS = {
  ug: { kind: "mass", factor: 1e-6, decimals: 0, smallDecimals: 1 },
  mg: { kind: "mass", factor: 1e-3, decimals: 0, smallDecimals: 1 },
  g: { kind: "mass", factor: 1, decimals: 0, smallDecimals: 1 },
  kg: { kind: "mass", factor: 1000, decimals: 1, smallDecimals: 1 },
  oz: { kind: "mass", factor: 28.349523125, decimals: 1, smallDecimals: 1 },
  lb: { kind: "mass", factor: 453.59237, decimals: 1, smallDecimals: 1 },
  st: { kind: "mass", factor: 14 * 453.59237, decimals: 1, smallDecimals: 1 },
  ml: { kind: "volume", factor: 1, decimals: 0, smallDecimals: 1 },
  l: { kind: "volume", factor: 1000, decimals: 2, smallDecimals: 2 },
  tsp: { kind: "volume", factor: 29.5735295625 / 6, decimals: 1, smallDecimals: 1 },
  tbsp: { kind: "volume", factor: 29.5735295625 / 2, decimals: 1, smallDecimals: 1 },
  floz: { kind: "volume", factor: 29.5735295625, decimals: 1, smallDecimals: 1 },
  cup: { kind: "volume", factor: 29.5735295625 * 8, decimals: 2, smallDecimals: 2 },
  mm: { kind: "length", factor: 0.1, decimals: 0, smallDecimals: 1 },
  cm: { kind: "length", factor: 1, decimals: 1, smallDecimals: 1 },
  m: { kind: "length", factor: 100, decimals: 0, smallDecimals: 1 },
  km: { kind: "length", factor: 100_000, decimals: 2, smallDecimals: 2 },
  in: { kind: "length", factor: 2.54, decimals: 1, smallDecimals: 1 },
  ft: { kind: "length", factor: 12 * 2.54, decimals: 1, smallDecimals: 1 },
  mi: { kind: "length", factor: 1760 * 36 * 2.54, decimals: 2, smallDecimals: 2 },
  kcal: { kind: "energy", factor: 1, decimals: 0, smallDecimals: 0 },
  kj: { kind: "energy", factor: 1 / KJ_PER_KCAL, decimals: 0, smallDecimals: 0 },
} as const satisfies Record<string, UnitDefinition>;

type Units = typeof UNITS;

/** Every unit's ID, in the order of the table. */
export const UNIT_IDS = Object.keys(UNITS) as (keyof Units)[];
export const Unit = z.enum(UNIT_IDS as [keyof Units, ...(keyof Units)[]]);
export type Unit = z.infer<typeof Unit>;

export const UNIT_KINDS = ["mass", "volume", "length", "energy"] as const;
export const UnitKind = z.enum(UNIT_KINDS);
export type UnitKind = z.infer<typeof UnitKind>;

/** The units of one kind: `UnitOf<"mass">` is `"ug" | "mg" | "g" | …`. */
export type UnitOf<K extends UnitKind> = {
  [U in Unit]: Units[U]["kind"] extends K ? U : never;
}[Unit];

/** The units of `kind`, in the order of the table. */
export function unitsOf<K extends UnitKind>(kind: K): UnitOf<K>[] {
  return UNIT_IDS.filter((unit) => UNITS[unit].kind === kind) as UnitOf<K>[];
}

/** What kind of quantity a unit measures. */
export function kindOf(unit: Unit): UnitKind {
  return UNITS[unit].kind;
}

/** The unit each kind of value is stored in (implementation plan §3). */
export const STORED_UNITS = {
  /** Food, nutrients and portions. */
  mass: "g",
  bodyWeight: "kg",
  volume: "ml",
  /** Height and body measurements. */
  length: "cm",
  distance: "m",
  energy: "kcal",
} as const satisfies Record<string, Unit>;

/**
 * How far a value may drift when converted to another unit and back: one part
 * in a billion. The factors are exact, so all the drift is floating point.
 */
export const ROUND_TRIP_TOLERANCE = 1e-9;

/**
 * `value` in `from`, expressed in `to`. Unrounded. Converting between kinds is
 * refused, by the types and again at run time.
 */
export function convert<U extends Unit>(
  value: number,
  from: U,
  to: UnitOf<Units[U]["kind"]>,
): number {
  const source = UNITS[from];
  const target = UNITS[to as Unit];
  if (source.kind !== target.kind) {
    throw new RangeError(`Cannot convert ${source.kind} to ${target.kind}`);
  }
  if ((from as Unit) === to) return value;
  return (value * source.factor) / target.factor;
}

/**
 * `value` rounded to `decimals` places, half away from zero, as a person
 * rounds: 2.5 is 3, -2.5 is -3, and 1.005 is 1.01 (which `toFixed` gets
 * wrong). Never gives -0.
 */
export function roundTo(value: number, decimals: number): number {
  if (!Number.isFinite(value)) return value;
  const shift = (n: number, places: number) => {
    const [mantissa, exponent = "0"] = String(n).split("e");
    return Number(`${mantissa}e${Number(exponent) + places}`);
  };
  const rounded = shift(Math.round(shift(Math.abs(value), decimals)), -decimals);
  return value < 0 && rounded !== 0 ? -rounded : rounded;
}

/** The decimal places a value in `unit` is shown with. */
export function displayDecimals(value: number, unit: Unit): number {
  const definition = UNITS[unit];
  return Math.abs(value) < 10 ? definition.smallDecimals : definition.decimals;
}

/** A value in `unit`, rounded as it is shown. */
export function roundForDisplay(value: number, unit: Unit): number {
  return roundTo(value, displayDecimals(value, unit));
}

const formatters = new Map<number, Intl.NumberFormat>();

/**
 * A value in `unit` as the screen shows its number: rounded, grouped, and
 * without trailing zeros ("1,234.5", "80", "0.4"). The unit's symbol is the
 * web app's to add, from its strings.
 */
export function formatAmount(value: number, unit: Unit): string {
  const rounded = roundForDisplay(value, unit);
  const decimals = displayDecimals(value, unit);
  let formatter = formatters.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals });
    formatters.set(decimals, formatter);
  }
  return formatter.format(rounded);
}

/**
 * Splits a whole into a larger and a smaller unit, rounding the smaller one
 * first so that it never shows as a full larger unit (5 ft 12 in becomes 6 ft
 * 0 in).
 */
function split(total: number, perMajor: number, decimals: number): [number, number] {
  if (!(total >= 0)) throw new RangeError(`Not a length or a weight: ${total}`);
  const rounded = roundTo(total, decimals);
  const major = Math.floor(rounded / perMajor);
  return [major, roundTo(rounded - major * perMajor, decimals)];
}

/** A height in centimetres as feet and inches, the inches to `inchDecimals` places. */
export function toFeetAndInches(cm: number, inchDecimals = 0): { feet: number; inches: number } {
  const [feet, inches] = split(convert(cm, "cm", "in"), 12, inchDecimals);
  return { feet, inches };
}

/** Feet and inches as centimetres, unrounded, for storing. */
export function fromFeetAndInches(feet: number, inches: number): number {
  return convert(feet * 12 + inches, "in", "cm");
}

/** A body weight in kilograms as stones and pounds, the pounds to `poundDecimals` places. */
export function toStonesAndPounds(
  kg: number,
  poundDecimals = 1,
): { stones: number; pounds: number } {
  const [stones, pounds] = split(convert(kg, "kg", "lb"), 14, poundDecimals);
  return { stones, pounds };
}

/** Stones and pounds as kilograms, unrounded, for storing. */
export function fromStonesAndPounds(stones: number, pounds: number): number {
  return convert(stones * 14 + pounds, "lb", "kg");
}

// ---------------------------------------------------------------------------
// Temperature and blood glucose (Phase 2 plan §6.2, T2.4). Neither fits the
// table above: a temperature scale has its own zero, and glucose's two units
// differ by the molar mass of the molecule, not by a factor of length or mass.
// Each is stored in one unit (Celsius, mg/dL) and converted only for display.

export const TEMPERATURE_UNITS = ["c", "f"] as const;
export const TemperatureUnit = z.enum(TEMPERATURE_UNITS);
export type TemperatureUnit = z.infer<typeof TemperatureUnit>;

/** A temperature in `from`, expressed in `to`. Unrounded. */
export function convertTemperature(
  value: number,
  from: TemperatureUnit,
  to: TemperatureUnit,
): number {
  if (from === to) return value;
  return from === "c" ? (value * 9) / 5 + 32 : ((value - 32) * 5) / 9;
}

export const GLUCOSE_UNITS = ["mgdl", "mmoll"] as const;
export const GlucoseUnit = z.enum(GLUCOSE_UNITS);
export type GlucoseUnit = z.infer<typeof GlucoseUnit>;

/**
 * Milligrams per decilitre in one millimole per litre of glucose: its molar
 * mass, 180.156 g/mol (C6H12O6 from the IUPAC standard atomic weights of
 * carbon 12.011, hydrogen 1.008 and oxygen 15.999), divided by ten.
 */
export const MGDL_PER_MMOLL = 18.0156;

/** A blood glucose in `from`, expressed in `to`. Unrounded. */
export function convertGlucose(value: number, from: GlucoseUnit, to: GlucoseUnit): number {
  if (from === to) return value;
  return from === "mmoll" ? value * MGDL_PER_MMOLL : value / MGDL_PER_MMOLL;
}

const READING_DECIMALS = { c: 1, f: 1, mgdl: 0, mmoll: 1 } as const;

/**
 * A temperature or a glucose in its unit as the screen shows its number:
 * one decimal place, or none for mg/dL ("36.8", "98.2", "104", "5.8").
 */
export function formatReading(value: number, unit: TemperatureUnit | GlucoseUnit): string {
  const decimals = READING_DECIMALS[unit];
  let formatter = formatters.get(decimals);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", { maximumFractionDigits: decimals });
    formatters.set(decimals, formatter);
  }
  return formatter.format(roundTo(value, decimals));
}
