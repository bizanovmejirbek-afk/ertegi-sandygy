import { describe, expect, it } from "vitest";
import { parseAuthFragment } from "../../src/lib/auth-fragment";

describe("parseAuthFragment (default Supabase e-mail link → #access_token…)", () => {
  it("reads the tokens of an invite link", () => {
    expect(parseAuthFragment("#access_token=AAA&expires_in=3600&refresh_token=RRR&token_type=bearer&type=invite")).toEqual({
      kind: "tokens",
      accessToken: "AAA",
      refreshToken: "RRR",
      type: "invite",
    });
  });

  it("reads a password-reset link", () => {
    expect(parseAuthFragment("access_token=A&refresh_token=R&type=recovery")).toMatchObject({ kind: "tokens", type: "recovery" });
  });

  it("refuses other link types (sign-up is off, only invite and reset are ours)", () => {
    expect(parseAuthFragment("#access_token=A&refresh_token=R&type=signup")).toEqual({ kind: "error" });
    expect(parseAuthFragment("#access_token=A&refresh_token=R&type=magiclink")).toEqual({ kind: "error" });
  });

  it("treats an expired or broken link as an error", () => {
    expect(parseAuthFragment("#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid")).toEqual({ kind: "error" });
    expect(parseAuthFragment("#access_token=A&type=invite")).toEqual({ kind: "error" });
  });

  it("an empty fragment is not a link", () => {
    expect(parseAuthFragment("")).toEqual({ kind: "none" });
    expect(parseAuthFragment("#")).toEqual({ kind: "none" });
  });
});
