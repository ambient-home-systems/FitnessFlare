import { LIMITS } from "./primitives";

/*
 * A CSV reader and writer (Phase 2 plan §7.4 and §8.1; built in T2.4), after
 * RFC 4180, with no dependency. The reader is fed text a chunk at a time and
 * hands back each record as it completes, so a 25 MB file never sits whole
 * in memory: it holds only the record being read. Decoding bytes to text is
 * the caller's (a `TextDecoderStream`), so this package stays free of any
 * platform's types.
 *
 * Where a file departs from RFC 4180, the reader is lenient only where the
 * meaning is plain:
 *
 * - a record may end in CRLF, LF or a lone CR;
 * - the last record need not end in a line break;
 * - a byte order mark at the very start is dropped;
 * - a quote inside a field that did not start with one is kept as a
 *   character (`12" pizza`);
 * - a line with nothing on it is skipped, unless `keepEmptyLines` is set,
 *   when it is a record of one empty field, as the RFC reads it.
 *
 * It refuses what has no plain meaning: a character after a closing quote
 * other than a delimiter or a line break, and a quoted field still open at
 * the end. It also refuses a cell or a record past `LIMITS`, so a hostile
 * file cannot fill the memory. Every cell is text: the reader converts and
 * runs nothing.
 */

export type CsvErrorCode = "textAfterQuote" | "unclosedQuote" | "cellTooLong" | "tooManyCells";

/** A file the reader cannot read, with the record (from 1) and line (from 1) where it went wrong. */
export class CsvError extends Error {
  constructor(
    readonly code: CsvErrorCode,
    readonly record: number,
    readonly line: number,
  ) {
    super(`CSV ${code} at record ${record}, line ${line}`);
    this.name = "CsvError";
  }
}

export type CsvReadOptions = {
  /** One character between cells. A comma, unless the file uses a semicolon or a tab. */
  delimiter?: string;
  /** Keep a line with nothing on it as a record of one empty cell. Skipped by default. */
  keepEmptyLines?: boolean;
  maxCellLength?: number;
  maxRecordCells?: number;
};

type State =
  /** At the start of a cell. */
  | "start"
  /** In a cell that did not start with a quote. */
  | "plain"
  /** In a quoted cell. */
  | "quoted"
  /** Just after a quote inside a quoted cell: it closes the cell, or is the first of two. */
  | "quote";

/**
 * Reads CSV a chunk at a time. `push()` takes the next piece of text and
 * gives back the records it completed; `end()` gives back the last one, if
 * the text did not end in a line break, and refuses an open quote. A chunk
 * may end anywhere: inside a quoted cell, between the two quotes of an
 * escaped one, or between a CR and its LF.
 */
export class CsvReader {
  private readonly delimiter: string;
  private readonly keepEmptyLines: boolean;
  private readonly maxCellLength: number;
  private readonly maxRecordCells: number;

  private state: State = "start";
  private cell = "";
  private record: string[] = [];
  /** Whether the current record has had any character, so an empty line can be told from a record of one empty cell. */
  private touched = false;
  /** A CR ended the last record; an LF straight after it belongs to that line break. */
  private afterCR = false;
  /** The last character in a quoted cell was a CR, for counting lines. */
  private quotedCR = false;
  private first = true;
  private ended = false;
  private records = 0;
  private line = 1;
  /** Characters taken in so far, a byte order mark included. */
  private pos = 0;
  private endOfRecord = 0;

