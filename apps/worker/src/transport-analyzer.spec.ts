import { describe, expect, it } from "vitest";
import { extractTransportAnalysis } from "./transport-analyzer";

describe("TSDuck report extraction", () => {
  it("detects continuity errors and elementary stream types", () => {
    const result = extractTransportAnalysis({
      ts: { "continuity-errors": 3 },
      pids: [{ description: "H.264 Video" }, { description: "AAC Audio" }],
    });
    expect(result).toEqual({
      continuityErrors: 3,
      hasAudio: true,
      hasVideo: true,
      healthy: false,
    });
  });
});
