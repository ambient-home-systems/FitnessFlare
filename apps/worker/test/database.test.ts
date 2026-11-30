import { env } from "cloudflare:workers";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv } from "../src/app";
import { appBindings } from "../src/data";

describe("the test database", () => {
  it("has every migration in the folder applied, in order", async () => {
    const { results } = await env.DB.prepare("SELECT name FROM d1_migrations ORDER BY id").all<{
      name: string;
    }>();

    expect(results.map((row) => row.name)).toEqual(env.TEST_MIGRATIONS.map((m) => m.name));
    expect(results[0]?.name).toMatch(/^\d{14}_baseline\/migration\.sql$/);
  });

  it("enforces foreign keys, as D1 always does", async () => {
    const { results } = await env.DB.prepare("PRAGMA foreign_keys").all<{
      foreign_keys: number;
    }>();

    expect(results[0]?.foreign_keys).toBe(1);
  });
});

describe("the bindings a route sees", () => {
  // A route that reports what it was given, mounted the way the Worker mounts every route.
  const probe = new Hono<AppEnv>().get("/", (c) =>
    c.json({
      keys: Object.keys(c.env).sort(),
      // Read without the type, as a careless route might: it is not there.
      hasDB: "DB" in c.env,
      hasBLOBS: "BLOBS" in c.env,
      databaseKeys: Object.keys(c.env.database),
    }),
  );

  it("do not include the D1 binding or the bucket, only an opaque database token", async () => {
    const response = await probe.request("/", {}, appBindings(env));
    const body = await response.json();

    expect(body).toEqual({
      keys: expect.arrayContaining(["database"]),
      hasDB: false,
      hasBLOBS: false,
      databaseKeys: [],
    });
  });
});
