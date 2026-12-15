import { describe, expect, it } from "vitest";
import { resolve } from "path";
import { pathInside, validateRemoteMediaUrl } from "./media-policy";
describe("media path policy", () => {
  const root = resolve("safe-media");
  it("allows files below the configured root", () =>
    expect(pathInside(root, resolve(root, "movie.mp4"))).toBe(true));
  it("blocks sibling and parent traversal targets", () => {
    expect(pathInside(root, resolve(root, "..", "secret.mp4"))).toBe(false);
    expect(pathInside(root, root)).toBe(false);
  });
  it("blocks loopback remote media", async () => {
    await expect(
      validateRemoteMediaUrl("https://127.0.0.1/movie.mp4"),
    ).rejects.toThrow(/blocked/);
  });
  it("restricts YouTube mode to YouTube hosts", async () => {
    await expect(
      validateRemoteMediaUrl("https://127.0.0.1/watch?v=test", true),
    ).rejects.toThrow(/YouTube/);
  });
});
