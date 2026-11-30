// The Drizzle schema: every table, for drizzle-kit to compare with the
// migrations. Ours are added by T0.7 and T0.8.
//
// The sign-in library's tables are generated, never edited by hand: run
// `pnpm auth:generate` after changing the library's options or version, then
// `pnpm db:generate --name <what_changed>`.
export * from "./auth-schema";
