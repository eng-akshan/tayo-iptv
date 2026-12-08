# Phase 1 API

Base path: `/api/v1`. All endpoints except health, login, refresh, and HLS media require a bearer access token.

| Method           | Path                                | Role            | Purpose                                       |
| ---------------- | ----------------------------------- | --------------- | --------------------------------------------- |
| POST             | `/auth/login`                       | Public          | Password login and access/refresh token issue |
| POST             | `/auth/refresh`                     | Public          | Rotate refresh token                          |
| POST             | `/auth/logout`                      | Authenticated   | Revoke refresh token                          |
| POST             | `/auth/change-password`             | Authenticated   | Change password and revoke refresh sessions   |
| POST             | `/auth/mfa/setup`                   | Authenticated   | Verify password and begin TOTP enrollment     |
| POST             | `/auth/mfa/confirm`                 | Authenticated   | Confirm TOTP and enable MFA                   |
| POST             | `/auth/mfa/disable`                 | Authenticated   | Verify password/TOTP and disable MFA          |
| GET              | `/health/live`                      | Public          | Process liveness                              |
| GET              | `/health/ready`                     | Public          | PostgreSQL and Redis readiness                |
| GET/POST         | `/sources`                          | Viewer/Operator | List or create sources                        |
| GET/PATCH/DELETE | `/sources/:id`                      | Viewer/Operator | Read or manage a source                       |
| GET/POST         | `/profiles`                         | Viewer/Operator | List or create stream profiles                |
| GET/POST         | `/channels`                         | Viewer/Operator | List or create channels                       |
| GET/PATCH/DELETE | `/channels/:id`                     | Viewer/Operator | Read or manage a channel                      |
| POST             | `/channels/:id/start`               | Operator        | Start streaming                               |
| POST             | `/channels/:id/stop`                | Operator        | Stop streaming                                |
| POST             | `/channels/:id/restart`             | Operator        | Restart streaming                             |
| POST             | `/channels/bulk/:action`            | Operator        | Start, stop, or restart up to 100 channels    |
| GET              | `/channels/:id/metrics`             | Viewer          | Recent monitoring samples                     |
| GET              | `/playback/authorize`               | Viewer          | Internal Nginx authorization for HLS media    |
| GET              | `/dashboard/summary`                | Viewer          | Operational totals and host resources         |
| GET              | `/servers`                          | Viewer          | Worker heartbeat and recent resource metrics  |
| GET              | `/alerts`                           | Viewer          | Operational alert history                     |
| POST             | `/alerts/:id/acknowledge`           | Operator        | Acknowledge an alert                          |
| GET              | `/backups`                          | Admin           | Backup and integrity-check history            |
| POST             | `/backups`                          | Admin           | Queue a verified PostgreSQL backup            |
| GET/POST         | `/customers`                        | Operator        | List or create customers                      |
| PATCH            | `/customers/:id/state`              | Operator        | Suspend or enable a customer                  |
| GET/POST         | `/packages`                         | Operator        | List or create channel packages               |
| GET/POST         | `/subscriptions`                    | Operator        | List or activate subscriptions                |
| POST             | `/subscriptions/:id/renew`          | Operator        | Renew a subscription                          |
| POST             | `/customers/:id/devices/activation` | Operator        | Generate a one-time activation code           |
| POST             | `/device/activate`                  | Public          | Exchange activation code for device token     |
| POST             | `/customer-auth/login`              | Public          | Customer login and playback credential issue  |
| POST             | `/customer-auth/device`             | Public          | Device-token playback credential issue        |
| GET              | `/playlist.m3u?token=…`             | Playback token  | Entitled subscriber playlist                  |
| POST             | `/playlists/import`                 | Operator        | Import authorized M3U sources                 |
| POST             | `/epg/import`                       | Operator        | Import XMLTV schedules                        |
| GET              | `/epg/xmltv?token=…`                | Playback token  | Entitled XMLTV guide                          |
| GET/POST         | `/vod`                              | Viewer/Operator | List or register and process VOD              |
| GET/POST         | `/recordings`                       | Viewer/Operator | List or schedule catch-up recordings          |
| GET              | `/player/catalog?token=…`           | Playback token  | Entitled live/VOD/catch-up catalog            |
| GET/POST         | `/payments`                         | Operator        | Payment history or provider initiation        |
| POST             | `/payments/webhook/:provider`       | Signed provider | HMAC-verified payment result                  |
| POST             | `/servers`                          | Admin           | Register worker/origin/edge server            |
| POST             | `/servers/:id/heartbeat`            | Server token    | Authenticated server heartbeat                |
| PATCH            | `/channels/:id/assign`              | Operator        | Assign a channel to a worker                  |
| GET              | `/audit`                            | Admin           | Audit trail                                   |

Mutation requests are validated, rate limited, and written to the audit log. Socket.IO uses the same JWT in `auth.token` and publishes `channel.status`, `channel.metric`, and `alert` events.
