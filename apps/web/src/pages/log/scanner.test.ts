import { describe, expect, it } from "vitest";
import { digitsOf } from "./scanner";

describe("a reading as digits to look up", () => {
  it("keeps EAN-13, EAN-8 and UPC-A as read", () => {
    expect(digitsOf({ format: "ean_13", rawValue: "5901234123457" })).toBe("5901234123457");
    expect(digitsOf({ format: "ean_8", rawValue: "96385074" })).toBe("96385074");
    expect(digitsOf({ format: "upc_a", rawValue: "042100005264" })).toBe("042100005264");
  });

  it("widens a UPC-E, and refuses what is not found on food", () => {
    expect(digitsOf({ format: "upc_e", rawValue: "04252614" })).toBe("042100005264");
    expect(digitsOf({ format: "qr_code", rawValue: "5901234123457" })).toBeNull();
    expect(digitsOf({ format: "ean_13", rawValue: "12345" })).toBeNull();
  });
});
