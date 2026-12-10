# Cricket with Moosa

An Expo / React Native cricket scoring and live-streaming app (Android + web).
A scorer scores a match ball by ball; a camera phone streams the match live to
YouTube or Facebook with broadcast score/graphics overlays, sponsor ads,
replay, a ticker and a break slate. Other people can join and score remotely
from a web/phone join page and watch live matches.

- Source: https://github.com/OWESISTUDIO/cricket-with-moosa
- Production web app: https://owesistudio.github.io/cricket-live/
- **Real handoff / current state: [`Muse-AI-Handoff.md`](Muse-AI-Handoff.md)**
  — read that first before changing anything; it records what is verified,
  what is still untested, and the known limitations.

## Features

- **Ball-by-ball scoring** — full scoring engine (`src/engine`), scorecard,
  commentary, highlights, tournament points tables, career stats and
  player-of-the-match.
- **Remote join** — scorers join a match from the web or another phone with a
  6-character live code (`src/app/remote/[code].tsx`); live state syncs over
  MQTT (`src/live`).
- **Camera phone streaming** — the camera phone (`src/camera`) streams to
  YouTube/Facebook with score-bar graphics, sponsor ads, replay, ticker and
  break slate, controlled from the scorer's broadcast panel
  (`src/team/BroadcastControls.tsx`).
- **Live overlays** — scorecard and graphics are captured as a static PNG and
  composited into the stream by the custom native Android module
  `modules/live-studio`. The overlay is a single static image, so graphics do
  not animate inside the stream.
- **Live directory** — public list of live matches to watch by code.
- **Pro** — signed (Ed25519) activation codes, tied to one phone.
- **In-app updates** — checks a hosted `version.json` and offers a newer APK.

## Requirements

- Node.js 24.14.1 (pinned in `.nvmrc`) and npm. The installed Expo SDK 58
  packages require a newer runtime than Node 20.
- Android is the supported target. The iOS config in `app.json` now has a
  `bundleIdentifier` and the camera/microphone/photo-library usage
  descriptions (see [iOS](#ios) below), but iOS has not been build-tested and
  still needs an iOS Google Sign-In client ID before a build/submit.

## Get started

1. Install dependencies

   ```bash
   npm ci
   ```

2. Start the dev server

   ```bash
   npx expo start
   ```

   Then open the app in a development build, an Android emulator, or on the
   web (`npm run web`). Expo Go does not include the app's native modules, so
   after adding a library with native code use a development build
   (`npx expo run:android` or `eas build --profile development`).

Routes live in `src/app/` (Expo Router, file-based routing). Non-route code
lives outside `src/app/` — see [`AGENTS.md`](AGENTS.md) for the working rules,
including the requirement to check the versioned Expo SDK docs before touching
Expo/EAS APIs.

## Building

- **Android (EAS, recommended):** `npx eas-cli@latest build` (see
  [`AGENTS.md`](AGENTS.md) — run EAS CLI via `npx eas-cli@latest`, not bare
  `eas`). `eas.json` contains development, preview and production profiles;
  preview and production currently target APK. Builds are paused at the owner's request.
- **Web (GitHub Pages):** the production site is served from the
  `/cricket-live` sub-path, so export with the base URL set:

  ```bash
  WEB_BASE=/cricket-live npx expo export --platform web
  ```

  Without `WEB_BASE` the export uses the default root base URL. The web
  build is deployed from the separate repo
  `OWESISTUDIO/cricket-live` — see `Muse-AI-Handoff.md`.

## iOS

The iOS config is now present in `app.json`: `bundleIdentifier`
`com.owesistudio.cricketwithmoosa` (same as the Android package) and
`infoPlist` usage descriptions for the camera (QR-code scanning and the
camera-phone live stream), the microphone (recording/streaming audio) and
the photo library (saving scorecard images). No `ios/` directory is
created — native files are generated from `app.json` (Continuous Native
Generation).

Two things are still open before an iOS build/submit:

- **iOS has NOT been build-tested here** — there is no Mac/Xcode on this
  machine, so the first iOS build (e.g. `eas build --platform ios`) is
  still unverified.
- **TODO (FAISAL): add the iOS Google Sign-In client ID.** Google Sign-In
  is currently configured with Android and web client IDs only
  (`src/accounts/config.ts`, `src/accounts/auth.ts` — `GoogleSignin.configure`
  passes `webClientId`). No iOS client ID has been invented or added: create
  an iOS OAuth client for the bundle ID in Google Cloud Console, then add
  its client ID to the config (and to the `@react-native-google-signin/google-signin`
  plugin config if it needs an `iosClientId` field) before building for iOS.

## Checks and tests

```bash
npm run check    # typecheck (tsc --noEmit) + tests (vitest run)
npm test         # vitest run only
npm run typecheck
npm run lint     # expo lint
```

Run `npm run check` (and lint) before declaring a task done. CI runs the same
`npm run check` on every push and pull request to `main`
(`.github/workflows/ci.yml`).

## Notes

- A browser cannot stream its own camera in this workflow — it controls the
  connected camera phone.
- Live recovery / resuming the same YouTube/Facebook broadcast is platform-
  and session-dependent; it is not guaranteed.
- Current configured version: 1.0.30 / Android versionCode 30 (see `app.json`).
- Global launch evidence and open blockers: [readiness register](docs/GLOBAL_RELEASE_READINESS.md).

## License

Proprietary — Copyright (c) 2026 OWESISTUDIO. All rights reserved. See
[`LICENSE`](LICENSE). This code is not open source: viewing the public
repository does not grant permission to use, copy, modify, distribute or
sell it. `package.json` keeps `"private": true` so the package can never be
published to npm by accident. To hide the source entirely, change the
GitHub repository visibility to Private (a GitHub setting, not a code
change).
