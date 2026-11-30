import { nutrientNames, unitSymbols } from "./nutrients";

/**
 * Every word the app shows a person comes from here. A component never
 * assembles a sentence from fragments, so that a translation could be added
 * later without touching a screen.
 */
export const strings = {
  app: {
    name: "FitnessFlare",
  },
  nutrients: nutrientNames,
  units: unitSymbols,
} as const;
