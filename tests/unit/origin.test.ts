import { describe, expect, it } from "vitest";
import { sameOrigin } from "@/synyp/origin";

const req = (h: Record<string, string>) =>
  new Request("http://example.test/api/kiru", { method: "POST", headers: { host: "example.test", ...h } });

describe("sameOrigin", () => {
  it("matching Origin passes, foreign Origin fails", () => {
    expect(sameOrigin(req({ origin: "http://example.test" }))).toBe(true);
    expect(sameOrigin(req({ origin: "https://evil.example" }))).toBe(false);
    expect(sameOrigin(req({ origin: "null" }))).toBe(false);
  });
  it("x-forwarded-host wins over host", () => {
    expect(sameOrigin(req({ origin: "https://site.kz", "x-forwarded-host": "site.kz" }))).toBe(true);
  });
  it("no Origin: Sec-Fetch-Site decides, and no headers at all is allowed", () => {
    expect(sameOrigin(req({ "sec-fetch-site": "same-origin" }))).toBe(true);
    expect(sameOrigin(req({ "sec-fetch-site": "cross-site" }))).toBe(false);
    expect(sameOrigin(req({}))).toBe(true);
  });
});
