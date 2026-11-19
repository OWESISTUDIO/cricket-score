import { describe, expect, it } from 'vitest';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { speakLatest } from '../src/engine/voice';

const team = (p: string) => ({ name: `Team ${p}`, short: p, players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p}${String(i + 1)}` })) });
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 1, battingFirst: 0, rules: DEFAULT_RULES };
const ball = (runs: number, more: Partial<Extract<MatchEvent, { type: 'ball' }>> = {}): MatchEvent => ({ type: 'ball', runs, ...more });
function valid(ev: MatchEvent[]) {
  const done: MatchEvent[] = [];
  for (const e of ev) {
    expect(problemWith(replay(setup, done), e)).toBeNull();
    done.push(e);
  }
  return done;
}
const open: MatchEvent = { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' };

describe('voice commentary', () => {
  it('shouts a six with the batter in Urdu and English', () => {
    const ev = valid([open, ball(6, { boundary: true })]);
    const [u] = speakLatest(setup, ev, 'ur');
    expect(u?.big).toBe(true);
    expect(u?.text).toMatch(/छक्का/);
    expect(speakLatest(setup, ev, 'en')[0]?.text).toMatch(/SIX|Six/);
  });

  it('keeps quiet on dots unless every ball is wanted; names the way out', () => {
    expect(speakLatest(setup, valid([open, ball(0)]), 'ur')).toEqual([]);
    expect(speakLatest(setup, valid([open, ball(0)]), 'ur', true)[0]?.text).toBeTruthy();
    const out = speakLatest(setup, valid([open, ball(0, { wicket: { kind: 'bowled', out: 'A1' } })]), 'en');
    expect(out[0]?.text).toMatch(/[Bb]owled/);
  });

  it('says the over is done with the score, then the innings break', () => {
    const ev = valid([open, ball(1), ball(1), ball(1), ball(1), ball(1), ball(4, { boundary: true })]);
    const said = speakLatest(setup, ev, 'en').map((u) => u.text);
    expect(said[0]).toMatch(/Four|FOUR/);
    expect(said.some((t) => /End of over 1/.test(t))).toBe(true);
    expect(said.some((t) => /INNINGS BREAK/.test(t))).toBe(true);
  });
});

describe('voice clip kinds', () => {
  it('tags each line with the clip kind and whose name to say first', () => {
    const six = speakLatest(setup, valid([open, ball(6, { boundary: true })]), 'ur')[0];
    expect(six).toMatchObject({ clip: 'six', who: 'A1' });
    const out = speakLatest(setup, valid([open, ball(0, { wicket: { kind: 'caught', out: 'A1', fielder: 'B2' } })]), 'ur')[0];
    expect(out).toMatchObject({ clip: 'caught', who: 'A1' });
    expect(speakLatest(setup, valid([open, ball(1)]), 'ur', true)[0]?.clip).toBeUndefined();
  });
});
