import { describe, expect, it } from 'vitest';
import { cutPlan, inOpenPiece, moments, playerClips, reelPick, type Moment } from '../src/engine/clips';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';

const team = (p: string) => ({ name: p, short: p, players: Array.from({ length: 6 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })) });
const setup: MatchSetup = { id: 'c', title: 'A vs B', teams: [team('A'), team('B')], overs: 5, battingFirst: 0, rules: DEFAULT_RULES };
const events: MatchEvent[] = [
  { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
  { type: 'ball', runs: 4, boundary: true },
  { type: 'ball', runs: 1 },
  { type: 'ball', runs: 6, boundary: true },
  { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'A2' } },
];
const T0 = 1_000_000;
const times = [T0, T0 + 20_000, T0 + 40_000, T0 + 45_000, T0 + 90_000];

describe('highlight moments', () => {
  it('finds the four, the six and the wicket with their times', () => {
    const m = moments(setup, events, times);
    expect(m.map((x) => [x.kind, x.index, x.at])).toEqual([
      ['four', 1, T0 + 20_000],
      ['six', 3, T0 + 45_000],
      ['wicket', 4, T0 + 90_000],
    ]);
  });

  it('has nothing without times (scored on another phone)', () => {
    expect(moments(setup, events, undefined)).toEqual([]);
  });
});

describe('what to cut', () => {
  const list = moments(setup, events, times);

  it('cuts each moment from its own recording, joining pieces that overlap', () => {
    const plan = cutPlan(list, [{ path: '/r1.mp4', start: T0 + 10_000, end: T0 + 60_000 }, { path: '/r2.mp4', start: T0 + 70_000, end: T0 + 100_000 }], 9000, 4000);
    expect(plan).toEqual([
      // four at 10s and six at 35s into r1: separate pieces.
      { path: '/r1.mp4', segments: [[1_000, 14_000], [26_000, 39_000]] },
      // wicket 20s into r2.
      { path: '/r2.mp4', segments: [[11_000, 24_000]] },
    ]);
  });

  it('joins moments close together into one piece and never starts before the recording', () => {
    const close: Moment[] = [
      { index: 1, kind: 'four', at: T0 + 2_000, over: '0.1', label: '4', team: 0 },
      { index: 2, kind: 'six', at: T0 + 8_000, over: '0.2', label: '6', team: 0 },
    ];
    expect(cutPlan(close, [{ path: '/r.mp4', start: T0, end: T0 + 20_000 }], 9000, 4000)).toEqual([{ path: '/r.mp4', segments: [[0, 12_000]] }]);
  });

  it('never cuts from a recording still being written (no end): its moments wait for the piece to close', () => {
    // The six at 35s sits in the finished first piece; the wicket at 80s is only in the open one.
    const plan = cutPlan(list, [{ path: '/r1.mp4', start: T0 + 10_000, end: T0 + 60_000 }, { path: '/r2.mp4', start: T0 + 70_000 }], 9000, 4000);
    expect(plan).toEqual([{ path: '/r1.mp4', segments: [[1_000, 14_000], [26_000, 39_000]] }]);
    expect(cutPlan(list, [{ path: '/r2.mp4', start: T0 + 70_000 }], 9000, 4000)).toEqual([]);
  });

  it('a moment only in an open piece is flagged, and one in a finished piece is not', () => {
    const open = [{ path: '/r2.mp4', start: T0 + 70_000 }];
    const closed = [{ path: '/r1.mp4', start: T0 + 10_000, end: T0 + 60_000 }];
    const wicket = list[2]!;
    const six = list[1]!;
    expect(inOpenPiece(wicket, [...closed, ...open])).toBe(true);
    expect(inOpenPiece(six, [...closed, ...open])).toBe(false);
    expect(inOpenPiece(wicket, closed)).toBe(false);
  });

  it('picks sixes, then wickets, then fours for a reel, in match order', () => {
    const many: Moment[] = [
      { index: 1, kind: 'four', at: 1, over: '', label: '', team: 0 },
      { index: 2, kind: 'six', at: 2, over: '', label: '', team: 0 },
      { index: 3, kind: 'wicket', at: 3, over: '', label: '', team: 1 },
      { index: 4, kind: 'four', at: 4, over: '', label: '', team: 1 },
    ];
    expect(reelPick(many, 2).map((m) => m.kind)).toEqual(['six', 'wicket']);
  });
});

describe("a player's own clips", () => {
  const ms = [{ setup, events, times }];
  const kinds = (name: string, side: 'bat' | 'bowl') => playerClips(ms, name, side).map((x) => x.moment.kind);

  it('gives a batter the boundaries they hit and the ball they were out', () => {
    expect(kinds('A1', 'bat')).toEqual(['four']);
    expect(kinds('a2 ', 'bat')).toEqual(['six', 'wicket']);
  });

  it('gives a bowler the wickets they took', () => {
    expect(kinds('B1', 'bowl')).toEqual(['wicket']);
    expect(kinds('B2', 'bowl')).toEqual([]);
  });
});
