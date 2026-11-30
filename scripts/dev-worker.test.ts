// `pnpm dev:worker` passes the dev sign-in settings from `.dev.vars` as `--var`
// flags, because Wrangler drops every name outside `secrets.required`.

import { describe, expect, it } from "vitest";
import { localVarArgs } from "./dev-worker.mjs";

describe("localVarArgs", () => {
  it("passes the dev sign-in settings and nothing else", () => {
    const text = [
      "APP_ORIGIN=http://localhost:8787",
      "AUTH_SECRET=local-secret-0123456789abcdef0123456789",
      "AUTH_MODE=dev",
      "DEV_MEMBER_EMAIL=ada.lovelace@example.com",
      "DEV_CREDENTIAL=read-only",
      "SOMETHING_ELSE=1",
    ].join("\n");
    expect(localVarArgs(text)).toEqual([
      "--var",
      "AUTH_MODE:dev",
      "--var",
      "DEV_MEMBER_EMAIL:ada.lovelace@example.com",
      "--var",
      "DEV_CREDENTIAL:read-only",
    ]);
  });

  it("leaves out names that are commented out, empty or missing", () => {
    const text = ["# AUTH_MODE=dev", "DEV_MEMBER_EMAIL=", "AUTH_SECRET=x"].join("\n");
    expect(localVarArgs(text)).toEqual([]);
  });

  it("reads quoted values and ignores comments after them", () => {
    const text = "AUTH_MODE=\"dev\" # skip signing in\nDEV_MEMBER_EMAIL='grace@example.com'";
    expect(localVarArgs(text)).toEqual([
      "--var",
      "AUTH_MODE:dev",
      "--var",
      "DEV_MEMBER_EMAIL:grace@example.com",
    ]);
  });
});
