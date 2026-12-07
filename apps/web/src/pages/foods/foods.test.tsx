import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";

afterEach(cleanup);

const rowNames = () =>
  within(screen.getByRole("region", { name: /^(Foods|Meals)$/ }))
    .getAllByRole("link")
    .map((link) => link.querySelector("span span")?.textContent);

describe("the library", () => {
  it("lists foods by name, and filters by whose they are", async () => {
    await renderAt("/mock/foods");

    const all = rowNames();
    expect(all).toEqual([...all].sort((a, b) => (a ?? "").localeCompare(b ?? "")));
    expect(all).toContain("Rough oatcakes");

    fireEvent.click(screen.getByRole("radio", { name: "Household" }));
    expect(rowNames()).toEqual(["Banana", "Chicken wrap", "Oat milk"]);

    fireEvent.click(screen.getByRole("radio", { name: "Favourites" }));
    expect(rowNames()).toEqual(["Greek yoghurt", "Porridge oats"]);
  });

  it("never names the member who made a household food", async () => {
    await renderAt("/mock/foods?scene=household");

    const region = screen.getByRole("region", { name: "Foods" });
    expect(region.textContent).not.toMatch(/Robin|Sam|Alex/);
  });

  it("says when a search finds nothing", async () => {
    await renderAt("/mock/foods?scene=search-none");
    expect(screen.getByText("Nothing matches “sourdough”.")).toBeTruthy();
  });
});

describe("a food", () => {
  it("offers its maker Edit and Delete", async () => {
    await renderAt("/mock/food");

    expect(screen.getByRole("link", { name: "Edit" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Make my own copy" })).toBeNull();
  });

  it("offers anyone else a copy of a household food", async () => {
    await renderAt("/mock/food?scene=household");

    expect(screen.getByRole("link", { name: "Make my own copy" })).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Edit" })).toBeNull();
  });

  it("says what deleting it changes before it does", async () => {
    await renderAt("/mock/food?scene=delete");

    const sheet = screen.getByRole("dialog", { name: "Delete Porridge oats?" });
    expect(within(sheet).getByText("Your diary keeps what you logged.")).toBeTruthy();
    expect(within(sheet).getByText("This food leaves 2 of your meals.")).toBeTruthy();
  });
});

describe("the food editor", () => {
  it("shows each problem on its own field", async () => {
    await renderAt("/mock/food-editor?scene=problems");

    // The food's name comes first; a portion has a name of its own.
    const name = screen.getAllByLabelText("Name", { selector: "input" })[0] as HTMLElement;
    expect(name.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByLabelText("Energy (kcal)").getAttribute("aria-invalid")).toBe("true");
    expect(screen.getAllByText("This is needed.").length).toBeGreaterThanOrEqual(2);
  });

  it("warns when the macros do not match the energy, and still saves", async () => {
    await renderAt("/mock/food-editor?scene=energy-check");

    expect(
      screen.getByText(/These macros come to about 3\d\d kcal\. Check the label\./),
    ).toBeTruthy();
    expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it("guesses a portion's plural from its name until the member types their own", async () => {
    await renderAt("/mock/food-editor?scene=problems");

    const plural = screen.getByLabelText("Plural") as HTMLInputElement;
    expect(plural.value).toBe("slices");
    const portionName = screen.getAllByLabelText("Name", { selector: "input" })[1] as HTMLElement;
    fireEvent.change(portionName, { target: { value: "loaf" } });
    expect(plural.value).toBe("loaves");
    fireEvent.change(plural, { target: { value: "loafs" } });
    fireEvent.change(portionName, { target: { value: "half loaf" } });
    expect(plural.value).toBe("loafs");
  });

  it("says who sees the food as the private switch changes", async () => {
    await renderAt("/mock/food-editor?scene=new");

    expect(screen.getByText(/Everyone in the household sees this food/)).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: "Private" }));
    expect(screen.getByText("Only you see this food.")).toBeTruthy();
  });
});

describe("meals", () => {
  it("shows an item no longer available, adding nothing", async () => {
    await renderAt("/mock/meal?scene=unavailable");

    expect(screen.getByText("Granola bar")).toBeTruthy();
    expect(screen.getAllByText("No longer available").length).toBeGreaterThan(0);
  });

  it("names no item of someone else's meal that the member cannot open (T1.23)", async () => {
    await renderAt("/mock/meal?scene=hidden");

    expect(screen.getByText("Banana")).toBeTruthy();
    expect(screen.getAllByText("No longer available").length).toBeGreaterThan(0);
  });

  it("logs a half at half of everything", async () => {
    await renderAt("/mock/meal?scene=log-one");
    const sheet = screen.getByRole("dialog", { name: "Chicken stir-fry" });
    const whole = within(sheet).getByText(/^\d[\d,]* kcal$/).textContent;
    fireEvent.click(within(sheet).getByRole("button", { name: "Half" }));
    const half = within(sheet).getByText(/^\d[\d,]* kcal$/).textContent;
    expect(Number(half?.replace(/\D/g, ""))).toBeCloseTo(Number(whole?.replace(/\D/g, "")) / 2, -1);
    expect(within(sheet).getByText("Adds 3 entries to the diary, one row on Today.")).toBeTruthy();
  });

  it("does not offer a meal that would go more than three deep, and says why", async () => {
    await renderAt("/mock/meal-editor?scene=add-meal");

    const sheet = screen.getByRole("dialog", { name: "Add meal" });
    const deep = within(sheet).getByRole("button", {
      name: /^Brunch for two/,
    }) as HTMLButtonElement;
    expect(deep.disabled).toBe(true);
    expect(within(deep).getByText("Would make it more than three deep")).toBeTruthy();
    expect(
      (within(sheet).getByRole("button", { name: /^Sunday brunch/ }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("does not offer a meal that holds the one being edited", async () => {
    await renderAt("/mock/meal-editor?scene=itself");

    const sheet = screen.getByRole("dialog", { name: "Add meal" });
    expect(within(sheet).getByText("Holds this meal")).toBeTruthy();
  });

  it("asks before sharing a meal that holds a private food", async () => {
    await renderAt("/mock/meal-editor?scene=private-food");

    const sheet = screen.getByRole("dialog", { name: "This meal holds a private food" });
    expect(within(sheet).getByRole("button", { name: "Make the meal private" })).toBeTruthy();
    expect(within(sheet).getByRole("button", { name: "Share anyway" })).toBeTruthy();
  });
});
