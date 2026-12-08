import { describe, expect, it } from "vitest";
import { parseResolvedYouTubeUrl } from "./source-resolver";

describe("YouTube source resolution", () => {
  it("accepts a Google video HTTPS manifest", () => {
    expect(
      parseResolvedYouTubeUrl(
        "https://manifest.googlevideo.com/api/manifest/hls_playlist/signed.m3u8\n",
      ),
    ).toContain("manifest.googlevideo.com");
  });

  it("rejects unexpected media hosts", () =>
    expect(() =>
      parseResolvedYouTubeUrl("https://example.com/stream.m3u8"),
    ).toThrow("unexpected media host"));

  it("rejects empty resolver output", () =>
    expect(() => parseResolvedYouTubeUrl("\n")).toThrow("playable live HLS"));
});
