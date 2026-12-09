import { BadRequestException, Injectable } from "@nestjs/common";
import { mkdir, rename, rm, stat, writeFile } from "fs/promises";
import { dirname, join } from "path";

const COOKIE_PATH =
  process.env.YOUTUBE_COOKIES_FILE || "/var/lib/tayo/youtube/cookies.txt";
const ALLOWED_COOKIE_HOSTS = [
  "youtube.com",
  "youtu.be",
  "google.com",
  "googlevideo.com",
];

function allowedCookieDomain(raw: string) {
  const host = raw.trim().toLowerCase().replace(/^\.?/, "");
  return ALLOWED_COOKIE_HOSTS.some(
    (allowed) => host === allowed || host.endsWith(`.${allowed}`),
  );
}

export function sanitizeYouTubeCookies(contents: string) {
  const normalized = contents.replace(/\r\n/g, "\n");
  if (!/# (Netscape HTTP Cookie File|HTTP Cookie File)/.test(normalized))
    throw new BadRequestException("Select a Netscape cookies.txt file");
  const retained = normalized.split("\n").filter((line) => {
    if (!line || (line.startsWith("#") && !line.startsWith("#HttpOnly_")))
      return true;
    const domain =
      line.replace(/^#HttpOnly_/, "").split("\t", 1)[0] || "";
    return allowedCookieDomain(domain);
  });
  const cookieRows = retained.filter(
    (line) => line && (!line.startsWith("#") || line.startsWith("#HttpOnly_")),
  );
  if (!cookieRows.length)
    throw new BadRequestException("No YouTube cookies were found in this file");
  const output = `${retained.join("\n").trim()}\n`;
  if (Buffer.byteLength(output) > 500_000)
    throw new BadRequestException("YouTube cookies file is too large");
  return { output, cookieCount: cookieRows.length };
}

@Injectable()
export class YouTubeSettingsService {
  async status() {
    try {
      const details = await stat(COOKIE_PATH);
      return {
        configured: details.isFile() && details.size > 0,
        updatedAt: details.mtime.toISOString(),
      };
    } catch {
      return { configured: false, updatedAt: null };
    }
  }

  async configure(contents: string) {
    const { output, cookieCount } = sanitizeYouTubeCookies(contents);
    await mkdir(dirname(COOKIE_PATH), { recursive: true });
    const temporary = join(dirname(COOKIE_PATH), `.cookies-${process.pid}.tmp`);
    // The named volume is shared read-only with the unprivileged worker user.
    // Docker images may assign different numeric UIDs, so the file itself must
    // be world-readable inside this isolated volume.
    await writeFile(temporary, output, { mode: 0o644 });
    await rename(temporary, COOKIE_PATH);
    return { configured: true, cookieCount, updatedAt: new Date().toISOString() };
  }

  async remove() {
    await rm(COOKIE_PATH, { force: true });
    return { configured: false, updatedAt: null };
  }
}
