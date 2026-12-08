import { describe, expect, it, vi } from 'vitest';
import { scheduleYouTube, streamTitle } from '../src/accounts/youtubeApi';
import { editedEvents } from '../src/engine/editBall';
import { replay } from '../src/engine/replay';
import { roundRobin, type Tournament } from '../src/engine/tournament';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { youTubeEmbedUrl, youTubeVideoId } from '../src/live/youtubeEmbed';
import { composeTicker, tournamentTickerScores } from '../src/live/tickerScores';
import type { PublicCard } from '../src/live/sync';
import { monthlyFixturesPages, playerCardData } from '../src/poster/posterData';
import type { StoredMatch } from '../src/store/matches';

vi.mock('react-native', () => ({ Platform: { OS: 'android', select: (o: Record<string, unknown>) => o.android ?? o.default } }));

const players = (k: string) => Array.from({ length: 11 }, (_, i) => ({ id: `${k}${i + 1}`, name: `${k} ${i + 1}` }));
const mk = (overs: number): MatchSetup => ({
  id: 'p6',
  title: 'Phase 6',
  overs,
  battingFirst: 0,
  rules: DEFAULT_RULES,
  teams: [
    { name: 'Alpha Aces', short: 'AA', players: players('AA') },
    { name: 'Bravo Blasters', short: 'BB', players: players('BB') },
  ],
});
const ball = (runs: number, extra?: object): Extract<MatchEvent, { type: 'ball' }> => ({ type: 'ball', runs, ...(runs === 4 || runs === 6 ? { boundary: true } : {}), ...extra });
const over = (runs: number[], bowlerAfter?: string): MatchEvent[] => [
  ...runs.map((r) => ball(r)),
  ...(bowlerAfter ? [{ type: 'bowler', player: bowlerAfter } as MatchEvent] : []),
];

describe('YouTube embed id (item 48)', () => {
  it('reads the id from the links the app itself publishes', () => {
    expect(youTubeVideoId('https://youtu.be/abcDEF123_-')).toBe('abcDEF123_-');
    expect(youTubeVideoId('https://www.youtube.com/watch?v=abcDEF123_-&t=4')).toBe('abcDEF123_-');
    expect(youTubeVideoId('https://www.youtube.com/live/abcDEF123_-')).toBe('abcDEF123_-');
  });
  it('anything else is no embed', () => {
    expect(youTubeVideoId('https://www.facebook.com/watch/?v=123')).toBeNull();
    expect(youTubeVideoId('https://youtu.be/')).toBeNull();
    expect(youTubeVideoId('not a url')).toBeNull();
    expect(youTubeVideoId('')).toBeNull();
    expect(youTubeVideoId(undefined)).toBeNull();
  });
  it('the embed URL never autoplays', () => {
    expect(youTubeEmbedUrl('abcDEF123_-')).toBe('https://www.youtube.com/embed/abcDEF123_-?rel=0');
    expect(youTubeEmbedUrl('abcDEF123_-')).not.toContain('autoplay');
  });
});

let rrSeq = 0;
const rr = (teams: { id: string }[]) => roundRobin(teams.map((x) => x.id), () => `rr${String(++rrSeq)}`);

describe('ticker scores (item 51)', () => {
  const teams = ['Alpha Aces', 'Bravo Blasters', 'City Kings', 'Desert Daredevils'].map((name, i) => ({
    id: `t${String(i)}`,
    name,
    short: ['AA', 'BB', 'CK', 'DD'][i]!,
  }));
  const t: Tournament = { id: 'tm', name: 'Cup', overs: 5, teams, fixtures: rr(teams), createdAt: 0 };
  const card = (code: string, a: string, b: string, score: string): PublicCard => ({
    v: 1,
    code,
    title: 'x',
    teams: [
      { name: a, short: a.split(' ').map((w) => w[0]).join(''), colour: '#000' },
      { name: b, short: b.split(' ').map((w) => w[0]).join(''), colour: '#111' },
    ],
    overs: 5,
    score,
    updatedAt: 0,
  });
  it('carries other tournament matches, not outsiders, not itself, not scoreless cards', () => {
    const cards = [
      card('OWN001', 'Alpha Aces', 'Bravo Blasters', 'AA 50/1 (3.0)'),
      card('OTH002', 'City Kings', 'Desert Daredevils', 'CK 124/3 (14.2)'),
      card('OUT003', 'City Kings', 'Some Outsiders', 'CK 10/0 (1.0)'),
      card('NEW004', 'Alpha Aces', 'City Kings', ''),
    ];
    expect(tournamentTickerScores(cards, t, 'OWN001')).toEqual(['CK 124/3 (14.2) v DD']);
    expect(composeTicker('Live from City Ground', ['CK 124/3 (14.2) v DD'])).toBe('Live from City Ground  •  CK 124/3 (14.2) v DD');
  });
});

