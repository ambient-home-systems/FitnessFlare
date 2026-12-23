import { longestSport, type Sport, sportFromWord } from "./activities";
import { LIMITS } from "./primitives";
import type { RawPoint, Track } from "./track";

/*
 * GPX, read and written by this project's own small reader (Phase 3 plan
 * §9.2, feature spec §63 and §74.3; T3.16). GPX is plain XML with a published
 * schema (GPX 1.1, topografix.com), so it needs no library.
 *
 * A file is somebody else's program's output, so the reader trusts nothing:
 * it refuses a document type (and so every entity a file could define,
 * which is how an XML file is made to grow or to reach outside itself), an
 * entity it does not know, elements nested deeper than `LIMITS.xmlDepth`,
 * more than `LIMITS.xmlAttributes` attributes on one element, and text
 * longer than an activity file may be. It reads the five entities XML
 * itself defines and character references, and nothing else.
 *
 * What it takes: each track (`trk`) with its name and type, each segment
 * (`trkseg`) as a part of the recording, and each point (`trkpt`) with its
 * place, elevation and time, and the heart rate, cadence and power that
 * recording apps put in a point's extensions (Garmin's `TrackPointExtension`
 * `hr` and `cad`, and a plain `power`), matched by the element's own name
 * whatever its namespace prefix. A file of several tracks is read as one.
 * Routes and waypoints are places with no times: a file of nothing else is a
 * planned route, not a recorded activity.
 */

export type GpxRead =
  | {
      ok: true;
      /** The file's own name for the activity: its longest track's, another track's, or the file's. */
      name: string | null;
      /** The sport the tracks' types name, that of the longest by time (feature spec §63.2). */
      sport: Sport;
      points: RawPoint[];
      /** How many recorded tracks were read as one: more than one is said at review (feature spec §63.2, T3.17). */
      tracks: number;
    }
  | { ok: false; problem: "no_activity" | "route_only" | "damaged" };

class Damaged extends Error {}

const NAMED: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" };

/** Text with its references read: the five XML names, and `&#…;` and `&#x…;`. */
function readReferences(text: string): string {
  return text.replace(/&([^;&]{0,10});?/g, (whole, name: string) => {
    if (!whole.endsWith(";")) throw new Damaged("A bare ampersand");
    if (name in NAMED) return NAMED[name] as string;
    const code = /^#x[0-9a-f]+$/i.test(name)
      ? Number.parseInt(name.slice(2), 16)
      : /^#[0-9]+$/.test(name)
        ? Number.parseInt(name.slice(1), 10)
        : Number.NaN;
    if (!Number.isInteger(code) || code < 1 || code > 0x10ffff) throw new Damaged("An entity");
    return String.fromCodePoint(code);
  });
}

type Handler = {
  open(name: string, attributes: Map<string, string>): void;
  close(name: string): void;
  text(text: string): void;
};

/** The part of a name after its namespace prefix, in lower case. */
const local = (name: string) => name.slice(name.indexOf(":") + 1).toLowerCase();

const NAME = /^[A-Za-z_][\w.:-]*$/;

/**
 * Walks an XML document, telling `handler` of each element opened and closed
 * and each run of text, with every guard above. Throws `Damaged` for a
 * document that is not well formed or that it refuses.
 */
