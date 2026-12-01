import { alexProfiles } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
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
const [alex, robin, sam] = alexProfiles as [
  (typeof alexProfiles)[number],
  (typeof alexProfiles)[number],
  (typeof alexProfiles)[number],
];

function shell(currentId: string, onSwitchProfile = vi.fn()) {
  render(
    <AppShell
      place="today"
      title="Today"
      me={{ profiles: alexProfiles, currentId }}
      onSwitchProfile={onSwitchProfile}
      links={links}
    >
      <p>Page</p>
    </AppShell>,
  );
  return onSwitchProfile;
}

describe("the shell", () => {
  it("names the five places, marks the current one, and names the Log button", () => {
    shell(alex.id);
    const nav = screen.getByRole("navigation", { name: "Main" });
    const names = within(nav)
      .getAllByRole("link")
      .map((link) => link.getAttribute("aria-label") ?? link.textContent);
    expect(names).toEqual(["Today", "Foods", "Log food", "Goals", "More"]);
    expect(within(nav).getByRole("link", { name: "Today" }).getAttribute("aria-current")).toBe(
      "page",
    );
  });

  it("says whose profile is open in the initial's name, and shows no band on one's own", () => {
    shell(alex.id);
    expect(screen.getByRole("button", { name: "Viewing Alex. Switch profile" })).toBeTruthy();
    expect(screen.queryByText(/You are viewing/)).toBeNull();
  });

  it("says when someone else's profile is open and read only, and takes Log away", () => {
    const onSwitch = shell(sam.id);
    expect(screen.getByText(strings.shell.viewing.readOnly("Sam"))).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.shell.logReadOnly })).toHaveProperty(
      "disabled",
      true,
    );
    fireEvent.click(screen.getByRole("button", { name: "Back to mine" }));
    expect(onSwitch).toHaveBeenCalledWith(alex.id);
  });

  it("keeps Log on a profile the member may log in", () => {
    shell(robin.id);
    expect(screen.getByText(strings.shell.viewing.canLog("Robin"))).toBeTruthy();
    expect(screen.getByRole("link", { name: "Log food" })).toBeTruthy();
  });

  it("lists the profiles in the switcher, own first, with what may be done in each", () => {
    const onSwitch = shell(robin.id);
    fireEvent.click(screen.getByRole("button", { name: "Viewing Robin. Switch profile" }));
    const dialog = screen.getByRole("dialog", { name: "Profiles" });
    const rows = within(dialog)
      .getAllByRole("button")
      .filter((button) => button.getAttribute("aria-label") !== "Close")
      .map((button) => button.textContent);
    expect(rows).toEqual([
      "AAlexYour profile",
      "RRobinYou can log hereShowing now",
      "SSamRead only",
    ]);
    fireEvent.click(within(dialog).getByRole("button", { name: /^Sam/ }));
    expect(onSwitch).toHaveBeenCalledWith(sam.id);
  });

  it("offers to sign in again once the session has ended", () => {
    render(
      <AppShell
        place="more"
        title="More"
        me="loading"
        onSwitchProfile={noopFn}
        links={links}
        signInAgain="/sign-in"
      >
        <p>Page</p>
      </AppShell>,
    );
    expect(screen.getByRole("link", { name: "Sign in again" }).getAttribute("href")).toBe(
      "/sign-in",
    );
    expect(screen.getByText(strings.shell.profileLoading)).toBeTruthy();
  });
});

function noopFn() {}
