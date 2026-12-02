import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";

afterEach(cleanup);

const coach = () => screen.getByTestId("coach").textContent;

describe("Today", () => {
  it("shows what is left in the ring and the coach's finding with a recent food", async () => {
    await renderAt("/mock/today");

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Today");
    expect(screen.getByText("kcal left")).toBeTruthy();
    expect(coach()).toBe("Protein is 91 g behind. Your Greek yoghurt (250 g) has 25 g.");
    // The tea states no energy: a dash, not a zero.
    const tea = screen.getByRole("button", { name: /^Peppermint tea/ });
    expect(within(tea).getByText("Not known")).toBeTruthy();
  });

  it("over the target, laps the ring in amber and says how far over", async () => {
    await renderAt("/mock/today?scene=over");

    expect(screen.getByText("kcal over")).toBeTruthy();
    expect(screen.getByTestId("energy-arc-over")).toBeTruthy();
    expect(coach()).toBe("You are 485 kcal over today's target.");
  });

  it("speaks in the past tense on a day gone by, and not at all on a day to come", async () => {
    await renderAt("/mock/today?scene=past");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Yesterday");
    expect(coach()).toBe("You were 485 kcal over the target.");
    expect(screen.getByRole("link", { name: "Go back to today" })).toBeTruthy();
    cleanup();

    await renderAt("/mock/today?scene=future");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Tomorrow");
    expect(screen.queryByTestId("coach")).toBeNull();
    cleanup();

    await renderAt("/mock/today?scene=weekday");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Friday");
  });

  it("reads a limit passed in words", async () => {
    await renderAt("/mock/today?scene=limit");

    expect(coach()).toBe("Sodium is 387 mg over your limit.");
    expect(screen.getByText("387 mg over your limit")).toBeTruthy();
  });

  it("with no target, shows what was eaten and the ways to get one", async () => {
    await renderAt("/mock/today?scene=new-member");

    expect(screen.queryByText("kcal left")).toBeNull();
    expect(screen.getByText("kcal eaten")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Set up your profile" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Type a goal" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add 8 fl oz of water" })).toBeTruthy();
  });

  it("shows every energy in kilojoules when the member chooses them", async () => {
    await renderAt("/mock/today?scene=kilojoules");

    expect(screen.getByText("kJ left")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /^Goal\s*8,867 kJ\. How today's target is worked out$/ }),
    ).toBeTruthy();
  });

  it("offline, turns off what writes and says why", async () => {
    await renderAt("/mock/today?scene=offline");

    expect(screen.getByText("You are offline. This is what this phone has saved.")).toBeTruthy();
    expect(
      (screen.getByRole("button", { name: "Add Glass 8 fl oz" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (screen.getByRole("button", { name: "Copy from another day" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(screen.getByText("Copying needs a connection.")).toBeTruthy();
  });

  it("opens a logged meal to show its items", async () => {
    await renderAt("/mock/today?scene=full");

    const meal = screen.getByRole("button", { name: /^Chicken stir-fry/ });
    expect(meal.getAttribute("aria-expanded")).toBe("false");
    expect(within(meal).getByText("3 items")).toBeTruthy();
    expect(screen.queryByText("Boiled rice")).toBeNull();
    fireEvent.click(meal);
    expect(meal.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("Boiled rice")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Delete all of Chicken stir-fry" })).toBeTruthy();
  });
});

describe("the entry sheet", () => {
  it("recomputes from the entry's own snapshot as the amount is typed", async () => {
    await renderAt("/mock/today?scene=entry");

    const sheet = screen.getByRole("dialog", { name: "Porridge oats" });
    const amount = within(sheet).getByLabelText("Amount") as HTMLInputElement;
    expect(amount.value).toBe("60");
    expect(within(sheet).getByText("227 kcal")).toBeTruthy();

    fireEvent.change(amount, { target: { value: "120" } });
    expect(within(sheet).getByText("455 kcal")).toBeTruthy();

    fireEvent.change(amount, { target: { value: "0" } });
    expect(within(sheet).getByText("Type an amount more than 0.")).toBeTruthy();
  });

  it("says when the entry was changed on another device", async () => {
    await renderAt("/mock/today?scene=entry-conflict");

    expect(screen.getByRole("alert").textContent).toContain("changed on another device");
  });
});

describe("how today's target is worked out", () => {
  it("marks the step that set the target, and names the floor's figure", async () => {
    await renderAt("/mock/today?scene=breakdown-floor");

    const sheet = screen.getByRole("dialog", { name: "How today's target is worked out" });
    expect(
      within(sheet).getByText("Raised from 1,644 kcal to your resting energy, 1,713 kcal."),
    ).toBeTruthy();
    expect(within(sheet).getAllByText("Sets today's target")).toHaveLength(1);
  });

  it("puts a typed goal first and the calculation under it for comparison", async () => {
    await renderAt("/mock/today?scene=breakdown-typed");

    const sheet = screen.getByRole("dialog", { name: "How today's target is worked out" });
    expect(within(sheet).getByText("You typed this goal.")).toBeTruthy();
    expect(within(sheet).getByText("The calculation, for comparison")).toBeTruthy();
  });
});

describe("all nutrients", () => {
  it("lists the member's own nutrients, and dashes on a day with nothing logged", async () => {
    await renderAt("/mock/today/nutrients?scene=empty");

    expect(screen.getByText("Omega-3")).toBeTruthy();
    expect(screen.getByText("Nothing is logged on this day yet.")).toBeTruthy();
    expect(screen.getAllByText("Not known").length).toBeGreaterThan(20);
  });
});
