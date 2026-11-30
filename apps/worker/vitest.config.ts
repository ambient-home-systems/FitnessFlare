import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

// Tests run inside the Workers runtime, with the bindings and flags from the
// same Wrangler file that production uses. T0.5 adds the migrations: they are
// read here, in Node, and handed to the tests as a binding.
export default defineConfig({
  plugins: [
    cloudflareTest({
      wrangler: { configPath: "../../wrangler.jsonc" },
      // Tests need no Cloudflare account and cost nothing.
      remoteBindings: false,
      miniflare: {
        // Tests never reach the network. A test that needs a provider's
        // answer hands the provider its own fetch.
        outboundService: () => new Response("No network in tests", { status: 503 }),
      },
    }),
  ],
  test: {
    name: "worker",
    include: ["test/**/*.test.ts"],
  },
});
