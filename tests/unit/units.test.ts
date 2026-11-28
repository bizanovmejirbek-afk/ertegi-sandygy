import { describe, expect, it } from "vitest";
import { dropOverlappingUnits } from "../../src/content/units";

const u = (id: string, para: number, from: number, to: number) => ({ id, para, from, to, lemmaId: `x:${id}` });

describe("dropOverlappingUnits", () => {
  it("keeps non-overlapping units in input order", () => {
    const units = [u("a", 0, 0, 2), u("b", 0, 4, 6), u("c", 1, 0, 2)];
    expect(dropOverlappingUnits(units)).toEqual({ kept: units, dropped: [] });
  });

  it("drops a unit that overlaps an earlier one in the same paragraph", () => {
    const r = dropOverlappingUnits([u("a", 0, 2, 6), u("b", 0, 4, 8), u("c", 1, 4, 8)]);
    expect(r.kept.map((x) => x.id)).toEqual(["a", "c"]);
    expect(r.dropped.map((x) => x.id)).toEqual(["b"]);
  });

  it("drops exact duplicates and units nested inside an earlier one", () => {
    const r = dropOverlappingUnits([u("a", 0, 2, 8), u("dup", 0, 2, 8), u("inner", 0, 4, 4)]);
    expect(r.kept.map((x) => x.id)).toEqual(["a"]);
    expect(r.dropped.map((x) => x.id)).toEqual(["dup", "inner"]);
  });

  it("treats touching ranges as overlapping only when they share a token", () => {
    const r = dropOverlappingUnits([u("a", 0, 0, 2), u("b", 0, 2, 4), u("c", 0, 3, 5)]);
    expect(r.kept.map((x) => x.id)).toEqual(["a", "c"]);
  });
});
