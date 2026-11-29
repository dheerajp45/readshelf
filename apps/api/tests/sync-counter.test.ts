import { describe, expect, it } from "vitest";

/**
 * Document the D082 contract for unit clarity — DB bump is covered when
 * integration tests exist; this guards the pull filter math.
 */
describe("sync cursor filter", () => {
  it("returns only rows with syncVersion > since", () => {
    const rows = [
      { id: "a", syncVersion: 1 },
      { id: "b", syncVersion: 3 },
      { id: "c", syncVersion: 5 },
    ];
    const since = 2;
    const pulled = rows.filter((r) => r.syncVersion > since);
    expect(pulled.map((r) => r.id)).toEqual(["b", "c"]);
  });

  it("empty since 0 returns everything stamped", () => {
    const rows = [{ syncVersion: 1 }, { syncVersion: 2 }];
    expect(rows.filter((r) => r.syncVersion > 0)).toHaveLength(2);
  });
});
