import { writeFileSync } from "node:fs";

/*
 * A barcode for the camera to see (T1.17): an EAN-13 drawn module by module
 * from the standard's tables, written as a still Y4M video that Chromium's
 * fake camera plays. Nothing is read from a real product.
 */

const L = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];
const R = L.map((code) => [...code].map((bit) => (bit === "1" ? "0" : "1")).join(""));
const G = R.map((code) => [...code].reverse().join(""));
/** Which of the left six digits use the G set, by the first digit. */
const PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

/** The check digit of an EAN-13's first twelve digits. */
export function ean13Check(twelve: string): string {
  const sum = [...twelve].reduce((total, d, i) => total + Number(d) * (i % 2 === 0 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

/** The 95 modules of an EAN-13, as "1" for a bar and "0" for a space. */
export function ean13Modules(digits: string): string {
  if (!/^\d{13}$/.test(digits) || ean13Check(digits.slice(0, 12)) !== digits[12]) {
    throw new Error("Not a valid EAN-13");
  }
  const parity = PARITY[Number(digits[0])] as string;
  let out = "101";
  for (let i = 1; i <= 6; i++) {
    const d = Number(digits[i]);
    out += (parity[i - 1] === "G" ? G[d] : L[d]) as string;
  }
  out += "01010";
  for (let i = 7; i <= 12; i++) out += R[Number(digits[i])] as string;
  return `${out}101`;
}

/**
 * Writes a still video of the barcode, black bars on white, centred in a
 * 640 by 480 frame, as a few frames of Y4M (4:2:0, grey).
 */
export function writeBarcodeVideo(path: string, digits: string): void {
  const width = 640;
  const height = 480;
  const module = 4;
  const modules = ean13Modules(digits);
  const left = Math.floor((width - modules.length * module) / 2);
  const top = 140;
  const bottom = 340;
  const luma = Buffer.alloc(width * height, 235);
  for (let y = top; y < bottom; y++) {
    for (let m = 0; m < modules.length; m++) {
      if (modules[m] !== "1") continue;
      const x0 = left + m * module;
      luma.fill(16, y * width + x0, y * width + x0 + module);
    }
  }
  const chroma = Buffer.alloc((width / 2) * (height / 2) * 2, 128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), luma, chroma]);
  const header = Buffer.from(`YUV4MPEG2 W${width} H${height} F10:1 Ip A1:1 C420jpeg\n`);
  writeFileSync(path, Buffer.concat([header, frame, frame, frame, frame, frame]));
}
