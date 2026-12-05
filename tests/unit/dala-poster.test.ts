import { afterEach, describe, expect, it, vi } from "vitest";
import { posterTheme } from "@/components/dala/poster";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("posterTheme (?poster= for scripts/dala-posters.ts)", () => {
  it("reads day/night outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(posterTheme("?poster=night")).toBe("night");
    expect(posterTheme("?poster=day")).toBe("day");
    expect(posterTheme("?poster=dusk")).toBeNull();
    expect(posterTheme("")).toBeNull();
  });

  it("is ignored in production: visitors always get the normal page", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(posterTheme("?poster=night")).toBeNull();
    expect(posterTheme("?poster=day")).toBeNull();
  });
});
