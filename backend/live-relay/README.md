# Authenticated relay prototype — not active in the app

This source is an invite-only protocol prototype, not a deployed service or a completed
replacement for the public MQTT transport. The app still uses the legacy transport.
Do not describe current public scores as authenticated on the strength of these files.

## Contract

- The operator provisions a room using `POST /v2/rooms`, with a server-side 64-hex
  `PROVISION_KEY` bearer secret. No open registration; never bundle that secret in the app.
- Provisioning returns a random 128-bit room identifier, a separate random 256-bit write
  token, revision zero and a 24-hour expiry. Deliver the write token privately to the owner.
- Viewers read `GET /v2/rooms/<room>` or the read-only `/stream` WebSocket. Public URLs contain
  only the room identifier. The server stores a SHA-256 digest of the write credential.
- Owner `PUT` requires `Authorization: Bearer <writeToken>` and JSON
  `{ "expectedRevision": 0, "snapshot": { ... } }`. Revisions are compared atomically;
  stale/concurrent writes return 409. Updates faster than four per second return 429.
- Owner `DELETE` uses the same credential and expected revision. It closes the room and
  connected viewers. Expiry rejects new reads/writes; an alarm closes sockets and deletes data.
- Bodies are limited to 200,000 actual UTF-8 bytes before JSON parsing. No write secrets are
  returned in public state. Storage errors report 503. Snapshot content is only object-checked
  here: cricket-schema validation is still a migration requirement.

## Evidence and remaining integration

Root Vitest tests use an in-memory serialized store to exercise unauthorized/cross-room
writes, revision conflicts, rate limits, revocation, expiry cleanup, payload bounds and
storage failure. They do **not** execute Cloudflare WebSocket upgrades, SQLite rollback,
hibernation, alarms or deployment behavior in the real runtime.

Before enabling: run provider-runtime integration tests; bind owner accounts/invitations;
implement secure owner-token persistence and backup exclusion; migrate publisher, viewer,
overlay, helper and sharing routes; add monotonic revision filtering and reconnect recovery;
add explicit trusted browser origins/CORS, quota admission and a paginated authenticated
directory. Do not silently fall back to unsigned MQTT when a trusted room fails.

The current `wrangler.toml` requests SQLite Durable Objects and contains no secrets/account.
No deployment has been performed. Configure `PROVISION_KEY` only as a provider secret.
Do not commit `.dev.vars`, access tokens or owner tokens. Runtime tooling is not yet pinned.

Each accepted update currently writes a row. This prototype does not establish that
100 simultaneous matches / 10,000 viewers fit a free plan. See
[release readiness](../../docs/GLOBAL_RELEASE_READINESS.md) for the budget calculation.

Provider references: [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/),
[alarms](https://developers.cloudflare.com/durable-objects/api/alarms/).
