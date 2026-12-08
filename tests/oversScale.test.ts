import { describe, expect, it } from 'vitest';
import { MAX_OVERS, MIN_OVERS, clampOvers, oversFromPosition, positionForOvers } from '../src/engine/oversScale';

describe('custom overs scale', () => {
  it('clamps to whole overs in the 1–50 range', () => {
    expect(clampOvers(0)).toBe(MIN_OVERS);
    expect(clampOvers(-4)).toBe(MIN_OVERS);
    expect(clampOvers(51)).toBe(MAX_OVERS);
    expect(clampOvers(500)).toBe(MAX_OVERS);
    expect(clampOvers(17)).toBe(17);
    expect(clampOvers(17.4)).toBe(17);
    expect(clampOvers(17.5)).toBe(18);
    expect(clampOvers(Number.NaN)).toBe(MIN_OVERS);
  });

  it('puts the ends of the scale at the ends of the range', () => {
    expect(positionForOvers(1, 490)).toBe(0);
    expect(positionForOvers(50, 490)).toBe(490);
    expect(positionForOvers(17, 490)).toBeCloseTo((16 / 49) * 490);
    expect(oversFromPosition(0, 490)).toBe(1);
    expect(oversFromPosition(490, 490)).toBe(50);
  });

  it('clamps a finger dragged past either end', () => {
    expect(oversFromPosition(-30, 490)).toBe(MIN_OVERS);
    expect(oversFromPosition(9999, 490)).toBe(MAX_OVERS);
  });

  it('round-trips every value on the scale', () => {
    for (const width of [200, 333, 490]) {
      for (let v = MIN_OVERS; v <= MAX_OVERS; v++) {
        expect(oversFromPosition(positionForOvers(v, width), width)).toBe(v);
      }
    }
  });

  it('insets both ends when the knob needs room inside the band', () => {
    expect(positionForOvers(1, 234, 15)).toBe(15);
    expect(positionForOvers(50, 234, 15)).toBe(219);
    expect(oversFromPosition(15, 234, 15)).toBe(1);
    expect(oversFromPosition(219, 234, 15)).toBe(50);
    expect(oversFromPosition(0, 234, 15)).toBe(MIN_OVERS);
    expect(oversFromPosition(9999, 234, 15)).toBe(MAX_OVERS);
    for (const width of [200, 333, 490]) {
      for (let v = MIN_OVERS; v <= MAX_OVERS; v++) {
        expect(oversFromPosition(positionForOvers(v, width, 15), width, 15)).toBe(v);
      }
    }
  });

  it('is safe before the scale has been measured', () => {
    expect(positionForOvers(20, 0)).toBe(0);
    expect(oversFromPosition(120, 0)).toBe(MIN_OVERS);
  });
});
