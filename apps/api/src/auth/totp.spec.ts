import { afterEach, describe, expect, it } from "vitest";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  totpCode,
  verifyTotp,
} from "./totp";

const original = process.env.MFA_ENCRYPTION_KEY;
afterEach(() => (process.env.MFA_ENCRYPTION_KEY = original));

describe("TOTP", () => {
  it("generates and verifies RFC-compatible six digit codes", () => {
    const secret = "JBSWY3DPEHPK3PXP";
    const at = 1_700_000_000_000;
    const code = totpCode(secret, at);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTotp(secret, code, at)).toBe(true);
    expect(verifyTotp(secret, "000000", at)).toBe(false);
  });

  it("encrypts secrets with authenticated encryption", () => {
    process.env.MFA_ENCRYPTION_KEY =
      "test-key-with-at-least-thirty-two-characters";
    const encrypted = encryptTotpSecret("JBSWY3DPEHPK3PXP");
    expect(encrypted).not.toContain("JBSWY3DPEHPK3PXP");
    expect(decryptTotpSecret(encrypted)).toBe("JBSWY3DPEHPK3PXP");
  });
});
