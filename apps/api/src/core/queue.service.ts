import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { randomUUID } from "crypto";
import {
  BACKUP_QUEUE,
  BackupJobPayload,
  STREAM_QUEUE,
  MEDIA_QUEUE,
  MediaJobPayload,
  streamQueueFor,
  StreamAction,
  StreamJob,
} from "@tayo/common";
import { PrismaService } from "./prisma.service";

@Injectable()
export class QueueService implements OnModuleDestroy {
  private streamQueues = new Map<string, Queue<StreamJob>>();
  constructor(private prisma: PrismaService) {}
  readonly connection = new IORedis(
    process.env.REDIS_URL || "redis://localhost:6379",
    { maxRetriesPerRequest: null },
  );
  readonly queue = new Queue<StreamJob>(STREAM_QUEUE, {
    connection: this.connection,
  });
  readonly backupQueue = new Queue<BackupJobPayload>(BACKUP_QUEUE, {
    connection: this.connection,
  });
  readonly mediaQueue = new Queue<MediaJobPayload>(MEDIA_QUEUE, {
    connection: this.connection,
  });

  async enqueue(channelId: string, action: StreamAction, requestedBy?: string) {
    const job = { channelId, action, requestedBy, correlationId: randomUUID() };
    const channel = await this.prisma.channel.findUnique({
      where: { id: channelId },
      include: { server: { select: { name: true } } },
    });
    const queueName = streamQueueFor(channel?.server?.name);
    let queue = this.streamQueues.get(queueName);
    if (!queue) {
      queue =
        queueName === STREAM_QUEUE
          ? this.queue
          : new Queue<StreamJob>(queueName, { connection: this.connection });
      this.streamQueues.set(queueName, queue);
    }
    return queue.add(`${action}:${channelId}`, job, {
      jobId: `${action}-${channelId}-${Date.now()}`,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
      removeOnComplete: 200,
      removeOnFail: 500,
    });
  }
  async ping() {
    return this.connection.ping();
  }
  async enqueueBackup(requestedBy?: string) {
    return this.backupQueue.add(
      "manual-backup",
      { requestedBy, reason: "manual" },
      {
        jobId: `manual-${Date.now()}`,
        removeOnComplete: 30,
        removeOnFail: 100,
      },
    );
  }
  enqueueMedia(data: MediaJobPayload, options: any = {}) {
    return this.mediaQueue.add(data.action, data, {
      ...options,
      removeOnComplete: 100,
      removeOnFail: 300,
    });
  }
  async onModuleDestroy() {
    await Promise.all([
      this.queue.close(),
      this.backupQueue.close(),
      this.mediaQueue.close(),
      ...[...this.streamQueues.values()]
        .filter((queue) => queue !== this.queue)
        .map((queue) => queue.close()),
    ]);
    await this.connection.quit();
  }
}
