import { createHmac, randomBytes, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import {
  type APIRequestContext,
  type BrowserContext,
  expect,
  type Page,
  request,
} from "@playwright/test";

// Everything here is invented for the run. Addresses are at example.com.

/** The owner, made by owner.setup.ts on the empty install. */
export const OWNER = {
  name: "Alex",
  email: "alex@example.com",
  password: "correct horse battery staple",
};

/** A new address for each run and browser, so the specs can share one database. */
export function newAddress(name: string, browserName: string): string {
  return `${name}-${browserName}-${randomUUID().slice(0, 8)}@example.com`;
}

/** A UUIDv7, as the API wants for an ID a client makes. */
export function uuidv7(): string {
  const bytes = randomBytes(16);
  const now = BigInt(Date.now());
  for (let i = 0; i < 6; i++) bytes[i] = Number((now >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** A request context signed in as someone, as the app's own page would be. */
export async function signedInApi(
  baseURL: string,
  who: { email: string; password: string },
  clientAddress: string,
): Promise<APIRequestContext> {
  // The sign-in library accepts writes from the app's own origin only.
  const api = await request.newContext({
    baseURL,
    extraHTTPHeaders: { Origin: baseURL, "CF-Connecting-IP": clientAddress },
  });
  const response = await api.post("/api/v1/auth/sign-in/email", {
    data: { email: who.email, password: who.password },
  });
  expect(response.status(), await response.text()).toBe(200);
  return api;
}

/** Has the owner invite an address, and answers the link to hand over. */
export async function invite(
  baseURL: string,
  email: string,
  clientAddress: string,
): Promise<string> {
  const owner = await signedInApi(baseURL, OWNER, clientAddress);
  try {
    const response = await owner.post("/api/v1/admin/invitations", {
      data: { id: uuidv7(), email, role: "member" },
    });
    expect(response.status(), await response.text()).toBe(201);
    const { link } = (await response.json()) as { link: string };
    expect(link.startsWith(`${baseURL}/invitation#`)).toBe(true);
    return link;
  } finally {
    await owner.dispose();
  }
}

/** Accepts an invitation through the app and puts off the passkey, ending on Today. */
export async function acceptInvitation(
  page: Page,
  link: string,
  member: { name: string; email: string; password: string },
  then: "add passkey" | "not now" = "not now",
): Promise<void> {
  await page.goto(link);
  await expect(
    page.getByText(`This invitation is for ${member.email}.`, { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Your name").fill(member.name);
  await page.getByLabel("Password").fill(member.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/welcome\/passkey$/);
  await expect(page.getByRole("heading", { level: 1, name: "Add a passkey" })).toBeVisible();
  if (then === "not now") {
    await page.getByRole("button", { name: "Not now" }).click();
    await skipProfile(page);
    // Today drawn, not only its address: going elsewhere sooner races the app's own move there.
    await expectToday(page);
  }
}

/** Opens More from the tab bar and checks who is signed in. */
export async function openMore(page: Page, name: string): Promise<void> {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "More" }).click();
  await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
}

/** Signs out from More, ending on the sign-in screen. */
export async function signOut(page: Page, name: string): Promise<void> {
  await openMore(page, name);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/sign-in$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
}

/** The first-run profile, offered once after the passkey prompt (T1.19), put off. */
export async function skipProfile(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/welcome\/profile$/);
  await expect(page.getByRole("heading", { level: 1, name: "About you" })).toBeVisible();
  await page.getByRole("link", { name: "Not now" }).click();
}

export async function expectToday(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
}

/** The session cookie, so a test can check signing out removed it. */
export async function sessionCookie(context: BrowserContext) {
  return (await context.cookies()).find((cookie) => cookie.name.endsWith("session_token"));
}

function base32(text: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of text.replace(/=+$/, "").toUpperCase()) {
    const value = alphabet.indexOf(char);
    if (value === -1) throw new Error(`Not base32: ${char}`);
    bits += value.toString(2).padStart(5, "0");
  }
  const bytes: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8)
    bytes.push(Number.parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}

/**
 * The code an authenticator app would show now for an `otpauth://` address:
 * RFC 6238 with its defaults (SHA-1, 6 digits, 30 seconds), as the sign-in
 * library uses them.
 */
export function totpCode(otpauth: string, at: number = Date.now()): string {
  const secret = new URL(otpauth).searchParams.get("secret");
  if (!secret) throw new Error("No secret in the address");
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 1000 / 30)));
  const digest = createHmac("sha1", base32(secret)).update(counter).digest();
  const offset = (digest[digest.length - 1] ?? 0) & 0x0f;
  const value = digest.readUInt32BE(offset) & 0x7fffffff;
  return String(value % 1_000_000).padStart(6, "0");
}

/** Findings that would stop someone using the screen. */
export async function blocking(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact,
      // Where each is, what it is and why, so a failure in CI can be read from its log alone.
      nodes: violation.nodes.map((node) =>
        [node.target.join(" "), node.html.slice(0, 240), node.failureSummary ?? ""].join(" | "),
      ),
    }));
}

/**
 * Signs in with an email and password through the sign-in screen, ending on
 * Today. Opens the screen unless the page is already on its way there.
 */
export async function signInWithPassword(
  page: Page,
  who: { email: string; password: string },
  open = true,
): Promise<void> {
  if (open) await page.goto("/sign-in");
  await expect(page.getByRole("heading", { level: 1, name: "Sign in" })).toBeVisible();
  await page.getByLabel("Email").fill(who.email);
  await page.getByLabel("Password").fill(who.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expectToday(page);
}

/**
 * The query cache the app keeps on the phone, as JSON text (T3.8: in
 * IndexedDB's `cache` store, under `fitnessflare:cache`), or "" when none.
 */
export async function savedCopy(page: Page): Promise<string> {
  return page.evaluate(
    () =>
      new Promise<string>((resolve) => {
        const request = indexedDB.open("fitnessflare");
        request.onerror = () => resolve("");
        request.onsuccess = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains("cache")) {
            db.close();
            resolve("");
            return;
          }
          const read = db.transaction("cache").objectStore("cache").get("fitnessflare:cache");
          read.onsuccess = () => {
            db.close();
            resolve(typeof read.result === "string" ? read.result : "");
          };
          read.onerror = () => {
            db.close();
            resolve("");
          };
        };
      }),
  );
}
