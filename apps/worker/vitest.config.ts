import { fileURLToPath } from "node:url";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// As a string: this file is type-checked against the Workers runtime's URL, not Node's.
const root = fileURLToPath(new URL("../..", import.meta.url).href);

// Tests run inside the Workers runtime, with the bindings and flags from the
// same Wrangler file that production uses, and against the same migration
// files: they are read here, in Node, and handed to the tests as a binding.
export default defineConfig(async () => {
  const migrations = await readD1Migrations({
    projectPath: root,
    // The same two settings as the DB binding in wrangler.jsonc.
    migrationsDir: "apps/worker/migrations",
    migrationsPattern: "apps/worker/migrations/*/migration.sql",
  });

  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "../../wrangler.jsonc" },
        // Tests need no Cloudflare account and cost nothing.
        remoteBindings: false,
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migrations,
            // The sign-in settings every test runs with, stated here rather
            // than read from a .dev.vars file. Invented values.
            APP_ORIGIN: "https://fitnessflare.test",
            AUTH_SECRET: "a-test-secret-that-is-at-least-32-characters-long",
            // Alerts on a locked phone (T3.32): a VAPID key pair made for the
            // tests alone, used nowhere else.
            VAPID_PUBLIC_KEY:
              "BEXVThXeHY0FVoxfOXan4RHI4QZ2h5DAlRQQj--mga-_PLMnKFgA9c3016I4SOPxXjAlOJnRUdKz9so-BR9aAqk",
            VAPID_PRIVATE_KEY: "JocJVRYCAIopITRy6dB8GTigj0HuvwWDKVOyNi945hw",
          },
          // Tests never reach the network. A test that needs a provider's
          // answer hands the provider its own fetch.
          outboundService: () => new Response("No network in tests", { status: 503 }),
        },
      }),
    ],
    test: {
      name: "worker",
      include: ["test/**/*.test.ts"],
      setupFiles: ["./test/apply-migrations.ts"],
    },
  };
});
