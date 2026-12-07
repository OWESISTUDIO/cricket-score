import { describe, expect, it } from 'vitest';
import {
  detectBallSpeed,
  parseMotionSamples,
  type MotionSample,
} from '@/engine/ballSpeedDetect';

function sample(tMs: number, over: Partial<MotionSample> = {}): MotionSample {
  return { tMs, total: 0.005, peak: 0.05, cx: null, cy: null, compact: 0, ...over };
}

/**
 * A clear delivery in a 3 s window (30 samples, 100 ms apart): quiet, bowler
 * run-up, 6 flight samples with a compact cluster advancing along x, a big shot
 * burst, then quiet. Release at 1500 ms, arrival at 2100 ms: 0.60 s flight.
 */
function clearDelivery(): MotionSample[] {
  const out: MotionSample[] = [];
  for (let i = 0; i < 30; i++) out.push(sample(i * 100));
  for (let i = 10; i <= 14; i++) {
    out[i] = sample(i * 100, { total: 0.16, peak: 0.3, cx: 0.2 + (i - 10) * 0.02, cy: 0.5, compact: 0.1 });
  }
  const xs = [0.3, 0.38, 0.46, 0.54, 0.62, 0.7];
  for (let k = 0; k < 6; k++) {
    const i = 15 + k;
    out[i] = sample(i * 100, { total: 0.05, peak: 0.35, cx: xs[k] as number, cy: 0.5, compact: 0.55 });
  }
  for (let i = 21; i <= 23; i++) {
    out[i] = sample(i * 100, { total: 0.32, peak: 0.4, cx: 0.72, cy: 0.5, compact: 0.12 });
  }
  return out;
}

describe('detectBallSpeed', () => {
  it('finds a clear delivery: release, arrival, speed and high confidence', () => {
    const result = detectBallSpeed(clearDelivery());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.delivery.releaseMs).toBe(1500);
    expect(result.delivery.arrivalMs).toBe(2100);
    expect(result.delivery.flightSeconds).toBeCloseTo(0.6, 5);
    // 20.12 m in 0.60 s is 120.7 km/h average, x1.08 release = 130 km/h.
    expect(result.delivery.speedKmh).toBe(130);
    expect(result.delivery.band).toBe('high');
  });

  it('finds the same delivery when the ball travels along y instead of x', () => {
    const samples = clearDelivery();
    for (let i = 15; i <= 20; i++) {
      const s = samples[i] as MotionSample;
      samples[i] = { ...s, cx: 0.5, cy: 0.3 + (i - 15) * 0.08 };
    }
    const result = detectBallSpeed(samples);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.delivery.speedKmh).toBe(130);
  });

  it('returns no-motion when the frame never moves', () => {
    const samples = Array.from({ length: 30 }, (_, i) => sample(i * 100));
    const result = detectBallSpeed(samples);
    expect(result).toEqual({ ok: false, reason: 'no-motion' });
  });

  it('returns unstable when the whole frame moves the whole time (lighting swing)', () => {
    const samples = Array.from({ length: 30 }, (_, i) =>
      sample(i * 100, { total: 0.2, peak: 0.25, cx: 0.5, cy: 0.5, compact: 0.05 }),
    );
    const result = detectBallSpeed(samples);
    expect(result).toEqual({ ok: false, reason: 'unstable' });
  });

  it('returns no-arrival when there is motion but no shot burst', () => {
    const samples = clearDelivery();
    for (let i = 21; i <= 23; i++) samples[i] = sample(i * 100);
    const result = detectBallSpeed(samples);
    expect(result).toEqual({ ok: false, reason: 'no-arrival' });
  });

  it('returns no-flight when the moving cluster lasts only two samples', () => {
    const samples = clearDelivery();
    for (let i = 17; i <= 20; i++) samples[i] = sample(i * 100);
    const result = detectBallSpeed(samples);
    expect(result).toEqual({ ok: false, reason: 'no-flight' });
  });

  it('rejects a flight outside the plausible range', () => {
    // A 25-sample flight run (2.5 s) is not a delivery.
    const samples: MotionSample[] = [];
    for (let i = 0; i < 30; i++) samples.push(sample(i * 100));
    for (let k = 0; k < 25; k++) {
      const i = 2 + k;
      samples[i] = sample(i * 100, { total: 0.05, peak: 0.35, cx: 0.2 + k * 0.02, cy: 0.5, compact: 0.55 });
    }
    samples[27] = sample(2700, { total: 0.32, peak: 0.4, cx: 0.7, cy: 0.5, compact: 0.12 });
    samples[28] = sample(2800, { total: 0.3, peak: 0.4, cx: 0.7, cy: 0.5, compact: 0.12 });
    const result = detectBallSpeed(samples);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.reason).toBe('flight-out-of-range');
  });

  it('drops confidence when the cluster centroid jumps around instead of advancing', () => {
    const samples = clearDelivery();
    const xs = [0.3, 0.7, 0.32, 0.68, 0.35, 0.7];
    for (let k = 0; k < 6; k++) {
      const i = 15 + k;
      const s = samples[i] as MotionSample;
      samples[i] = { ...s, cx: xs[k] as number };
    }
    const result = detectBallSpeed(samples);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.delivery.band).not.toBe('high');
  });

  it('rejects a series that is too short to hold a delivery', () => {
    const result = detectBallSpeed([sample(0), sample(100), sample(200)]);
    expect(result).toEqual({ ok: false, reason: 'too-few-samples' });
  });

  it('rejects a diffuse flight cluster (a body, not a ball)', () => {
    const samples = clearDelivery();
    for (let i = 15; i <= 20; i++) {
      const s = samples[i] as MotionSample;
      samples[i] = { ...s, compact: 0.1 };
    }
    const result = detectBallSpeed(samples);
    expect(result).toEqual({ ok: false, reason: 'no-flight' });
  });
});

describe('parseMotionSamples', () => {
  it('parses the native sampler JSON and sorts by time', () => {
    const json = JSON.stringify({
      samples: Array.from({ length: 10 }, (_, i) => ({
        tMs: i * 100,
        total: 0.01,
        peak: 0.1,
        cx: null,
        cy: null,
        compact: 0,
      })).map((s, i) => (i === 1 ? { ...s, tMs: 250 } : i === 2 ? { ...s, tMs: 150 } : s)),
    });
    const parsed = parseMotionSamples(json);
    expect(parsed?.map((s) => s.tMs)).toEqual([0, 150, 250, 300, 400, 500, 600, 700, 800, 900]);
  });

  it('rejects malformed JSON, bad shapes and out-of-range values', () => {
    expect(parseMotionSamples('not json')).toBeNull();
    expect(parseMotionSamples(JSON.stringify({ samples: [] }))).toBeNull();
    expect(parseMotionSamples(JSON.stringify({ samples: [{ tMs: 0, total: 2, peak: 0, cx: null, cy: null, compact: 0 }] }))).toBeNull();
    expect(
      parseMotionSamples(JSON.stringify({ samples: Array.from({ length: 10 }, (_, i) => ({ tMs: i * 100, total: 0.01, peak: 0.1, cx: 1.5, cy: 0.5, compact: 0 })) })),
    ).toBeNull();
  });
});
