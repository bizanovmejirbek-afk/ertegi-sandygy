import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import {
  loadRoster, needsBackup, rosterFromFile, rosterToFile, saveRoster, type Roster,
} from "@/synyp/local-roster";

const base = (): Roster => ({
  classId: "c1", className: "5Б", code: "ALMA-5B",
  names: { 1: "Айдар", 2: "Дана" }, secrets: { 1: "бота-47", 2: "алма-12" },
  savedAt: "2026-01-01T00:00:00.000Z",
});

describe("local roster", () => {
  it("returns null when nothing saved", async () => {
    expect(await loadRoster("nope")).toBeNull();
  });

  it("round-trips through IndexedDB and sets savedAt", async () => {
    await saveRoster(base());
    const got = await loadRoster("c1");
    expect(got?.names[2]).toBe("Дана");
    expect(got?.savedAt).not.toBe("2026-01-01T00:00:00.000Z");
    expect(Date.now() - Date.parse(got!.savedAt)).toBeLessThan(5000);
  });

  it("round-trips through a file", () => {
    const { filename, json, roster } = rosterToFile(base());
    expect(filename).toBe("synyp-5B.json");
    expect(roster.exportedAt).toBeTruthy();
    const back = rosterFromFile(json, "c1");
    expect(back).toEqual(roster);
    expect(back.names[1]).toBe("Айдар");
    expect(back.secrets[2]).toBe("алма-12");
  });

  it("rejects a file for another class", () => {
    const { json } = rosterToFile(base());
    expect(() => rosterFromFile(json, "other")).toThrow("Бұл файл басқа сыныпқа арналған.");
  });

  it("rejects garbage and bad keys", () => {
    const err = "Файл қате: бұл сынып тізімі емес.";
    expect(() => rosterFromFile("not json")).toThrow(err);
    expect(() => rosterFromFile("{}")).toThrow(err);
    const bad = JSON.stringify({ ...base(), names: { 41: "x" } });
    expect(() => rosterFromFile(bad)).toThrow(err);
    const bad2 = JSON.stringify({ ...base(), names: { a: "x" } });
    expect(() => rosterFromFile(bad2)).toThrow(err);
    const bad3 = JSON.stringify({ ...base(), secrets: { 0: "x" } });
    expect(() => rosterFromFile(bad3)).toThrow(err);
  });

  describe("needsBackup", () => {
    const now = new Date("2026-02-01T00:00:00.000Z");
    it("true when never exported", () => expect(needsBackup(base(), now)).toBe(true));
    it("true when changed after an old export", () => {
      const r = { ...base(), savedAt: "2026-01-20T00:00:00.000Z", exportedAt: "2026-01-10T00:00:00.000Z" };
      expect(needsBackup(r, now)).toBe(true);
    });
    it("false when changed after a recent export", () => {
      const r = { ...base(), savedAt: "2026-01-31T00:00:00.000Z", exportedAt: "2026-01-30T00:00:00.000Z" };
      expect(needsBackup(r, now)).toBe(false);
    });
    it("false a week after an export whose save came a moment later", async () => {
      // Export then save: saveRoster stamps savedAt a few ms after exportedAt.
      const { roster } = rosterToFile(base());
      await saveRoster(roster);
      const saved = (await loadRoster("c1"))!;
      const r = { ...saved, savedAt: new Date(Date.parse(saved.exportedAt!) + 50).toISOString() };
      const later = new Date(Date.parse(saved.exportedAt!) + 8 * 24 * 3600 * 1000);
      expect(needsBackup(r, later)).toBe(false);
    });
    it("false when nothing changed since an old export", () => {
      const r = { ...base(), savedAt: "2026-01-10T00:00:00.000Z", exportedAt: "2026-01-10T00:00:00.000Z" };
      expect(needsBackup(r, now)).toBe(false);
    });
  });
});
