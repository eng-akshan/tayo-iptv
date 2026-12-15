import { InputSource, SourceProtocol } from "@prisma/client";
import { spawn } from "child_process";
import { readFileSync, statSync, writeFileSync } from "fs";
import { join } from "path";
import { tmpdir } from "os";

const RESOLVED_HOSTS = ["googlevideo.com", "youtube.com"];
let materializedCookiesFile: string | undefined;

function writableCookiesFile(contents: Buffer) {
  materializedCookiesFile ||= join(
    tmpdir(),
    `tayo-youtube-cookies-${process.pid}.txt`,
  );
  writeFileSync(materializedCookiesFile, contents, { mode: 0o600 });
  return materializedCookiesFile;
}

function usableCookiesFile() {
  const configuredFile =
    process.env.YOUTUBE_COOKIES_FILE?.trim() ||
    "/var/lib/tayo/youtube/cookies.txt";
  if (configuredFile) {
    try {
      const stat = statSync(configuredFile);
      if (stat.isFile() && stat.size > 0)
        return writableCookiesFile(readFileSync(configuredFile));
    } catch {
      // Fall back to the Base64 configuration below.
    }
  }
  const encoded = process.env.YOUTUBE_COOKIES_BASE64?.trim();
  if (!encoded) return undefined;
  const contents = Buffer.from(encoded, "base64");
  if (!contents.length || contents.length > 1_048_576)
    throw new Error("YOUTUBE_COOKIES_BASE64 is empty or larger than 1 MiB");
  return writableCookiesFile(contents);
}

export function buildYouTubeResolverArgs(
  rawUrl: string,
  cookiesFile = usableCookiesFile(),
) {
  const args = [
    "--ignore-config",
    "--no-playlist",
    "--no-warnings",
    "--no-progress",
    "--socket-timeout",
    "15",
    "--retries",
    "3",
    "--fragment-retries",
    "3",
    "--extractor-retries",
    "3",
    "--format",
    "best[protocol^=m3u8]/best[ext=mp4]/best",
    "--get-url",
  ];
  if (cookiesFile) args.push("--cookies", cookiesFile);
  args.push(rawUrl);
  return args;
}

export function parseResolvedYouTubeUrl(output: string) {
  const candidate = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^https:\/\//i.test(line));
  if (!candidate) throw new Error("YouTube did not return a playable media URL");
  const parsed = new URL(candidate);
  const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
  if (
    !RESOLVED_HOSTS.some(
      (allowed) => host === allowed || host.endsWith(`.${allowed}`),
    )
  )
    throw new Error("YouTube returned an unexpected media host");
  return parsed.toString();
}

export function resolveYouTubeSource(rawUrl: string) {
  return new Promise<string>((resolve, reject) => {
    const child = spawn(
      "yt-dlp",
      buildYouTubeResolverArgs(rawUrl),
      {
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
        env: { PATH: process.env.PATH || "/usr/local/bin:/usr/bin:/bin" },
      },
    );
    let stdout = "";
    let stderr = "";
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (child.exitCode === null) child.kill("SIGKILL");
      if (error) reject(error);
      else {
        try {
          resolve(parseResolvedYouTubeUrl(stdout));
        } catch (parseError) {
          reject(parseError);
        }
      }
    };
    child.stdout.on("data", (data: Buffer) => {
      if (stdout.length < 16_384) stdout += data.toString();
    });
    child.stderr.on("data", (data: Buffer) => {
      if (stderr.length < 4_096) stderr += data.toString();
    });
    child.once("error", (error) => finish(error));
    child.once("exit", (code) =>
      code === 0
        ? finish()
        : finish(
            new Error(
              `Unable to resolve YouTube source${stderr.trim() ? `: ${stderr.trim().slice(-500)}` : ""}`,
            ),
          ),
    );
    const timer = setTimeout(
      () => finish(new Error("YouTube source resolution timed out")),
      35_000,
    );
  });
}

export async function resolveInputSource(source: InputSource) {
  if (source.protocol !== SourceProtocol.YOUTUBE) return source;
  return { ...source, url: await resolveYouTubeSource(source.url) };
}
