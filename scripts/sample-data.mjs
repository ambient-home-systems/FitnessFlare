// Writes the sample history (packages/schema/src/fixtures/sample.ts): weeks of
// an invented member's days, one CSV file per kind in this app's own format,
// for trying the app by hand on a development or staging install. Import each
// file under More > Import; each import can be undone there.
//
//   pnpm sample-data [--end YYYY-MM-DD] [--days 42] [--zone America/New_York] [--out sample-data]
//
// --end is the last day (yesterday in the zone if left out, so nothing is
// later than now when the files are imported today). Every value is made up;
// the same options make the same files. The output folder is git-ignored.
//
// The shared package is TypeScript, so this runs under Node's own type
// stripping (`--experimental-transform-types`, set by the package script)
// with a hook that finds its extensionless imports.

import { mkdirSync, writeFileSync } from "node:fs";
import { register } from "node:module";
import { resolve } from "node:path";
import { parseArgs } from "node:util";

const hook = `
export async function resolve(specifier, context, next) {
  if (
    specifier.startsWith(".") &&
    context.parentURL?.endsWith(".ts") &&
    !/\\.[cm]?[jt]s$/.test(specifier)
  ) {
    return next(specifier + ".ts", context);
  }
  return next(specifier, context);
}`;
register(`data:text/javascript,${encodeURIComponent(hook)}`);

const { values } = parseArgs({
  options: {
    end: { type: "string" },
    days: { type: "string", default: "42" },
    zone: { type: "string", default: "America/New_York" },
    out: { type: "string", default: "sample-data" },
  },
});

const schemaPath = new URL("../packages/schema/src/index.ts", import.meta.url).href;
const fixturesPath = new URL("../packages/schema/src/fixtures/index.ts", import.meta.url).href;
const schema = await import(schemaPath);
const { SAMPLE_FILES, sampleHistory } = await import(fixturesPath);

const zone = values.zone ?? "America/New_York";
if (!schema.isTimeZone(zone)) fail(`Not a time zone: ${zone}`);
const days = Number(values.days);
if (!Number.isInteger(days) || days < 1 || days > 3653)
  fail("--days must be a whole number from 1 to 3653");
const end = values.end ?? schema.addDays(schema.localDateIn(zone, new Date()), -1);
if (!schema.LocalDate.safeParse(end).success) fail(`Not a date: ${end}`);

const history = sampleHistory({ end, days, timeZone: zone });
const out = resolve(values.out ?? "sample-data");
mkdirSync(out, { recursive: true });
for (const file of SAMPLE_FILES) {
  const text = [...schema.transferLines(file, history[file])].join("");
  writeFileSync(resolve(out, `${file}.csv`), text);
  console.log(`${file}.csv: ${history[file].length} rows`);
}
console.log(`${days} days to ${end}, in ${zone}, written to ${out}`);

/** @param {string} message */
function fail(message) {
  console.error(`sample-data: ${message}`);
  process.exit(1);
}
