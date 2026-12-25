import {
  csvRecord,
  EXPORT_FAILURES,
  EXPORT_FILES,
  type ExportFileName,
  exportPhotoName,
  exportTrackName,
  newId,
  type TransferFile,
  trackFromJson,
  trackTitle,
  transferHeader,
  writeGpx,
  writeRow,
} from "@fitnessflare/schema";
import {
  type ExportPhoto,
  type ExportTrack,
  exportAssetWrite,
  exportObject,
  exportPhotoPage,
  exportSettings,
  exportTrackPage,
  type ObjectWriter,
  ownExerciseRows,
  ownFoodRows,
  ownMeals,
  photoContent,
  removeExportAssets,
  type Scope,
  startExportObject,
  TRACK_PAGE,
  trackContent,
  transferRows,
} from "../data";
import { Deflater, type EntrySums, ZipTooLarge, ZipWriter } from "../zip";
import { type JobHandler, PermanentJobError, stage } from "./runner";

// The whole-profile export (T2.17, Phase 2 plan §4.4 and §7.5, feature spec
// §32), run in the member's own scope like every job.
//
// `write` makes one of the zip's files a stage, deflated as it is read and
// kept as an asset of kind `export_work`, written in parts because its
// length is not known before (`writeObject()`); `pack` streams those, then
// the photos when ticked, into one zip written in parts, kept as an asset of
// kind `export`; `finish` lets the files go. Nothing is held whole: rows are
// read a page at a time and each object holds at most one part.

/**
 * What an export is made with: whether photos and tracks go in (T3.26), and
 * the member's time zone then, for the title of a track the app names.
 */
export type ExportInput = { photos: boolean; tracks?: boolean; timeZone?: string };

/** One of the zip's files, made and kept. */
export type ExportPart = EntrySums & { name: ExportFileName; assetId: string };

/** What an export's stages gather, in its job's `work`. */
export type ExportData = {
  parts: ExportPart[];
  /** The zip, once packed. */
  zipId: string | null;
  bytes: number;
  photos: number;
  tracks?: number;
};

/** What a finished export holds, in its job's `result`. */
export type ExportResult = {
  zipId: string;
  bytes: number;
  photos: number;
  tracks?: number;
  files: number;
};

const NEW_DATA: ExportData = { parts: [], zipId: null, bytes: 0, photos: 0, tracks: 0 };

/** Every day a diary could hold: the files are read whole. */
const FIRST_DAY = "0001-01-01";
const LAST_DAY = "9999-12-31";

/** Text gathered before it is encoded and deflated: a few rows, never a file. */
const TEXT_CHUNK = 64 * 1024;

const encoder = new TextEncoder();

/** Gathers text into chunks for a deflater, so a row is not a write of its own. */
class TextOut {
  #text = "";
  readonly #deflater: Deflater;

  constructor(deflater: Deflater) {
    this.#deflater = deflater;
  }

