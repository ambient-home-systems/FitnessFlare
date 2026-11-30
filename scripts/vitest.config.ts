import { defineConfig } from "vitest/config";

// Tests of the repository's own scripts and guards, in Node. They start
// Biome, TypeScript and drizzle-kit, so they are slower than unit tests.
export default defineConfig({
  test: {
    name: "scripts",
    environment: "node",
    include: ["**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
