import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { strings } from "./strings";

afterEach(cleanup);

describe("App", () => {
  it("shows the app's name from the strings module", () => {
    render(<App />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(strings.app.name);
  });
});