  async add(text: string): Promise<void> {
    this.#text += text;
    if (this.#text.length >= TEXT_CHUNK) await this.flush();
  }

  async flush(): Promise<void> {
    if (this.#text === "") return;
    const bytes = encoder.encode(this.#text);
    this.#text = "";
    await this.#deflater.write(bytes);
  }
}

/** Writes one of the zip's files, as its own name says what it holds. */
async function writeFile(scope: Scope, name: ExportFileName, out: TextOut): Promise<void> {
  if (name === "settings.json") {
    await out.add(`${JSON.stringify(await exportSettings(scope), null, 2)}\n`);
    return;
  }
  if (name === "meals.json") {
    let first = true;
    await out.add("[");
    for await (const meal of ownMeals(scope)) {
      await out.add(`${first ? "\n" : ",\n"}${JSON.stringify(meal)}`);
      first = false;
    }
    await out.add(first ? "]\n" : "\n]\n");
    return;
  }
  const file = name.slice(0, -".csv".length) as TransferFile;
  await out.add(csvRecord(transferHeader(file)));
  const rows =
    file === "foods"
      ? ownFoodRows(scope)
      : file === "exercises"
        ? ownExerciseRows(scope)
        : transferRows(scope, file, FIRST_DAY, LAST_DAY, undefined, true);
  for await (const row of rows) await out.add(csvRecord(writeRow(file, row as never)));
}

/** The hour of a moment on a clock in a time zone, 0 to 23. */
function localHour(moment: string, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    hourCycle: "h23",
  }).format(new Date(moment));
  return Number(hour) % 24;
}

/**
 * "Include tracks" (feature spec §74.3): a GPX file an activity with a
 * track, named by its day and name, written by this app from the stored
 * track, one at a time. A track gone since, or one that cannot be read, is
 * left out. Answers how many were written.
 */
async function addTracks(scope: Scope, zip: ZipWriter, input: ExportInput): Promise<number> {
  const timeZone = input.timeZone ?? "UTC";
  const taken = new Set<string>();
  let written = 0;
  let after: ExportTrack | null = null;
  for (;;) {
    const page: ExportTrack[] = await exportTrackPage(scope, after);
    for (const activity of page) {
      const body = await trackContent(scope, activity.trackAssetId);
      if (body === null) continue;
      let gpx: string;
      try {
        const text = await new Response(body.pipeThrough(new DecompressionStream("gzip"))).text();
        const title = trackTitle(
          activity.name,
          activity.sport,
          localHour(activity.startedAt, timeZone),
        );
        gpx = writeGpx(trackFromJson(text), { name: title, sport: activity.sport });
      } catch {
        continue;
      }
      const name = exportTrackName(
        activity.localDate,
        trackTitle(activity.name, activity.sport, localHour(activity.startedAt, timeZone)),
        taken,
      );
      await zip.addStored(name, new Blob([encoder.encode(gpx)]).stream());
      written++;
    }
    if (page.length < TRACK_PAGE) break;
    after = page[page.length - 1] ?? null;
  }
  return written;
}

/** Runs `work` on an object being written, letting its parts go if it fails. */
async function writing<R>(writer: ObjectWriter, work: () => Promise<R>): Promise<R> {
  try {
    return await work();
  } catch (error) {
    await writer.abort().catch(() => {});
    throw error;
  }
}

async function write(scope: Scope, data: ExportData, cursor: string | null) {
  const index = cursor === null ? 0 : Number(cursor);
  const name = EXPORT_FILES[index];
  if (name === undefined) throw new Error(`No export file at ${cursor}`);
  const id = newId();
  const writer = await startExportObject(scope, id);
  const { sums, stored } = await writing(writer, async () => {
    const deflater = new Deflater((bytes) => writer.write(bytes));
    const out = new TextOut(deflater);
    await writeFile(scope, name, out);
    await out.flush();
    const sums = await deflater.close();
    return { sums, stored: await writer.close() };
  });
  const next: ExportData = { ...data, parts: [...data.parts, { name, assetId: id, ...sums }] };
  const writes = [exportAssetWrite(scope, id, "export_work", stored)];
  return index + 1 < EXPORT_FILES.length
    ? stage.next("write", { cursor: String(index + 1), data: next, writes })
    : stage.next("pack", { data: next, writes });
}

async function pack(scope: Scope, input: ExportInput, data: ExportData, made: Date) {
  const id = newId();
  const writer = await startExportObject(scope, id);
  const { stored, photos, tracks } = await writing(writer, async () => {
    const zip = new ZipWriter((bytes) => writer.write(bytes), made);
    try {
      for (const part of data.parts) {
        const kept = await exportObject(scope, part.assetId, "export_work");
        if (kept === null) {
          throw new PermanentJobError(
            EXPORT_FAILURES.partGone,
            "Part of the export was gone before it was packed. Try again.",
          );
        }
        await zip.addDeflated(part.name, kept.body, part);
      }
      let photos = 0;
      if (input.photos) {
        let after: ExportPhoto | null = null;
        for (;;) {
          const page: ExportPhoto[] = await exportPhotoPage(scope, after);
          for (const photo of page) {
            const content = await photoContent(scope, photo.assetId);
            // A photo removed while the export was made is left out.
            if (content === null) continue;
            await zip.addStored(
              exportPhotoName(photo.localDate, photo.pose, content.contentType),
              content.body,
            );
            photos++;
          }
          if (page.length < 500) break;
          after = page[page.length - 1] ?? null;
        }
      }
      const tracks = input.tracks === true ? await addTracks(scope, zip, input) : 0;
      await zip.finish();
      return { stored: await writer.close(), photos, tracks };
    } catch (error) {
      if (error instanceof ZipTooLarge) {
        throw new PermanentJobError(
          EXPORT_FAILURES.tooLarge,
          "The export is larger than 4 GB. Try it without photos.",
        );
      }
      throw error;
    }
  });
  return stage.next("finish", {
    data: { ...data, zipId: id, bytes: stored.bytes, photos, tracks } satisfies ExportData,
    writes: [exportAssetWrite(scope, id, "export", stored)],
  });
}

async function finish(scope: Scope, data: ExportData) {
  if (data.zipId === null) throw new Error("An export finished with no zip");
  // The files are let go first; a finish run again finds them gone.
  await removeExportAssets(
    scope,
    data.parts.map((part) => part.assetId),
  );
  const result: ExportResult = {
    zipId: data.zipId,
    bytes: data.bytes,
    photos: data.photos,
    tracks: data.tracks ?? 0,
    files: data.parts.length + data.photos + (data.tracks ?? 0),
  };
  return stage.done(result);
}

/** The `export` job's handler: `write` (one stage a file), `pack`, `finish`. */
export const exportProfile: JobHandler = async (job, { scope, input, data, cursor }) => {
  const gathered: ExportData = { ...NEW_DATA, ...((data as Partial<ExportData> | null) ?? {}) };
  switch (job.stage) {
    case "write":
      return await write(scope, gathered, cursor);
    case "pack":
      return await pack(scope, input as ExportInput, gathered, new Date(job.createdAt));
    case "finish":
      return await finish(scope, gathered);
    default:
      throw new PermanentJobError("unknown_stage", "The export is at a stage it does not have.");
  }
};
