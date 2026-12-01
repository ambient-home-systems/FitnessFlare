import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import { PasskeysScreen } from "./PasskeysScreen";
import { setupKey, TotpSetupScreen } from "./TotpSetupScreen";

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