describe('player card data (item 58)', () => {
  // AA 1 stars for two different teams across two matches.
  const m1 = replay(mk(2), [
    { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' },
    ...over([6, 4, 6, 4, 6, 4], 'BB2'),
    ...over([1, 1, 1, 1, 1, 1]),
    { type: 'openers', striker: 'BB1', nonStriker: 'BB2', bowler: 'AA1' },
    ...over([0, 0, 0, 0, 0, 0], 'AA2'),
    ...over([0, 0, 0, 0, 0, 0]),
  ]);
  it('aggregates his career across teams', () => {
    const d = playerCardData('AA 1', [m1]);
    expect(d).not.toBeNull();
    // 30 off the first over (3 sixes, 3 fours) plus 3 singles in the second.
    expect(d!.runs).toBe(33);
    expect(d!.sixes).toBe(3);
    expect(d!.fours).toBe(3);
    expect(d!.highest).toBe('33*');
    expect(d!.teams).toContain('Alpha Aces');
    expect(playerCardData('Nobody Here', [m1])).toBeNull();
  });
});

describe('monthly fixtures poster (item 59)', () => {
  const teams = ['Alpha Aces', 'Bravo Blasters', 'City Kings', 'Desert Daredevils'].map((name, i) => ({
    id: `t${String(i)}`,
    name,
    short: ['AA', 'BB', 'CK', 'DD'][i]!,
  }));
  const t: Tournament = { id: 'tm', name: 'Cup', overs: 5, teams, fixtures: rr(teams), createdAt: 0 };
  const now = new Date(2026, 11, 15); // 15 December 2026
  const stored = (id: string, createdAt: number, scheduledDay?: number): StoredMatch =>
    ({
      setup: { ...mk(5), id },
      events: [],
      createdAt,
      ...(scheduledDay != null ? { scheduledDay } : {}),
    }) as unknown as StoredMatch;
  it('paginates a dense month at 6 a page and counts unlinked fixtures', () => {
    const linked = t.fixtures.map((f, i) => ({ ...f, matchId: `fm${String(i)}` }));
    const extra = rr(teams)
      .slice(0, 2)
      .map((f, i) => ({ ...f, matchId: `fx${String(i)}` }));
    const big: Tournament = { ...t, fixtures: [...linked, ...extra, ...rr(teams), ...rr(teams), ...rr(teams), ...rr(teams)] };
    const matches = [...linked, ...extra].map((f, i) => stored(f.matchId!, new Date(2026, 11, 2 + i).getTime()));
    const pages = monthlyFixturesPages(big, matches, now);
    // 8 dated fixtures over 6-a-page → 2 pages; the other 24 are unlinked.
    expect(pages).toHaveLength(2);
    expect(pages[0]!.lines).toHaveLength(6);
    expect(pages[1]!.lines).toHaveLength(2);
    expect(pages[0]!.undated).toBe(24);
    expect(pages[0]!.monthText).toBe('December 2026');
  });
  it('a scheduled day wins over the creation day, and other months are out', () => {
    const linked = t.fixtures.map((f, i) => ({ ...f, matchId: `gm${String(i)}` }));
    const t2: Tournament = { ...t, fixtures: linked };
    const matches = [
      stored('gm0', new Date(2026, 10, 20).getTime(), new Date(2026, 11, 5).getTime()), // created Nov, scheduled Dec → in
      stored('gm1', new Date(2026, 10, 20).getTime()), // November → out
    ];
    const pages = monthlyFixturesPages(t2, matches, now);
    expect(pages[0]!.lines).toHaveLength(1);
    expect(pages[0]!.lines[0]!.teams).toContain('v');
  });
});

describe('edit any past ball (item 65)', () => {
  // A finished 2-over match: AA 20/1 (AA1 out bowled on ball 3), BB chase 21 and win.
  const base: MatchEvent[] = [
    { type: 'openers', striker: 'AA1', nonStriker: 'AA2', bowler: 'BB1' },
    ball(4),
    ball(2),
    { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'AA1' } },
    { type: 'batter', player: 'AA3', onStrike: true },
    ball(6),
    ball(1),
    ball(1),
    { type: 'bowler', player: 'BB2' },
    ...[0, 0, 0, 0, 0, 6].map((r) => ball(r)),
    { type: 'openers', striker: 'BB1', nonStriker: 'BB2', bowler: 'AA1' },
    ...[6, 6, 6, 1, 1, 0].map((r) => ball(r)),
    { type: 'bowler', player: 'AA2' },
    ...[0, 0, 0, 0, 0, 1].map((r) => ball(r)),
  ];
  const idxOfBall = (events: readonly MatchEvent[], n: number) => events.findIndex((e, i) => e.type === 'ball' && events.slice(0, i + 1).filter((x) => x.type === 'ball').length === n);

  it('edits an early ball in a completed innings and the totals follow', () => {
    const i = idxOfBall(base, 1); // AA's first ball, a 4 — scored as a 6 instead
    const r = editedEvents(mk(2), base, i, ball(6));
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    const st = replay(mk(2), r.events);
    expect(st.innings[0]!.runs).toBe(22);
    // The chase (21) now falls short: the result itself flips to AA.
    expect(st.result).toMatchObject({ kind: 'won', winner: 0 });
  });

  it('refuses an edit whose new target would strand the chase balls', () => {
    // AA's first ball 4 → 0 drops the target to 17; BB pass it on their third
    // ball, so their remaining balls could never have been bowled.
    const i = idxOfBall(base, 1);
    const r = editedEvents(mk(2), base, i, ball(0));
    expect('error' in r).toBe(true);
  });

  it('wicket to non-wicket drops the dependent batter event — and back again', () => {
    const i = idxOfBall(base, 3); // the bowled ball
    const r = editedEvents(mk(2), base, i, ball(2));
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    expect(r.removed).toEqual([i + 1]);
    const st = replay(mk(2), r.events);
    expect(st.innings[0]!.wickets).toBe(0);
    expect(st.innings[0]!.runs).toBe(22);
    // And back: the same ball becomes a wicket again, a batter event returns.
    const back = editedEvents(mk(2), r.events, i, { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'AA1' } });
    expect('error' in back).toBe(false);
    if ('error' in back) return;
    expect(back.insertedAt).toBe(i + 1);
    const st2 = replay(mk(2), back.events);
    expect(st2.innings[0]!.wickets).toBe(1);
    expect(st2.innings[0]!.runs).toBe(20);
  });

  it('flips a chase result: the winning ball edited away, then restored', () => {
    const last = idxOfBall(base, base.filter((e) => e.type === 'ball').length); // BB's last ball (1 run, the winner)
    const before = replay(mk(2), base);
    expect(before.result).toMatchObject({ kind: 'won', winner: 1 });
    const r = editedEvents(mk(2), base, last, ball(0));
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    const st = replay(mk(2), r.events);
    expect(st.result).toMatchObject({ kind: 'tie' });
  });

  it('refuses an edit that would strand later balls', () => {
    // Making AA1 out on ball 1 as well means he is dismissed twice — the
    // original wicket ball later in the innings can no longer be played.
    const i = idxOfBall(base, 1);
    const r = editedEvents(mk(2), base, i, { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'AA1' } });
    expect('error' in r).toBe(true);
  });

  it('deletes a ball and the match still replays', () => {
    // The match's last ball — BB's winning single. Without it the chase is
    // unfinished: 20/0 off 11 balls and no result, all still legal.
    const i = idxOfBall(base, base.filter((e) => e.type === 'ball').length);
    const r = editedEvents(mk(2), base, i, null);
    expect('error' in r).toBe(false);
    if ('error' in r) return;
    const st = replay(mk(2), r.events);
    expect(st.innings[1]!.runs).toBe(20);
    expect(st.result).toBeNull();
  });
});

