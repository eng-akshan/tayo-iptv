import { isAbsolute, relative } from "path";
import { resolve4 } from "dns/promises";
import { isIP } from "net";
export function pathInside(root: string, candidate: string) {
  const rel = relative(root, candidate);
  return rel !== "" && !rel.startsWith("..") && !isAbsolute(rel);
}

function ipv4Number(ip: string) {
  return ip.split(".").reduce((value, part) => (value << 8) + Number(part), 0) >>> 0;
}
function inCidr(ip: string, cidr: string) {
  const [network, bitsRaw] = cidr.split("/");
  if (isIP(ip) !== 4 || isIP(network) !== 4) return false;
  const bits = Number(bitsRaw);
  const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
  return (ipv4Number(ip) & mask) === (ipv4Number(network) & mask);
}
function isYouTubeHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return host === "youtu.be" || host === "youtube.com" || host.endsWith(".youtube.com");
}

export async function validateRemoteMediaUrl(rawUrl: string, youtube = false) {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" || parsed.username || parsed.password)
    throw new Error("Remote media must use HTTPS without inline credentials");
  if (youtube && !isYouTubeHost(parsed.hostname))
    throw new Error("YouTube media must use a youtube.com or youtu.be URL");
  const addresses = isIP(parsed.hostname) === 4
    ? [parsed.hostname]
    : isIP(parsed.hostname)
      ? []
      : await resolve4(parsed.hostname).catch(() => []);
  if (!addresses.length) throw new Error("Media hostname could not be resolved");
  const blocked = [
    "0.0.0.0/8", "10.0.0.0/8", "100.64.0.0/10", "127.0.0.0/8",
    "169.254.0.0/16", "172.16.0.0/12", "192.168.0.0/16", "224.0.0.0/4",
  ];
  if (addresses.some((address) => blocked.some((cidr) => inCidr(address, cidr))))
    throw new Error("Private, local, and metadata media targets are blocked");
  return parsed.toString();
}
