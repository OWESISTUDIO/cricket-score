# Muse AI handoff: Cricket with Moosa

Copy the prompt below into Muse AI when continuing work on this app. This document distinguishes verified repository facts from items the owner has reported on the deployed page/device.

---

## Prompt for Muse AI

You are continuing work on **Cricket with Moosa**, an Expo / React Native cricket scoring and live-streaming app. Work carefully in the existing codebase and preserve match data and current behavior unless a change is required. Read `AGENTS.md` first and follow its Expo SDK documentation instructions before changing Expo or React Native APIs.

### Repository and publishing constraints

- Repository: [Open Cricket with Moosa source on GitHub](https://github.com/OWESISTUDIO/cricket-with-moosa)
- Default branch: `main`
- The repository was made **public at the owner's explicit request** on 2026-12-05.
- The owner subsequently authorized pushing these changes and deploying the web app to the existing GitHub Pages site. Do not publish an APK/release unless the owner separately asks.
- Public live-site / APK distribution repository used previously: https://github.com/OWESISTUDIO/cricket-live. This is separate from the source repository.
- Production web app: [Open Cricket with Moosa](https://owesistudio.github.io/cricket-live/).

### Product overview

The app supports cricket match setup and scoring, a scorer's web/phone join page, a camera phone that sends a live stream, score and graphic overlays, replay, sponsor media, ticker and break slate. The mobile app is Expo SDK 58 (`expo ~58.0.26`) with Expo Router. Live compositing includes a custom native Android module at `modules/live-studio`; the web scorer cannot stream camera video itself and controls a connected owner's/camera phone.

### Work already released before this handoff

The latest previously released app was **v1.0.21 / build 21**. That release is separate from the local work described below.

- Fixed a React Hooks ordering issue in the remote match route that could crash the scorer page.
- Fixed the launch intro text occasionally stopping at `Mo` / `Moos`; the intro completion uses the animation completion callback rather than a timing guess.
- Added bright ICC-inspired scorecard styling, optional team logos, and team-colour accents.
- Added/retained web scorer controls for scoring and broadcast overlays.
- Built the Android APK locally, uploaded the previous release, and installed it on a connected OnePlus 9. The app process launched without crashing, but the device screen was locked, so visual UI verification on-device was not completed.
- The v1.0.21 Android build initially hit Windows/Ninja long-path and stale generated-path issues. Rebuilding from a shorter checkout path fixed the build. No generated Android build workaround should be mistaken for a source fix.

### Current scorecard capture fix (pushed and web-deployed)

The live scorecard graphic looked frozen or awkward when turned on during a stream. Root cause: `OverlayCapture` captures the scorecard view as **one PNG image**, 150 ms after rendering. `InningsCard` had a 650 ms `FlipInYLeft` entry animation, so the captured bitmap could represent a halfway-flipped card. The Android stream overlays that static bitmap; it does not keep playing React Native animations inside it.

Changes in this handoff:

- `src/scoring/Scorecard.tsx`: added an `animate` prop to `InningsCard`, defaulting to `true` so normal app scorecards retain their animation.
- `src/camera/Graphics.tsx`: added `animateScorecard`, passed through to the card.
- `src/camera/OverlayCapture.tsx`: turns off the entrance animation for the scorecard that will be snapshotted into the live stream.

This prevents capturing a half-flipped scorecard. It does **not** create a continuously animated 3D scorecard in the actual broadcast. That would require a different overlay pipeline, such as native frame-by-frame animation or rendering the graphic into the video stream over time.

- Source change is on `main`, commit `d9646b0` (`Fix live scorecard capture and add handoff`).
- Production web build was generated once with `WEB_BASE=/cricket-live npx expo export --platform web`; it is a static, cached site, not a dev server that rebuilds for every visit.
- The web deployment is on `OWESISTUDIO/cricket-live` `main`, commit `582d422` (`Deploy scorer web with Replay and sponsor controls`).
- The production site and its entry bundle returned HTTP 200, and the updated bundle contains the scorer overlay controls. The homepage was opened in a browser. Actual controls have not yet been exercised against a connected live match and camera phone.

### Scorer web page: Replay and ad visibility controls

The owner reported that the **web scorer page did not show options to display/hide replays and sponsor ads**. This report prompted a production web redeploy. The updated site is now live, but paired match/camera testing is still needed before confirming the controls work end to end.

Repository inspection found controls in `src/team/BroadcastControls.tsx`:

- `Replay` and `Hide replay` buttons
- Sponsor Ads list with per-ad `Show` / `Hide`
- scorecard/other graphics toggle, break slate, ticker toggle/text/position
- The component is rendered by `src/app/remote/[code].tsx` for scoring roles, including web (`Platform.OS === 'web'`).

The updated production deployment includes the control component's Replay, Hide replay, and Sponsor Ads UI code, and the exported web bundle was checked for those strings. Confirm the exact web join URL/role, then test with a match owner and camera phone online and check whether browser layout/scrolling hides the controls. Ads are populated from the connected camera phone's catalog, so test with that connection online. If controls still do not appear or work, diagnose and fix before claiming completion. Do not assume a source control exists means it works for the owner in production.

### Other known limitations and checks

- A browser cannot capture/stream its own camera in this workflow; it controls the connected phone.
- The current native overlay path uses a single PNG. Animated graphics cannot animate in the stream through this path.
- Do not promise universal 60 fps: actual camera/device capability, encoder, thermal state and network constrain frame rate.
- Verify ad image and video aspect-ratio handling on a real device; the owner previously reported a sponsor video appearing stretched. Do not mark this resolved without checking the relevant video rendering code and device output.
- Live recovery/resuming the same YouTube/Facebook broadcast is service- and stream-session-dependent. Never promise the same broadcast URL resumes unless the stream is kept alive and the platform accepts reconnection. Verify the actual implementation and test network interruption.
- Ensure narrow screens can scroll to the lower scoring and broadcast controls.

### Current git state and required workflow

The source fix and handoff are pushed to `main` in `d9646b0`; the Pages deployment is pushed in `cricket-live` commit `582d422`. Typecheck passed. Lint reported 51 errors and 60 warnings across the existing project; it did not pass. The production Expo web export succeeded. The production homepage and entry bundle returned HTTP 200. The scorer controls have not yet been exercised with a real connected match/camera phone. No APK was built for this scorecard fix. Do not claim device or end-to-end live-stream validation unless it is completed.

### Suggested next actions

1. Join the production scorer page to a real match and connected camera phone; verify Replay / Hide replay and Sponsor Ads Show / Hide end to end.
2. Inspect the previously reported stretched sponsor video and correct its aspect ratio if confirmed.
3. Implement continuous broadcast scorecard animation only if it can be added reliably to the native overlay pipeline; the current pipeline intentionally uses a stable scorecard bitmap.
4. Report exact changes, checks, and remaining limitations to the owner. Keep APK releases separate; no APK was part of this web deployment.

---

## Current agent notes

- App source repo: [https://github.com/OWESISTUDIO/cricket-with-moosa](https://github.com/OWESISTUDIO/cricket-with-moosa) (public).
- Production web app: [https://owesistudio.github.io/cricket-live/](https://owesistudio.github.io/cricket-live/).
- Source push: `d9646b0`; web deployment: `582d422`.
- The production bundle contains Replay/Hide replay and Sponsor Ads controls; confirm their behavior by joining a connected match before reporting end-to-end success.
- This web deployment did not publish a new Android APK.
