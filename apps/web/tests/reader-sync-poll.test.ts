import { expect, it, vi } from "vitest";
vi.mock("@/lib/api", () => ({ api: vi.fn(), ApiError: class extends Error {} }));
import { placeFromOtherDevice } from "@/hooks/use-sync-poll";
import type { SyncProgressRow } from "@/hooks/use-sync-poll";

const row = (change: Partial<SyncProgressRow> = {}): SyncProgressRow => ({
  bookId: "b",
  currentPosition: { charOffset: 20, spineIndex: 2, cfi: "epubcfi(/6/8)" },
  furthestPosition: null,
  percentComplete: 10,
  lastDeviceId: "phone",
  lastDeviceLabel: "Phone",
  syncVersion: 9,
  updatedAt: "2026-12-25T00:00:00Z",
  ...change,
});
const at = (spineIndex: number, charOffset: number, cfi?: string) => ({ spineIndex, charOffset, cfi });
const known = (syncVersion: number, place = at(0, 0)) => ({
  currentPosition: place,
  furthestPosition: place,
  percentComplete: 0,
  updatedAt: "",
  syncVersion,
});

it("offers a newer place from another device", () => {
  expect(
    placeFromOtherDevice(row(), { selfDeviceId: "me", known: known(3), live: at(0, 5) }),
  ).toMatchObject({ spineIndex: 2, charOffset: 20 });
});

it.each([
  ["the same place with another key order and CFI", row(), known(3), at(2, 20, "epubcfi(/6/8!/4)")],
  ["our own row", row({ lastDeviceId: "me" }), known(3), at(0, 5)],
  ["a row without a device", row({ lastDeviceId: null }), known(3), at(0, 5)],
  ["a row we had when the book opened", row(), known(9), at(0, 5)],
  ["a place we already knew", row(), known(3, at(2, 20)), at(0, 5)],
])("shows nothing for %s", (_name, remote, before, live) => {
  expect(placeFromOtherDevice(remote, { selfDeviceId: "me", known: before, live })).toBeNull();
});

it("shows nothing until this browser has a device id", () => {
  expect(
    placeFromOtherDevice(row(), { selfDeviceId: null, known: known(3), live: at(0, 5) }),
  ).toBeNull();
});
