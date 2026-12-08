# Phase 3 subscriber delivery

Phase 3 adds customer, package, subscription, device, playlist, and EPG workflows without weakening the management-plane security boundary.

## Subscriber flow

1. An operator creates a customer with a unique username and strong initial password.
2. An operator creates a package, selects authorized channels, and sets duration, device limit, and concurrent-connection limit.
3. A subscription activates that package for the customer.
4. The customer signs in through `/api/v1/customer-auth/login`, or activates a registered device with an eight-character, 15-minute activation code.
5. Successful authentication returns a short-lived playback token plus private M3U and XMLTV URLs.
6. Every HLS playlist and segment is authorized against the current customer, credential, device, subscription, package, and channel state.

Playback tokens use `PLAYBACK_TOKEN_SECRET`, never the management JWT secret. Only token hashes are stored. Revoked devices and reset customer passwords revoke playback credentials. Authorization caching is limited to 15 seconds to protect the segment hot path while keeping revocation responsive.

## Connection and device limits

Nginx forwards the original media URI, client IP, and user agent to the internal authorization endpoint. Redis tracks active viewer fingerprints with a 45-second sliding window. New fingerprints are rejected after the package limit is reached. A device token represents one device; browser/non-device playback uses a stable IP and user-agent fingerprint.

Device activation is rate-limited. Pending activations count against the device limit and expire after 15 minutes. Operators can revoke devices through the API.

## M3U

- `GET /api/v1/playlist.m3u?token=...` returns only channels in active subscriptions.
- Nginx appends the protected token to media-segment requests generated from the HLS playlist.
- `GET /api/v1/playlists/admin.m3u` exports the authorized management lineup.
- `POST /api/v1/playlists/import` accepts at most 2 MB and validates every source through the Phase 1 SSRF/network policy before creating it.

Query strings are omitted from Nginx access logs so playback credentials are not written to ordinary request logs.

## XMLTV EPG

Channels are matched through their unique `epgId`. `POST /api/v1/epg/import` accepts up to 10 MB of XMLTV, disables entity processing, normalizes timezone offsets, and upserts programmes in bounded transactions. Subscriber XMLTV exports include only entitled channels and the next seven days.

## Acceptance test

1. Create a customer, package, and active subscription in the dashboard.
2. Generate an activation code and activate a test device through `/api/v1/device/activate`.
3. Exchange the device token at `/api/v1/customer-auth/device` and download its returned playlist.
4. Confirm entitled channels play and a channel outside the package returns HTTP 403.
5. Exceed the connection limit from distinct devices/IP fingerprints and confirm the new connection is rejected.
6. Revoke the device and confirm playback stops within 15 seconds.
7. Import an authorized M3U and XMLTV sample, then verify the subscriber playlist and XMLTV export.
