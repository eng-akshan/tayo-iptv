import { afterEach, describe, expect, it, vi } from "vitest";
import { SourceProtocol } from "@prisma/client";
import { validateSourceUrl } from "./source-security";

vi.mock("dns/promises", () => ({
  resolve4: vi.fn(async () => ["142.250.191.142"]),
}));
describe("source URL policy", () => {
  afterEach(() => {
    delete process.env.SOURCE_ALLOW_PUBLIC_HTTP;
    delete process.env.SOURCE_ALLOWED_CIDRS;
  });
  it("accepts configured multicast", async () =>
    expect(
      await validateSourceUrl("udp://239.10.10.10:5000", SourceProtocol.UDP),
    ).toContain("239.10.10.10"));
  it("rejects a mismatched scheme", async () =>
    await expect(
      validateSourceUrl("http://10.0.0.2/live", SourceProtocol.UDP),
    ).rejects.toThrow());
  it("blocks metadata endpoints", async () =>
    await expect(
      validateSourceUrl("http://169.254.169.254/latest", SourceProtocol.HTTP),
    ).rejects.toThrow());
  it("rejects inline credentials", async () =>
    await expect(
      validateSourceUrl("rtsp://user:pass@10.0.0.4/live", SourceProtocol.RTSP),
    ).rejects.toThrow());
  it("accepts an explicitly allowlisted public source", async () => {
    process.env.SOURCE_ALLOWED_CIDRS = "102.38.49.32/32";
    await expect(
      validateSourceUrl(
        "http://102.38.49.32/hls/AZISLAMIC_.m3u8",
        SourceProtocol.HLS,
      ),
    ).resolves.toBe("http://102.38.49.32/hls/AZISLAMIC_.m3u8");
  });
  it("accepts an explicit YouTube Live source without opening public HTTP", async () =>
    expect(
      await validateSourceUrl(
        "https://youtu.be/QEPyPz8SJRE",
        SourceProtocol.YOUTUBE,
      ),
    ).toBe("https://youtu.be/QEPyPz8SJRE"));
  it("rejects non-YouTube hosts for the YouTube protocol", async () =>
    await expect(
      validateSourceUrl(
        "https://example.com/watch?v=QEPyPz8SJRE",
        SourceProtocol.YOUTUBE,
      ),
    ).rejects.toThrow("youtube.com or youtu.be"));
});
