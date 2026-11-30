import { defineConfig } from "drizzle-kit";

// Only `generate` and `check` are used, through `pnpm db:generate` and
// `pnpm db:check`. Migrations are applied by Wrangler, never by drizzle-kit:
// `push` and `migrate` would bypass D1's own record of what has been applied.
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/data/core/schema.ts",
  out: "./migrations",
});
