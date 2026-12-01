import type { Invitation, Member } from "@fitnessflare/schema";
import { alex, FIXTURE_TIME, robin, sam } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import { HouseholdScreen } from "./HouseholdScreen";
import { InviteScreen } from "./InviteScreen";
import { MemberScreen } from "./MemberScreen";
import { grantableRoles, mayManage, whyNot } from "./roles";

// The screens hold an AppLink, which needs a router; a stand-in keeps these tests to the screens.
vi.mock("../../ui/AppLink", () => ({
  AppLink: ({ children, link, ...rest }: { children: ReactNode; link: { to: string } }) => (
    <a href={link.to} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const viewer = (member: Member) => ({ id: member.id, role: member.role });
const casey: Member = { ...sam, id: "casey", displayName: "Casey", status: "disabled" };
const invitation = (email: string, expiresAt: string): Invitation => ({
  id: email,
  email,
  role: "member",
  invitedByMemberId: alex.id,
  expiresAt,
  createdAt: FIXTURE_TIME,
});

describe("who may manage whom, as the admin routes decide", () => {
  it("lets the owner manage admins and members, an admin members only, and nobody themself", () => {
    expect(mayManage(viewer(alex), robin)).toBe(true);
    expect(mayManage(viewer(alex), sam)).toBe(true);
    expect(mayManage(viewer(robin), sam)).toBe(true);
    expect(mayManage(viewer(robin), alex)).toBe(false);
    expect(mayManage(viewer(robin), { ...robin, id: "another admin" })).toBe(false);
    expect(mayManage(viewer(alex), alex)).toBe(false);
    expect(whyNot(viewer(alex), alex)).toBe("self");
    expect(whyNot(viewer(robin), alex)).toBe("owner");
    expect(whyNot(viewer(robin), { ...robin, id: "another admin" })).toBe("peer");
    expect(grantableRoles("owner")).toEqual(["member", "admin"]);
    expect(grantableRoles("admin")).toEqual(["member"]);
  });
});

describe("the household screen", () => {
  const noop = () => {};
  const links = { invite: { to: "/invite" }, member: (id: string) => ({ to: `/m/${id}` }) };

  it("lists each member with their role, marks you and a turned-off sign-in, and says it shows no data", () => {
    render(
      <HouseholdScreen
        viewer={viewer(alex)}
        household={{ members: [alex, robin, casey], invitations: [] }}
        now={FIXTURE_TIME}
        links={links}
        onWithdraw={noop}
        onRetry={noop}
      />,
    );
    expect(screen.getByText(strings.household.intro)).toBeTruthy();
    const members = screen.getByRole("list", { name: strings.household.membersTitle });
    const rows = within(members).getAllByRole("link");
    // Each row is named by what it shows, so voice control can say it.
    expect(rows.map((row) => row.textContent)).toEqual([
      `Alex ${strings.household.you}alex@example.comOwner`,
      "Robinrobin@example.comAdmin",
      `Caseysam@example.com${strings.household.turnedOff}Member`,
    ]);
    expect(within(rows[0] as HTMLElement).getByText(strings.household.you)).toBeTruthy();
    expect(within(rows[2] as HTMLElement).getByText(strings.household.turnedOff)).toBeTruthy();
    expect(screen.getByText(strings.household.noInvitations)).toBeTruthy();
  });

  it("tells a waiting invitation from an expired one, and withdraws either", () => {
    const onWithdraw = vi.fn();
    render(
      <HouseholdScreen
        viewer={viewer(alex)}
        household={{
          members: [alex],
          invitations: [
            invitation("jordan@example.com", "2026-11-09T12:00:00.000Z"),
            invitation("taylor@example.com", "2026-11-01T12:00:00.000Z"),
          ],
        }}
        now={FIXTURE_TIME}
        links={links}
        onWithdraw={onWithdraw}
        onRetry={noop}
      />,
    );
    expect(screen.getByText(/Works until 9 Nov 2026/)).toBeTruthy();
    expect(screen.getByText(/Expired 1 Nov 2026/)).toBeTruthy();
    fireEvent.click(
      screen.getByRole("button", { name: strings.household.withdrawFor("taylor@example.com") }),
    );
    expect(onWithdraw).toHaveBeenCalledWith("taylor@example.com");
  });
});

describe("the invite screen", () => {
  const done = { to: "/household" };

  it("lets the owner choose a role, and hands over the address as stored", () => {
    const onCreate = vi.fn();
    render(<InviteScreen viewerRole="owner" onCreate={onCreate} onAnother={vi.fn()} done={done} />);
    fireEvent.change(screen.getByLabelText(strings.invite.email), {
      target: { value: " Jordan@Example.com " },
    });
    fireEvent.click(screen.getByRole("radio", { name: /Admin/ }));
    fireEvent.click(screen.getByRole("button", { name: strings.invite.create }));
    expect(onCreate).toHaveBeenCalledWith({ email: "jordan@example.com", role: "admin" });
  });

  it("offers an admin no role to choose, and says why", () => {
    render(<InviteScreen viewerRole="admin" onCreate={vi.fn()} onAnother={vi.fn()} done={done} />);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(screen.getByText(strings.invite.memberOnly)).toBeTruthy();
  });

  it("refuses an address that is not one, at the field", () => {
    const onCreate = vi.fn();
    render(<InviteScreen viewerRole="owner" onCreate={onCreate} onAnother={vi.fn()} done={done} />);
    fireEvent.change(screen.getByLabelText(strings.invite.email), {
      target: { value: "jordan at example" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.invite.create }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByText(strings.invite.problems.emailInvalid)).toBeTruthy();
  });

  it("shows the link to send, and copies it", () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(
      <InviteScreen
        viewerRole="owner"
        made={{
          email: "jordan@example.com",
          link: "https://app.example.com/invitation#token",
          expiresAt: "2026-11-09T12:00:00.000Z",
        }}
        onCreate={vi.fn()}
        onAnother={vi.fn()}
        done={done}
      />,
    );
    expect(screen.getByText("https://app.example.com/invitation#token")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.share.copy }));
    expect(writeText).toHaveBeenCalledWith("https://app.example.com/invitation#token");
  });
});

describe("a member's sign-in", () => {
  const handlers = () => ({
    onResetLink: vi.fn(),
    onRole: vi.fn(),
    onTurnOff: vi.fn(),
    onConfirmOff: vi.fn(),
    onCancelOff: vi.fn(),
    onTurnOn: vi.fn(),
    onRetry: vi.fn(),
  });

  it("offers the owner a reset link, a change of role and turning sign-in off", () => {
    const on = handlers();
    render(<MemberScreen viewer={viewer(alex)} member={sam} {...on} />);
    fireEvent.click(screen.getByRole("button", { name: strings.member.makeAdmin }));
    expect(on.onRole).toHaveBeenCalledWith("admin");
    fireEvent.click(screen.getByRole("button", { name: strings.member.resetLink }));
    expect(on.onResetLink).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: strings.member.turnOff }));
    expect(on.onTurnOff).toHaveBeenCalled();
  });

  it("offers an admin no change of role", () => {
    render(<MemberScreen viewer={viewer(robin)} member={sam} {...handlers()} />);
    expect(screen.queryByRole("button", { name: strings.member.makeAdmin })).toBeNull();
    expect(screen.getByRole("button", { name: strings.member.resetLink })).toBeTruthy();
  });

  it("asks before turning sign-in off", () => {
    const on = handlers();
    render(<MemberScreen viewer={viewer(alex)} member={sam} confirmingOff {...on} />);
    expect(screen.getByText(strings.member.confirmOff.title("Sam"))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.member.confirmOff.confirm }));
    expect(on.onConfirmOff).toHaveBeenCalled();
  });

  it("offers turning a turned-off sign-in back on, and no reset link", () => {
    const on = handlers();
    render(<MemberScreen viewer={viewer(alex)} member={casey} {...on} />);
    expect(screen.queryByRole("button", { name: strings.member.resetLink })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: strings.member.turnOn }));
    expect(on.onTurnOn).toHaveBeenCalled();
  });

  it.each([
    [alex, alex, strings.member.cannotManage.self],
    [robin, alex, strings.member.cannotManage.owner],
    [robin, { ...robin, id: "another admin" }, strings.member.cannotManage.peer],
  ])("offers nothing it may not do, and says why", (who, member, why) => {
    render(<MemberScreen viewer={viewer(who)} member={member} {...handlers()} />);
    expect(screen.getByText(why)).toBeTruthy();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });
});
