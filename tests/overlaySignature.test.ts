import { describe, expect, it } from 'vitest';
import { replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';
import { overlaySignature, sizeChanged } from '../src/camera/overlaySignature';

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 5, battingFirst: 0, rules: DEFAULT_RULES };

function stateAfter(events: MatchEvent[]): MatchState {
  const done: MatchEvent[] = [];
  for (const e of events) done.push(e);
  return replay(setup, done);
}

function base(over: Partial<Parameters<typeof overlaySignature>[0]> = {}) {
  return overlaySignature({
    state: stateAfter([{ type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' }]),
    designId: 'classic',
    teamColours: ['#D62828', '#118AB2'],
    w: 1280,
    h: 720,
    scale: 1.5,
    graphic: null,
    natural: null,
    hideBar: false,
    adLoaded: true,
    ...over,
  });
}

describe('overlaySignature', () => {
  it('is identical for the same match content, even from a freshly replayed state object', () => {
    expect(base()).toBe(base());
  });

  it('changes on a genuine score change, so no real update is dropped', () => {
    const afterBall = stateAfter([
      { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
      { type: 'ball', runs: 4, boundary: true },
    ]);
    expect(base({ state: afterBall })).not.toBe(base());
  });

  it('changes when the design, sponsor image, ticker, badge or graphic changes', () => {
    expect(base({ designId: 'dark' })).not.toBe(base());
    expect(base({ teamColours: ['#000000', '#118AB2'] })).not.toBe(base());
    expect(base({ adImageUri: 'https://example.com/a.png', adLoaded: false })).not.toBe(base());
    expect(base({ adImageUri: 'https://example.com/a.png', adLoaded: true })).not.toBe(
      base({ adImageUri: 'https://example.com/b.png', adLoaded: true }),
    );
    expect(base({ tickerText: 'Hello', tickerPos: 'top' })).not.toBe(base());
    expect(base({ badge: 'REPLAY' })).not.toBe(base());
    expect(base({ graphic: 'card', natural: { w: 420, h: 300 } })).not.toBe(base());
    expect(base({ graphic: 'card', natural: { w: 420, h: 320 } })).not.toBe(base({ graphic: 'card', natural: { w: 420, h: 300 } }));
    expect(base({ hideBar: true })).not.toBe(base());
    expect(base({ breakTitle: 'T', breakScore: 'A 10/0' })).not.toBe(base());
    expect(base({ w: 720, h: 1280 })).not.toBe(base());
  });
});

describe('sizeChanged', () => {
  it('counts the first measurement of a graphic as a change', () => {
    expect(sizeChanged(null, 'card', 420, 300)).toBe(true);
  });

  it('ignores repeats and sub-pixel wobbles, so layout passes do not re-measure', () => {
    const prev = { g: 'card' as const, w: 420, h: 300 };
    expect(sizeChanged(prev, 'card', 420, 300)).toBe(false);
    expect(sizeChanged(prev, 'card', 421, 299)).toBe(false);
  });

  it('counts a real growth and a different graphic as changes, and zero sizes as none', () => {
    const prev = { g: 'card' as const, w: 420, h: 300 };
    expect(sizeChanged(prev, 'card', 420, 320)).toBe(true);
    expect(sizeChanged(prev, 'bowling', 420, 300)).toBe(true);
    expect(sizeChanged(prev, 'card', 0, 300)).toBe(false);
    expect(sizeChanged(prev, 'card', 420, 0)).toBe(false);
  });
});
