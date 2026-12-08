import { describe, expect, it } from "vitest";
import { STREAM_QUEUE, streamQueueFor } from "@tayo/common";

describe("stream queue names", () => {
  it("uses the shared queue when no worker is targeted", () => {
    expect(streamQueueFor()).toBe(STREAM_QUEUE);
  });

  it("creates a BullMQ-safe targeted queue name", () => {
    const queueName = streamQueueFor("edge:worker/1");

    expect(queueName).toBe("stream-control-edge%3Aworker%2F1");
    expect(queueName).not.toContain(":");
  });
});
