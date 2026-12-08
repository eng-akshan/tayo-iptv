import { InputSource, OutputProtocol, StreamProfile } from "@prisma/client";
import { join } from "path";

const SAFE_CODECS = new Set([
  "copy",
  "libx264",
  "h264_nvenc",
  "h264_qsv",
  "aac",
  "libopus",
  "mp2",
]);
function safeCodec(codec: string) {
  if (!SAFE_CODECS.has(codec)) throw new Error(`Unsupported codec: ${codec}`);
  return codec;
}
export function buildFfmpegArgs(
  source: InputSource,
  profile: StreamProfile,
  outputDir: string,
  outputs?: {
    protocol?: OutputProtocol;
    url?: string | null;
    mediaMtxUrl?: string;
  },
) {
  const args = [
    "-hide_banner",
    "-nostdin",
    "-loglevel",
    "warning",
    "-stats_period",
    "2",
  ];
  if (source.protocol === "UDP" || source.protocol === "RTP")
    args.push(
      "-fflags",
      "+genpts+discardcorrupt",
      "-thread_queue_size",
      "4096",
    );
  args.push("-i", source.url, "-map", "0:v?", "-map", "0:a?");
  args.push("-c:v", profile.copyVideo ? "copy" : safeCodec(profile.videoCodec));
  args.push("-c:a", profile.copyAudio ? "copy" : safeCodec(profile.audioCodec));
  if (!profile.copyVideo && profile.videoBitrateKbps)
    args.push("-b:v", `${profile.videoBitrateKbps}k`);
  if (!profile.copyAudio && profile.audioBitrateKbps)
    args.push("-b:a", `${profile.audioBitrateKbps}k`);
  if (!profile.copyVideo && profile.width && profile.height)
    args.push("-vf", `scale=${profile.width}:${profile.height}`);
  args.push(
    "-f",
    "hls",
    "-hls_time",
    String(profile.segmentSeconds),
    "-hls_list_size",
    String(profile.playlistSize),
    "-hls_flags",
    "delete_segments+append_list+independent_segments+program_date_time",
    "-hls_segment_filename",
    join(outputDir, "segment-%09d.ts"),
    join(outputDir, "index.m3u8"),
  );
  if (outputs?.protocol && outputs.protocol !== OutputProtocol.HLS) {
    if (!outputs.url)
      throw new Error(`${outputs.protocol} output URL is missing`);
    const parsed = new URL(outputs.url);
    const expected = outputs.protocol === OutputProtocol.UDP ? "udp:" : "srt:";
    if (parsed.protocol !== expected || !parsed.hostname || !parsed.port)
      throw new Error(`Invalid ${outputs.protocol} output URL`);
    args.push(
      "-map",
      "0:v?",
      "-map",
      "0:a?",
      "-c",
      "copy",
      "-f",
      "mpegts",
      outputs.url,
    );
  }
  if (outputs?.mediaMtxUrl) {
    const gateway = new URL(outputs.mediaMtxUrl);
    if (gateway.protocol !== "rtsp:" || !gateway.hostname)
      throw new Error("Invalid MediaMTX RTSP URL");
    args.push(
      "-map",
      "0:v?",
      "-map",
      "0:a?",
      "-c",
      "copy",
      "-rtsp_transport",
      "tcp",
      "-f",
      "rtsp",
      outputs.mediaMtxUrl,
    );
  }
  return args;
}
