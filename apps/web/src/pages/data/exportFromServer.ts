import {
  EXPORT_FAILURES,
  type ExportView,
  type LocalDate,
  localDateIn,
} from "@fitnessflare/schema";
import type { ExportFailure, ExportState } from "./types";

/*
 * The server's export mapped to what the export screen is given (T2.21's
 * rest, after T2.17). Days are the member's own, in their time zone.
 */

/** Why an export failed, from the job's error code. */
export function exportFailureOf(code: string | null): ExportFailure {
  if (code === EXPORT_FAILURES.tooLarge) return "tooLarge";
  if (code === "stuck") return "stuck";
  return "server";
}

const dayOf = (at: string, timeZone: string): LocalDate => localDateIn(timeZone, new Date(at));

/** Where the member's export stands, as the screen draws it. */
export function toExportState(view: ExportView | null, timeZone: string): ExportState {
  if (view === null) return { state: "none", removedOn: null };
  switch (view.status) {
    case "making":
      return { state: "making", withPhotos: view.withPhotos, withTracks: view.withTracks };
    case "failed":
      return {
        state: "failed",
        failure: exportFailureOf(view.failure),
        withPhotos: view.withPhotos,
      };
    case "removed":
      return {
        state: "none",
        removedOn: view.removesAt === null ? null : dayOf(view.removesAt, timeZone),
      };
    case "ready":
      if (view.bytes === null || view.madeAt === null || view.removesAt === null) {
        return { state: "failed", failure: "server", withPhotos: view.withPhotos };
      }
      return {
        state: "ready",
        bytes: view.bytes,
        madeAt: view.madeAt,
        removesOn: dayOf(view.removesAt, timeZone),
        withPhotos: view.withPhotos,
        withTracks: view.withTracks,
      };
  }
}
