import type { ExportView } from "@fitnessflare/schema";
import { alexMe, FIXTURE_TIME, fixtureId } from "@fitnessflare/schema/fixtures";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { markSignedIn } from "../../api/session";
import { strings } from "../../strings";
import { renderAt, type StubAnswer, type StubRequest, stubApi } from "../../test-utils";
import { exportFailureOf, toExportState } from "./exportFromServer";

// The export on real data (T2.17's routes, the rest of T2.21), against a
// stubbed API: under More, made and asked about while it is made, ready
// with its download, deleted, replaced, failed and refused to a read-only
// sign-in. Downloading it on an iPhone is the owner's check.

afterEach(() => {
  cleanup();
  markSignedIn();
});

const P = `/profiles/${alexMe.member.id}`;
const t = strings.exports;
const ok = (body: unknown): StubAnswer => ({ status: 200, body });
const ID = fixtureId(0x92, 1);

function view(status: ExportView["status"], fields: Partial<ExportView> = {}): ExportView {
  const ready = status === "ready";
  return {
    id: ID,
    status,
    withPhotos: false,
    withTracks: false,
    bytes: ready ? 2_600_000 : null,
    madeAt: ready ? FIXTURE_TIME : null,
    removesAt: ready ? "2026-12-08T15:12:00Z" : null,
    failure: null,
    ...fields,
  };
}

describe("the export's answers", () => {
  it("are mapped to the screen's states in the member's days", () => {
    expect(toExportState(null, "UTC")).toEqual({ state: "none", removedOn: null });
    expect(toExportState(view("making", { withPhotos: true }), "UTC")).toEqual({
      state: "making",
      withPhotos: true,
      withTracks: false,
    });
    expect(toExportState(view("ready"), "UTC")).toEqual({
      state: "ready",
      bytes: 2_600_000,
      madeAt: FIXTURE_TIME,
      removesOn: "2026-12-08",
      withPhotos: false,
      withTracks: false,
    });
    // Late on the 7th in New York is still the 7th there.
    expect(
      toExportState(view("removed", { removesAt: "2026-12-08T03:00:00Z" }), "America/New_York"),
    ).toEqual({ state: "none", removedOn: "2026-12-07" });
    expect(exportFailureOf("too_large")).toBe("tooLarge");
    expect(exportFailureOf("stuck")).toBe("stuck");
    expect(exportFailureOf("part_gone")).toBe("server");
    expect(exportFailureOf(null)).toBe("server");
  });
});

describe("the export", () => {
  it("is under More, is made, and is asked about until it is ready", async () => {
    let made: unknown = null;
    let answer: ExportView | null = null;
    const calls = stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/exports`]: () => ok({ export: answer, photos: 3, tracks: 0 }),
      [`POST ${P}/exports`]: ({ body }) => {
        made = body;
        answer = view("making", { id: (body as { id: string }).id });
        return { status: 201, body: answer };
      },
    });
    await renderAt("/more");
    const link = await screen.findByRole("link", {
      name: new RegExp(`^${strings.checkIn.more.export}`),
    });
    expect(link.getAttribute("href")).toBe("/more/export");

    cleanup();
    await renderAt("/more/export");
    expect(await screen.findByText(t.nothingYet)).toBeTruthy();
    expect(screen.getByText(t.photosHint(3))).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.make }));
    await waitFor(() => expect(calls).toContain(`POST ${P}/exports`));
    expect(made).toMatchObject({ photos: false });
    expect(await screen.findByText(t.making)).toBeTruthy();

    answer = view("ready", { id: (made as { id: string }).id });
    expect(await screen.findByText(t.ready, {}, { timeout: 4000 })).toBeTruthy();
    expect(screen.getByRole("link", { name: t.download }).getAttribute("href")).toBe(
      `/api/v1${P}/exports/${(made as { id: string }).id}/file`,
    );
  });

  it("deletes one that is ready after asking, and replaces one after asking", async () => {
    let answer: ExportView | null = view("ready");
    const sent: string[] = [];
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/exports`]: () => ok({ export: answer, photos: 0, tracks: 0 }),
      [`DELETE ${P}/exports/${ID}`]: () => {
        sent.push("delete");
        answer = null;
        return { status: 204, body: null };
      },
      [`POST ${P}/exports`]: ({ body }: StubRequest) => {
        sent.push("make");
        answer = view("making", { id: (body as { id: string }).id });
        return { status: 201, body: answer };
      },
    });
    await renderAt("/more/export");
    fireEvent.click(await screen.findByRole("button", { name: t.deleteNow }));
    expect(screen.getByText(t.deleteTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.delete }));
    expect(await screen.findByText(t.nothingYet)).toBeTruthy();
    expect(sent).toEqual(["delete"]);

    answer = view("ready");
    cleanup();
    await renderAt("/more/export");
    fireEvent.click(await screen.findByRole("button", { name: t.makeAnother }));
    expect(screen.getByText(t.replaceTitle)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.replace }));
    expect(await screen.findByText(t.making)).toBeTruthy();
    expect(sent).toEqual(["delete", "make"]);
  });

  it("says why it failed, and says a read-only sign-in cannot make one", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/exports`]: ok({
        export: view("failed", { failure: "too_large", withPhotos: true }),
        photos: 2,
        tracks: 0,
      }),
      [`POST ${P}/exports`]: {
        status: 403,
        body: { error: { code: "forbidden", message: "A read-only credential cannot write" } },
      },
    });
    await renderAt("/more/export");
    expect(await screen.findByText(t.failures.tooLarge)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: t.retry }));
    expect(await screen.findByText(t.readOnly)).toBeTruthy();
  });

  it("says when a press did not go through", async () => {
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/exports`]: ok({ export: null, photos: 0, tracks: 0 }),
      [`POST ${P}/exports`]: {
        status: 500,
        body: { error: { code: "server", message: "Something went wrong" } },
      },
    });
    await renderAt("/more/export");
    fireEvent.click(await screen.findByRole("button", { name: t.make }));
    expect(await screen.findByText(t.pressFailed)).toBeTruthy();
  });

  it("sends tracks only when ticked (T3.26)", async () => {
    let made: unknown = null;
    stubApi({
      "GET /me": ok(alexMe),
      [`GET ${P}/exports`]: ok({ export: null, photos: 0, tracks: 4 }),
      [`POST ${P}/exports`]: ({ body }) => {
        made = body;
        return { status: 201, body: view("making", { id: (body as { id: string }).id }) };
      },
    });
    await renderAt("/more/export");
    expect(await screen.findByText(t.tracksHint(4))).toBeTruthy();
    fireEvent.click(screen.getByRole("switch", { name: t.tracks }));
    fireEvent.click(screen.getByRole("button", { name: t.make }));
    await waitFor(() => expect(made).toMatchObject({ photos: false, tracks: true }));
  });
});
