import { spawn } from "child_process";
import pino from "pino";

const log = pino({ level: process.env.LOG_LEVEL || "info" });

export interface TransportAnalysis {
  continuityErrors: number;
  hasAudio: boolean;
  hasVideo: boolean;
  healthy: boolean;
}

function numeric(value: unknown) {
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return 0;
}

export function extractTransportAnalysis(
  report: unknown,
  maxContinuityErrors = 0,
): TransportAnalysis {
  let continuityErrors = 0,
    hasAudio = false,
    hasVideo = false;
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      const normalized = key.toLowerCase().replace(/[_-]/g, " ");
      if (normalized.includes("continuity") && normalized.includes("error"))
        continuityErrors += numeric(child);
      if (typeof child === "string") {
        const text = `${normalized} ${child.toLowerCase()}`;
        if (/\baudio\b|aac|ac-3|mpeg-?1.*layer/.test(text)) hasAudio = true;
        if (/\bvideo\b|h\.?(26[45])|hevc|avc|mpeg-?2 video/.test(text))
          hasVideo = true;
      }
      visit(child);
    }
  };
  visit(report);
  return {
    continuityErrors,
    hasAudio,
    hasVideo,
    healthy: continuityErrors <= maxContinuityErrors,
  };
}

export class TransportAnalyzer {
  private unavailable = false;
  private lastRun = new Map<string, number>();

  async analyze(channelId: string, path: string) {
    if (process.env.TSDUCK_ENABLED === "false" || this.unavailable)
      return undefined;
    const now = Date.now();
    const interval = Number(process.env.TSDUCK_ANALYSIS_SECONDS || 30) * 1000;
    if (now - (this.lastRun.get(channelId) || 0) < interval) return undefined;
    this.lastRun.set(channelId, now);
    try {
      const report = await this.run(path);
      return extractTransportAnalysis(
        report,
        Number(process.env.TSDUCK_MAX_CONTINUITY_ERRORS || 0),
      );
    } catch (error: any) {
      if (error?.code === "ENOENT") {
        this.unavailable = true;
        log.warn("tsanalyze is unavailable; TSDuck checks are disabled");
      } else log.warn({ error, channelId }, "TSDuck analysis failed");
      return undefined;
    }
  }

  private run(path: string) {
    return new Promise<unknown>((resolve, reject) => {
      const child = spawn("tsanalyze", ["--json", "--deterministic", path], {
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        env: { PATH: process.env.PATH || "/usr/bin:/bin" },
      });
      let stdout = "",
        stderr = "",
        settled = false;
      const finish = (error?: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (error) reject(error);
        else {
          try {
            resolve(JSON.parse(stdout));
          } catch {
            reject(new Error(`Invalid tsanalyze JSON: ${stderr.slice(-1000)}`));
          }
        }
      };
      child.stdout.on("data", (data) => {
        stdout = (stdout + data.toString()).slice(-4_000_000);
      });
      child.stderr.on("data", (data) => {
        stderr = (stderr + data.toString()).slice(-4000);
      });
      child.once("error", (error) => finish(error));
      child.once("exit", (code) =>
        finish(
          code === 0
            ? undefined
            : new Error(`tsanalyze exited ${code}: ${stderr}`),
        ),
      );
      const timer = setTimeout(() => {
        child.kill("SIGKILL");
        finish(new Error("tsanalyze timed out"));
      }, 15_000);
    });
  }
}
