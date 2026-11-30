import { describe, expect, it } from "vitest";
import { landProgress } from "@/components/alem/progress";
import { MAP_VIEW, REGIONS } from "@/components/alem/regions";
import { PEOPLES } from "@/content/peoples";
import type { People } from "@/content/schema";

const t = (slug: string, people: People) => ({ slug, people });
const tales = [
  t("kz-1", "kz"), t("kz-2", "kz"), t("kz-3", "kz"), t("kz-4", "kz"), t("kz-5", "kz"),
  t("uz-1", "uz"), t("tt-1", "tt"),
];

describe("landProgress", () => {
  it("logged out (read = null): every land share is 1", () => {
    const p = landProgress(tales, null);
    for (const k of PEOPLES) expect(p[k].share).toBe(1);
    expect(p.kz).toEqual({ read: 0, total: 5, share: 1 });
  });

  it("share = read / total per people", () => {
    const p = landProgress(tales, new Set(["kz-1", "kz-3", "uz-1"]));
    expect(p.kz).toEqual({ read: 2, total: 5, share: 0.4 });
    expect(p.uz).toEqual({ read: 1, total: 1, share: 1 });
    expect(p.tt).toEqual({ read: 0, total: 1, share: 0 });
  });

  it("a people with no tales has share 1 and total 0", () => {
    expect(landProgress(tales, new Set()).kg).toEqual({ read: 0, total: 0, share: 1 });
    expect(landProgress(tales, null).kg).toEqual({ read: 0, total: 0, share: 1 });
  });

  it("slugs not in the catalogue are ignored; share never above 1", () => {
    const p = landProgress([t("uz-1", "uz")], new Set(["uz-1", "uz-gone", "kz-gone"]));
    expect(p.uz).toEqual({ read: 1, total: 1, share: 1 });
    expect(p.kz).toEqual({ read: 0, total: 0, share: 1 });
  });

  it("nothing read: share 0", () => {
    const p = landProgress(tales, new Set());
    expect(p.kz.share).toBe(0);
    expect(p.uz.share).toBe(0);
  });
});

describe("REGIONS", () => {
  it("are four equal quarters covering the map", () => {
    expect(Object.keys(REGIONS).sort()).toEqual([...PEOPLES].sort());
    const areas = PEOPLES.map((p) => REGIONS[p].w * REGIONS[p].h);
    expect(new Set(areas).size).toBe(1);
    expect(areas.reduce((a, b) => a + b, 0)).toBe(MAP_VIEW.w * MAP_VIEW.h);
    expect(REGIONS.tt).toMatchObject({ x: 0, y: 0 });
    expect(REGIONS.kz).toMatchObject({ x: 750, y: 0 });
    expect(REGIONS.uz).toMatchObject({ x: 0, y: 500 });
    expect(REGIONS.kg).toMatchObject({ x: 750, y: 500 });
  });
});
