import { describe, expect, it } from "vitest";
import { parseM3u } from "./m3u";
describe("M3U parser", () => {
  it("extracts authorized source metadata", () => {
    const entries = parseM3u(
      '#EXTM3U\n#EXTINF:-1 tvg-id="news" tvg-logo="https://img/logo.png" group-title="News",TAYO News\nudp://239.1.1.1:5000',
    );
    expect(entries).toEqual([
      {
        name: "TAYO News",
        url: "udp://239.1.1.1:5000",
        tvgId: "news",
        logoUrl: "https://img/logo.png",
        group: "News",
      },
    ]);
  });
  it("ignores URLs without EXTINF metadata", () =>
    expect(parseM3u("#EXTM3U\nhttp://10.0.0.1/live")).toEqual([]));
});
