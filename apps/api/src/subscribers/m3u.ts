export interface M3uEntry {
  name: string;
  url: string;
  tvgId?: string;
  logoUrl?: string;
  group?: string;
}
export function parseM3u(content: string): M3uEntry[] {
  const lines = content
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const entries: M3uEntry[] = [];
  let pending: Omit<M3uEntry, "url"> | undefined;
  for (const line of lines) {
    if (line.startsWith("#EXTINF:")) {
      const comma = line.lastIndexOf(",");
      if (comma < 0) continue;
      const attrs = line.slice(0, comma);
      const attr = (name: string) =>
        attrs.match(new RegExp(`${name}="([^"]*)"`, "i"))?.[1];
      pending = {
        name: line.slice(comma + 1).trim() || `Channel ${entries.length + 1}`,
        tvgId: attr("tvg-id"),
        logoUrl: attr("tvg-logo"),
        group: attr("group-title"),
      };
    } else if (!line.startsWith("#") && pending) {
      entries.push({ ...pending, url: line });
      pending = undefined;
    }
  }
  return entries;
}
