/*
 * Fixtures for tests and mock screens: `@fitnessflare/schema/fixtures`, an
 * entry point of its own so they stay out of production bundles. Everything
 * here is invented: the people, their addresses (all at example.com) and
 * what they drank. IDs and times are fixed, so screenshots and snapshots do
 * not change between runs.
 *
 * T0.4 made the first ones. Foods, meals and whole days arrive with the tasks
 * that make their schemas (T1.8 to T1.14). T2.4 added a profile's worth of
 * rows in this app's CSV format (`transfer.ts`), one list per file, and
 * `sample.ts` weeks of invented days for trying the app by hand. T3.4 added
 * training (`training.ts`): invented exercises, a routine, a plan and a workout.
 * T3.16 added activities (`activities.ts`): a run and a walk worked by hand, and
 * a GPX file; and training's three files in this app's CSV format.
 */
export * from "./activities";
export * from "./adaptive";
export * from "./assets";
export * from "./members";
export * from "./sample";
export * from "./training";
export * from "./transfer";
export * from "./water";
