import { BadRequestException } from "@nestjs/common";
import { SourceProtocol } from "@prisma/client";
import { isIP } from "net";
import { resolve4 } from "dns/promises";

const SCHEMES: Record<SourceProtocol, string[]> = {
  UDP: ["udp:"],
  RTP: ["rtp:"],
  SRT: ["srt:"],
  RTSP: ["rtsp:"],
  RTMP: ["rtmp:"],
  HTTP: ["http:"],
  HTTPS: ["https:"],
  HLS: ["http:", "https:"],
  YOUTUBE: ["https:"],
  MPEG_TS: ["udp:", "http:", "https:"],
};

function isYouTubeHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return (
    host === "youtu.be" ||
    host === "youtube.com" ||
    host.endsWith(".youtube.com")
  );
}

function ipv4Number(ip: string) {
  return ip.split(".").reduce((n, part) => (n << 8) + Number(part), 0) >>> 0;
}
function inCidr(ip: string, cidr: string) {
  const [network, bitsRaw] = cidr.trim().split("/");
  if (isIP(ip) !== 4 || isIP(network) !== 4) return false;
  const bits = Number(bitsRaw);
  if (!Number.isInteger(bits) || bits < 0 || bits > 32) return false;
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(ip) & mask) === (ipv4Number(network) & mask);
}

export async function validateSourceUrl(raw: string, protocol: SourceProtocol) {
  if (raw.length > 2048 || /[\r\n\0]/.test(raw))
    throw new BadRequestException("Invalid source URL");
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new BadRequestException("Malformed source URL");
  }
  if (!SCHEMES[protocol].includes(parsed.protocol))
    throw new BadRequestException(`URL scheme does not match ${protocol}`);
  if (parsed.username || parsed.password)
    throw new BadRequestException("Inline source credentials are not accepted");
  if (!parsed.hostname)
    throw new BadRequestException("Source host is required");
  const trustedYouTube =
    protocol === SourceProtocol.YOUTUBE && isYouTubeHost(parsed.hostname);
  if (protocol === SourceProtocol.YOUTUBE && !trustedYouTube)
    throw new BadRequestException("YouTube sources must use a youtube.com or youtu.be URL");
  const allowPublic =
    process.env.SOURCE_ALLOW_PUBLIC_HTTP === "true" &&
    ["http:", "https:"].includes(parsed.protocol);
  const cidrs = (
    process.env.SOURCE_ALLOWED_CIDRS ||
    "10.0.0.0/8,172.16.0.0/12,192.168.0.0/16,224.0.0.0/4"
  ).split(",");
  if (
    ["localhost", "localhost.localdomain"].includes(
      parsed.hostname.toLowerCase(),
    ) ||
    parsed.hostname === "169.254.169.254"
  )
    throw new BadRequestException("Local and metadata targets are blocked");
  let addresses: string[];
  if (isIP(parsed.hostname) === 4) addresses = [parsed.hostname];
  else if (isIP(parsed.hostname))
    throw new BadRequestException("IPv6 source policies are not configured");
  else {
    try {
      addresses = await resolve4(parsed.hostname);
    } catch {
      throw new BadRequestException("Source hostname could not be resolved");
    }
  }
  const alwaysBlocked = ["0.0.0.0/8", "127.0.0.0/8", "169.254.0.0/16"];
  if (
    addresses.some(
      (ip) =>
        alwaysBlocked.some((cidr) => inCidr(ip, cidr)) ||
        (!allowPublic &&
          !trustedYouTube &&
          !cidrs.some((cidr) => inCidr(ip, cidr))),
    )
  )
    throw new BadRequestException(
      "Source address is outside the allowed network policy",
    );
  return parsed.toString();
}
