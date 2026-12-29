import {
  activeMemberIds,
  cancelStaleReviews,
  type Database,
  failStuckJobs,
  forgetOldIdempotencyKeys,
  removeObjectsOfFormerMembers,
  removeStrayCatalogPictures,
  type Scope,
  sweepActivityFiles,
  sweepAssets,
  sweepStaleAlerts,
  sweepUnplacedPhotos,
  systemScope,
} from "../data";
import { asJobMember } from "./runner";

// The daily sweep (T2.3, Phase 2 plan §4.3), run by the Cron Trigger in
// wrangler.jsonc. It is the first code that walks every member: it does so
// one member at a time, each through their own scope opened as a job actor,
// and keeps nothing of one member's in a variable when it moves to the next.

/** What one member's sweep did, in counts. */
export type MemberSweep = {
  stalePending: number;
  temporary: number;
  strayObjects: number;
  stuckJobs: number;
  staleReviews: number;
  unplacedPhotos: number;
  activityFiles: number;
  staleAlerts: number;
};

/** One member's part of the sweep, entirely inside their own scope. */
export async function sweepMember(scope: Scope, now: Date): Promise<MemberSweep> {
  const assets = await sweepAssets(scope, now);
  const stuckJobs = await failStuckJobs(scope, now);
  const staleReviews = await cancelStaleReviews(scope, now);
  // After the assets: a pending photo older than a day has gone already.
  const unplacedPhotos = await sweepUnplacedPhotos(scope, now);
  // After the reviews: a review cancelled just now lets its files go today (T3.28).
  const activityFiles = await sweepActivityFiles(scope, now);
  // Alerts no message will send (T3.32): more than an hour past their moment.
  const staleAlerts = await sweepStaleAlerts(scope, now);
  return { ...assets, stuckJobs, staleReviews, unplacedPhotos, activityFiles, staleAlerts };
}

/**
 * The whole sweep: idempotency keys older than a day, then each active
 * member's own rows and objects, then the objects of members who no longer
 * exist, then the catalog's pictures that no row names (T3.28). A member whose sweep fails is logged and the next one is swept.
 */
export async function runSweep(database: Database, now: Date): Promise<void> {
  const system = systemScope(database, "The daily sweep (Phase 2 plan §4.3)");
  await forgetOldIdempotencyKeys(system, now);

  let failed = 0;
  for (const memberId of await activeMemberIds(system)) {
    try {
      await asJobMember(database, memberId, null, (scope) => sweepMember(scope, now));
    } catch (error) {
      failed++;
      console.error("sweep: a member's sweep failed", error);
    }
  }

  const formerObjects = await removeObjectsOfFormerMembers(system, "assets");
  const strayPictures = await removeStrayCatalogPictures(system);
  // Counts only: nothing that names a member or what they keep.
  console.log(
    `sweep: done; ${failed} member(s) failed; ${formerObjects} former object(s) removed; ${strayPictures} stray catalog picture(s) removed`,
  );
}
