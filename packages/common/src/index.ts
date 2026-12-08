export const STREAM_QUEUE = "stream-control";
export const BACKUP_QUEUE = "backup-control";
export const MEDIA_QUEUE = "media-control";
export const streamQueueFor = (workerId?: string) =>
  workerId ? `${STREAM_QUEUE}-${encodeURIComponent(workerId)}` : STREAM_QUEUE;

export type StreamAction = "start" | "stop" | "restart" | "probe";

export interface StreamJob {
  channelId: string;
  action: StreamAction;
  requestedBy?: string;
  correlationId: string;
}

export interface BackupJobPayload {
  requestedBy?: string;
  reason: "manual" | "scheduled";
}
export type MediaJobPayload =
  | { action: "PROCESS_VOD"; vodItemId: string }
  | { action: "RECORD_CHANNEL"; recordingId: string; durationSeconds: number };

export interface ChannelLiveEvent {
  channelId: string;
  status: "STARTING" | "ONLINE" | "WARNING" | "OFFLINE" | "STOPPING";
  message?: string;
  at: string;
  bitrateKbps?: number;
}

export const SUPPORTED_SOURCE_PROTOCOLS = [
  "UDP",
  "RTP",
  "SRT",
  "RTSP",
  "RTMP",
  "HTTP",
  "HTTPS",
  "HLS",
  "MPEG_TS",
] as const;
