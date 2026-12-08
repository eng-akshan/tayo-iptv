import { spawn } from "child_process";
import pino from "pino";

const log = pino({ level: process.env.LOG_LEVEL || "info" });

export function parseContentAnalysis(stderr: string) {
  return {
    frozen: /freeze_start\s*:/i.test(stderr),
    silent: /silence_start\s*:/i.test(stderr),
  };
}

export class ContentAnalyzer {
  private lastRun = new Map<string, number>();

  async analyze(
    channelId: string,
    path: string,
    options: { freeze: boolean; silence: boolean },
  ) {
    if (!options.freeze && !options.silence) return undefined;
    const now = Date.now();
    const interval = Number(process.env.CONTENT_ANALYSIS_SECONDS || 30) * 1000;
    if (now - (this.lastRun.get(channelId) || 0) < interval) return undefined;
    this.lastRun.set(channelId, now);
    try {
      return await this.run(path, options);
    } catch (error) {
      log.warn({ error, channelId }, "content analysis failed");
      return undefined;
    }
  }

  private run(path: string, options: { freeze: boolean; silence: boolean }) {
    return new Promise<{ frozen: boolean; silent: boolean }>(
      (resolve, reject) => {
        const args = ["-hide_banner", "-nostdin", "-i", path];
        if (options.freeze)
          args.push(
            "-map",
            "0:v:0?",
            "-vf",
            `freezedetect=n=${process.env.FREEZE_NOISE_DB || "-50dB"}:d=${process.env.FREEZE_DURATION_SECONDS || "2"}`,
          );
        if (options.silence)
          args.push(
            "-map",
            "0:a:0?",
            "-af",
            `silencedetect=n=${process.env.SILENCE_NOISE_DB || "-50dB"}:d=${process.env.SILENCE_DURATION_SECONDS || "2"}`,
          );
        args.push("-f", "null", "-");
        const child = spawn("ffmpeg", args, {
          shell: false,
          stdio: ["ignore", "ignore", "pipe"],
          env: { PATH: process.env.PATH || "/usr/bin:/bin" },
        });
        let stderr = "",
          settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          error ? reject(error) : resolve(parseContentAnalysis(stderr));
        };
        child.stderr.on("data", (data) => {
          stderr = (stderr + data.toString()).slice(-200_000);
        });
        child.once("error", (error) => finish(error));
        child.once("exit", (code) =>
          finish(code === 0 ? undefined : new Error(`analysis exited ${code}`)),
        );
        const timer = setTimeout(() => {
          child.kill("SIGKILL");
          finish(new Error("content analysis timed out"));
        }, 20_000);
      },
    );
  }
}
