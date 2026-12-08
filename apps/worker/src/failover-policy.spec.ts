import { describe, expect, it } from "vitest";
import { backupCandidates, failoverDue } from "./failover-policy";
describe("failover policy", () => {
  it("waits for both confirmation and cooldown windows", () => {
    expect(failoverDue(30_000, 15_000, 20, 0, 10)).toBe(false);
    expect(failoverDue(40_000, 15_000, 20, 35_000, 10)).toBe(false);
    expect(failoverDue(60_000, 15_000, 20, 20_000, 10)).toBe(true);
  });
  it("only returns lower-priority backups in order", () =>
    expect(
      backupCandidates(
        [
          { priority: 3, source: "c" },
          { priority: 0, source: "primary" },
          { priority: 2, source: "b" },
          { priority: 1, source: "a" },
        ],
        1,
      ).map((x) => x.source),
    ).toEqual(["b", "c"]));
});
