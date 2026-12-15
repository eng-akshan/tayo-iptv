import { describe, expect, it } from "vitest";
import { validateVodLocation } from "./media.controller";

describe("VOD source policy", () => {
  it("accepts safe uploaded file names", async () => {
    await expect(validateVodLocation("movie.mp4", "UPLOAD")).resolves.toBe(
      "movie.mp4",
    );
  });
  it("blocks uploaded path traversal", async () => {
    await expect(
      validateVodLocation("../movie.mp4", "UPLOAD"),
    ).rejects.toThrow(/safe relative path/);
  });
  it("blocks direct URLs targeting loopback", async () => {
    await expect(
      validateVodLocation("https://127.0.0.1/movie.mp4", "DIRECT_URL"),
    ).rejects.toThrow(/blocked/);
  });
  it("restricts YouTube mode to YouTube hosts", async () => {
    await expect(
      validateVodLocation("https://127.0.0.1/watch?v=test", "YOUTUBE"),
    ).rejects.toThrow(/YouTube/);
  });
});
