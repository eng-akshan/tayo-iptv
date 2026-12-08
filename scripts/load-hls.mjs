const target = process.env.HLS_LOAD_URL;
const concurrency = Math.max(1, Number(process.env.HLS_LOAD_CONCURRENCY || 20));
const durationMs =
  Math.max(5, Number(process.env.HLS_LOAD_SECONDS || 30)) * 1000;
if (!target) {
  console.error("Set HLS_LOAD_URL to an authorized playlist or segment URL.");
  process.exit(2);
}

let requests = 0,
  failures = 0,
  bytes = 0;
const latencies = [];
const deadline = Date.now() + durationMs;

async function client() {
  while (Date.now() < deadline) {
    const started = performance.now();
    try {
      const response = await fetch(target, { cache: "no-store" });
      const body = await response.arrayBuffer();
      requests++;
      bytes += body.byteLength;
      if (!response.ok) failures++;
    } catch {
      requests++;
      failures++;
    }
    latencies.push(performance.now() - started);
  }
}

await Promise.all(Array.from({ length: concurrency }, client));
latencies.sort((a, b) => a - b);
const percentile = (value) =>
  latencies[
    Math.min(latencies.length - 1, Math.floor(latencies.length * value))
  ] || 0;
console.log(
  JSON.stringify(
    {
      target: new URL(target).origin,
      concurrency,
      durationSeconds: durationMs / 1000,
      requests,
      failures,
      requestsPerSecond: Number((requests / (durationMs / 1000)).toFixed(2)),
      throughputMbps: Number(((bytes * 8) / durationMs / 1000).toFixed(2)),
      latencyMs: {
        p50: Number(percentile(0.5).toFixed(1)),
        p95: Number(percentile(0.95).toFixed(1)),
        p99: Number(percentile(0.99).toFixed(1)),
      },
    },
    null,
    2,
  ),
);
if (failures) process.exitCode = 1;
