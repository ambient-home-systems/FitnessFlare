import type { ErrorBody, FieldIssue } from "@fitnessflare/schema";

/** The shared error body, for any refusal. */
export function errorBody(code: string, message: string, issues?: FieldIssue[]): ErrorBody {
  return { error: issues ? { code, message, issues } : { code, message } };
}
