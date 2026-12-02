import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { createApp } from "../../src/app";
import { appBindings } from "../../src/data";

/**
 * A request to the app's API as a member, signed in through the dev provider
 * on localhost, with a JSON body if one is given. `readOnly` signs them in
 * with a read-only credential.
 */
export async function asMember(
  email: string,
  method: string,
  path: string,
  body?: unknown,
  options: { readOnly?: boolean; headers?: Record<string, string> } = {},
): Promise<Response> {
  return await createApp().request(
    `http://localhost:8787/api/v1${path}`,
    {
      method,
      headers: {
        "sec-fetch-site": "same-origin",
        ...options.headers,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    {
      ...appBindings(env),
      AUTH_MODE: "dev",
      DEV_MEMBER_EMAIL: email,
      ...(options.readOnly ? { DEV_CREDENTIAL: "read-only" } : {}),
    },
    // Some routes finish work after answering, with waitUntil.
    createExecutionContext(),
  );
}
