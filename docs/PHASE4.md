# Phase 4 media, applications, and distribution

Phase 4 adds real VOD/catch-up media jobs, an installable subscriber player, server-specific stream routing, edge configuration, and payment adapters.

## VOD processing

Operators place authorized source files in the `vod_import` volume and register a path relative to `VOD_IMPORT_ROOT`. The worker resolves the real path, rejects traversal and escaping symlinks, probes metadata with FFprobe, and creates a VOD HLS presentation with FFmpeg. Processing state and failures are stored in `MediaJob`; successful assets become visible only to packages explicitly linked to the item.

Example import:

```bash
docker compose cp ./authorized/movie.mp4 worker:/var/lib/tayo/import/authorized/movie.mp4
```

## Recording and catch-up

Recording requests use delayed BullMQ jobs, the channel's current authorized input, FFmpeg stream copy, and VOD-style HLS output. Durations are limited to 24 hours. Expired recordings are removed hourly according to their retention timestamp and marked `EXPIRED`.

## Subscriber application

`/player/` is an installable, responsive PWA for web, mobile, Smart TV browsers, and Android TV browser/WebView deployments. It supports customer login, remote/keyboard-focusable content tiles, live channels, entitled VOD, catch-up, and HLS playback. It stores playback credentials in session storage and never caches media or API responses in its service worker.

Native store packaging, DRM SDKs, and vendor-specific remote-control APIs require separate signed Android/iOS/TV projects and are not impersonated by this repository.

## Multi-server routing

Assigned channel jobs are placed on `stream-control:<worker-name>`. Each worker consumes only its own assigned queue plus the global unassigned queue, and startup reconciliation filters by server ownership. Drain mode prevents new assigned channel starts. Remote servers can register with a one-time token and submit authenticated heartbeats over HTTPS.

## Edge distribution

[`deploy/nginx-edge.conf`](../deploy/nginx-edge.conf) is a hardened starting template. Every edge cache hit is preceded by management-plane playback authorization. The cache key excludes subscriber credentials and uses only the authorized media URI, allowing entitled users to share segments without exposing tokens. Replace all example hostnames and deploy TLS before use.

## Payment adapters

`EVC_PLUS`, `WAAFIPAY`, and `EXTERNAL` adapters are configuration-driven. Initiation creates a real `PENDING` payment and calls the configured HTTPS provider endpoint with an idempotency key. Missing provider configuration returns an error and never simulates success. Only an HMAC-SHA256 verified webhook can mark payment `SUCCESS` and activate the subscription.

Provider-specific production field mappings, merchant onboarding, callback IP policy, and reconciliation must be validated against the operator's current contracts before enabling payments.

## Acceptance test

1. Import an authorized media file, register it for a package, and verify the VOD job reaches `READY` and plays in `/player/`.
2. Schedule a two-minute recording, verify delayed start and catch-up playback, then shorten retention in a test environment and confirm cleanup.
3. Register two workers, assign channels separately, and confirm each worker starts only its own channels.
4. Enable drain mode and confirm a new start is rejected without interrupting already running channels.
5. Deploy an isolated edge using the template and confirm unauthorized requests never receive cached segments.
6. Initiate a sandbox payment, reject an invalid webhook signature, then accept a valid provider callback and confirm subscription activation.
