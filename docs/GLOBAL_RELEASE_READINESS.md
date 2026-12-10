# Global release readiness — evidence register

Reviewed 2026-12-10. Decision: **not cleared for global production launch**.
This is a source-audit checkpoint, not a valuation or a claim that every feature works.
The owner currently prohibits APK builds. Native compilation, device validation and
performance measurements remain outstanding. Changes are published to `main` in both
`OWESISTUDIO/cricket-with-moosa` and `OWESISTUDIO/cricket-score`.

## Owner constraints and zero-budget prototype

- Target selected by owner: **100 simultaneous matches / 10,000 score viewers**.
- Current backend spend budget: **zero**. No paid service or infrastructure purchase authorized.
- This is a design/load-test target, not verified capacity. Video stays on the streaming
  platforms; these viewer numbers refer to score delivery.
- Prototype candidate: Cloudflare Workers with SQLite Durable Objects and hibernating
  WebSockets, one match room per object. An invite-only source prototype now exists in
  `backend/live-relay`; it is not deployed or integrated into app transport.
  Official limits checked 2026-12-10: 100,000 DO requests/day, 13,000 GB-s/day,
  100,000 SQLite rows written/day. Incoming WebSocket messages have a 20:1 billing
  ratio; outgoing messages are not charged as requests. Exceeding free limits causes
  operations to fail. Workers limits, storage, duration and abuse traffic also count.
  Source: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Illustrative workload, not a quote: 100 matches updating every 10 seconds for four
  hours produce 144,000 score updates. Writing one row per update alone exceeds the
  free daily write allowance. Persistence cadence/event strategy must be measured;
  a free account is not evidence that this target is sustainably free.
- Required prototype controls: server-bound owner identity, role-scoped expiring write
  credentials, monotonic revisions, bounded room payloads, admission/rate limits,
  coalesced updates, latest-state reconnect, authenticated paginated directory and
  visible quota-exhaustion/offline states. Never expose write credentials in viewer links.
- Validate locally first, then in a free account owned by the user. No production traffic
  migration until authenticity, expiry/revocation, offline recovery and quota tests pass.

## Verified hosted source checks

For commit `7ef6449`, both GitHub source-check runs succeeded:
- https://github.com/OWESISTUDIO/cricket-with-moosa/actions/runs/48593056428
- https://github.com/OWESISTUDIO/cricket-score/actions/runs/48593080543

Hosted success covers dependency installation, TypeScript, lint and tests, not APK/native
compilation, video playback, production authentication or load capacity.

## Confirmed launch blockers

| Area | Repository evidence | Required release evidence |
| --- | --- | --- |
| Public scoreboard authenticity | `src/live/sync.ts` explicitly accepts unsigned public snapshots on public brokers. Current timestamps can be spoofed; clock-skew validation is not authentication. | Versioned protocol with trusted owner identity, authenticated writes, replay protection and migration of old scorers/viewers; adversarial tests. |
| Infrastructure and scale | `src/live/brokers.ts` uses public EMQX/HiveMQ endpoints. No production capacity or availability evidence supplied. | Owned/contracted service, quotas, access control, monitoring, operating budget, load and recovery tests. Do not load-test public brokers. |
| Directory fan-out | `watchDirectory` subscribes to directory traffic on multiple brokers and stores cards locally; there is no server pagination contract. | Bounded/paginated discovery and regional/search filtering; memory and network budgets under the agreed match/viewer volume. |
| Native release confidence | Custom camera/encoder/media code changed without a new native compile or device run. TS tests do not execute Android codecs. | Native compile plus real-device camera, audio, replay, clips and lifecycle tests before release. |
| Platform coverage | Native streaming implementation is Android; README documents unverified iOS setup. | Declare supported platforms/features explicitly; verify iOS implementation and credentials before claiming iOS parity. |
| Provider approval | `src/accounts/config.ts` documents Google/Meta testing mode. Console state has not been independently inspected. | Actual production OAuth approval, configured redirect URIs/client IDs, quota and revocation/expiry tests. |
| Operational visibility | Route error boundary exists, but no production crash/ANR reporting integration was found in this source review. | Privacy-reviewed crash/ANR reporting, release health dashboard, alert ownership and incident/rollback runbook. |
| CI/release reproducibility | Source-check workflow restored with pinned Node/actions; both repositories passed the linked hosted runs. | Branch protection, signing ownership and recovery, documented release/rollback process; successful checks on each release commit. |

## Product acceptance inventory

All rows below require end-to-end evidence; a route or a passing unit test alone does not clear a row.

