import { describe, expect, it } from "vitest";
import { parseXmltvTime, xmlEscape } from "./xmltv";
describe("XMLTV helpers", () => {
  it("normalizes timezone offsets to UTC", () =>
    expect(parseXmltvTime("20261207123000 +0300").toISOString()).toBe(
      "2026-12-07T09:30:00.000Z",
    ));
  it("escapes generated XML", () =>
    expect(xmlEscape("A&B <News>")).toBe("A&amp;B &lt;News&gt;"));
});