describe('scheduled YouTube stream (item 66)', () => {
  it('creates the broadcast at the planned time, not now', async () => {
    const bodies: { url: string; body: unknown }[] = [];
    const f = async (url: string, init?: { body?: string }) => {
      bodies.push({ url, body: init?.body ? JSON.parse(init.body) : undefined });
      if (url.includes('/liveBroadcasts?')) return { ok: true, json: async () => ({ id: 'bcast1' }) };
      if (url.includes('/liveStreams?')) {
        return { ok: true, json: async () => ({ id: 'str1', cdn: { ingestionInfo: { ingestionAddress: 'rtmp://a.rtmp.youtube.com/live2', streamName: 'key1' } } }) };
      }
      return { ok: true, json: async () => ({}) };
    };
    const s = await scheduleYouTube('tok', { title: streamTitle(mk(5)), privacy: 'public', startTime: '2026-12-20T10:00:00.000Z' }, f as never);
    const create = bodies.find((b) => b.url.includes('/liveBroadcasts?'));
    expect((create!.body as { snippet: { scheduledStartTime: string } }).snippet.scheduledStartTime).toBe('2026-12-20T10:00:00.000Z');
    expect(bodies.some((b) => b.url.includes('/liveBroadcasts/bind'))).toBe(true);
    expect(s.watchUrl).toBe('https://youtu.be/bcast1');
    expect(s.url).toBe('rtmp://a.rtmp.youtube.com/live2/key1');
    expect(streamTitle(mk(5))).toContain('Alpha Aces vs Bravo Blasters');
  });
});
