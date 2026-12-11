import { describe, expect, it } from "vitest";
import {
  CsvError,
  CsvReader,
  csvCell,
  csvRecord,
  guardText,
  readCsv,
  readCsvChunks,
  unguardText,
  writeCsv,
} from "./csv";

/** Reads `text` fed in chunks of `size` characters. */
function inChunks(text: string, size: number): string[][] {
  const reader = new CsvReader();
  const out: string[][] = [];
  for (let i = 0; i < text.length; i += size) out.push(...reader.push(text.slice(i, i + size)));
  out.push(...reader.end());
  return out;
}

/** Every way of cutting `text` into two chunks, and one character at a time. */
function everySplit(text: string): string[][][] {
  const results = [inChunks(text, 1)];
  for (let cut = 0; cut <= text.length; cut++) {
    const reader = new CsvReader();
    results.push([
      ...reader.push(text.slice(0, cut)),
      ...reader.push(text.slice(cut)),
      ...reader.end(),
    ]);
  }
  return results;
}

/*
 * RFC 4180 §2's cases, one per rule, read whole and in every split of
 * chunks: the reader must give the same records however the text arrives.
 */
const RFC_CASES: [rule: string, text: string, records: string[][]][] = [
  [
    "1. each record on its own line, ending in CRLF",
    "aaa,bbb,ccc\r\nzzz,yyy,xxx\r\n",
    [
      ["aaa", "bbb", "ccc"],
      ["zzz", "yyy", "xxx"],
    ],
  ],
  [
    "2. the last record may have no line break",
    "aaa,bbb,ccc\r\nzzz,yyy,xxx",
    [
      ["aaa", "bbb", "ccc"],
      ["zzz", "yyy", "xxx"],
    ],
  ],
  [
    "3. a header line, read as a record like any other",
    "field_name,field_name,field_name\r\naaa,bbb,ccc\r\n",
    [
      ["field_name", "field_name", "field_name"],
      ["aaa", "bbb", "ccc"],
    ],
  ],
  ["4. spaces are part of a field", "aaa , bbb,ccc \r\n", [["aaa ", " bbb", "ccc "]]],
  [
    "4. the last field is not followed by a comma: a trailing comma is an empty field",
    "a,b,\r\n",
    [["a", "b", ""]],
  ],
  [
    "5. a field may be quoted",
    '"aaa","bbb","ccc"\r\nzzz,yyy,xxx',
    [
      ["aaa", "bbb", "ccc"],
      ["zzz", "yyy", "xxx"],
    ],
  ],
  [
    "6. a quoted field may hold a line break, a comma and a quote",
    '"aaa","b\r\nbb","ccc"\r\nzzz,yyy,xxx',
    [
      ["aaa", "b\r\nbb", "ccc"],
      ["zzz", "yyy", "xxx"],
    ],
  ],
  ["6. a quoted field may hold a bare LF", '"a\nb",c\n', [["a\nb", "c"]]],
  ["6. a quoted field may hold commas", '"1,234.5",x\r\n', [["1,234.5", "x"]]],
  [
    "7. a quote inside a quoted field is doubled",
    '"aaa","b""bb","ccc"\r\n',
    [["aaa", 'b"bb', "ccc"]],
  ],
  ["7. a field of only a quote", '"""",x\r\n', [['"', "x"]]],
  ["empty quoted fields", '"","",""\r\n', [["", "", ""]]],
];

describe("readCsv: RFC 4180's cases", () => {
  it.each(RFC_CASES)("%s", (_rule, text, records) => {
    expect(readCsv(text)).toEqual(records);
    for (const result of everySplit(text)) expect(result).toEqual(records);
  });
});

