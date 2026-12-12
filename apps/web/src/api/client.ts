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
  return /^\/(me|profiles|admin|providers|import-mappings)(\/|\?|$)/.test(path);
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

  await refused(response);
  if (neededSession(path)) markSignedIn();
  if (!options.schema) {
    return undefined as z.output<T>;
  }
  return fitted(options.schema, await response.json());
}

let outOfDate: () => void = () => undefined;

/**
 * What to do when an answer does not fit the app's own schema: the server has
 * moved on to a release this copy of the app does not know (a phone keeps
 * the last release until it is told to change). `main.tsx` sets it to look for
 * the new release and change to it.
 */
export function whenOutOfDate(handler: () => void): void {
  outOfDate = handler;
}

/** An answer checked against its schema; one that does not fit says the app may be out of date. */
function fitted<T extends z.ZodType>(schema: T, body: unknown): z.output<T> {
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    outOfDate();
    throw parsed.error;
  }
  return parsed.data;
}

/**
 * A file's bytes sent to the API with `PUT`, reporting how far it has got
 * (T2.19: a progress photo). `fetch` cannot say how much of a body has been
 * sent, so this one request goes through `XMLHttpRequest`; what it answers is
 * read as `api()` reads an answer, and fails in the same ways.
 */
export function upload<T extends z.ZodType>(
  path: string,
  file: Blob,
  options: { schema: T; signal?: AbortSignal; onProgress?: (share: number) => void },
): Promise<z.output<T>> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    request.open("PUT", `/api/v1${path}`);
    request.responseType = "text";
    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(event.loaded / event.total);
      }
    };
    request.onerror = () => reject(new UnreachableError(new Error("Upload failed")));
    request.onabort = () => reject(new DOMException("The upload was cancelled", "AbortError"));
    request.onload = () => {
      options.signal?.removeEventListener("abort", abort);
      let body: unknown = null;
      try {
        body = JSON.parse(request.responseText);
      } catch {
        body = null;
      }
      if (request.status === 401) {
        markSignedOut();
        reject(new SignedOutError());
        return;
      }
      if (request.status < 200 || request.status >= 300) {
        const parsed = ErrorBody.safeParse(body);
        reject(
          parsed.success
            ? new ApiError(
                request.status,
                parsed.data.error.code,
                parsed.data.error.message,
                parsed.data.error.issues ?? [],
                body,
              )
            : new ApiError(
                request.status,
                "unknown",
                `The server answered ${request.status}`,
                [],
                body,
              ),
        );
        return;
      }
      if (neededSession(path)) markSignedIn();
      try {
        resolve(fitted(options.schema, body));
      } catch (error) {
        reject(error);
      }
    };
    if (options.signal?.aborted) {
      reject(new DOMException("The upload was cancelled", "AbortError"));
      return;
    }
    options.signal?.addEventListener("abort", abort, { once: true });
    request.send(file);
  });
}

/** Throws for an answer that is not a success, as `api()` reads one. */
async function refused(response: Response): Promise<void> {
  if (response.status === 401) {
    markSignedOut();
    throw new SignedOutError();
  }
  if (response.ok) return;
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
    : new ApiError(response.status, "unknown", `The server answered ${response.status}`, [], body);
}

/**
 * A file the API answers, such as a section's CSV (T2.20), read whole as a
 * blob so that a refusal is told apart from the file: an error is thrown as
 * `api()` throws it, never saved as if it were the file.
 */
export async function download(path: string, signal?: AbortSignal): Promise<Blob> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, { signal });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new UnreachableError(error);
  }
  await refused(response);
  if (neededSession(path)) markSignedIn();
  return response.blob();
}
