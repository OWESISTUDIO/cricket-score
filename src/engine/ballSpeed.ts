/**
 * Bowler ball speed, from the one distance cricket fixes exactly: the pitch.
 *
 * Speed = distance / time, and the distance is a standard 22 yards (20.12 m) from
 * the bowling crease to the batting crease — so there is no distance error at all.
 * Everything left is TIMING error, which is why frame rate is the accuracy lever:
 * at the pipeline's fixed 30 fps one frame is 33 ms, and a 130 km/h ball covers the
 * pitch in ~0.56 s (~17 frames), so one frame of error is ~6%.
 *
 * Timing source (v1): the scorer marks two moments — the release and the ball
 * reaching the bat — while watching live (1x) or the slow-motion replay (0.5x).
 * The two taps share the scorer's reaction delay, so most of it cancels in the
 * difference; what remains is tap jitter plus one frame of quantisation. The
 * accuracy estimate below models exactly that, and the overlay always says
 * "Estimated" — this number is never presented as exact.
 *
 * Honest nuance: the ball is released slightly in front of the bowling crease and
 * loses speed to air drag and the bounce, so distance/time is the AVERAGE speed
 * over the flight, roughly 5–10% below the radar-style release speed. The number
 * shown is therefore the average speed multiplied by RELEASE_FACTOR (1.08), an
 * estimate of the release speed — the figure TV shows. Both values are exposed
 * so the correction is never hidden.
 */

/** A standard cricket pitch: 22 yards, bowling crease to batting crease. */
export const PITCH_YARDS = 22;
/** 22 yards in metres. */
export const PITCH_METRES = 20.12;

/**
 * Average flight speed -> estimated release speed. The ball loses roughly 5–10%
 * of its speed to drag and the bounce; 1.08 sits in the middle of that range.
 * This is an estimate, not a measurement — see the module comment.
 */
export const RELEASE_FACTOR = 1.08;

/** The camera records and streams at 30 fps (LiveStudioView.prepareVideo). */
export const RECORDING_FPS = 30;

/** Typical per-tap jitter (ms, wall clock) when marking a moment by hand. */
export const TAP_JITTER_MS = 40;

/** Flight times outside this range cannot be a real delivery (a mistap). */
export const MIN_FLIGHT_SECONDS = 0.25;
export const MAX_FLIGHT_SECONDS = 2.0;

/** Plausible estimated release speeds for a cricket ball, km/h. */
export const MIN_SPEED_KMH = 40;
export const MAX_SPEED_KMH = 200;

/** Playback rate of the picture being marked: live (1x) or slow-mo replay (0.5x). */
export type MarkingRate = 1 | 0.5;

/** Whole km/h, for the ball record and the overlay. */
export function isValidSpeed(kmh: number): boolean {
  return Number.isFinite(kmh) && Number.isInteger(kmh) && kmh >= MIN_SPEED_KMH && kmh <= MAX_SPEED_KMH;
}

/**
 * Average speed over the pitch, km/h, or null when the flight time is impossible.
 * Example: 0.55 s over 20.12 m -> 20.12 / 0.55 * 3.6 = 131.7 km/h.
 */
export function averageKmh(flightSeconds: number): number | null {
  if (!Number.isFinite(flightSeconds) || flightSeconds < MIN_FLIGHT_SECONDS || flightSeconds > MAX_FLIGHT_SECONDS) return null;
  return (PITCH_METRES / flightSeconds) * 3.6;
}

/**
 * Estimated release speed, km/h (whole number), or null when the flight time is
 * impossible. This is the number shown on the overlay, always with "Est."
 */
export function releaseKmh(flightSeconds: number): number | null {
  const avg = averageKmh(flightSeconds);
  if (avg === null) return null;
  return Math.round(avg * RELEASE_FACTOR);
}

/**
 * Flight time (seconds of video) between two tap timestamps (ms, wall clock).
 * At half-speed replay the wall-clock gap is twice the video gap, so the rate
 * scales it back. Null when the gap is not a real delivery (backwards, or
 * outside the plausible flight range).
 */
export function flightSecondsFromTaps(releaseMs: number, arrivalMs: number, playbackRate: MarkingRate): number | null {
  if (!Number.isFinite(releaseMs) || !Number.isFinite(arrivalMs)) return null;
  const flight = ((arrivalMs - releaseMs) / 1000) * playbackRate;
  if (flight < MIN_FLIGHT_SECONDS || flight > MAX_FLIGHT_SECONDS) return null;
  return flight;
}

/** Convenience: taps straight to an estimated release speed, km/h. */
export function speedFromTaps(releaseMs: number, arrivalMs: number, playbackRate: MarkingRate): number | null {
  const flight = flightSecondsFromTaps(releaseMs, arrivalMs, playbackRate);
  return flight === null ? null : releaseKmh(flight);
}

export interface AccuracyEstimate {
  /** One standard deviation, km/h, at the given speed. */
  plusMinusKmh: number;
  /** Same, as a percentage of the speed. */
  plusMinusPercent: number;
  /** Frames the ball is in flight at the recording frame rate. */
  frames: number;
}

/**
 * How accurate a measurement at this flight time is, at the recording frame
 * rate and marking rate. Two error sources, combined in quadrature:
 * - one frame of quantisation (uniform over a frame: sigma = frame / sqrt(12));
 * - tap jitter (sigma 40 ms wall clock per tap, scaled to video time by the
 *   playback rate, combined over the two taps).
 * The shared reaction delay cancels in the difference, so it is not modelled.
 */
export function accuracyEstimate(flightSeconds: number, playbackRate: MarkingRate, fps: number = RECORDING_FPS): AccuracyEstimate | null {
  const avg = averageKmh(flightSeconds);
  if (avg === null || !Number.isFinite(fps) || fps <= 0) return null;
  const frameSeconds = 1 / fps;
  const frameSigma = frameSeconds / Math.sqrt(12);
  const tapSigma = Math.SQRT2 * (TAP_JITTER_MS / 1000) * playbackRate;
  const timeSigma = Math.sqrt(frameSigma * frameSigma + tapSigma * tapSigma);
  const relative = timeSigma / flightSeconds;
  const release = avg * RELEASE_FACTOR;
  return {
    plusMinusKmh: Math.round(release * relative),
    plusMinusPercent: Math.round(relative * 100),
    frames: Math.round(flightSeconds / frameSeconds),
  };
}

/** "132 km/h (est)" — the overlay always carries the estimate label. */
export function formatSpeed(kmh: number): string {
  return `${String(kmh)} km/h (est)`;
}
