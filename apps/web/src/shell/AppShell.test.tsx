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

  it("names who made a reset link for the member, on the member's own day, and leads to the list", () => {
    render(
      <AppShell
        place="today"
        title="Today"
        me={{ name: "Sam" }}
        links={links}
        resetNotice={{
          madeBy: "Robin",
          // 23:30 in London is already the next day in Auckland.
          madeAt: "2026-11-02T23:30:00.000Z",
          timeZone: "Pacific/Auckland",
          link: { to: "/more/password-resets" },
        }}
      >
        <p>Page</p>
      </AppShell>,
    );
    expect(
      screen.getByText("Robin made a link to reset your password on 3 Nov 2026."),
    ).toBeTruthy();
    expect(
      screen.getByRole("link", { name: strings.passwordResets.review }).getAttribute("href"),
    ).toBe("/more/password-resets");
  });

  it("says so when whoever made the link is no longer in the household", () => {
    render(
      <AppShell
        place="today"
        title="Today"
        me={{ name: "Sam" }}
        links={links}
        resetNotice={{
          madeBy: null,
          madeAt: "2026-11-02T09:00:00.000Z",
          timeZone: "Europe/London",
          link: { to: "/more/password-resets" },
        }}
      >
        <p>Page</p>
      </AppShell>,
    );
    expect(
      screen.getByText(
        "Someone no longer in the household made a link to reset your password on 2 Nov 2026.",
      ),
    ).toBeTruthy();
  });

  describe("Training or Foods in the second place (T3.12)", () => {
    const names = () =>
      within(screen.getByRole("navigation", { name: "Main" }))
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label") ?? link.textContent);
    const current = (name: string) =>
      within(screen.getByRole("navigation", { name: "Main" }))
        .getByRole("link", { name })
        .getAttribute("aria-current");

    it("draws Training in Foods' place when given, and a Foods screen is inside More", () => {
      render(
        <AppShell
          place="foods"
          title="Foods"
          me={{ name: "Alex" }}
          links={links}
          trends={{ to: "/trends" }}
          training={{ to: "/training" }}
        >
          <p>Page</p>
        </AppShell>,
      );
      expect(names()).toEqual(["Today", "Training", "Log food", "Trends", "More"]);
      expect(current("More")).toBe("page");
    });

    it("keeps Foods without it, and a Training screen is inside More", () => {
      render(
        <AppShell
          place="training"
          title="Training"
          me={{ name: "Alex" }}
          links={links}
          trends={{ to: "/trends" }}
        >
          <p>Page</p>
        </AppShell>,
      );
      expect(names()).toEqual(["Today", "Foods", "Log food", "Trends", "More"]);
      expect(current("More")).toBe("page");
      expect(current("Foods")).toBeNull();
    });
  });
});
