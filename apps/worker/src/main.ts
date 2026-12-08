import { PrismaClient } from "@prisma/client";
import { Queue, Worker } from "bullmq";
import IORedis from "ioredis";
import pino from "pino";
import {
  BACKUP_QUEUE,
  BackupJobPayload,
  MEDIA_QUEUE,
  MediaJobPayload,
  STREAM_QUEUE,
  StreamJob,
  streamQueueFor,
} from "@tayo/common";
import { BackupService } from "./backup-service";
import { Notifier } from "./notifier";
import { ResourceMonitor } from "./resource-monitor";
import { StreamSupervisor } from "./supervisor";
import { MediaService } from "./media-service";

const log = pino({ level: process.env.LOG_LEVEL || "info" });
const prisma = new PrismaClient();
const redis = new IORedis(process.env.REDIS_URL || "redis://localhost:6379", {
  maxRetriesPerRequest: null,
});
const notifier = new Notifier(prisma, redis);
const supervisor = new StreamSupervisor(prisma, redis, notifier);
const resources = new ResourceMonitor(prisma, redis, notifier);
const backups = new BackupService(prisma, notifier);
const media = new MediaService(prisma);

async function main() {
  await prisma.$connect();
  await resources.start();
  await media.init();
  await supervisor.init();
  const processStream = async (job: any) => {
    switch (job.data.action) {
      case "start":
        return supervisor.start(job.data.channelId);
      case "stop":
        return supervisor.stop(job.data.channelId);
      case "restart":
        return supervisor.restart(job.data.channelId);
      case "probe":
        return;
    }
  };
  const streamWorkers = [
    STREAM_QUEUE,
    streamQueueFor(process.env.WORKER_ID || "worker-1"),
  ].map(
    (queueName) =>
      new Worker<StreamJob>(queueName, processStream, {
        connection: redis,
        concurrency: Number(process.env.WORKER_CONCURRENCY || 4),
        lockDuration: 30000,
      }),
  );
  const backupWorker = new Worker<BackupJobPayload>(
    BACKUP_QUEUE,
    (job) => backups.execute(job.data.reason),
    { connection: redis, concurrency: 1, lockDuration: 30 * 60 * 1000 },
  );
  const backupQueue = new Queue<BackupJobPayload>(BACKUP_QUEUE, {
    connection: redis,
  });
  const mediaWorker = new Worker<MediaJobPayload>(
    MEDIA_QUEUE,
    (job) =>
      job.data.action === "PROCESS_VOD"
        ? media.processVod(job.data.vodItemId)
        : media.record(job.data.recordingId, job.data.durationSeconds),
    {
      connection: redis,
      concurrency: Number(process.env.MEDIA_CONCURRENCY || 2),
      lockDuration: 24 * 3600 * 1000,
    },
  );
  await backupQueue.add(
    "scheduled-backup",
    { reason: "scheduled" },
    {
      jobId: "scheduled-backup",
      repeat: { pattern: process.env.BACKUP_CRON || "0 2 * * *" },
      removeOnComplete: 30,
      removeOnFail: 100,
    },
  );
  streamWorkers.forEach((streamWorker) =>
    streamWorker.on("failed", (job, error) =>
      log.error({ jobId: job?.id, err: error }, "stream job failed"),
    ),
  );
  mediaWorker.on("failed", (job, error) =>
    log.error({ jobId: job?.id, err: error }, "media job failed"),
  );
  backupWorker.on("failed", (job, error) =>
    log.error({ jobId: job?.id, err: error }, "backup job failed"),
  );
  const shutdown = async () => {
    log.info("shutting down");
    await Promise.all([
      ...streamWorkers.map((worker) => worker.close()),
      mediaWorker.close(),
      backupWorker.close(),
      backupQueue.close(),
    ]);
    await supervisor.close();
    media.close();
    await resources.stop();
    await redis.quit();
    await prisma.$disconnect();
    process.exit(0);
  };
  process.on("SIGTERM", () => void shutdown());
  process.on("SIGINT", () => void shutdown());
  log.info("TAYO Phase 4 worker ready");
}
main().catch((error) => {
  log.fatal(error);
  process.exit(1);
});
