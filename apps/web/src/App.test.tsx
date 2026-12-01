import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { strings } from "./strings";
import { renderAt } from "./test-utils";

afterEach(cleanup);

describe("the app", () => {
  it("shows its name and says it is being built, until T0.12 connects the screens", async () => {
    await renderAt("/");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(strings.app.name);
    expect(screen.getByText(strings.app.holding)).toBeTruthy();
    // Nothing in the app links to the mock harness.
    expect(document.querySelector('a[href^="/mock"]')).toBeNull();
  });

  it("says so at an address it does not know", async () => {
    await renderAt("/nowhere");

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      strings.app.notFound.title,
    );
  });
});