function walk(xml: string, handler: Handler): void {
  if (xml.length > LIMITS.activityFileBytes) throw new Damaged("Too long");
  const stack: string[] = [];
  let rootSeen = false;
  let i = xml.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < xml.length) {
    const lt = xml.indexOf("<", i);
    const textEnd = lt === -1 ? xml.length : lt;
    if (textEnd > i) {
      const text = xml.slice(i, textEnd);
      if (stack.length === 0) {
        if (text.trim() !== "") throw new Damaged("Text outside the document");
      } else handler.text(readReferences(text));
    }
    if (lt === -1) break;
    if (xml.startsWith("<?", lt)) {
      const end = xml.indexOf("?>", lt + 2);
      if (end === -1) throw new Damaged("An instruction never ends");
      i = end + 2;
    } else if (xml.startsWith("<!--", lt)) {
      const end = xml.indexOf("-->", lt + 4);
      if (end === -1) throw new Damaged("A comment never ends");
      i = end + 3;
    } else if (xml.startsWith("<![CDATA[", lt)) {
      const end = xml.indexOf("]]>", lt + 9);
      if (end === -1 || stack.length === 0) throw new Damaged("Character data out of place");
      handler.text(xml.slice(lt + 9, end));
      i = end + 3;
    } else if (xml.startsWith("<!", lt)) {
      // A document type, and with it every entity a file could declare.
      throw new Damaged("A declaration");
    } else if (xml.startsWith("</", lt)) {
      const end = xml.indexOf(">", lt);
      if (end === -1) throw new Damaged("A tag never ends");
      const name = xml.slice(lt + 2, end).trim();
      if (stack.pop() !== name) throw new Damaged("A tag closed out of order");
      handler.close(name);
      i = end + 1;
    } else {
      // A start tag: its name, its attributes, and whether it closes itself.
      let j = lt + 1;
      const nameMatch = /^[^\s/>]+/.exec(xml.slice(j, j + 200));
      if (!nameMatch) throw new Damaged("A tag with no name");
      const name = nameMatch[0];
      if (!NAME.test(name)) throw new Damaged("A tag's name");
      j += name.length;
      const attributes = new Map<string, string>();
      let selfClosing = false;
      for (;;) {
        while (j < xml.length && /\s/.test(xml.charAt(j))) j += 1;
        if (j >= xml.length) throw new Damaged("A tag never ends");
        if (xml.startsWith("/>", j)) {
          selfClosing = true;
          j += 2;
          break;
        }
        if (xml.charAt(j) === ">") {
          j += 1;
          break;
        }
        const attr = /^([^\s=/>]+)\s*=\s*(["'])/.exec(xml.slice(j, j + 300));
        if (!attr) throw new Damaged("An attribute");
        const [whole, attrName = "", quote = '"'] = attr;
        if (!NAME.test(attrName)) throw new Damaged("An attribute's name");
        const valueStart = j + whole.length;
        const valueEnd = xml.indexOf(quote, valueStart);
        if (valueEnd === -1) throw new Damaged("An attribute never ends");
        const value = xml.slice(valueStart, valueEnd);
        if (value.includes("<")) throw new Damaged("A < in an attribute");
        if (attributes.has(attrName)) throw new Damaged("An attribute twice");
        attributes.set(attrName, readReferences(value));
        if (attributes.size > LIMITS.xmlAttributes) throw new Damaged("Too many attributes");
        j = valueEnd + 1;
      }
      if (stack.length === 0) {
        if (rootSeen) throw new Damaged("Two documents");
        rootSeen = true;
      }
      stack.push(name);
      if (stack.length > LIMITS.xmlDepth) throw new Damaged("Too deep");
      handler.open(name, attributes);
      if (selfClosing) {
        stack.pop();
        handler.close(name);
      }
      i = j;
    }
  }
  if (stack.length > 0 || !rootSeen) throw new Damaged("The document never ends");
}

type Part = { name: string | null; type: string | null; points: RawPoint[] };

const HEART = new Set(["hr", "heartrate"]);
const CADENCE = new Set(["cad", "cadence"]);
const POWER = new Set(["power", "watts"]);

const numberOf = (text: string): number | null => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : Number.NaN;
};

