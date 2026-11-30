import type { Asset } from "../assets";
import { FIXTURE_GROUP, fixtureId } from "./ids";
import { alex } from "./members";

/** A progress photo Alex has uploaded. */
export const alexPhoto: Asset = {
  id: fixtureId(FIXTURE_GROUP.asset, 1),
  profileId: alex.id,
  kind: "photo",
  contentType: "image/jpeg",
  bytes: 1_048_576,
  sha256: "0123456789abcdef".repeat(4),
  status: "stored",
  version: 2,
  createdAt: "2026-11-02T12:00:00.000Z",
  updatedAt: "2026-11-02T12:00:05.000Z",
};
