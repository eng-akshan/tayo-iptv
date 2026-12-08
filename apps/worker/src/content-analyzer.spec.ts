import { describe, expect, it } from "vitest";
import { parseContentAnalysis } from "./content-analyzer";

describe("content quality parser", () => {
  it("detects configured freeze and silence observations", () => {
    expect(
      parseContentAnalysis(
        "[freezedetect] freeze_start: 1.2\n[silencedetect] silence_start: 0",
      ),
    ).toEqual({ frozen: true, silent: true });
  });
  it("does not flag ordinary FFmpeg output", () =>
    expect(parseContentAnalysis("frame=100 fps=25")).toEqual({
      frozen: false,
      silent: false,
    }));
});