/** A GPX file's text read into points, or why it cannot be. */
export function readGpx(xml: string): GpxRead {
  const parts: Part[] = [];
  const path: string[] = [];
  let fileName: string | null = null;
  let part: Part | null = null;
  let point: RawPoint | null = null;
  let pointHasTime = false;
  let newSegment = false;
  let text = "";
  let routePoints = 0;
  let pointsWithoutTime = 0;
  let rootOk = false;

  const handler: Handler = {
    open(name, attributes) {
      const tag = local(name);
      if (path.length === 0) rootOk = tag === "gpx";
      path.push(tag);
      text = "";
      if (tag === "trk") {
        part = { name: null, type: null, points: [] };
        parts.push(part);
        newSegment = true;
      } else if (tag === "trkseg") {
        newSegment = true;
      } else if (tag === "trkpt" && part) {
        const lat = numberOf(attributes.get("lat") ?? "");
        const lon = numberOf(attributes.get("lon") ?? "");
        point = { t: Number.NaN, lat: lat ?? Number.NaN, lon: lon ?? Number.NaN, newSegment };
        pointHasTime = false;
        newSegment = false;
      } else if (tag === "rtept" || tag === "wpt") {
        routePoints += 1;
      }
    },
    close(name) {
      const tag = local(name);
      const parent = path[path.length - 2];
      const value = text;
      text = "";
      path.pop();
      if (point) {
        if (tag === "trkpt") {
          if (pointHasTime) part?.points.push(point);
          else pointsWithoutTime += 1;
          point = null;
        } else if (tag === "ele") point.ele = numberOf(value);
        else if (tag === "time") {
          const ms = Date.parse(value.trim());
          point.t = ms;
          pointHasTime = value.trim() !== "";
        } else if (HEART.has(tag)) point.hr = numberOf(value);
        else if (CADENCE.has(tag)) point.cad = numberOf(value);
        else if (POWER.has(tag)) point.pow = numberOf(value);
        return;
      }
      const words = value.trim() === "" ? null : value.trim().slice(0, LIMITS.nameLength);
      if (tag === "name" && parent === "trk" && part) part.name = words;
      else if (tag === "type" && parent === "trk" && part) part.type = words;
      else if (tag === "name" && parent === "metadata") fileName = words;
      else if (tag === "trk") part = null;
    },
    text(chunk) {
      text += chunk;
      if (text.length > LIMITS.nameLength * 10) text = text.slice(0, LIMITS.nameLength * 10);
    },
  };

  try {
    walk(xml, handler);
  } catch (error) {
    if (error instanceof Damaged) return { ok: false, problem: "damaged" };
    throw error;
  }
  if (!rootOk) return { ok: false, problem: "damaged" };

  const recorded = parts.filter((p) => p.points.length > 0);
  if (recorded.length === 0) {
    return {
      ok: false,
      problem: routePoints > 0 || pointsWithoutTime > 0 ? "route_only" : "no_activity",
    };
  }
  // Several tracks are read as one, in the order they started.
  const timeOf = (p: Part) => p.points.find((q) => Number.isFinite(q.t))?.t ?? Infinity;
  recorded.sort((a, b) => timeOf(a) - timeOf(b));
  const points = recorded.flatMap((p) => p.points);
  const seconds = (p: Part) => {
    const times = p.points.map((q) => q.t).filter(Number.isFinite);
    return times.length > 1 ? Math.max(...times) - Math.min(...times) : 0;
  };
  // The longest part names the whole, as it gives its sport; of two as long, the first.
  let longest = recorded[0] as Part;
  for (const p of recorded) if (seconds(p) > seconds(longest)) longest = p;
  return {
    ok: true,
    name: longest.name ?? recorded.find((p) => p.name !== null)?.name ?? fileName,
    sport: longestSport(
      recorded.map((p) => ({ sport: sportFromWord(p.type), seconds: seconds(p) })),
    ),
    points,
    tracks: recorded.length,
  };
}

// ---------------------------------------------------------------------------
// Writing (feature spec §74.3: an export's `tracks/`, one file an activity).

const escapeXml = (text: string) =>
  text.replace(
    /[<>&"']/g,
    (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c] ?? c,
  );

/**
 * A track as a GPX 1.1 file: a track segment for each part of the recording,
 * each point that has a place with its time, elevation and the heart rate,
 * cadence and power it holds. A point with no place is left out, since GPX
 * has none; a track with no places writes a file with no points. Read back
 * by `readGpx()`, it gives the same points.
 */
export function writeGpx(track: Track, about: { name: string; sport: Sport }): string {
  const startMs = Date.parse(track.start);
  const out: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<gpx version="1.1" creator="FitnessFlare" xmlns="http://www.topografix.com/GPX/1/1" xmlns:gpxtpx="http://www.garmin.com/xmlschemas/TrackPointExtension/v1">',
    `<metadata><name>${escapeXml(about.name)}</name><time>${track.start}</time></metadata>`,
    `<trk><name>${escapeXml(about.name)}</name><type>${about.sport}</type>`,
    "<trkseg>",
  ];
  const breaks = new Set(track.segments);
  let written = 0;
  track.t.forEach((t, i) => {
    if (breaks.has(i) && written > 0) out.push("</trkseg><trkseg>");
    const lat = track.lat?.[i] ?? null;
    const lon = track.lon?.[i] ?? null;
    if (lat === null || lon === null) return;
    const ele = track.ele?.[i] ?? null;
    const hr = track.hr?.[i] ?? null;
    const cad = track.cad?.[i] ?? null;
    const pow = track.pow?.[i] ?? null;
    let p = `<trkpt lat="${lat.toFixed(5)}" lon="${lon.toFixed(5)}">`;
    if (ele !== null) p += `<ele>${ele.toFixed(1)}</ele>`;
    p += `<time>${new Date(startMs + t * 1000).toISOString()}</time>`;
    if (hr !== null || cad !== null || pow !== null) {
      p += "<extensions>";
      if (hr !== null || cad !== null) {
        p += "<gpxtpx:TrackPointExtension>";
        if (hr !== null) p += `<gpxtpx:hr>${hr}</gpxtpx:hr>`;
        if (cad !== null) p += `<gpxtpx:cad>${cad}</gpxtpx:cad>`;
        p += "</gpxtpx:TrackPointExtension>";
      }
      if (pow !== null) p += `<power>${pow}</power>`;
      p += "</extensions>";
    }
    out.push(`${p}</trkpt>`);
    written += 1;
  });
  out.push("</trkseg></trk>", "</gpx>", "");
  return out.join("\n");
}
