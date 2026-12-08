import { describe, expect, it } from "vitest";
import { validateChannelOutput } from "./output-policy";

describe("channel output policy", () => {
  it("accepts matching UDP and SRT targets", () => {
    expect(() =>
      validateChannelOutput("UDP", "udp://239.20.20.20:5000"),
    ).not.toThrow();
    expect(() =>
      validateChannelOutput("SRT", "srt://10.0.0.20:9000?mode=caller"),
    ).not.toThrow();
  });
  it("rejects missing and mismatched targets", () => {
    expect(() => validateChannelOutput("SRT", undefined)).toThrow();
    expect(() =>
      validateChannelOutput("UDP", "https://example.com/out"),
    ).toThrow();
  });
});
