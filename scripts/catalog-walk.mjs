// Walks the whole exercise catalog of an install, as part 3 of Phase 3's gate
// asks (docs/phase-3-plan.md §12): every exercise in the library has its
// instructions, every picture stored is served as an image, every exercise
// has a picture or the muscles its diagram is drawn from, and every exercise
// and picture whose license asks for a credit has one to show. T3.29.
//
//   FITNESSFLARE_COOKIE='<the Cookie header of a signed-in session>' \
//     node scripts/catalog-walk.mjs <the install's origin>
//
// It reads through the API as the signed-in member, the same routes the app
// reads, and writes nothing. It prints counts and the catalog IDs of what it
// found wrong, never the origin or the cookie. It exits 1 when anything is
// wrong. Retired exercises are not in the library, so they are counted and
// not walked.

import { fileURLToPath } from "node:url";

/** Licenses that need no credit, as `needsCredit()` in the shared package. */
const NO_CREDIT = new Set(["unlicense", "cc0"]);

/** How many requests are open at once: a gentle walk, not a load test. */
const AT_ONCE = 4;

const needsCredit = (license) => !NO_CREDIT.has(license);
const hasCredit = (thing) => Boolean(thing.author?.trim() || thing.sourceUrl);

/**
 * Walks the catalog through `fetch`, which is given the path under
 * `/api/v1/profiles/me` and answers as the global `fetch` does.
 */
export async function walkCatalog(fetchPath) {
  const problems = [];
  const note = (id, what) => problems.push({ id, what });

  const listAnswer = await fetchPath("/catalog/exercises");
  if (!listAnswer.ok) throw new Error(`The catalog's list answered ${listAnswer.status}`);
  const { exercises } = await listAnswer.json();
  const live = exercises.filter((exercise) => !exercise.retired);
  const counts = {
    exercises: live.length,
    retired: exercises.length - live.length,
    pictures: 0,
    withDiagramOnly: 0,
  };

  const walkOne = async (summary) => {
    const answer = await fetchPath(`/catalog/exercises/${summary.id}`);
    if (!answer.ok) {
      note(summary.id, `exercise answered ${answer.status}`);
      return;
    }
    const { exercise } = await answer.json();
    if (!exercise.instructions.some((step) => step.trim() !== "")) {
      note(exercise.id, "no instructions");
    }
    if (needsCredit(exercise.license) && !hasCredit(exercise)) {
      note(exercise.id, `no credit for its ${exercise.license} text`);
    }
    if (exercise.images.length === 0) {
      if (exercise.primaryMuscles.length + exercise.secondaryMuscles.length === 0) {
        note(exercise.id, "no picture and no muscles for its diagram");
      } else {
        counts.withDiagramOnly += 1;
      }
    }
    if (exercise.hasPicture !== exercise.images.length > 0) {
      note(exercise.id, "its list entry and its pictures disagree");
    }
    for (const image of exercise.images) {
      counts.pictures += 1;
      if (needsCredit(image.license) && !hasCredit(image)) {
        note(image.id, `picture with no credit for its ${image.license} license`);
      }
      const served = await fetchPath(`/catalog/images/${image.id}`);
      const type = served.headers.get("content-type") ?? "";
      const bytes = served.ok ? (await served.arrayBuffer()).byteLength : 0;
      if (!served.ok) note(image.id, `picture answered ${served.status}`);
      else if (!type.startsWith("image/")) note(image.id, `picture served as ${type || "nothing"}`);
      else if (bytes === 0) note(image.id, "picture served empty");
    }
  };

  const queue = [...live];
  const workers = Array.from({ length: AT_ONCE }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await walkOne(next);
  });
  await Promise.all(workers);
  return { counts, problems };
}

async function main() {
  const origin = process.argv[2];
  const cookie = process.env.FITNESSFLARE_COOKIE;
  if (!origin || !cookie) {
    console.error(
      "Usage: FITNESSFLARE_COOKIE='<Cookie header>' node scripts/catalog-walk.mjs <origin>",
    );
    process.exit(2);
  }
  const base = `${new URL(origin).origin}/api/v1/profiles/me`;
  const { counts, problems } = await walkCatalog((path) =>
    fetch(`${base}${path}`, { headers: { Cookie: cookie } }),
  );
  console.log(
    `catalog-walk: ${counts.exercises} exercises walked (${counts.retired} retired, not walked), ` +
      `${counts.pictures} pictures served, ${counts.withDiagramOnly} shown with the muscle diagram alone`,
  );
  for (const problem of problems) console.log(`catalog-walk: ${problem.id}: ${problem.what}`);
  console.log(
    `catalog-walk: ${problems.length === 0 ? "nothing wrong" : `${problems.length} wrong`}`,
  );
  process.exit(problems.length === 0 ? 0 : 1);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((error) => {
    console.error(`catalog-walk: ${error.message}`);
    process.exit(1);
  });
}
