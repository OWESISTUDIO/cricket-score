# Cricket with Moosa — Improvement & Sellable Product Plan

> Generated: 2026-12-02  
> Baseline check: `npm run check` (`tsc --noEmit && vitest run`) — 26 test files, 133 tests passing.

---

## Phase 1 — Quick & High-Impact Fixes (JS/TS)

### 1. Launch Animation (`src/ui/LaunchIntro.tsx`, `src/app/_layout.tsx`)
- **Root Cause:** `LaunchIntro` mounts before `fontsLoaded` is ready, and `Sub` (`"with Moosa"`) lacks `left: 0, right: 0`, `allowFontScaling={false}`, and explicit `lineHeight`, causing `"with Moosa"` to clip/disappear on some screens/font-load timings.
- **Fix:**
  - Sync `LaunchIntro` start with `fontsLoaded || !!fontError` (or ensure safe layout with `left: 0, right: 0`, `allowFontScaling={false}`, explicit `lineHeight`).
  - Give `"with Moosa"` enough readable hold time before the final zoom-out (`TOTAL`).

### 2. Remote Pro Revoke + Pro Screen Fixes (`src/pro/config.ts`, `src/pro/license.ts`, `src/app/pro.tsx`)
- **Root Cause:**
  - `ProConfig` (signed by owner's Ed25519 key over MQTT) has `plans` and `pay`, but no revocation list.
  - `pro.tsx` hides the activation form when `pro.active` becomes `true`, so `"Pro is on. Thank you!"` never displays.
  - `license.ts` `activate()` checks `until < Date.now()` instead of `Math.max(Date.now(), seen)`.
- **Fix:**
  - Add `revoked?: string[]` (array of `deviceCode` strings) to `ProConfig`.
  - In `license.ts` (`refreshPro()` & `activate()`), reject/deactivate if `device` is in `revoked` (and re-run `refreshPro()` whenever a new `ProConfig` arrives over MQTT).
  - Fix `activate()` clock check using `seen` timestamp.
  - Fix `pro.tsx` success banner display when `pro.active` flips to `true`.
  - Add default fallback payment info in `DEFAULT_CONFIG.pay` (`pro/config.ts`) and valid support contact in `src/app/privacy.tsx`.

### 3. Professional ICC-Style Scorecard (`src/scoring/Scorecard.tsx`)
- **Fix:**
  - Upgrade `InningsCard` to broadcast/ICC-grade layout:
    - Match header banner with team colors/badges, total/overs/run-rate, target/result pill.
    - Clean batting table with striker/not-out highlight, boundary highlights (4s/6s), SR color coding, Extras breakdown (`b, lb, w, nb`), and Fall of Wickets timeline chips.
    - Bowling table with O-M-R-W-Econ and best bowler highlight.
    - Shareable scorecard poster export for WhatsApp.

---

## Phase 2 — Live Resume & Ads/Ticker UI (JS/TS)

### 4. Resume Same YouTube / Facebook Live (`src/accounts/prepare.ts`, `youtubeApi.ts`, `facebookApi.ts`, `src/camera/CameraStudio.tsx`, `src/store/matches.ts`)
- **Root Cause:** Every Go Live call creates a brand new broadcast (`POST /liveBroadcasts` / `POST /live_videos`), generating a new link each time.
- **Fix:**
  - Persist active `liveSession` (`broadcastId` / `liveVideoId`, `streamUrl`, `watchUrl`, `platform`) on the match record.
  - When stopping/disconnecting live, offer **"Pause (Match will be continued)"** vs **"End Match Live"** (only "End" transitions broadcast to complete/end).
  - Show a **"Match will be continued shortly"** slate graphic when paused.
  - On re-opening Go Live for the same match, prompt **"Resume previous live?"** -> **Yes** reuses the existing RTMP URL & watch link; **New** creates a fresh broadcast.

### 5. In-Match Ads (Image + Video) & Editable Ticker Patti (`src/camera/CameraStudio.tsx`, `src/camera/Graphics.tsx`, `src/store/`)
- **Fix:**
  - **Editable Ticker Patti:** Persistent ticker text (default: `"Live cricket match kelye rabta karen: 03214929041"`), toggle ON/OFF, editable live, position switchable **Top / Bottom**.
  - **Sponsor Ads Drawer:** Pick Image or Video ads from phone gallery, save list, and trigger 1-tap show/hide during live stream (video ad auto-returns to live camera when finished).

---

## Phase 3 — Android Native Fixes (`modules/live-studio/android/...`)

### 6. Highlights Video Freezing / Skipping Fix (`Highlights.kt`)
- **Root Cause:** `MediaExtractor.seekTo(..., SEEK_TO_PREVIOUS_SYNC)` shares a single `segStart` across audio and video tracks. If an audio sample is read first, video frames get clamped to `0` (`coerceAtLeast(0)`), causing frozen starts, A/V desync, and skipped segments.
- **Fix:**
  - Lock `segStart` to the first **video keyframe** (`SAMPLE_FLAG_SYNC`) per segment and drop earlier audio samples before that keyframe.
  - Enforce strictly monotonic PTS per output track (`lastPts[dst]`).
  - Cleanly drain both tracks up to `endUs` and guard track format consistency in `makeMany`.

### 7. Camera Brightness Control (`LiveStudioView.kt`, `LiveStudioModule.kt`, `CameraStudio.tsx`)
- **Fix:**
  - Expose Camera2 exposure compensation (`setExposureCompensation` + min/max range) from `LiveStudioView.kt` to JS.
  - Add a clean brightness slider / `+/-` control in `CameraStudio.tsx`.

### 8. Native Stream Overlays for Ticker & Image/Video Ads (`LiveStudioView.kt`, `ScorePainter.kt`)
- **Fix:**
  - Render the editable Top/Bottom ticker bar directly on the GL overlay bitmap (`ScorePainter.kt`).
  - Render active Image Ad overlay / Video Ad playback + `"Match will be continued"` slate cleanly onto the RTMP output stream.

---

## Additional Store / Production Polish (Backlog)
- Configure ESLint (`npx expo lint` currently has no config).
- Dark mode toggle (`FORCE_LIGHT = false` option in `src/ui/tokens.ts` + StatusBar sync).
- Match & Tournament `.json` Backup Export / Import in Settings.
- 3-day Free Trial / demo stream option for Pro conversion.
