import { describe, expect, it } from "vitest";
import { credentialsFromForm, isPasswordSetupLink, recoveryRedirectUrl } from "../lib/auth";

describe("authentication form helpers", () => {
  it("uses the submitted form values and preserves every password character", () => {
    const form = new FormData();
    form.set("email", "  greg@yourindoorgolfsolutions.com  ");
    form.set("password", " leading and trailing spaces ");
    expect(credentialsFromForm(form)).toEqual({
      email: "greg@yourindoorgolfsolutions.com",
      password: " leading and trailing spaces ",
    });
  });

  it("recognizes both Supabase recovery and invitation links", () => {
    expect(isPasswordSetupLink(new URL("https://example.test/?type=recovery"))).toBe(true);
    expect(isPasswordSetupLink(new URL("https://example.test/#access_token=x&type=invite"))).toBe(true);
    expect(isPasswordSetupLink(new URL("https://example.test/"))).toBe(false);
  });

  it("keeps the deployed path in the password-recovery redirect URL", () => {
    expect(recoveryRedirectUrl(new URL("https://carsonshef.github.io/indoor-golf-solutions-quote-builder/?x=1#token"))).toBe(
      "https://carsonshef.github.io/indoor-golf-solutions-quote-builder/",
    );
  });
});
