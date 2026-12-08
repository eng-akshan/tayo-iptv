import { describe, expect, it } from "vitest";
import {
  buildYouTubeResolverArgs,
  parseResolvedYouTubeUrl,
} from "./source-resolver";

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
    expect(() => parseResolvedYouTubeUrl("\n")).toThrow("playable media"));

  it("supports live HLS and regular YouTube videos", () => {
    const args = buildYouTubeResolverArgs("https://youtu.be/example123");
    expect(args).not.toContain("--match-filters");
    expect(args[args.indexOf("--format") + 1]).toBe(
      "best[protocol^=m3u8]/best[ext=mp4]/best",
    );
    expect(args.at(-1)).toBe("https://youtu.be/example123");
  });

  it("can use an operator-provided YouTube cookie file", () => {
    process.env.YOUTUBE_COOKIES_FILE = "/run/secrets/youtube-cookies.txt";
    const args = buildYouTubeResolverArgs("https://youtube.com/watch?v=test");
    expect(args.slice(-3)).toEqual([
      "--cookies",
      "/run/secrets/youtube-cookies.txt",
      "https://youtube.com/watch?v=test",
    ]);
    delete process.env.YOUTUBE_COOKIES_FILE;
  });
});
