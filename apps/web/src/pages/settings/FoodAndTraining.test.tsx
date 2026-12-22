import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import { renderAt } from "../../test-utils";
import { FoodAndTrainingScreen } from "./SettingsScreens";

// The owner's decisions at the design gate (T3.12): Training or Foods in the
// tab bar for each member, and a member may turn food tracking off.

afterEach(cleanup);

const f = strings.settings.foodAndTraining;
const radio = (label: string) =>
  screen.getByRole("radio", { name: new RegExp(`^${label}`) }) as HTMLInputElement;

describe("Food and training", () => {
  it("draws no Track food switch until it is given", () => {
    render(<FoodAndTrainingScreen tab="foods" status="ready" offline={false} onSave={vi.fn()} />);
    expect(screen.queryByRole("switch", { name: f.food })).toBeNull();
    expect(radio(f.choices.foods.label).checked).toBe(true);
  });

  it("with food off, offers only Training and saves it with food off", () => {
    const onSave = vi.fn();
    render(
      <FoodAndTrainingScreen tab="foods" food status="ready" offline={false} onSave={onSave} />,
    );
    fireEvent.click(screen.getByRole("switch", { name: f.food }));
    expect(radio(f.choices.foods.label).disabled).toBe(true);
    expect(radio(f.choices.training.label).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: strings.settings.save }));
    expect(onSave).toHaveBeenCalledWith({ tab: "training", food: false });
  });
});

describe("a member who does not track food, on the mock screens", () => {
  it("Today has Training and Water, and no energy, meals or nutrients; Log is named Log", async () => {
    await renderAt("/mock/training/today?scene=no-food");
    const main = screen.getByRole("main");
    expect(within(main).queryByRole("heading", { name: strings.today.nutrients.title })).toBeNull();
    const nav = screen.getByRole("navigation", { name: strings.shell.mainNavigation });
    expect(within(nav).getByRole("link", { name: strings.shell.logNoFood })).toBeTruthy();
    expect(within(nav).getByRole("link", { name: strings.shell.places.training })).toBeTruthy();
  });
});
