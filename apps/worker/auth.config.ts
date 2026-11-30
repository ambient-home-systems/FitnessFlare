import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2";
import { betterAuth } from "better-auth/minimal";
import { authOptions } from "./src/auth/options";

// For the sign-in library's CLI only, through `pnpm auth:generate`, which
// writes the library's tables to src/data/core/auth-schema.ts. The CLI needs
// no database: it reads the options, and the adapter tells it to write a
// Drizzle schema for SQLite. Nothing here runs in the Worker.
export const auth = betterAuth({
  ...authOptions({
    origin: "http://localhost:8787",
    secret: "only-read-by-the-cli-to-list-the-tables",
  }),
  database: drizzleAdapter({}, { provider: "sqlite" }),
});
