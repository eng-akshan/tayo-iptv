import { describe, expect, it } from "vitest";
import { generateActivationCode } from "./playback-auth.service";

describe("device activation codes", () => {
  it("generates exactly eight numeric digits", () => {
    for (let index = 0; index < 100; index += 1)
      expect(generateActivationCode()).toMatch(/^\d{8}$/);
  });
});
