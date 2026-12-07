import { ErrorBody, type FieldIssue } from "@fitnessflare/schema";
import type { z } from "zod";
import { markSignedIn, markSignedOut } from "./session";

/** The API refused a request and said why, in the shared error body. */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly issues: FieldIssue[];
  /** The whole body, for an error that carries more, such as a conflict's current row. */
  readonly body: unknown;

  constructor(status: number, code: string, message: string, issues: FieldIssue[], body: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.issues = issues;
    this.body = body;
  }
}

/** The session has ended, or there never was one. Nothing is wrong with the request. */
export class SignedOutError extends Error {
  constructor() {
    super("Signed out");
    this.name = "SignedOutError";
  }
}

/** The request never reached the server: no connection, or the server is down. */
export class UnreachableError extends Error {
  constructor(cause: unknown) {
    super("The server could not be reached", { cause });
    this.name = "UnreachableError";
  }
}

type RequestOptions<T extends z.ZodType> = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  /** Sent as JSON. */
  body?: unknown;
  /** The shape of a successful answer. Left out for a request that answers with no body. */
  schema?: T;
  signal?: AbortSignal;
  /** Request headers beyond the body's type, such as an `Idempotency-Key`. */
  headers?: Record<string, string>;
};

/**
 * One request to the API, `/api/v1` plus `path`, on the app's own origin
 * (implementation plan §10). Every request the app makes goes through here,
 * except the sign-in library's own, which its client makes (`auth.ts`). The
 * answer is checked against the shared schema, so the app never holds data in
 * a shape it does not expect. Ported from Recipeflare.
 *
 * Throws `SignedOutError` on 401, `UnreachableError` when the server could not
 * be reached, and `ApiError` for anything else the API refused.
 */
/**
 * Whether an answer from this path shows a session is alive: only routes
 * behind sign-in do. An answer that needed none, such as `/install` on the
 * sign-in screen, says nothing about the session, so it must not let the
 * last member's data be saved on the phone again (T1.23, issue #62).
 */
export function neededSession(path: string): boolean {
  return /^\/(me|profiles|admin|providers)(\/|\?|$)/.test(path);
}

export async function api<T extends z.ZodType>(
  path: string,
  options: RequestOptions<T> = {},
): Promise<z.output<T>> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...options.headers,
        ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) {
      throw error;
    }
    throw new UnreachableError(error);
  }

  if (response.status === 401) {
    markSignedOut();
    throw new SignedOutError();
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null);
    const parsed = ErrorBody.safeParse(body);
    throw parsed.success
      ? new ApiError(
          response.status,
          parsed.data.error.code,
          parsed.data.error.message,
          parsed.data.error.issues ?? [],
          body,
        )
      : new ApiError(
          response.status,
          "unknown",
          `The server answered ${response.status}`,
          [],
          body,
        );
  }
  if (neededSession(path)) markSignedIn();
  if (!options.schema) {
    return undefined as z.output<T>;
  }
  return options.schema.parse(await response.json());
}
