import { describe, expect, it } from "vitest";
import { sanitizeYouTubeCookies } from "./youtube-settings.service";

describe("YouTube cookie sanitization", () => {
  it("keeps YouTube and Google cookies but removes unrelated sites", () => {
    const result = sanitizeYouTubeCookies(
      "# Netscape HTTP Cookie File\n#HttpOnly_.youtube.com\tTRUE\t/\tTRUE\t0\tSID\tyt\n.example.com\tTRUE\t/\tTRUE\t0\tSID\tprivate\n.google.com\tTRUE\t/\tTRUE\t0\tCONSENT\tyes\n",
    );
    expect(result.cookieCount).toBe(2);
    expect(result.output).toContain(".youtube.com");
    expect(result.output).toContain(".google.com");
    expect(result.output).not.toContain(".example.com");
  });

  it("rejects files without YouTube cookies", () => {
    expect(() =>
      sanitizeYouTubeCookies(
        "# Netscape HTTP Cookie File\n.example.com\tTRUE\t/\tTRUE\t0\tSID\tprivate\n",
      ),
    ).toThrow("No YouTube cookies");
  });
});
