import { PrismaClient } from "@prisma/client";
import { spawn } from "child_process";
import { createHash } from "crypto";
import { createReadStream } from "fs";
import { mkdir, readdir, rm, stat } from "fs/promises";
import { join, resolve } from "path";
import { Notifier } from "./notifier";

function run(command: string, args: string[], env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolvePromise, reject) => {
    const child = spawn(command, args, {
      shell: false,
      env,
      stdio: ["ignore", "ignore", "pipe"],
    });
    let error = "";
    child.stderr.on("data", (data) => (error += data.toString().slice(-4000)));
    child.once("error", reject);
    child.once("exit", (code) =>
      code === 0
        ? resolvePromise()
        : reject(new Error(`${command} exited ${code}: ${error}`)),
    );
  });
}
async function checksum(path: string) {
  return new Promise<string>((resolvePromise, reject) => {
    const hash = createHash("sha256");
    createReadStream(path)
      .on("data", (chunk) => hash.update(chunk))
      .on("error", reject)
      .on("end", () => resolvePromise(hash.digest("hex")));
  });
}

export class BackupService {
  private root = resolve(process.env.BACKUP_ROOT || "/var/lib/tayo/backups");
  constructor(
    private prisma: PrismaClient,
    private notifier: Notifier,
  ) {}
  async execute(reason: "manual" | "scheduled") {
    await mkdir(this.root, { recursive: true });
    const record = await this.prisma.backupJob.create({
      data: { status: "RUNNING" },
    });
    const stamp = new Date()
      .toISOString()
      .replaceAll(":", "-")
      .replaceAll(".", "-");
    const path = join(this.root, `tayo-${stamp}-${record.id.slice(0, 8)}.dump`);
    try {
      const url = new URL(process.env.DATABASE_URL || "");
      const env = {
        ...process.env,
        PGHOST: url.hostname,
        PGPORT: url.port || "5432",
        PGUSER: decodeURIComponent(url.username),
        PGPASSWORD: decodeURIComponent(url.password),
        PGDATABASE: url.pathname.slice(1),
      };
      await run(
        "pg_dump",
        ["--format=custom", "--no-owner", "--file", path],
        env,
      );
      await run("pg_restore", ["--list", path], env);
      const digest = await checksum(path);
      await this.prisma.backupJob.update({
        where: { id: record.id },
        data: {
          status: "VERIFIED",
          path,
          checksum: digest,
          completedAt: new Date(),
        },
      });
      await this.prune();
      await this.notifier.safeSend({
        type: "BACKUP_SUCCESS",
        severity: "INFO",
        message: `Database backup verified (${reason}): ${path}`,
        dedupeKey: `backup:success:${record.id}`,
      });
      await this.notifier.safeSend({
        type: "BACKUP_RECOVERED",
        severity: "INFO",
        message: "Database backups are healthy again",
        dedupeKey: "backup:failure",
        recovery: true,
      });
      return { ...record, status: "VERIFIED", path, checksum: digest };
    } catch (error) {
      await rm(path, { force: true });
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.backupJob.update({
        where: { id: record.id },
        data: { status: "FAILED", error: message, completedAt: new Date() },
      });
      await this.notifier.safeSend({
        type: "BACKUP_FAILURE",
        severity: "CRITICAL",
        message: `Database backup failed: ${message}`,
        dedupeKey: "backup:failure",
      });
      throw error;
    }
  }
  private async prune() {
    const cutoff =
      Date.now() - Number(process.env.BACKUP_RETENTION_DAYS || 14) * 86400000;
    for (const file of await readdir(this.root)) {
      if (!file.endsWith(".dump")) continue;
      const path = join(this.root, file);
      if ((await stat(path)).mtimeMs < cutoff) await rm(path, { force: true });
    }
  }
}
