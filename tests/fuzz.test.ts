import { describe, expect, it } from 'vitest';
import { runsPerOver } from '../src/engine/charts';
import { feed } from '../src/engine/feed';
import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup, type MatchState } from '../src/engine/types';

/** Small seeded generator so a failure can be replayed exactly. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const team = (p: string, n: number) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: n }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});

/** A random event that a scorer could press next. */
function next(st: MatchState, r: () => number): MatchEvent {
  const inn = st.current;
  const pick = <T,>(xs: T[]): T => xs[Math.floor(r() * xs.length)] as T;
  const bat = st.setup.teams[inn.batting].players.map((p) => p.id);
  const bowl = st.setup.teams[inn.batting === 0 ? 1 : 0].players.map((p) => p.id);
  if (inn.needs === 'openers') {
    const [a, b] = [...bat].sort(() => r() - 0.5);
    return { type: 'openers', striker: a ?? '', nonStriker: b ?? '', bowler: pick(bowl) };
  }
  if (inn.needs === 'batter') {
    const fresh = bat.filter((p) => !inn.order.includes(p));
    // A new batter can only take the non-striker's end when it is free; when the non-striker
    // is already in, they must take strike (sending them to the other end would overwrite
    // the striker, which the engine refuses).
    return { type: 'batter', player: pick(fresh.length ? fresh : bat), onStrike: inn.nonStriker ? true : r() < 0.5 };
  }
  if (inn.needs === 'bowler') return { type: 'bowler', player: pick(bowl.filter((p) => p !== inn.lastOverBowler)) };
  const x = r();
  if (x < 0.03) return { type: 'swap' };
  if (x < 0.08) return { type: 'ball', runs: pick([0, 1]), extra: 'wide' };
  if (x < 0.12) return { type: 'ball', runs: pick([0, 1, 4]), extra: 'noball', ...(r() < 0.3 ? { noBallRunsFrom: 'bye' as const } : {}) };
  if (x < 0.16) return { type: 'ball', runs: pick([1, 2]), extra: pick(['bye', 'legbye'] as const) };
  if (x < 0.24) {
    const runout = r() < 0.3;
    const out = runout && r() < 0.5 ? inn.nonStriker : inn.striker;
    return { type: 'ball', runs: runout ? pick([0, 1]) : 0, wicket: { kind: runout ? 'runout' : pick(['bowled', 'caught', 'lbw'] as const), out: out ?? '' } };
  }
  const runs = pick([0, 0, 1, 1, 1, 2, 3, 4, 6]);
  return { type: 'ball', runs, ...(runs >= 4 ? { boundary: true } : {}) };
}

function check(st: MatchState, where: string) {
  const bpo = st.setup.rules.ballsPerOver;
  for (const inn of st.innings) {
    const players = st.setup.teams[inn.batting].players.length;
    const bat = inn.batters.reduce((s, b) => s + b.runs, 0);
    const ext = inn.extras.wide + inn.extras.noball + inn.extras.bye + inn.extras.legbye;
    const bowled = inn.bowlers.reduce((s, b) => s + b.balls, 0);
    expect(inn.runs, `${where} runs = bat + extras`).toBe(bat + ext);
    expect(inn.runs, where).toBeGreaterThanOrEqual(0);
    expect(inn.wickets, `${where} wickets`).toBeLessThanOrEqual(st.setup.rules.lastManStands ? players : players - 1);
    expect(inn.legalBalls, `${where} balls`).toBeLessThanOrEqual(st.setup.overs * bpo);
    expect(bowled, `${where} bowler balls = legal balls`).toBe(inn.legalBalls);
    expect(inn.fallOfWickets.length, `${where} fow`).toBe(inn.wickets);
    expect(inn.batters.filter((b) => b.out).length, `${where} outs`).toBe(inn.wickets);
    const bars = runsPerOver(inn, st.setup.rules);
    expect(bars.reduce((s, o) => s + o.runs, 0), `${where} manhattan runs`).toBe(inn.runs);
    expect(bars.reduce((s, o) => s + o.wickets, 0), `${where} manhattan wickets`).toBeLessThanOrEqual(inn.wickets);
  }
}

describe('engine fuzz', () => {
  it('200 random matches keep the scorebook consistent after every entry', () => {
    let finished = 0;
    let totalUndos = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = rng(seed);
      const n = 2 + Math.floor(r() * 10);
      const setup: MatchSetup = {
        id: `f${String(seed)}`,
        title: 'Fuzz',
        teams: [team('A', n), team('B', n)],
        overs: 1 + Math.floor(r() * 5),
        battingFirst: r() < 0.5 ? 0 : 1,
        rules: { ...DEFAULT_RULES, lastManStands: r() < 0.3, freeHit: r() < 0.7 },
      };
      const events: MatchEvent[] = [];
      let st = replay(setup, events);
      let undos = 0;
      // The scorebook as it stood after each number of entries, to compare an undo against.
      const before: MatchState[] = [st];
      for (let i = 0; i < 400 && !st.result; i++) {
        // Now and then the scorer undoes the last entry; the state must be exactly what the
        // shorter list gives, and the next entry starts from there.
        if (events.length > 1 && r() < 0.08) {
          events.pop();
          undos++;
          const back = replay(setup, events);
          expect(back, `seed ${String(seed)} undo`).toEqual(before[events.length]);
          before.length = events.length + 1;
          st = back;
          check(st, `seed ${String(seed)} after undo ${String(i)}`);
          continue;
        }
        let e = next(st, r);
        if (problemWith(st, e)) e = { type: 'ball', runs: 0 };
        if (problemWith(st, e)) break;
        events.push(e);
        st = replay(setup, events);
        before[events.length] = st;
        check(st, `seed ${String(seed)} event ${String(i)} ${JSON.stringify(e)}`);
      }
      if (st.result) finished++;
      totalUndos += undos;
      // What the phone stores and the live link sends is JSON: the same events must rebuild the
      // same scorebook on the other side.
      const sent = JSON.parse(JSON.stringify({ setup, events })) as { setup: MatchSetup; events: MatchEvent[] };
      expect(replay(sent.setup, sent.events), `seed ${String(seed)} round trip`).toEqual(st);
      // Commentary has one line per delivery and one summary per completed over.
      const lines = feed(setup, events);
      const delivered = st.innings.reduce((n, inn) => n + inn.thisOver.length + inn.overs.reduce((m, o) => m + o.length, 0), 0);
      expect(lines.filter((l) => l.kind === 'ball').length, `seed ${String(seed)} feed balls`).toBe(delivered);
      expect(lines.filter((l) => l.kind === 'over').length, `seed ${String(seed)} feed overs`).toBe(st.innings.reduce((n, inn) => n + inn.overs.length, 0));
    }
    // Almost every random match should reach a result; if not, the driver is stuck somewhere.
    expect(finished).toBeGreaterThan(190);
    expect(totalUndos).toBeGreaterThan(500);
  }, 60_000);
});
