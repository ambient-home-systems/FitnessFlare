import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { forgetOtherMembers, keys, refreshAfterWrite } from "./queries";

const ID = "0190a000-0000-7000-8000-000000000001";
const DAY = keys.day(ID, "2026-12-01");

describe("refreshing after a write", () => {
  it("never takes an answer that began before the write as fresh", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
    client.setQueryData(DAY, "before");
    // A fetch begins before the write, as one that waited for the connection does...
    let answer: (value: string) => void = () => undefined;
    const before = client
      .fetchQuery({
        queryKey: DAY,
        staleTime: 0,
        queryFn: () => new Promise<string>((resolve) => (answer = resolve)),
      })
      .catch(() => undefined);

    // ...the write is made, and the member's answers are refreshed...
    await refreshAfterWrite(client, ID);
    // ...then the old answer arrives.
    answer("before the write");
    await before;

    const query = client.getQueryCache().find({ queryKey: DAY });
    // It is asked for again rather than drawn as fresh.
    expect(query?.isStale()).toBe(true);
    expect(query?.state.data).not.toBe("before the write");
  });

  it("refreshes only the keys it is asked to", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
    client.setQueryData(DAY, "day");
    client.setQueryData(keys.providerSearch(ID, "usda", "oats"), "search");
    await refreshAfterWrite(client, ID, (key) => key[1] !== "providerSearch");
    expect(client.getQueryCache().find({ queryKey: DAY })?.isStale()).toBe(true);
    expect(
      client
        .getQueryCache()
        .find({ queryKey: keys.providerSearch(ID, "usda", "oats") })
        ?.isStale(),
    ).toBe(false);
  });
});

describe("forgetOtherMembers (T1.23)", () => {
  it("removes every answer under another member's ID, and keeps the member's own", () => {
    const mine = "0190a000-0000-7000-8000-000000000001";
    const theirs = "0190a000-0000-7000-8000-000000000002";
    const client = new QueryClient();
    client.setQueryData(keys.me, { member: { id: mine } });
    client.setQueryData(keys.install, { empty: false });
    client.setQueryData(keys.day(mine, "2026-12-01"), { date: "2026-12-01" });
    client.setQueryData(keys.day(theirs, "2026-12-01"), { date: "2026-12-01" });
    client.setQueryData(keys.settings(theirs), { version: 1 });

    forgetOtherMembers(client, mine);
    expect(client.getQueryData(keys.day(theirs, "2026-12-01"))).toBeUndefined();
    expect(client.getQueryData(keys.settings(theirs))).toBeUndefined();
    expect(client.getQueryData(keys.day(mine, "2026-12-01"))).toEqual({ date: "2026-12-01" });
    expect(client.getQueryData(keys.me)).toBeDefined();
    expect(client.getQueryData(keys.install)).toBeDefined();
  });
});
