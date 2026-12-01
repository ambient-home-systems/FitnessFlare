import { jordanInvitation } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { strings } from "../../strings";
import { AcceptInvitationScreen } from "./AcceptInvitationScreen";
import { SignInScreen } from "./SignInScreen";

// The screens hold an AppLink, which needs a router; a stand-in keeps these tests to the screen.
vi.mock("../../ui/AppLink", () => ({
  AppLink: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}));

afterEach(cleanup);

const noop = () => {};

function signIn(props: Partial<Parameters<typeof SignInScreen>[0]> = {}) {
  const handlers = {
    onPasskey: vi.fn(),
    onPassword: vi.fn(),
    onCode: vi.fn(),
    onStep: vi.fn(),
  };
  render(<SignInScreen step="credentials" {...handlers} {...props} />);
  return handlers;
}

describe("the sign-in screen", () => {
  it("offers the passkey before the password", () => {
    signIn();
    const buttons = screen.getAllByRole("button").map((button) => button.textContent);
    expect(buttons).toEqual([strings.signIn.passkey, strings.signIn.submit]);
  });

  it("hands over the email, trimmed, and the password as typed", () => {
    const { onPassword } = signIn();
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: " alex@example.com " } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: " secret words " } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(onPassword).toHaveBeenCalledWith("alex@example.com", " secret words ");
  });

  it("announces a problem, with words as well as colour", () => {
    signIn({ problem: "wrongPassword" });
    expect(screen.getByRole("alert").textContent).toBe(strings.signIn.problems.wrongPassword);
  });

  it("lets nothing be pressed while offline, and says why", () => {
    signIn({ offline: true });
    expect(screen.getByRole("status").textContent).toBe(strings.signIn.problems.offline);
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveProperty("disabled", true);
    }
  });

  it("shows what it is waiting for on the button pressed", () => {
    signIn({ busy: "passkey" });
    expect(screen.getByRole("button", { name: strings.signIn.passkeyBusy })).toHaveProperty(
      "disabled",
      true,
    );
  });

  it("asks for the app's code, or a backup code, after the password", () => {
    const { onCode, onStep } = signIn({ step: "code" });
    const code = screen.getByLabelText("Code");
    expect(code.getAttribute("autocomplete")).toBe("one-time-code");
    fireEvent.change(code, { target: { value: "123456" } });
    fireEvent.click(screen.getByRole("button", { name: "Verify" }));
    expect(onCode).toHaveBeenCalledWith("123456", "app");

    fireEvent.click(screen.getByRole("button", { name: strings.signIn.code.useBackup }));
    expect(onStep).toHaveBeenCalledWith("backup-code");
  });
});

describe("the accept-invitation screen", () => {
  const open = { kind: "open" as const, ...jordanInvitation };

  it("says who the invitation is for and until when, and does not let the address change", () => {
    render(
      <AcceptInvitationScreen
        invitation={open}
        onCreate={noop}
        onRetry={noop}
        signIn={{ to: "/" }}
      />,
    );
    expect(screen.getByText(strings.invitation.intro("jordan@example.com"))).toBeTruthy();
    expect(screen.getByText("The link works until 9 Nov 2026.")).toBeTruthy();
    expect(screen.queryByLabelText("Email")).toBeNull();
  });

  it("refuses a missing name and a short password at the fields, and sends nothing", () => {
    const onCreate = vi.fn();
    render(
      <AcceptInvitationScreen
        invitation={open}
        onCreate={onCreate}
        onRetry={noop}
        signIn={{ to: "/" }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "short" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByText(strings.invitation.problems.nameMissing)).toBeTruthy();
    const password = screen.getByLabelText("Password");
    expect(password.getAttribute("aria-invalid")).toBe("true");
    expect(
      document.getElementById(password.getAttribute("aria-describedby") ?? "")?.textContent,
    ).toBe(strings.invitation.problems.passwordShort);
  });

  it("hands over the name, the invitation's address and the password", () => {
    const onCreate = vi.fn();
    render(
      <AcceptInvitationScreen
        invitation={open}
        onCreate={onCreate}
        onRetry={noop}
        signIn={{ to: "/" }}
      />,
    );
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: " Jordan " } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long enough" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(onCreate).toHaveBeenCalledWith({
      name: "Jordan",
      email: "jordan@example.com",
      password: "long enough",
    });
  });

  it("asks for the address on an empty install, and checks it", () => {
    const onCreate = vi.fn();
    render(
      <AcceptInvitationScreen
        invitation={{ kind: "first-run" }}
        onCreate={onCreate}
        onRetry={noop}
        signIn={{ to: "/" }}
      />,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      strings.invitation.firstRunTitle,
    );
    fireEvent.change(screen.getByLabelText("Your name"), { target: { value: "Alex" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "not an address" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "long enough" } });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(onCreate).not.toHaveBeenCalled();
    expect(screen.getByText(strings.invitation.problems.emailInvalid)).toBeTruthy();
  });

  it("says plainly when the link cannot be used, with no form", () => {
    render(
      <AcceptInvitationScreen
        invitation={{ kind: "invalid" }}
        onCreate={noop}
        onRetry={noop}
        signIn={{ to: "/" }}
      />,
    );
    expect(screen.getByRole("alert").textContent).toContain(strings.invitation.invalid.title);
    expect(screen.queryByRole("button", { name: "Create account" })).toBeNull();
  });
});
