import { describe, expect, it } from "vitest";
import { buildFfmpegArgs } from "./ffmpeg-args";
const source: any = { protocol: "UDP", url: "udp://239.1.1.1:5000" };
const profile: any = {
  copyVideo: true,
  copyAudio: true,
  videoCodec: "copy",
  audioCodec: "copy",
  segmentSeconds: 4,
  playlistSize: 6,
  extraInputArgs: null,
  extraOutputArgs: null,
};
describe("FFmpeg arguments", () => {
  it("uses argument arrays and stream copy", () => {
    const a = buildFfmpegArgs(source, profile, "/hls/id");
    expect(a).toContain("copy");
    expect(a.at(-1)?.replaceAll("\\", "/")).toBe("/hls/id/index.m3u8");
  });
  it("rejects arbitrary codecs", () =>
    expect(() =>
      buildFfmpegArgs(
        source,
        { ...profile, copyVideo: false, videoCodec: "; touch /tmp/x" },
        "/hls/id",
      ),
    ).toThrow());
  it("ignores free-form stored arguments", () =>
    expect(
      buildFfmpegArgs(
        source,
        { ...profile, extraOutputArgs: ["-y", "/etc/passwd"] },
        "/hls/id",
      ),
    ).not.toContain("/etc/passwd"));
  it("adds validated UDP and MediaMTX outputs without a shell", () => {
    const args = buildFfmpegArgs(source, profile, "/hls/id", {
      protocol: "UDP",
      url: "udp://239.20.20.20:5000",
      mediaMtxUrl: "rtsp://mediamtx:8554/id",
    });
    expect(args).toContain("udp://239.20.20.20:5000");
    expect(args).toContain("rtsp://mediamtx:8554/id");
  });
  it("rejects mismatched output protocols", () =>
    expect(() =>
      buildFfmpegArgs(source, profile, "/hls/id", {
        protocol: "SRT",
        url: "udp://239.20.20.20:5000",
      }),
    ).toThrow());
});
