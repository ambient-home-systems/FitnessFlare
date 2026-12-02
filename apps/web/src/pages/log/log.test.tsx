import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";

afterEach(cleanup);

describe("Add food", () => {
  it("shows recent foods with what was last logged, and switches lists", async () => {
    await renderAt("/mock/log");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Add food");
    expect(
      (screen.getByLabelText("Meal") as HTMLSelectElement).selectedOptions[0]?.textContent,
    ).toBe("Lunch");
    expect(screen.getByRole("button", { name: /^Banana/ }).textContent).toContain(
      "1 medium, 105 kcal",
    );

    fireEvent.click(screen.getByRole("radio", { name: "Favourites" }));
    const list = screen.getByRole("region", { name: "Favourites" });
    expect(within(list).getAllByRole("button")).toHaveLength(2);
  });

  it("searches the library from two characters, and online only when asked", async () => {
    await renderAt("/mock/log");

    const field = screen.getByRole("searchbox", { name: "Search foods" });
    fireEvent.change(field, { target: { value: "o" } });
    expect(screen.queryByText("Your foods and the household's")).toBeNull();

    fireEvent.change(field, { target: { value: "oat" } });
    expect(screen.getByText("Your foods and the household's")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Rough oatcakes/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Search online for “oat”" })).toBeTruthy();
    expect(screen.queryByText("From Open Food Facts")).toBeNull();
  });

  it("keeps one provider's results when the other is down", async () => {
    await renderAt("/mock/log?scene=provider-down");

    expect(screen.getByRole("button", { name: /^Oat drink barista/ })).toBeTruthy();
    expect(screen.getByText(/USDA did not answer\. The other results/)).toBeTruthy();
  });

  it("offers Scan and a new food with the name when nothing is found anywhere", async () => {
    await renderAt("/mock/log?scene=nothing");

    expect(screen.getByText("Nothing found for “quinoa crunch bar”.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "New food called “quinoa crunch bar”" })).toBeTruthy();
  });

  it("offline, searches the phone's library and turns online off", async () => {
    await renderAt("/mock/log?scene=offline");

    const online = screen.getByRole("button", {
      name: "Search online for “oat”",
    }) as HTMLButtonElement;
    expect(online.disabled).toBe(true);
    expect(screen.getByText(/Searching online needs a connection/)).toBeTruthy();
  });
});

describe("the log sheet", () => {
  it("opens at what was last logged and recomputes as the amount changes", async () => {
    await renderAt("/mock/log?scene=sheet-portions");

    const sheet = screen.getByRole("dialog", { name: "Banana" });
    expect((within(sheet).getByLabelText("Amount") as HTMLInputElement).value).toBe("1");
    expect(within(sheet).getByText("105 kcal")).toBeTruthy();
    fireEvent.change(within(sheet).getByLabelText("Amount"), { target: { value: "2" } });
    expect(within(sheet).getByText("210 kcal")).toBeTruthy();
  });

  it("opens a food with only a basis at its basis amount", async () => {
    await renderAt("/mock/log?scene=sheet-basis");

    const sheet = screen.getByRole("dialog", { name: "Mixed nuts" });
    expect((within(sheet).getByLabelText("Amount") as HTMLInputElement).value).toBe("100");
  });

  it("marks a provider's food, shows unknowns as unknown, and offers to save it", async () => {
    await renderAt("/mock/log?scene=sheet-provider");

    const sheet = screen.getByRole("dialog", { name: "Oat drink barista" });
    expect(within(sheet).getByText("Field Mill · Open Food Facts")).toBeTruthy();
    expect(within(sheet).getByText(/A dash means not known/)).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Save to my foods" })).toBeTruthy();
  });

  it("offline, keeps what was typed and says logging needs a connection", async () => {
    await renderAt("/mock/log?scene=sheet-offline");

    const sheet = screen.getByRole("dialog", { name: "Banana" });
    expect((within(sheet).getByRole("button", { name: "Log" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect(within(sheet).getByText(/Logging needs a connection/)).toBeTruthy();
  });
});

describe("scanning", () => {
  it("refuses a number that is not a food barcode", async () => {
    await renderAt("/mock/scan");

    fireEvent.change(screen.getByLabelText("Type the number"), { target: { value: "12345" } });
    fireEvent.click(screen.getByRole("button", { name: "Look up" }));
    expect(screen.getByText("A barcode on food has 8, 12 or 13 digits.")).toBeTruthy();
  });

  it("says when nothing has the number, and offers the ways on", async () => {
    await renderAt("/mock/scan?scene=not-found");

    expect(screen.getByText("No food found for 0 12345 67890 5.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Scan again" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Search by name" })).toBeTruthy();
  });

  it("compares sources per 100 ml, and says which one is down", async () => {
    await renderAt("/mock/scan?scene=other-sources");

    const sheet = screen.getByRole("dialog", { name: "Other sources" });
    expect(within(sheet).getAllByText("per 100 ml")).toHaveLength(2);
    expect(within(sheet).getByText("USDA did not answer.")).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Use this: Open Food Facts" })).toBeTruthy();
  });
});
