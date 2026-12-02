import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";

afterEach(cleanup);

describe("Goals", () => {
  it("says where today's goal comes from", async () => {
    await renderAt("/mock/goals");
    expect(screen.getByText("Your goal since 1 Nov 2026")).toBeTruthy();
    cleanup();
    await renderAt("/mock/goals?scene=weekly");
    expect(screen.getByText("From your weekly plan: Training day")).toBeTruthy();
  });

  it("with no profile, says what is missing and leads to it", async () => {
    await renderAt("/mock/goals?scene=new-member");
    expect(
      screen.getByText(
        "Add your birth date, your sex, your height and your weight to work out your target.",
      ),
    ).toBeTruthy();
    expect(screen.getByText("No energy target yet")).toBeTruthy();
  });

  it("says which days go back to the usual goal when a preset in use is deleted", async () => {
    await renderAt("/mock/goals?scene=delete-preset");
    const sheet = screen.getByRole("dialog", { name: "Delete Rest day?" });
    expect(
      within(sheet).getByText(
        "Your weekly plan uses it on Tuesday, Thursday and Sunday. Those days go back to your usual goal.",
      ),
    ).toBeTruthy();
  });
});

describe("the goal editor", () => {
  it("shows the grams the percentages come to, and refuses ones that do not make 100", async () => {
    await renderAt("/mock/goal-editor?scene=default");
    expect(screen.getByText("Together 100%")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Carbs (%)"), { target: { value: "45" } });
    expect(screen.getByText("The three come to 95%. They need to make 100%.")).toBeTruthy();
  });

  it("says when a typed goal is under the safety floor, and keeps it", async () => {
    await renderAt("/mock/goal-editor?scene=under-floor");
    expect(
      screen.getByText(/under your safety floor of 1,713 kcal\. It is used as you typed it\./),
    ).toBeTruthy();
  });

  it("offers Just this day only when opened for one day", async () => {
    await renderAt("/mock/goal-editor?scene=day");
    expect(screen.getByRole("radio", { name: "Just this day" })).toBeTruthy();
    cleanup();
    await renderAt("/mock/goal-editor");
    expect(screen.queryByRole("radio", { name: "Just this day" })).toBeNull();
  });
});

describe("calculation settings", () => {
  it("under 18, lists every choice and says why some are not offered", async () => {
    await renderAt("/mock/calculation?scene=under-18");
    expect(screen.getAllByText(/Some choices open when you turn 18/).length).toBeGreaterThan(0);
    expect(
      (screen.getByRole("radio", { name: /^Mifflin-St Jeor/ }) as HTMLInputElement).disabled,
    ).toBe(true);
    expect((screen.getByRole("radio", { name: /^Lose gently/ }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect(screen.queryByRole("radio", { name: "Off" })).toBeNull();
  });

  it("refuses a custom change out of range", async () => {
    await renderAt("/mock/calculation?scene=custom-out");
    expect(screen.getByText("Type a number from −25% to 15%.")).toBeTruthy();
  });

  it("marks the safety floor in the breakdown when it raised the target", async () => {
    await renderAt("/mock/calculation?scene=floor");
    expect(
      screen.getByText("Raised from 1,644 kcal to your resting energy, 1,713 kcal."),
    ).toBeTruthy();
  });

  it("gives no number for a formula whose input is missing", async () => {
    await renderAt("/mock/calculation?scene=katch");
    expect(screen.getByText("No target yet: add your body fat.")).toBeTruthy();
  });
});

describe("the first-run profile", () => {
  it("can be left with Not now, and refuses a height out of range", async () => {
    await renderAt("/mock/first-run?scene=out-of-range");
    expect(screen.getByRole("link", { name: "Not now" })).toBeTruthy();
    expect(screen.getByText(/^Type a height from/)).toBeTruthy();
  });

  it("after saving, shows the target it comes to", async () => {
    await renderAt("/mock/first-run?scene=target");
    expect(screen.getByText("2,119 kcal a day")).toBeTruthy();
    expect(screen.getByRole("button", { name: "How this is worked out" })).toBeTruthy();
  });
});

describe("settings", () => {
  it("offers to hide a meal type before deleting what is logged to it", async () => {
    await renderAt("/mock/settings/meal-types?scene=delete-entries");
    const sheet = screen.getByRole("dialog", { name: "Delete Pre-workout?" });
    const buttons = within(sheet)
      .getAllByRole("button")
      .map((b) => b.textContent);
    expect(buttons.indexOf("Hide it instead")).toBeLessThan(buttons.indexOf("Delete them too"));
    expect(within(sheet).getByText("14 entries are logged to it.")).toBeTruthy();
  });

  it("says a changed profile changes the target from today", async () => {
    await renderAt("/mock/settings/profile?scene=changed");
    expect(screen.getByText(/changes your energy target from today/)).toBeTruthy();
  });

  it("offers the usual direction back once a nutrient's is changed", async () => {
    await renderAt("/mock/settings/nutrients");
    expect(screen.queryByRole("button", { name: "Use the usual" })).toBeNull();
    // Fibre is both a switch (shown on Today) and a picker (how it is read).
    fireEvent.change(screen.getByRole("combobox", { name: "Fibre" }), {
      target: { value: "target" },
    });
    expect(screen.getByRole("button", { name: "Use the usual" })).toBeTruthy();
  });

  it("More leads to the Food and units settings", async () => {
    await renderAt("/mock/shell/more");
    expect(screen.getByRole("link", { name: "Water containers" }).getAttribute("href")).toBe(
      "/mock/settings/containers",
    );
  });
});
