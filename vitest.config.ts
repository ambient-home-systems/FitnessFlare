import { defineConfig } from "vitest/config";

// One Vitest run covers four projects. Each has its own config because each
// runs in a different environment: the shared package and the repository's
// scripts in Node, the Worker in the Workers runtime, the web app in a DOM.
export default defineConfig({
  test: {
    projects: ["packages/schema", "apps/worker", "apps/web", "scripts"],
  },
});
