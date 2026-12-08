# Multicast and deployment networking

Ordinary Docker bridge networks often do not receive routed multicast. The reference Compose file uses host networking for the worker on Linux. Ensure the selected interface has joined the group and that the upstream switch has correct IGMP snooping/querier configuration.

Example host checks:

```bash
ip -br address
ip route
ip maddr show dev eno1
sudo tcpdump -ni eno1 'udp and host 239.10.10.10 and port 5000'
```

The source URL can bind the local address, for example `udp://239.10.10.10:5000?localaddr=10.0.0.20&overrun_nonfatal=1&fifo_size=5000000`. Do not expose Redis (6379), PostgreSQL (5432), or worker control ports. Allow inbound 80/443, administrative SSH from a trusted network, and required multicast/UDP only on the ingest interface.

For strict separation, put management traffic and source ingest on distinct VLANs/NICs. Add explicit routes rather than changing the host default route. Test packet arrival before diagnosing FFmpeg.

Multi-worker deployments use the shared management network for PostgreSQL/Redis and a server-specific BullMQ queue for channel commands. Edge nodes should not receive database or Redis access; deploy them from `deploy/nginx-edge.conf` and allow only HTTPS to the management authorization endpoint and origin media endpoint.
