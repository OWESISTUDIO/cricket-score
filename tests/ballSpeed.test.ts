import { describe, expect, it } from 'vitest';
import {
  PITCH_METRES,
  accuracyEstimate,
  averageKmh,
  flightSecondsFromTaps,
  formatSpeed,
  isValidSpeed,
  releaseKmh,
  speedFromTaps,
} from '../src/engine/ballSpeed';
import { replay } from '../src/engine/replay';
import { stripFor } from '../src/design/scoreModel';
import { isSnapshot } from '../src/live/sync';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (prefix: string) => ({
  name: `Team ${prefix}`,
  short: prefix,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${prefix}${String(i + 1)}`, name: `${prefix} ${String(i + 1)}` })),
});

const setup = (): MatchSetup => ({
  id: 'm1',
  title: 'Test',
  teams: [team('A'), team('B')],
  overs: 2,
  battingFirst: 0,
  rules: DEFAULT_RULES,
});

describe('ball speed: the pitch fixes the distance', () => {
  it('uses the standard 22-yard pitch', () => {
    expect(PITCH_METRES).toBeCloseTo(20.12, 2);
  });

  it('0.55 s over 20.12 m averages ~132 km/h', () => {
    // 20.12 / 0.55 * 3.6 = 131.69...
    expect(averageKmh(0.55)).toBeCloseTo(131.7, 1);
  });

  it('release estimate adds the documented correction on top of the average', () => {
    // 131.69 * 1.08 = 142.23 -> 142
    expect(releaseKmh(0.55)).toBe(142);
    const avg = averageKmh(0.55) ?? 0;
    expect(releaseKmh(0.55)).toBe(Math.round(avg * 1.08));
  });

  it('rejects impossible flight times', () => {
    expect(averageKmh(0)).toBeNull();
    expect(averageKmh(-1)).toBeNull();
    expect(averageKmh(0.2)).toBeNull();
    expect(averageKmh(2.5)).toBeNull();
    expect(averageKmh(Number.NaN)).toBeNull();
    expect(releaseKmh(0.1)).toBeNull();
  });

  it('a 130 km/h ball takes ~0.56 s, about 17 frames at 30 fps', () => {
    const flight = PITCH_METRES / (130 / 3.6);
    expect(flight).toBeCloseTo(0.557, 3);
    expect(Math.round(flight * 30)).toBe(17);
  });
});

describe('ball speed: marking taps', () => {
  it('half-speed replay halves the wall-clock gap', () => {
    expect(flightSecondsFromTaps(1000, 1550, 0.5)).toBeCloseTo(0.275, 3);
    expect(flightSecondsFromTaps(1000, 1550, 1)).toBeCloseTo(0.55, 3);
  });

  it('rejects backwards and absurd gaps', () => {
    expect(flightSecondsFromTaps(2000, 1000, 1)).toBeNull();
    expect(flightSecondsFromTaps(0, 100, 1)).toBeNull();
    expect(flightSecondsFromTaps(0, 3000, 1)).toBeNull();
  });

  it('taps straight to an estimated release speed', () => {
    // 1.1 s of wall clock at half speed = 0.55 s of video -> 142 km/h.
    expect(speedFromTaps(0, 1100, 0.5)).toBe(142);
    expect(speedFromTaps(0, 550, 1)).toBe(142);
    expect(speedFromTaps(0, 100, 1)).toBeNull();
  });
});

describe('ball speed: honest accuracy', () => {
  it('slow-mo replay marking is about twice as accurate as live marking', () => {
    const replay = accuracyEstimate(0.55, 0.5);
    const live = accuracyEstimate(0.55, 1);
    expect(replay).not.toBeNull();
    expect(live).not.toBeNull();
    expect(replay?.frames).toBe(17);
    // ~±8 km/h (~5%) at half speed, ~±15 km/h (~10%) live.
    expect(replay?.plusMinusKmh).toBe(8);
    expect(replay?.plusMinusPercent).toBe(5);
    expect(live?.plusMinusKmh).toBe(15);
    expect(live?.plusMinusPercent).toBe(10);
    expect((live?.plusMinusKmh ?? 0)).toBeGreaterThan(replay?.plusMinusKmh ?? 0);
  });

  it('slower balls are measured more accurately in absolute terms', () => {
    // A 100 km/h ball takes 0.72 s: more frames, smaller relative error.
    const slow = accuracyEstimate(20.12 / (100 / 3.6), 0.5);
    const fast = accuracyEstimate(0.55, 0.5);
    expect((slow?.plusMinusPercent ?? 99)).toBeLessThan(fast?.plusMinusPercent ?? 0);
  });

  it('rejects impossible flight times', () => {
    expect(accuracyEstimate(0.1, 1)).toBeNull();
    expect(accuracyEstimate(3, 1)).toBeNull();
  });
});

describe('ball speed: validity and formatting', () => {
  it('accepts whole km/h in the plausible range only', () => {
    expect(isValidSpeed(132)).toBe(true);
    expect(isValidSpeed(40)).toBe(true);
    expect(isValidSpeed(200)).toBe(true);
    expect(isValidSpeed(39)).toBe(false);
    expect(isValidSpeed(201)).toBe(false);
    expect(isValidSpeed(132.5)).toBe(false);
    expect(isValidSpeed(Number.NaN)).toBe(false);
  });

  it('always labels the number as an estimate', () => {
    expect(formatSpeed(132)).toBe('132 km/h (est)');
  });
});

describe('ball speed: engine and overlay wiring', () => {
  it('a timed ball carries its speed into the over and onto the scorebar strip', () => {
    const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
    const state = replay(setup(), [open, { type: 'ball', runs: 4, boundary: true, speedKmh: 142 }]);
    const last = state.current.thisOver[state.current.thisOver.length - 1];
    expect(last?.speedKmh).toBe(142);
    expect(last?.label).toBe('4');
    expect(stripFor(state).some((s) => s.text === 'LAST BALL 142 KM/H (EST)')).toBe(true);
  });

  it('an untimed ball shows no speed on the strip', () => {
    const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };
    const state = replay(setup(), [open, { type: 'ball', runs: 1 }]);
    expect(state.current.thisOver[0]?.speedKmh).toBeUndefined();
    expect(stripFor(state).some((s) => s.text.includes('KM/H'))).toBe(false);
  });

  it('a snapshot carrying a timed ball still validates, and an absurd speed does not', () => {
    const base = {
      v: 1,
      updatedAt: Date.now(),
      setup: setup(),
      events: [{ type: 'ball', runs: 0, speedKmh: 142 }],
      designId: 'd',
      teamColours: ['#000000', '#FFFFFF'],
    };
    expect(isSnapshot(base)).toBe(true);
    expect(isSnapshot({ ...base, events: [{ type: 'ball', runs: 0, speedKmh: 400 }] })).toBe(false);
    expect(isSnapshot({ ...base, events: [{ type: 'ball', runs: 0, speedKmh: 132.5 }] })).toBe(false);
  });
});
