// A zip file written as a stream (T2.17, Phase 2 plan §7.5): the export's
// container. No R2 code: the writer is handed a sink, and the export's job
// hands it an object being written in parts. Nothing is held but one entry's
// header and the list of entries for the central directory.
//
// Written from the format's own description (PKWARE's APPNOTE.TXT, sections
// 4.3 and 4.4). Entries are deflated (method 8) or stored (method 0). An
// entry whose CRC and sizes are known before it is written says so in its
// header; one that is not (a photo, read once) follows its bytes with a data
// descriptor (flag bit 3). Names are UTF-8 (flag bit 11). There is no ZIP64:
// a file past 4 GiB, or past 65,535 entries, is refused as too large.

/** The largest offset or size a zip without ZIP64 can say. */
const MAX_32 = 0xffff_ffff;
const MAX_ENTRIES = 0xffff;

const UTF8_NAMES = 1 << 11;
const HAS_DESCRIPTOR = 1 << 3;
const STORED = 0;
const DEFLATED = 8;
/** Version 2.0: deflate and data descriptors. */
const VERSION = 20;
/** Made on Unix (3), so the reader takes the permissions below. */
const MADE_BY = (3 << 8) | VERSION;
/** A plain file, rw-r--r--. */
const FILE_ATTRIBUTES = 0o100644 << 16;

/** The zip would be larger than a zip without ZIP64 can hold. */
export class ZipTooLarge extends Error {
  constructor() {
    super("The zip is larger than 4 GiB or has more than 65,535 entries");
    this.name = "ZipTooLarge";
  }
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb8_8320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

/** CRC-32 (the zip and PNG one) of `bytes`, carried on from `crc` (0 to start). */
export function crc32(bytes: Uint8Array, crc = 0): number {
  let c = ~crc >>> 0;
  for (let i = 0; i < bytes.length; i++) {
    c = (CRC_TABLE[(c ^ (bytes[i] as number)) & 0xff] as number) ^ (c >>> 8);
  }
  return ~c >>> 0;
}

/** MS-DOS time and date, as a zip header holds them, of a moment in UTC. */
export function dosDateTime(moment: Date): { time: number; date: number } {
  const year = Math.min(Math.max(moment.getUTCFullYear(), 1980), 2107);
  return {
    time:
      (moment.getUTCHours() << 11) |
      (moment.getUTCMinutes() << 5) |
      Math.floor(moment.getUTCSeconds() / 2),
    date: ((year - 1980) << 9) | ((moment.getUTCMonth() + 1) << 5) | moment.getUTCDate(),
  };
}

/** What an entry's bytes come to: their CRC-32, and their length before and after deflating. */
export type EntrySums = { crc32: number; size: number; compressedSize: number };

type Entry = EntrySums & {
  name: Uint8Array;
  method: number;
  flags: number;
  offset: number;
};

const encoder = new TextEncoder();

/**
 * Writes a zip to `sink` an entry at a time. Each `add…` must finish before
 * the next starts; `finish()` writes the central directory.
 */
export class ZipWriter {
  readonly #sink: (bytes: Uint8Array) => Promise<void>;
  readonly #stamp: { time: number; date: number };
  readonly #entries: Entry[] = [];
  #offset = 0;
  #finished = false;

  constructor(sink: (bytes: Uint8Array) => Promise<void>, made: Date) {
    this.#sink = sink;
    this.#stamp = dosDateTime(made);
  }

  /** Bytes written so far. */
  get bytes(): number {
    return this.#offset;
  }

  async #write(bytes: Uint8Array): Promise<void> {
    if (this.#offset + bytes.byteLength > MAX_32) throw new ZipTooLarge();
    this.#offset += bytes.byteLength;
    await this.#sink(bytes);
  }

