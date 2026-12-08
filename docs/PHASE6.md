# Phase 6 broadcast completion

Phase 6 closes the remaining broadcast-control gaps discovered after the production-readiness audit.

## Multi-output streaming

Every channel continues to produce protected local HLS for preview and subscribers. A channel can additionally send an MPEG-TS stream to a validated UDP or SRT destination. The API requires a matching scheme, host, and port; the worker repeats the validation and passes the destination to FFmpeg as an argument with `shell: false`.

Examples:

```text
udp://239.20.20.20:5000?pkt_size=1316
srt://10.20.0.5:9000?mode=caller&latency=200000
```

Changing an output requires restarting the channel. Multicast egress must use a host/network configuration with the correct interface and routing.

## MediaMTX origin

Compose now starts an internal MediaMTX service. When `MEDIAMTX_ENABLED=true`, each FFmpeg process also publishes to `rtsp://mediamtx:8554/<channel-id>`. MediaMTX is not bound to a public host port in the reference Compose file; expose or proxy a read protocol only after adding playback authorization and TLS at the edge.

## Freeze and silence detection

Freeze and silence analysis is enabled per channel because news, radio, and still-image services have different expectations. The worker periodically runs FFmpeg `freezedetect` and `silencedetect` against the newest HLS segment. Findings are stored in `StreamMetric`, change the channel to warning, enter the existing failover confirmation window, and use the existing deduplicated alert path.

Thresholds are configured with `FREEZE_NOISE_DB`, `FREEZE_DURATION_SECONDS`, `SILENCE_NOISE_DB`, `SILENCE_DURATION_SECONDS`, and `CONTENT_ANALYSIS_SECONDS`.

## Bulk operations

Operators can select up to 100 visible channels in the dashboard and start, restart, or stop them together. The API returns accepted and failed counts; each channel still receives an independent typed queue job and audit context.

## Acceptance checklist

1. Create a UDP output and confirm HLS plus the multicast destination receive packets.
2. Create an SRT caller output and verify reconnect behavior after the listener is restarted.
3. Confirm every running channel appears as an internal MediaMTX RTSP path.
4. Enable freeze detection on a controlled static feed and silence detection on a muted feed; verify metrics, warning state, alert deduplication, and failover.
5. Select several test channels and exercise each bulk action while one intentionally invalid channel demonstrates partial-failure reporting.
