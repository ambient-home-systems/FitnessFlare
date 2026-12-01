import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import type { Target } from "../../ui/AppLink";
import { MoreScreen } from "./MoreScreen";
import { PasskeysScreen } from "./PasskeysScreen";
import { PasswordResetsScreen } from "./PasswordResetsScreen";
import { setupKey, TotpSetupScreen } from "./TotpSetupScreen";

// A stand-in for the router's link: More's own behaviour is what is tested here.
vi.mock("../../ui/AppLink", () => ({
  AppLink: ({ link, children, ...rest }: { link: Target; children: ReactNode }) => (
    <a href={link.to} {...rest}>
      {children}
    </a>
  ),
}));

afterEach(cleanup);

const noop = () => {};
const handlers = { onAdd: noop, onNotNow: noop, onContinue: noop, onRetry: noop };

describe("the passkeys screen", () => {
  it("after signing up, asks once and can be put off", () => {
    const onNotNow = vi.fn();
    render(
      <PasskeysScreen context="after-sign-up" passkeys={[]} {...handlers} onNotNow={onNotNow} />,
    );
    expect(screen.getByRole("button", { name: strings.passkeys.add })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: strings.passkeys.notNow }));
    expect(onNotNow).toHaveBeenCalled();
  });

  it("lists the member's passkeys with the day each was added", () => {
    render(
      <PasskeysScreen
        context="settings"
        passkeys={[{ id: "1", name: null, createdAt: "2026-11-02T12:00:00.000Z" }]}
        {...handlers}
      />,
    );
    expect(screen.getByText(strings.passkeys.unnamed)).toBeTruthy();
    expect(screen.getByText("Added 2 Nov 2026")).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.passkeys.addAnother })).toBeTruthy();
  });

  it("reminds a member with only a password, and blocks nothing", () => {
    render(<PasskeysScreen context="settings" passkeys={[]} remind {...handlers} />);
    expect(screen.getByText(strings.passkeys.reminder)).toBeTruthy();
    expect(screen.getByRole("button", { name: strings.passkeys.add })).toHaveProperty(
      "disabled",
      false,
    );
  });

  it("cannot add a passkey where the browser cannot make one, and says why", () => {
    render(
      <PasskeysScreen context="after-sign-up" passkeys={[]} problem="unsupported" {...handlers} />,
    );
    expect(screen.getByRole("alert").textContent).toBe(strings.passkeys.problems.unsupported);
    expect(screen.getByRole("button", { name: strings.passkeys.add })).toHaveProperty(
      "disabled",
      true,
    );
  });
});

describe("the authenticator app screen", () => {
  const uri =
    "otpauth://totp/FitnessFlare:alex%40example.com?secret=ABCDEFGHIJKLMNOP&issuer=FitnessFlare";
  const totp = {
    onPassword: noop,
    onCode: noop,
    onSaved: noop,
    onTurnOff: noop,
  };

  it("reads the setup key out of the address, in groups of four", () => {
    expect(setupKey(uri)).toBe("ABCD EFGH IJKL MNOP");
    expect(setupKey("not an address")).toBe("");
  });

  it("leads with a link that opens the app on the same phone, then the key", () => {
    render(<TotpSetupScreen step="setup" totpUri={uri} {...totp} />);
    expect(
      screen.getByRole("link", { name: strings.twoFactor.setup.open }).getAttribute("href"),
    ).toBe(uri);
    expect(screen.getByText("ABCD EFGH IJKL MNOP")).toBeTruthy();
  });

  it("hands over the first code", () => {
    const onCode = vi.fn();
    render(<TotpSetupScreen step="setup" totpUri={uri} {...totp} onCode={onCode} />);
    fireEvent.change(screen.getByLabelText(strings.twoFactor.setup.codeLabel), {
      target: { value: "654321" },
    });
    fireEvent.click(screen.getByRole("button", { name: strings.twoFactor.setup.submit }));
    expect(onCode).toHaveBeenCalledWith("654321");
  });

  it("shows every backup code", () => {
    render(
      <TotpSetupScreen step="backup" backupCodes={["aaaaa-bbbbb", "ccccc-ddddd"]} {...totp} />,
    );
    const list = screen.getByRole("list", { name: strings.twoFactor.backup.listLabel });
    expect(list.textContent).toBe("aaaaa-bbbbbccccc-ddddd");
  });
});

const resets = [
  {
    id: "00000000-0000-7000-8000-510000000002",
    madeBy: "Robin",
    madeAt: "2026-11-02T09:41:00.000Z",
  },
  { id: "00000000-0000-7000-8000-510000000001", madeBy: null, madeAt: "2026-10-20T18:05:00.000Z" },
];

describe("the password resets screen", () => {
  it("lists every link, who made it and when, in the member's time zone", () => {
    render(
      <PasswordResetsScreen
        resets={resets}
        timeZone="America/New_York"
        acknowledged={false}
        onSeen={noop}
      />,
    );
    const list = screen.getByRole("list", { name: strings.passwordResets.listTitle });
    expect(list.textContent).toContain("Made by Robin");
    expect(list.textContent).toContain("2 Nov 2026, 04:41");
    expect(list.textContent).toContain("Made by someone no longer in the household");
    expect(list.textContent).toContain("20 Oct 2026, 14:05");
    expect(screen.getByText(strings.passwordResets.notYou.body)).toBeTruthy();
  });

  it("hides the band on this phone with Got it, and offers no way to remove a link", () => {
    const onSeen = vi.fn();
    render(
      <PasswordResetsScreen resets={resets} timeZone="UTC" acknowledged={false} onSeen={onSeen} />,
    );
    fireEvent.click(screen.getByRole("button", { name: strings.passwordResets.seen }));
    expect(onSeen).toHaveBeenCalled();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });

  it("once Got it was pressed, says so, and still lists every link", () => {
    render(<PasswordResetsScreen resets={resets} timeZone="UTC" acknowledged onSeen={noop} />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(strings.passwordResets.seenDone);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("says plainly when nobody has made one", () => {
    render(<PasswordResetsScreen resets={[]} timeZone="UTC" acknowledged onSeen={noop} />);
    expect(screen.getByText(strings.passwordResets.none)).toBeTruthy();
    expect(screen.queryByText(strings.passwordResets.notYou.title)).toBeNull();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("More's row for password resets", () => {
  const moreLinks = { passkeys: { to: "/a" }, twoFactor: { to: "/b" } };

  it("shows how many links were made in the last 30 days", () => {
    render(
      <MoreScreen
        name="Sam"
        email="sam@example.com"
        passkeyCount={0}
        totpOn={false}
        resetCount={2}
        links={{ ...moreLinks, passwordResets: { to: "/c" } }}
        onSignOut={noop}
      />,
    );
    expect(screen.getByText(strings.more.passwordResets)).toBeTruthy();
    expect(screen.getByText("2 in 30 days")).toBeTruthy();
  });

  it("is not shown until its page passes the way there", () => {
    render(
      <MoreScreen
        name="Sam"
        email="sam@example.com"
        passkeyCount={0}
        totpOn={false}
        links={moreLinks}
        onSignOut={noop}
      />,
    );
    expect(screen.queryByText(strings.more.passwordResets)).toBeNull();
  });
});
