import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../strings";
import type { Target } from "../ui/AppLink";
import { AppShell } from "./AppShell";
import { PLACES, type Place } from "./nav";

// A stand-in for the router's link: the shell's own behaviour is what is tested here.
vi.mock("../ui/AppLink", () => ({
  AppLink: ({ link, children, ...rest }: { link: Target; children: ReactNode }) => (
    <a href={link.to} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const links = Object.fromEntries(PLACES.map((place) => [place, { to: `/${place}` }])) as Record<
  Place,
  Target
>;

describe("the shell", () => {
  it("names the five places, marks the current one, and names the Log button", () => {
    render(
      <AppShell place="today" title="Today" me={{ name: "Alex" }} links={links}>
        <p>Page</p>
      </AppShell>,
    );
    const nav = screen.getByRole("navigation", { name: "Main" });
    const names = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("aria-label") ?? link.textContent);
    expect(names).toEqual(["Today", "Foods", "Log food", "Goals", "More"]);
    expect(within(nav).getByRole("link", { name: "Today" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("shows only the signed-in member: their initial leads to their account, and nothing switches profile", () => {
    render(
      <AppShell place="today" title="Today" me={{ name: "Alex" }} links={links}>
        <p>Page</p>
      </AppShell>,
    );
    expect(
      screen.getByRole("link", { name: "Signed in as Alex. Account" }).getAttribute("href"),
    ).toBe("/more");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(/viewing/i)).toBeNull();
  });

  it("offers to sign in again once the session has ended", () => {
    render(
      <AppShell place="more" title="More" me="loading" links={links} signInAgain="/sign-in">
        <p>Page</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: "Sign in again" }).getAttribute("href")).toBe(
      "/sign-in",
    );
    expect(screen.getByText(strings.shell.profileLoading)).toBeTruthy();
  });
});
