// The sign-in spike's page (T0.6): every step of the sign-in library that the
// spike checks, one button each, for the end-to-end run in Chromium and for
// the owner's check on an iPhone. Not one of the app's screens: it builds its
// page with the DOM, fetches nothing but the library's own routes, and T0.12
// deletes it.

import { passkeyClient } from "@better-auth/passkey/client";
import { createAuthClient } from "better-auth/client";
import { twoFactorClient } from "better-auth/client/plugins";
import { spikeStrings as s } from "../strings/spike";

const client = createAuthClient({
  basePath: "/api/v1/auth",
  plugins: [passkeyClient(), twoFactorClient()],
});

type Outcome = { error?: { message?: string; status?: number } | null } | undefined | null;

const root = document.getElementById("spike");
if (!root) throw new Error("Missing #spike element");

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function field(label: string, input: HTMLInputElement) {
  return element("label", {}, label, input);
}

const email = element("input", { id: "email", type: "email", autocomplete: "username webauthn" });
const password = element("input", {
  id: "password",
  type: "password",
  autocomplete: "current-password",
});
const name = element("input", { id: "name", type: "text", autocomplete: "name" });
const code = element("input", {
  id: "code",
  inputMode: "numeric",
  autocomplete: "one-time-code",
  pattern: "[0-9]*",
});
const status = element("p", { id: "status" }, s.signedOut);
const totpSetup = element("div", { id: "totp-setup", hidden: true });
const log = element("ol", { id: "log" });

function button(id: string, label: string, action: () => Promise<void>) {
  const node = element("button", { id, type: "button" }, label);
  node.addEventListener("click", () => {
    void action();
  });
  return node;
}

/** Runs one step, times it, and writes the outcome to the log. */
async function step(label: string, run: () => Promise<Outcome>, detail = (_r: Outcome) => "") {
  const started = performance.now();
  let outcome: string;
  let extra: string;
  try {
    const result = await run();
    const error = result?.error;
    outcome = error ? s.failed : s.ok;
    extra = error ? `${error.status ?? ""} ${error.message ?? ""}`.trim() : detail(result);
  } catch (thrown) {
    outcome = s.failed;
    extra = thrown instanceof Error ? thrown.message : String(thrown);
  }
  const ms = Math.round(performance.now() - started);
  const line = element("li", {}, s.step(label, outcome, ms, extra));
  line.dataset.outcome = outcome;
  log.prepend(line);
  await refresh();
}

async function refresh() {
  const { data } = await client.getSession();
  const user = data?.user as { email: string; twoFactorEnabled?: boolean | null } | undefined;
  status.textContent = user
    ? [s.signedInAs(user.email), user.twoFactorEnabled ? s.twoFactorOn : ""]
        .filter(Boolean)
        .join(" · ")
    : s.signedOut;
  status.dataset.email = user?.email ?? "";
}

root.append(
  element("h1", {}, s.title),
  element("p", {}, s.intro),
  status,
  element(
    "fieldset",
    {},
    element("legend", {}, s.account),
    field(s.email, email),
    field(s.password, password),
    field(s.name, name),
    button("sign-up", s.signUp, () =>
      step(s.signUp, () =>
        client.signUp.email({ email: email.value, password: password.value, name: name.value }),
      ),
    ),
    button("sign-in", s.signIn, () =>
      step(
        s.signIn,
        () => client.signIn.email({ email: email.value, password: password.value }),
        (result) =>
          (result as { data?: { twoFactorRedirect?: boolean } }).data?.twoFactorRedirect
            ? s.codeNeeded
            : "",
      ),
    ),
  ),
  element(
    "fieldset",
    {},
    element("legend", {}, s.passkeys),
    button("add-passkey", s.addPasskey, () =>
      step(s.addPasskey, () => client.passkey.addPasskey({ name: navigator.platform || "device" })),
    ),
    button("sign-in-passkey", s.signInWithPasskey, () =>
      step(s.signInWithPasskey, () => client.signIn.passkey()),
    ),
  ),
  element(
    "fieldset",
    {},
    element("legend", {}, s.totp),
    button("enable-totp", s.enableTotp, () =>
      step(s.enableTotp, async () => {
        const result = await client.twoFactor.enable({ password: password.value });
        if (result.data && "totpURI" in result.data) {
          const { totpURI, backupCodes } = result.data;
          totpSetup.replaceChildren(
            element("a", { className: "button", href: totpURI }, s.totpLink),
            element("p", {}, totpURI),
            element("p", {}, s.backupCodes),
            element("p", { id: "backup-codes" }, backupCodes.join(" ")),
          );
          totpSetup.hidden = false;
        }
        return result;
      }),
    ),
    field(s.code, code),
    button("check-code", s.checkCode, () =>
      step(s.checkCode, () => client.twoFactor.verifyTotp({ code: code.value.trim() })),
    ),
    totpSetup,
  ),
  button("sign-out", s.signOut, () => step(s.signOut, () => client.signOut())),
  element("h2", {}, s.log),
  log,
);

void refresh();