describe("readCsv: where a file departs from RFC 4180", () => {
  it("takes LF and lone CR line ends, and CRLF split across chunks", () => {
    expect(readCsv("a,b\nc,d\n")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(readCsv("a,b\rc,d\r")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    for (const result of everySplit("a,b\r\nc,d\r\n"))
      expect(result).toEqual([
        ["a", "b"],
        ["c", "d"],
      ]);
  });

  it("drops a byte order mark at the start, and only there", () => {
    expect(readCsv("﻿date,amount_ml\r\n")).toEqual([["date", "amount_ml"]]);
    expect(inChunks("﻿a,b", 1)).toEqual([["a", "b"]]);
    expect(readCsv("a,﻿b")).toEqual([["a", "﻿b"]]);
  });

  it("keeps a quote inside a field that did not start with one", () => {
    expect(readCsv('12" pizza,1\r\n')).toEqual([['12" pizza', "1"]]);
  });

  it("skips empty lines, or keeps them as one empty field when asked", () => {
    expect(readCsv("a\r\n\r\nb\r\n\r\n")).toEqual([["a"], ["b"]]);
    expect(readCsv("a\r\n\r\nb\r\n", { keepEmptyLines: true })).toEqual([["a"], [""], ["b"]]);
  });

  it("reads a file of one empty quoted field as one record", () => {
    expect(readCsv('""')).toEqual([[""]]);
    expect(readCsv("")).toEqual([]);
  });

  it("takes a semicolon or a tab as the delimiter", () => {
    expect(readCsv("a;1,5\r\n", { delimiter: ";" })).toEqual([["a", "1,5"]]);
    expect(readCsv("a\t1\r\n", { delimiter: "\t" })).toEqual([["a", "1"]]);
    expect(() => new CsvReader({ delimiter: '"' })).toThrow(RangeError);
  });

  it("refuses text after a closing quote, naming the record and line", () => {
    const fail = () => readCsv('a,b\r\n"x\r\ny"z,c\r\n');
    expect(fail).toThrow(CsvError);
    try {
      fail();
    } catch (error) {
      expect(error).toMatchObject({ code: "textAfterQuote", record: 2, line: 3 });
    }
  });

  it("refuses a quoted field left open at the end", () => {
    expect(() => readCsv('a,"b\r\n')).toThrow(expect.objectContaining({ code: "unclosedQuote" }));
    for (let size = 1; size < 6; size++) {
      expect(() => inChunks('a,"b\r\n', size)).toThrow(CsvError);
    }
  });

  it("refuses a cell or a record past its limit, before holding it whole", () => {
    expect(() => readCsv("abcdef", { maxCellLength: 5 })).toThrow(
      expect.objectContaining({ code: "cellTooLong" }),
    );
    expect(readCsv("abcde", { maxCellLength: 5 })).toEqual([["abcde"]]);
    expect(() => readCsv("a,b,c,d", { maxRecordCells: 3 })).toThrow(
      expect.objectContaining({ code: "tooManyCells" }),
    );
    expect(readCsv("a,b,c", { maxRecordCells: 3 })).toEqual([["a", "b", "c"]]);
  });

  it("converts nothing: a formula, a number and a date are text", () => {
    expect(readCsv("=1+1,007,2026-12-10,1e3\r\n")).toEqual([["=1+1", "007", "2026-12-10", "1e3"]]);
  });

  it("counts records read", () => {
    const reader = new CsvReader();
    reader.push("a\r\n\r\nb\r\nc");
    expect(reader.recordsRead).toBe(2);
    reader.end();
    expect(reader.recordsRead).toBe(3);
  });
});

describe("readCsvChunks", () => {
  it("reads records as their chunks arrive, from an async source", async () => {
    async function* source() {
      yield 'date,food\r\n2026-11-02,"Oats, ';
      yield 'rolled"\r\n2026-11-02,"Tea ""green"""';
    }
    const records: string[][] = [];
    for await (const record of readCsvChunks(source())) records.push(record);
    expect(records).toEqual([
      ["date", "food"],
      ["2026-11-02", "Oats, rolled"],
      ["2026-11-02", 'Tea "green"'],
    ]);
  });

  it("holds only the record being read: a long file in small chunks never builds up", async () => {
    const line = "2026-11-02,Oats,40,g,150\r\n";
    function* source() {
      for (let i = 0; i < 20_000; i++) yield line;
    }
    let count = 0;
    for await (const record of readCsvChunks(source())) {
      expect(record).toHaveLength(5);
      count++;
    }
    expect(count).toBe(20_000);
  });
});

describe("writing", () => {
  it("quotes a cell only when it must, doubling its quotes", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell("a,b")).toBe('"a,b"');
    expect(csvCell('12" pizza')).toBe('"12"" pizza"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(" padded")).toBe('" padded"');
    expect(csvCell("a;b", ";")).toBe('"a;b"');
    expect(csvCell("")).toBe("");
  });

  it("ends each record in CRLF", () => {
    expect(csvRecord(["a", "b"])).toBe("a,b\r\n");
  });

  it("reads back what it wrote, whatever the cells hold", () => {
    const records = [
      ["date", "food", "note"],
      ["2026-11-02", 'Tea "green", hot', "line one\r\nline two"],
      ["", " ", '"'],
      ["\n", "\r", ","],
    ];
    const text = writeCsv(records);
    expect(readCsv(text)).toEqual(records);
    for (const result of everySplit(text)) expect(result).toEqual(records);
  });
});

describe("guardText", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\t=1", "\r=1"])(
    "guards %j and reads it back",
    (value) => {
      expect(guardText(value)).toBe(`'${value}`);
      expect(unguardText(guardText(value))).toBe(value);
    },
  );

  it.each(["Oats", "'quoted", "", "1-2", "''"])("leaves %j as it is", (value) => {
    expect(guardText(value)).toBe(value);
    expect(unguardText(value)).toBe(value);
  });

  it("round-trips text that already starts with apostrophes before a formula", () => {
    for (const value of ["'=1", "''=1", "'''-x"]) {
      expect(guardText(value)).toBe(`'${value}`);
      expect(unguardText(guardText(value))).toBe(value);
    }
  });
});

describe("recordEnd", () => {
  it("says where the last record handed back ends, so a reader can start again there", () => {
    const text = '﻿a,b\r\n"x\r\ny",2\r\nlast,3';
    const reader = new CsvReader();
    const firstTwo = reader.push(text.slice(0, 16));
    expect(firstTwo).toEqual([
      ["a", "b"],
      ["x\r\ny", "2"],
    ]);
    // After the CR of the second record: the LF is left for the next reader, which skips it.
    expect(text.slice(0, reader.recordEnd)).toBe('﻿a,b\r\n"x\r\ny",2\r');
    const again = new CsvReader();
    expect([...again.push(text.slice(reader.recordEnd)), ...again.end()]).toEqual([["last", "3"]]);
  });

  it("counts the last record at the end, and stays put on a record not finished", () => {
    const reader = new CsvReader();
    reader.push("a,b\n");
    expect(reader.recordEnd).toBe(4);
    reader.push("c,d");
    expect(reader.recordEnd).toBe(4);
    reader.end();
    expect(reader.recordEnd).toBe(7);
  });
});
