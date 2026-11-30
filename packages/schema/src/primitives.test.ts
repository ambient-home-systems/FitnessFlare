import { describe, expect, it } from "vitest";
import { ErrorBody } from "./primitives";

describe("ErrorBody", () => {
  it("accepts a refusal with field issues", () => {
    const body = {
      error: {
        code: "invalid_body",
        message: "The request body is not valid",
        issues: [{ path: ["entries", 0, "amountMl"], message: "Must be positive" }],
      },
    };

    expect(ErrorBody.parse(body)).toEqual(body);
  });

  it("refuses a body without a code", () => {
    expect(ErrorBody.safeParse({ error: { message: "Something went wrong" } }).success).toBe(false);
  });
});
