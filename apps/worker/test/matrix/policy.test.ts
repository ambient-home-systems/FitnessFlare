import { describe, expect, it } from "vitest";
import { describePolicy } from "../../src/data/core/policy";

// The policy table as text, compared with the committed copy beside this file
// (implementation plan §4.7). The matrix works out what to expect from the
// policy, so a wrong entry would pass its own tests: this snapshot is what
// makes a person read every change. A loosened entry needs the owner's
// approval in the pull request that changes this file (CLAUDE.md).
//
// After an intended change: pnpm vitest run --project worker test/matrix/policy.test.ts -u

describe("the policy table", () => {
  it("matches its snapshot", async () => {
    await expect(describePolicy()).toMatchFileSnapshot("./policy.snapshot.txt");
  });
});
