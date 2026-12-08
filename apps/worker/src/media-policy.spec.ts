import { describe, expect, it } from "vitest";
import { resolve } from "path";
import { pathInside } from "./media-policy";
describe("media path policy", () => {
  const root = resolve("safe-media");
  it("allows files below the configured root", () =>
    expect(pathInside(root, resolve(root, "movie.mp4"))).toBe(true));
  it("blocks sibling and parent traversal targets", () => {
    expect(pathInside(root, resolve(root, "..", "secret.mp4"))).toBe(false);
    expect(pathInside(root, root)).toBe(false);
  });
});