  constructor(options: CsvReadOptions = {}) {
    this.delimiter = options.delimiter ?? ",";
    if (this.delimiter.length !== 1 || /["\r\n]/.test(this.delimiter)) {
      throw new RangeError("A delimiter is one character, not a quote or a line break");
    }
    this.keepEmptyLines = options.keepEmptyLines ?? false;
    this.maxCellLength = options.maxCellLength ?? LIMITS.csvCellLength;
    this.maxRecordCells = options.maxRecordCells ?? LIMITS.csvRecordCells;
  }

  /** How many records have been read so far, skipped empty lines not counted. */
  get recordsRead(): number {
    return this.records;
  }

  /**
   * How many characters of the text pushed so far, from its very start, end
   * with the last record handed back: where a reader started afresh would
   * pick up from (T2.14's importer reads a file a piece at a time). A line
   * break's LF after a CR may be left over; a new reader skips it as an
   * empty line.
   */
  get recordEnd(): number {
    return this.endOfRecord;
  }

  push(chunk: string): string[][] {
    if (this.ended) throw new Error("The reader has ended");
    let text = chunk;
    if (this.first && text.length > 0) {
      this.first = false;
      if (text.charCodeAt(0) === 0xfeff) {
        text = text.slice(1);
        this.pos++;
      }
    }
    const out: string[][] = [];
    const d = this.delimiter;
    for (let i = 0; i < text.length; i++) {
      const c = text[i] as string;
      this.pos++;
      if (this.afterCR) {
        this.afterCR = false;
        if (c === "\n") continue;
      }
      switch (this.state) {
        case "start":
          if (c === '"') {
            this.state = "quoted";
            this.touched = true;
          } else if (c === d) {
            this.touched = true;
            this.endCell();
          } else if (c === "\r" || c === "\n") {
            this.endLine(c, out);
          } else {
            this.state = "plain";
            this.touched = true;
            this.add(c);
          }
          break;
        case "plain":
          if (c === d) {
            this.endCell();
            this.state = "start";
          } else if (c === "\r" || c === "\n") {
            this.endLine(c, out);
          } else {
            this.add(c);
          }
          break;
        case "quoted":
          if (c === '"') {
            this.quotedCR = false;
            this.state = "quote";
          } else {
            // A line break inside a quoted cell is part of the cell; CRLF counts as one line.
            if (c === "\r" || (c === "\n" && !this.quotedCR)) this.line++;
            this.quotedCR = c === "\r";
            this.add(c);
          }
          break;
        case "quote":
          if (c === '"') {
            this.add('"');
            this.state = "quoted";
          } else if (c === d) {
            this.endCell();
            this.state = "start";
          } else if (c === "\r" || c === "\n") {
            this.endLine(c, out);
          } else {
            throw new CsvError("textAfterQuote", this.records + 1, this.line);
          }
          break;
      }
    }
    return out;
  }

  /** The last record, if the text did not end in a line break. Refuses a quoted cell left open. */
  end(): string[][] {
    if (this.ended) return [];
    this.ended = true;
    if (this.state === "quoted") throw new CsvError("unclosedQuote", this.records + 1, this.line);
    const out: string[][] = [];
    if (this.touched || this.record.length > 0) {
      this.endCell();
      out.push(this.takeRecord());
      this.endOfRecord = this.pos;
    }
    return out;
  }

  private add(c: string) {
    if (this.cell.length >= this.maxCellLength) {
      throw new CsvError("cellTooLong", this.records + 1, this.line);
    }
    this.cell += c;
  }

  private endCell() {
    if (this.record.length >= this.maxRecordCells) {
      throw new CsvError("tooManyCells", this.records + 1, this.line);
    }
    this.record.push(this.cell);
    this.cell = "";
  }

  private endLine(c: string, out: string[][]) {
    if (c === "\r") this.afterCR = true;
    const empty = !this.touched && this.record.length === 0;
    if (!empty || this.keepEmptyLines) {
      this.endCell();
      out.push(this.takeRecord());
      this.endOfRecord = this.pos;
    }
    this.state = "start";
    this.line++;
  }

  private takeRecord(): string[] {
    const record = this.record;
    this.record = [];
    this.touched = false;
    this.records++;
    return record;
  }
}

/** Every record of a whole text. For a small file or a test; a large one goes through `readCsvChunks()`. */
export function readCsv(text: string, options?: CsvReadOptions): string[][] {
  const reader = new CsvReader(options);
  return [...reader.push(text), ...reader.end()];
}

/** Each record of text arriving in chunks, as it completes. */
export async function* readCsvChunks(
  chunks: AsyncIterable<string> | Iterable<string>,
  options?: CsvReadOptions,
): AsyncGenerator<string[]> {
  const reader = new CsvReader(options);
  for await (const chunk of chunks) yield* reader.push(chunk);
  yield* reader.end();
}

// ---------------------------------------------------------------------------
// Writing.

/**
 * One cell as RFC 4180 writes it: quoted when it holds the delimiter, a
 * quote, a line break, or space at either end, with each quote doubled.
 * Otherwise as it is.
 */
export function csvCell(value: string, delimiter = ","): string {
  const needsQuotes =
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes("\n") ||
    value.includes("\r") ||
    value !== value.trim();
  return needsQuotes ? `"${value.replaceAll('"', '""')}"` : value;
}

/** One record, ending in CRLF as RFC 4180 has it. */
export function csvRecord(cells: readonly string[], delimiter = ","): string {
  return `${cells.map((cell) => csvCell(cell, delimiter)).join(delimiter)}\r\n`;
}

/** A whole file from its records. */
export function writeCsv(records: Iterable<readonly string[]>, delimiter = ","): string {
  let out = "";
  for (const record of records) out += csvRecord(record, delimiter);
  return out;
}

/*
 * A spreadsheet runs a cell that starts with `=`, `+`, `-` or `@` (or a tab
 * or CR before one) as a formula. Text a person typed, such as a food's name
 * in the household library, is written with a leading apostrophe when it
 * starts that way, and the apostrophe is taken off again on reading. A run of
 * apostrophes before such a character gains one more, so the guard round-
 * trips any text. Numbers are not text and are never guarded.
 */
const GUARDED = /^'*[=+\-@\t\r]/;
const UNGUARD = /^'+[=+\-@\t\r]/;

/** Text as written to a cell, with a formula's first character made harmless. */
export function guardText(value: string): string {
  return GUARDED.test(value) ? `'${value}` : value;
}

/** Text as read from a cell `guardText()` wrote. */
export function unguardText(value: string): string {
  return UNGUARD.test(value) ? value.slice(1) : value;
}