| Product area | Minimum acceptance cases | Current evidence |
| --- | --- | --- |
| Match setup, teams, toss, scoring | Legal/illegal balls, strike, dismissal types, innings transitions, target, super over, undo/redo, interrupted saves | Engine tests exist; full-suite result must be recorded for the release commit. |
| Matches, stats, tournaments, player profiles | Long histories, duplicate players, fixture/result corrections, deletion and recovery | Source/tests available; full user-flow verification pending. |
| Remote scoring and camera control | Wrong/revoked role, stale/duplicate commands, reconnect and host restart, concurrent scorers | Team protocol has authentication/encryption; public snapshots remain a separate blocker. |
| Live directory/viewers/links | Authentic results, stale matches, malformed traffic, pagination, reconnect, link validation | Some validation tests exist; global scale unverified. |
| Camera/live/recording | Start/stop repeatedly, both platforms, rotation, background, screen-off, incoming call, permissions, camera busy, storage full | Source risk fixes made; device/thermal and native validation pending. |
| Replay/highlights/player clips | Rapid requests, cancelled replay, segment boundaries, clean/main fallback, corrupt/missing files, codec mismatch, long exports, audio sync | Focused logic tests passed earlier; native playback/export unverified. |
| Scorecards/overlays/posters/sharing | Small screens, long names, large font, RTL, all themes, no shifted columns, actual stream capture | Mobile text wrapping fixed; visual matrix pending. |
| Voice/audio/ads | Silence/no-audio files, codec failures, long clips, replacement/cancellation, mic state, exact completion | Audio worker/queue fixes made; listening/device tests pending. |
| Data backup/restore | Duplicate IDs, malformed records, legacy secrets, interrupted writes, no broadcast on restore | Regression tests added for within-file duplicates and remote-join state removal. |
| Accounts/Pro/updates | Token expiry/revoke, secure storage, signed licence/config, offline recovery, interrupted download, integrity/signing, rollback | Partial source validation exists; production-provider/release tests pending. |
| Localization/accessibility | All visible strings, locales/date/number formats, RTL, screen reader labels/focus, large text, contrast | Urdu/English voice support is not full-app localization; no complete localization catalogue found. |
| Privacy/support/ownership | Actual data-flow inventory, retention/deletion, provider disclosures, support, dependency licences, signing/IP ownership | Privacy screen/license exist; independent review and operational evidence pending. |

## Changes in this checkpoint

- Full local suite: **74 files / 781 tests passed**; lint and typecheck passed.
  These tests do not execute Android camera/codecs or prove production load capacity.
- Added GitHub source-check workflow on main pushes/PRs with read-only permissions,
  pinned actions/Node and two test workers. It does not build or publish an APK.

- MQTT inbound buffering and advertised packet sizes capped at 8 MiB before merge/body accumulation.
  Oversized frames disconnect rather than allowing the protocol's 256 MiB maximum to consume phone memory.
  This is a client guard, not server-side rate limiting or global capacity proof.
- MQTT UTF-8 string encoding uses allocation/copy and enforces the protocol's 65,535-byte limit,
  avoiding a large JavaScript argument spread.
- Backup import counts duplicate match IDs in the same file correctly and discards legacy or
  injected remote-join credentials before storing restored matches.

## Additional live-data audit (2026-12-10)

- Local validation: **76 test files / 794 tests passed**, TypeScript, lint and diff checks
  passed. No APK/native build or device test was run.
- Public match snapshots now enforce exact subscribed topics and the 200 KB input budget
  before JSON parsing; directory cards require matching code/topic and an 8 KB budget.
- Match directory storage is capped at 500 cards and stale entries are removed. Team and
  tournament directories now actually cap retained maps at 120 and 60, respectively;
  their previous rendered slices did not limit memory. Duplicate broker copies are ignored.
- Team/tournament readers validate nested players, standings, fixtures, results, counts,
  codes and timestamps before UI rendering. Incoming page payloads are capped at 60 KB.
- Watch links use URL parsing and reject userinfo, unexpected ports, backslashes and
  control/whitespace ambiguity. Switching live codes resets stale connection state.
- Invite-only relay source and contract tests cover room-specific write tokens, atomic
  revisions, unauthorized/replayed writes, bounded input, rate limits, revocation and expiry.
  This is **not an active app security fix**: owner onboarding, app/web migration, browser
  origins, provider-runtime tests, quota admission and deployment remain incomplete.
- Public MQTT publications (including team/tournament pages and directory deletions)
  remain unsigned. Client input validation prevents specific malformed-input failures;
  it cannot establish ownership or prevent a valid-looking forged score.

## Required measurement plan

1. Agree expected concurrent matches, viewers per match, geographic regions, retention and spend budget.
2. On infrastructure we control, measure connection storms, steady traffic, fan-out, latency,
   bandwidth, malformed inputs and broker/server loss. Define pass thresholds before the run.
3. Run sustained live + recording + replay on representative low/mid/high Android devices;
   record CPU/GPU, memory, thermals, battery, dropped frames, startup/export latency and ANRs.
4. Exercise every acceptance row on the release commit, with evidence links and remaining defects.
5. Clear architecture/security blockers and then perform a staged release with rollback criteria.

There is no defensible single optimization percentage yet. Report test pass counts, audited
areas and measured device/service metrics separately. A million-dollar purchase or launch
decision must not treat this checkpoint as completed due diligence.
