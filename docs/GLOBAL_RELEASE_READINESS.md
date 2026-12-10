# Global release readiness — evidence register

Reviewed 2026-12-10. Decision: **not cleared for global production launch**.
This is a source-audit checkpoint, not a valuation or a claim that every feature works.
The owner currently prohibits APK builds. Native compilation, device validation and
performance measurements remain outstanding. Changes are published to `main` in both
`OWESISTUDIO/cricket-with-moosa` and `OWESISTUDIO/cricket-score`.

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
| CI/release reproducibility | Missing source-check workflow restored in this checkpoint, with pinned Node/actions. Hosted run not yet verified. Some README version/build statements are stale. | Successful hosted checks, branch protection, signing ownership and recovery, documented release/rollback process. |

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
