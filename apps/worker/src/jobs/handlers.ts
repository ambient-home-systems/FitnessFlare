import { activityZones, importActivity } from "./activities";
import { importCatalog } from "./catalog";
import { exportProfile } from "./export";
import { importCsv, importUndo } from "./imports";
import type { JobHandlers } from "./runner";

/**
 * Each kind of job's handler, by kind (Phase 2 plan §4.4). Each arrives with
 * the task that builds it: the importers with T2.14, the export with T2.17, the
 * catalog import with T3.5, an activity file and its zones with T3.17.
 * A job of a kind with no handler fails at once, as `unsupported`.
 *
 * A handler is given its job, its member's scope and its tools, and nothing
 * else: it never opens a profile or sees an actor (`pnpm check:data`).
 */
export const HANDLERS: JobHandlers = {
  import_csv: importCsv,
  import_undo: importUndo,
  export: exportProfile,
  catalog_import: importCatalog,
  import_activity: importActivity,
  activity_zones: activityZones,
};
