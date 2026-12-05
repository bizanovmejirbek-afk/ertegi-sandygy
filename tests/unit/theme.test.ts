import { describe, expect, it } from "vitest";
import { THEME_INIT_SCRIPT, parseTheme } from "@/lib/theme";

function run(storage: { getItem(k: string): string | null }) {
  const document = { documentElement: { dataset: {} as Record<string, string> } };
  new Function("document", "localStorage", THEME_INIT_SCRIPT)(document, storage);
  return document.documentElement.dataset.theme;
}

describe("theme", () => {
  it("parseTheme", () => {
    expect(parseTheme("night")).toBe("night");
    expect(parseTheme("day")).toBe("day");
    expect(parseTheme("dark")).toBe("day");
    expect(parseTheme(null)).toBe("day");
    expect(parseTheme(undefined)).toBe("day");
  });
  it("init script applies the saved night theme", () => {
    expect(run({ getItem: () => "night" })).toBe("night");
  });
  it("init script falls back to day when storage throws", () => {
    expect(
      run({
        getItem: () => {
          throw new Error("blocked");
        },
      }),
    ).toBe("day");
  });
});
