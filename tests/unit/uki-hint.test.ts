import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { UkiBilledError, failureHint } from "../../src/synyp/uki";

describe("failureHint (safe log detail, never the message itself)", () => {
  it("a billed failure gives its stop reason", () => {
    expect(failureHint(new UkiBilledError("max_tokens", 1, 2))).toBe("max_tokens");
  });
  it("a header/ByteString TypeError is flagged as bad characters in the key", () => {
    const e = new TypeError('Cannot convert argument to a ByteString because the character at index 7 has a value of 8220');
    expect(failureHint(e)).toBe("TypeError bad-key-chars");
  });
  it("a network TypeError gives the cause code", () => {
    const e = new TypeError("fetch failed", { cause: Object.assign(new Error("x"), { code: "ENOTFOUND" }) });
    expect(failureHint(e)).toBe("TypeError network ENOTFOUND");
  });
  it("an API error gives its status", () => {
    const e = Object.assign(new Error("401 invalid x-api-key sk-ant-secret"), { name: "AuthenticationError", status: 401 });
    expect(failureHint(e)).toBe("AuthenticationError 401");
  });
  it("never includes the error message text", () => {
    const e = new TypeError("Cannot read properties of undefined (reading 'input_tokens') sk-ant-secret");
    expect(failureHint(e)).toBe("TypeError code");
    expect(failureHint(e)).not.toContain("sk-ant");
  });
});
