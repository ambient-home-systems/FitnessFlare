import type { ErrorBody, FieldIssue } from "@fitnessflare/schema";
import type { Context, MiddlewareHandler } from "hono";
import { validator } from "hono/validator";
import type { z } from "zod";
import type { AppEnv } from "./auth/types";

/** The shared error body, for any refusal. */
export function errorBody(code: string, message: string, issues?: FieldIssue[]): ErrorBody {
  return { error: issues ? { code, message, issues } : { code, message } };
}

export const notFound = (c: Context) => c.json(errorBody("not_found", "Not found"), 404);

/** What a 400 for a request that does not fit its schema says, with one issue per field. */
export function invalid(c: Context, issues: FieldIssue[]) {
  return c.json(errorBody("validation_failed", "Some of this could not be saved", issues), 400);
}

/** Zod's issues as the API reports them: the field's path and what is wrong with it. */
export function fieldIssues(error: z.ZodError): FieldIssue[] {
  return error.issues.map((issue) => ({
    path: issue.path.filter(
      (part): part is string | number => typeof part === "string" || typeof part === "number",
    ),
    message: issue.message,
  }));
}

/**
 * Checks a request's JSON body against a shared schema before the handler
 * runs. The handler reads the parsed value with `c.req.valid("json")`. Ported
 * from Recipeflare.
 *
 * The declared type says what the typed client may send (the schema's input,
 * where a field with a default can be left out) and what the handler gets (its
 * output). Hono's own `validator` would give the client the output type.
 */
export function jsonBody<T extends z.ZodType, P extends string = string>(
  schema: T,
): MiddlewareHandler<AppEnv, P, { in: { json: z.input<T> }; out: { json: z.output<T> } }> {
  // Cast: Hono's validator types its input from the output; see above.
  return validator("json", (value, c) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      return invalid(c, fieldIssues(parsed.error));
    }
    return parsed.data;
  }) as never;
}

/**
 * Checks a request's query string against a shared schema before the handler
 * runs; the handler reads it with `c.req.valid("query")`. Ported from
 * Recipeflare.
 */
export function queryParams<T extends z.ZodType, P extends string = string>(
  schema: T,
): MiddlewareHandler<
  AppEnv,
  P,
  { in: { query: { [K in keyof z.input<T>]?: string } }; out: { query: z.output<T> } }
> {
  // Cast: as for jsonBody, the declared type is the schema's, not Hono's.
  return validator("query", (value, c) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      return invalid(c, fieldIssues(parsed.error));
    }
    return parsed.data;
  }) as never;
}

/**
 * Says `Cache-Control: no-store` on every answer under `/api/v1` that does
 * not say otherwise, so nothing between the app and the Worker keeps a
 * member's answer (T1.23). Asset content sets its own header.
 */
export const noStore: MiddlewareHandler = async (c, next) => {
  await next();
  if (c.res.headers.has("Cache-Control")) return;
  try {
    c.res.headers.set("Cache-Control", "no-store");
  } catch {
    // An answer passed through from elsewhere can have headers that cannot change.
    const answer = new Response(c.res.body, c.res);
    answer.headers.set("Cache-Control", "no-store");
    c.res = answer;
  }
};