  #start(name: string): Uint8Array {
    if (this.#finished) throw new Error("The zip is finished");
    if (this.#entries.length >= MAX_ENTRIES) throw new ZipTooLarge();
    const bytes = encoder.encode(name);
    if (bytes.byteLength === 0 || bytes.byteLength > 0xffff) throw new Error("A bad entry name");
    return bytes;
  }

  #localHeader(entry: Entry): Uint8Array {
    const header = new Uint8Array(30 + entry.name.byteLength);
    const view = new DataView(header.buffer);
    view.setUint32(0, 0x0403_4b50, true);
    view.setUint16(4, VERSION, true);
    view.setUint16(6, entry.flags, true);
    view.setUint16(8, entry.method, true);
    view.setUint16(10, this.#stamp.time, true);
    view.setUint16(12, this.#stamp.date, true);
    // With a data descriptor, the three are zero here and follow the bytes.
    const known = (entry.flags & HAS_DESCRIPTOR) === 0;
    view.setUint32(14, known ? entry.crc32 : 0, true);
    view.setUint32(18, known ? entry.compressedSize : 0, true);
    view.setUint32(22, known ? entry.size : 0, true);
    view.setUint16(26, entry.name.byteLength, true);
    view.setUint16(28, 0, true);
    header.set(entry.name, 30);
    return header;
  }

  /**
   * Adds an entry already deflated (raw deflate, no zlib header), whose sums
   * were counted as it was made. Its bytes are copied as they come.
   */
  async addDeflated(
    name: string,
    deflated: ReadableStream<Uint8Array>,
    sums: EntrySums,
  ): Promise<void> {
    const entry: Entry = {
      ...sums,
      name: this.#start(name),
      method: DEFLATED,
      flags: UTF8_NAMES,
      offset: this.#offset,
    };
    if (sums.size > MAX_32 || sums.compressedSize > MAX_32) throw new ZipTooLarge();
    await this.#write(this.#localHeader(entry));
    let copied = 0;
    for await (const chunk of deflated) {
      copied += chunk.byteLength;
      await this.#write(chunk);
    }
    if (copied !== sums.compressedSize) {
      throw new Error(`${name}: ${copied} bytes where ${sums.compressedSize} were counted`);
    }
    this.#entries.push(entry);
  }

  /**
   * Adds an entry stored as it is (a photo, already compressed), counting
   * its CRC and length as it passes and writing them after it.
   */
  async addStored(name: string, body: ReadableStream<Uint8Array>): Promise<void> {
    const entry: Entry = {
      crc32: 0,
      size: 0,
      compressedSize: 0,
      name: this.#start(name),
      method: STORED,
      flags: UTF8_NAMES | HAS_DESCRIPTOR,
      offset: this.#offset,
    };
    await this.#write(this.#localHeader(entry));
    for await (const chunk of body) {
      entry.crc32 = crc32(chunk, entry.crc32);
      entry.size += chunk.byteLength;
      await this.#write(chunk);
    }
    entry.compressedSize = entry.size;
    const descriptor = new Uint8Array(16);
    const view = new DataView(descriptor.buffer);
    view.setUint32(0, 0x0807_4b50, true);
    view.setUint32(4, entry.crc32, true);
    view.setUint32(8, entry.compressedSize, true);
    view.setUint32(12, entry.size, true);
    await this.#write(descriptor);
    this.#entries.push(entry);
  }

  /** Writes the central directory and its end. Nothing can be added after. */
  async finish(): Promise<void> {
    if (this.#finished) throw new Error("The zip is finished");
    this.#finished = true;
    const start = this.#offset;
    for (const entry of this.#entries) {
      const header = new Uint8Array(46 + entry.name.byteLength);
      const view = new DataView(header.buffer);
      view.setUint32(0, 0x0201_4b50, true);
      view.setUint16(4, MADE_BY, true);
      view.setUint16(6, VERSION, true);
      view.setUint16(8, entry.flags, true);
      view.setUint16(10, entry.method, true);
      view.setUint16(12, this.#stamp.time, true);
      view.setUint16(14, this.#stamp.date, true);
      view.setUint32(16, entry.crc32, true);
      view.setUint32(20, entry.compressedSize, true);
      view.setUint32(24, entry.size, true);
      view.setUint16(28, entry.name.byteLength, true);
      // Extra field, comment, disk number and internal attributes: none.
      view.setUint32(38, FILE_ATTRIBUTES, true);
      view.setUint32(42, entry.offset, true);
      header.set(entry.name, 46);
      await this.#write(header);
    }
    const end = new Uint8Array(22);
    const view = new DataView(end.buffer);
    view.setUint32(0, 0x0605_4b50, true);
    view.setUint16(8, this.#entries.length, true);
    view.setUint16(10, this.#entries.length, true);
    view.setUint32(12, this.#offset - start, true);
    view.setUint32(16, start, true);
    await this.#write(end);
  }
}

/**
 * Deflates bytes as they are written to it, handing the deflated bytes to
 * `sink` as they come, and counts the sums an entry needs. `close()`
 * answers them once the last deflated byte has reached the sink.
 */
export class Deflater {
  readonly #writer: WritableStreamDefaultWriter<Uint8Array>;
  readonly #pumped: Promise<void>;
  #crc = 0;
  #size = 0;
  #compressed = 0;

  constructor(sink: (bytes: Uint8Array) => Promise<void>) {
    const stream = new CompressionStream("deflate-raw");
    this.#writer = stream.writable.getWriter();
    const reader = stream.readable.getReader();
    this.#pumped = (async () => {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        this.#compressed += value.byteLength;
        await sink(value);
      }
    })();
    // A failure is answered by close(); this keeps it from being unhandled meanwhile.
    this.#pumped.catch(() => {});
  }

  async write(chunk: Uint8Array): Promise<void> {
    if (chunk.byteLength === 0) return;
    this.#crc = crc32(chunk, this.#crc);
    this.#size += chunk.byteLength;
    await this.#writer.ready;
    await this.#writer.write(chunk);
  }

  async close(): Promise<EntrySums> {
    await this.#writer.close();
    await this.#pumped;
    return { crc32: this.#crc, size: this.#size, compressedSize: this.#compressed };
  }
}
