import { describe, expect, it } from "vitest";
import {
  type BodyFatInput,
  bodyFatNeeds,
  bodyMassIndex,
  deurenberg,
  estimateBodyFat,
  hodgdonBeckett,
  siriBodyFat,
} from "./bodyfat";

/*
 * Hand-worked cases. Each is worked by hand from the publication's equation,
 * step by step in the comment, to four decimal places or better; the code is
 * expected to agree to within 0.01 percentage points.
 */

describe("siriBodyFat", () => {
  it("gives 0% at the density of fat-free mass and about 50% at 1.03", () => {
    // 495 / 1.1 − 450 = 450 − 450 = 0
    expect(siriBodyFat(1.1)).toBeCloseTo(0, 10);
    // 495 / 1.03 − 450 = 480.5825 − 450 = 30.5825
    expect(siriBodyFat(1.03)).toBeCloseTo(30.5825, 4);
  });
});

describe("hodgdonBeckett (NHRC reports 84-11 and 84-29)", () => {
  it("a man: height 180 cm, neck 40 cm, waist at the navel 90 cm", () => {
    // waist − neck = 50; log10(50) = 1.698970; log10(180) = 2.255273
    // 0.19077 × 1.698970 = 0.324113; 0.15456 × 2.255273 = 0.348575
    // density = 1.0324 − 0.324113 + 0.348575 = 1.056862
    // Siri: 495 / 1.056862 − 450 = 468.3675 − 450 = 18.3675
    const percent = hodgdonBeckett({
      sex: "male",
      heightCm: 180,
      neckCm: 40,
      waistCm: 90,
      hipsCm: null,
    });
    expect(percent).toBeCloseTo(18.3675, 2);
  });

  it("a woman: height 165 cm, neck 33 cm, waist 75 cm, hips 100 cm", () => {
    // waist + hips − neck = 142; log10(142) = 2.152288; log10(165) = 2.217484
    // 0.35004 × 2.152288 = 0.753387; 0.22100 × 2.217484 = 0.490064
    // density = 1.29579 − 0.753387 + 0.490064 = 1.032467
    // Siri: 495 / 1.032467 − 450 = 479.4342 − 450 = 29.4342
    const percent = hodgdonBeckett({
      sex: "female",
      heightCm: 165,
      neckCm: 33,
      waistCm: 75,
      hipsCm: 100,
    });
    expect(percent).toBeCloseTo(29.4342, 2);
  });

  it("does not use the hips for a man", () => {
    const without = hodgdonBeckett({
      sex: "male",
      heightCm: 180,
      neckCm: 40,
      waistCm: 90,
      hipsCm: null,
    });
    const withHips = hodgdonBeckett({
      sex: "male",
      heightCm: 180,
      neckCm: 40,
      waistCm: 90,
      hipsCm: 120,
    });
    expect(withHips).toBe(without);
  });

  it("gives more body fat for a wider waist, and less for a taller person", () => {
    const base = { sex: "male" as const, neckCm: 40, hipsCm: null };
    const at = (heightCm: number, waistCm: number) =>
      hodgdonBeckett({ ...base, heightCm, waistCm }) as number;
    expect(at(180, 100)).toBeGreaterThan(at(180, 90));
    expect(at(190, 90)).toBeLessThan(at(180, 90));
  });

  it("gives no answer when the neck is as wide as the waist, or a woman has no hips", () => {
    expect(
      hodgdonBeckett({ sex: "male", heightCm: 180, neckCm: 50, waistCm: 50, hipsCm: null }),
    ).toBeNull();
    expect(
      hodgdonBeckett({ sex: "female", heightCm: 165, neckCm: 33, waistCm: 75, hipsCm: null }),
    ).toBeNull();
    expect(
      hodgdonBeckett({ sex: "female", heightCm: 165, neckCm: 200, waistCm: 75, hipsCm: 100 }),
    ).toBeNull();
  });
});

describe("deurenberg (Br J Nutr 1991;65:105-14)", () => {
  it("a woman of 40: 70 kg, 165 cm", () => {
    // BMI = 70 / 1.65² = 70 / 2.7225 = 25.711662
    // 1.20 × 25.711662 + 0.23 × 40 − 10.8 × 0 − 5.4 = 30.853994 + 9.2 − 5.4 = 34.653994
    expect(bodyMassIndex(70, 165)).toBeCloseTo(25.711662, 5);
    expect(deurenberg({ sex: "female", bmi: bodyMassIndex(70, 165), age: 40 })).toBeCloseTo(
      34.654,
      2,
    );
  });

  it("a man of 30: 80 kg, 180 cm", () => {
    // BMI = 80 / 1.8² = 80 / 3.24 = 24.691358
    // 1.20 × 24.691358 + 0.23 × 30 − 10.8 × 1 − 5.4 = 29.629630 + 6.9 − 10.8 − 5.4 = 20.329630
    expect(deurenberg({ sex: "male", bmi: bodyMassIndex(80, 180), age: 30 })).toBeCloseTo(
      20.3296,
      2,
    );
  });

  it("gives a man 10.8 points less than a woman of the same BMI and age", () => {
    const woman = deurenberg({ sex: "female", bmi: 24, age: 50 });
    const man = deurenberg({ sex: "male", bmi: 24, age: 50 });
    expect(woman - man).toBeCloseTo(10.8, 10);
  });
});

describe("estimateBodyFat", () => {
  const adultMan: BodyFatInput = {
    sex: "male",
    age: 30,
    heightCm: 180,
    weightKg: 80,
    neckCm: 40,
    waistCm: 90,
    hipsCm: null,
  };

  it("estimates by each method for an adult", () => {
    const navy = estimateBodyFat("hodgdonBeckett", adultMan);
    expect(navy.ok && navy.percent).toBeCloseTo(18.3675, 2);
    const bmi = estimateBodyFat("deurenberg", adultMan);
    expect(bmi.ok && bmi.percent).toBeCloseTo(20.3296, 2);
  });

  it("names what is missing, in order: hips for a woman, not for a man", () => {
    const woman = { ...adultMan, sex: "female" as const };
    expect(estimateBodyFat("hodgdonBeckett", woman)).toEqual({
      ok: false,
      method: "hodgdonBeckett",
      reason: "missing",
      missing: ["hips"],
    });
    expect(estimateBodyFat("deurenberg", { ...adultMan, weightKg: null, age: null })).toEqual({
      ok: false,
      method: "deurenberg",
      reason: "missing",
      missing: ["birthDate", "weight"],
    });
  });

  it("needs the sex for both methods, and says so", () => {
    const unknown = { ...adultMan, sex: null };
    for (const method of ["hodgdonBeckett", "deurenberg"] as const) {
      const result = estimateBodyFat(method, unknown);
      expect(result.ok === false && result.reason === "missing" && result.missing).toContain("sex");
    }
    expect(bodyFatNeeds("hodgdonBeckett", null)).toContain("hips");
  });

  it("is not offered under 18, by either method", () => {
    for (const method of ["hodgdonBeckett", "deurenberg"] as const) {
      expect(estimateBodyFat(method, { ...adultMan, age: 17 })).toEqual({
        ok: false,
        method,
        reason: "under18",
      });
      expect(estimateBodyFat(method, { ...adultMan, age: 18 }).ok).toBe(true);
    }
  });

  it("gives no answer outside the body fat kind's range", () => {
    expect(estimateBodyFat("hodgdonBeckett", { ...adultMan, neckCm: 95 })).toEqual({
      ok: false,
      method: "hodgdonBeckett",
      reason: "noAnswer",
    });
  });
});
