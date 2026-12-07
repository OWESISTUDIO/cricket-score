import { describe, expect, it } from 'vitest';
import { flipWinner, randomCaller, tossPending } from '../src/engine/toss';
import { DEFAULT_RULES, type MatchSetup } from '../src/engine/types';

const setup = (over: Partial<MatchSetup> = {}): MatchSetup => ({
  id: 'm',
  title: 'Friendly',
  teams: [
    { name: 'Alpha XI', short: 'ALP', players: [] },
    { name: 'Beta CC', short: 'BET', players: [] },
  ],
  overs: 20,
  battingFirst: 0,
  rules: DEFAULT_RULES,
  ...over,
});

describe('tossPending — the start gate', () => {
  it('offers the toss to a fresh, unstarted match with no toss', () => {
    expect(tossPending(setup(), undefined, 0)).toBe(true);
    expect(tossPending(setup(), null, 0)).toBe(true);
  });

  it('never offers it once a toss is recorded', () => {
    expect(tossPending(setup({ toss: { winner: 1, chose: 'bowl' } }), undefined, 0)).toBe(false);
  });

  it('never drags an already-started match back into a toss', () => {
    expect(tossPending(setup(), Date.now(), 0)).toBe(false);
  });

  it('never offers it once play exists, even without a start stamp', () => {
    expect(tossPending(setup(), undefined, 1)).toBe(false);
    expect(tossPending(setup(), undefined, 12)).toBe(false);
  });
});

describe('flipWinner — a fair coin', () => {
  it('the caller wins on a low roll, loses on a high one', () => {
    expect(flipWinner(0, 0)).toBe(0);
    expect(flipWinner(0, 0.4999)).toBe(0);
    expect(flipWinner(0, 0.5)).toBe(1);
    expect(flipWinner(0, 0.9999)).toBe(1);
    expect(flipWinner(1, 0.25)).toBe(1);
    expect(flipWinner(1, 0.75)).toBe(0);
  });

  it('splits evenly over the roll range for either caller', () => {
    for (const caller of [0, 1] as const) {
      let wins = 0;
      for (let i = 0; i < 1000; i++) if (flipWinner(caller, i / 1000) === caller) wins++;
      expect(wins).toBe(500);
    }
  });
});

describe('randomCaller', () => {
  it('splits the roll range between the two sides', () => {
    expect(randomCaller(0)).toBe(0);
    expect(randomCaller(0.4999)).toBe(0);
    expect(randomCaller(0.5)).toBe(1);
    expect(randomCaller(0.9999)).toBe(1);
  });
});
