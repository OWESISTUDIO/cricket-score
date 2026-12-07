/**
 * Bowler ball speed, from the one distance cricket fixes exactly: the pitch.
 *
 * Speed = distance / time, and the distance is a standard 22 yards (20.12 m) from
 * the bowling crease to the batting crease — so there is no distance error at all.
 * Everything left is TIMING error, which is why frame rate is the accuracy lever:
 * at the pipeline's fixed 30 fps one frame is 33 ms, and a 130 km/h ball covers the
 * pitch in ~0.56 s (~17 frames), so one frame of error is ~6%.
 *
 * Timing source: automatic detection only (FAISAL's ruling, 2026-12-07 — the
 * manual Release/Bat tap timing is gone). The detector in ballSpeedDetect.ts
 * finds the flight in the replay clip's motion and converts it with the math
 * here; the overlay always says "Estimated" — this number is never presented
 * as exact.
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

/** Flight times outside this range cannot be a real delivery. */
export const MIN_FLIGHT_SECONDS = 0.25;
export const MAX_FLIGHT_SECONDS = 2.0;

/** Plausible estimated release speeds for a cricket ball, km/h. */
export const MIN_SPEED_KMH = 40;
export const MAX_SPEED_KMH = 200;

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

/** "132 km/h (est)" — the overlay always carries the estimate label. */
export function formatSpeed(kmh: number): string {
  return `${String(kmh)} km/h (est)`;
}
