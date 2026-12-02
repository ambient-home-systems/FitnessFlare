import { cleanup, fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderAt } from "../../test-utils";

afterEach(cleanup);

describe("the food providers' settings", () => {
  it("say a key is saved by its last four characters, and never show it", async () => {
    await renderAt("/mock/providers");
    expect(screen.getByText("A key is saved, ending Q7mX.")).toBeTruthy();
    expect((screen.getByLabelText("New key") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("New key") as HTMLInputElement).type).toBe("password");
    expect(screen.getByRole("button", { name: "Remove the key" })).toBeTruthy();
  });

  it("refuse something that is not a key before sending it", async () => {
    await renderAt("/mock/providers?scene=none");
    fireEvent.change(screen.getByLabelText("New key"), { target: { value: "not a key" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByText(/That is not a FoodData Central key/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Remove the key" })).toBeNull();
  });

  it("say when a saved key cannot be read", async () => {
    await renderAt("/mock/providers?scene=unreadable");
    expect(
      screen.getByText(/cannot be read since the install's sign-in secret changed/),
    ).toBeTruthy();
  });

  it("are reached from More, beside the household", async () => {
    await renderAt("/mock/shell/more");
    expect(screen.getByRole("link", { name: "Food providers" }).getAttribute("href")).toBe(
      "/mock/providers",
    );
  });
});
