import { beforeEach, describe, expect, it, vi } from 'vitest';

// In-memory AsyncStorage, same pattern as tests/phase8.test.ts (for the role store tests).
const disk = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: (k: string) => Promise.resolve(disk.get(k) ?? null),
    setItem: (k: string, v: string) => {
      disk.set(k, v);
      return Promise.resolve();
    },
    removeItem: (k: string) => {
      disk.delete(k);
      return Promise.resolve();
    },
  },
}));

import { problemWith, replay } from '../src/engine/replay';
import { DEFAULT_RULES, type MatchEvent, type MatchSetup } from '../src/engine/types';
import { matchTeams, teamNameScore } from '../src/live/teamSearch';
import type { TeamPage } from '../src/live/teamPage';
import { isSnapshot, type LiveSnapshot, type PublicCard } from '../src/live/sync';
import { cardInvolvesTeam, liveCardForTeam, otherLiveCards } from '../src/viewer/homeCard';
import { appearedForTeam } from '../src/live/liveAlerts';
import { viewerShareText } from '../src/live/viewerShare';
import { derivedHighlights, snapshotHighlights } from '../src/live/highlightLinks';
import { youTubeEmbedUrl, youTubeWatchUrl } from '../src/live/youtubeEmbed';

beforeEach(() => {
  disk.clear();
  vi.resetModules();
});

const teamPage = (name: string, code: string): TeamPage => ({
  v: 1,
  kind: 'team',
  code,
  name,
  colour: '#123456',
  record: { played: 4, won: 3, lost: 1, tied: 0, noResult: 0 },
  squad: [],
  players: [],
  results: [],
  fixtures: [],
  updatedAt: 1000,
});

const card = (code: string, a: string, b: string): PublicCard => ({
  v: 1,
  code,
  title: `${a} v ${b}`,
  teams: [
    { name: a, short: a.slice(0, 3).toUpperCase(), colour: '#111111' },
    { name: b, short: b.slice(0, 3).toUpperCase(), colour: '#222222' },
  ],
  overs: 20,
  score: '',
  updatedAt: 1000,
});

describe('87 — team name search', () => {
  const pages = [teamPage('Royal Stars', 'AAAAAA'), teamPage('Stars United', 'BBBBBB'), teamPage('Royal Kings', 'CCCCCC'), teamPage('Desert Foxes', 'DDDDDD')];

  it('ranks an exact name above a prefix above a contains match', () => {
    expect(matchTeams(pages, 'royal stars').map((p) => p.code)).toEqual(['AAAAAA']);
    expect(matchTeams(pages, 'royal').map((p) => p.code)).toEqual(['CCCCCC', 'AAAAAA']); // both prefix, A–Z
    expect(matchTeams(pages, 'stars').map((p) => p.code)).toEqual(['BBBBBB', 'AAAAAA']); // prefix beats contains
  });

  it('is case- and spacing-insensitive and fits multi-word queries by words', () => {
    expect(teamNameScore('Royal  Stars', '  ROYAL   stars ')).toBe(0);
    expect(teamNameScore('Stars of Royal City', 'royal stars')).toBe(2);
    expect(matchTeams(pages, 'STARS').length).toBe(2);
  });

  it('returns nothing for an empty query or a name nobody published', () => {
    expect(matchTeams(pages, '   ')).toEqual([]);
    expect(matchTeams(pages, 'zombies')).toEqual([]);
    expect(teamNameScore('Royal Stars', '')).toBe(-1);
  });
});

describe('88 — viewer home live cards', () => {
  const cards = [card('LIVE01', 'Royal Stars', 'Silver Wolves'), card('LIVE02', 'City CC', 'Town XI'), card('LIVE03', 'North', 'South')];

  it('finds the followed team’s live match by name, on either side', () => {
    expect(liveCardForTeam(cards, 'royal stars')?.code).toBe('LIVE01');
    expect(liveCardForTeam(cards, 'Silver Wolves')?.code).toBe('LIVE01');
    expect(liveCardForTeam(cards, 'Nobody')).toBeUndefined();
    expect(cardInvolvesTeam(cards[1]!, 'Town XI')).toBe(true);
  });

  it('the Live now strip excludes the team’s own match and caps at three', () => {
    expect(otherLiveCards(cards, 'LIVE01').map((c) => c.code)).toEqual(['LIVE02', 'LIVE03']);
    expect(otherLiveCards([...cards, card('LIVE04', 'East', 'West'), card('LIVE05', 'Up', 'Down')]).length).toBe(3);
  });
});

describe('89 — live alert detection', () => {
  const before = [card('LIVE01', 'Royal Stars', 'Silver Wolves')];
  const after = [...before, card('LIVE02', 'Royal Stars', 'City CC'), card('LIVE03', 'North', 'South')];

  it('alerts only for NEW cards involving the followed team', () => {
    const seen = new Set(before.map((c) => c.code));
    expect(appearedForTeam(seen, after, 'Royal Stars').map((c) => c.code)).toEqual(['LIVE02']);
    expect(appearedForTeam(new Set(after.map((c) => c.code)), after, 'Royal Stars')).toEqual([]);
    expect(appearedForTeam(seen, after, '')).toEqual([]);
  });
});

const team = (p: string) => ({
  name: `Team ${p}`,
  short: p,
  players: Array.from({ length: 11 }, (_, i) => ({ id: `${p}${String(i + 1)}`, name: `${p} ${String(i + 1)}` })),
});
const setup: MatchSetup = { id: 'm', title: 'T', teams: [team('A'), team('B')], overs: 20, battingFirst: 0, rules: DEFAULT_RULES };

/** Plays events, adding a new bowler whenever the engine asks (tests/highlights.test.ts pattern). */
function play(events: MatchEvent[]): MatchEvent[] {
  const done: MatchEvent[] = [];
  let bowler = 1;
  for (const e of events) {
    const st = replay(setup, done);
    if (st.current.needs === 'bowler') {
      bowler = (bowler % 10) + 1;
      done.push({ type: 'bowler', player: `B${String(bowler)}` });
    }
    const problem = problemWith(replay(setup, done), e);
    if (problem) throw new Error(`${problem}: ${JSON.stringify(e)}`);
    done.push(e);
  }
  return done;
}

const four: MatchEvent = { type: 'ball', runs: 4, boundary: true };
const six: MatchEvent = { type: 'ball', runs: 6, boundary: true };
const dot: MatchEvent = { type: 'ball', runs: 0 };
const events = play([
  { type: 'openers', striker: 'A1', nonStriker: 'A2', bowler: 'B1' },
  four, dot, dot, dot, dot, dot, // over 1: a four and five dots, all faced by A1
  six, // over 2: the strike has swapped, A2 faces
  { type: 'ball', runs: 0, wicket: { kind: 'bowled', out: 'A2' } },
]);
const state = replay(setup, events);

describe('90 — viewer WhatsApp share', () => {
  it('carries the score, the live link and — only when streamed — the YouTube link', () => {
    const withYt = viewerShareText(state, 'https://example.test/live/ABC123', 'https://youtu.be/abcDEF123_-', events);
    expect(withYt).toContain('Team A');
    expect(withYt).toContain('▶️ Watch on YouTube: https://youtu.be/abcDEF123_-');
    expect(withYt).toContain('📺 Live score: https://example.test/live/ABC123');
    expect(withYt.trimEnd().endsWith('_Cricket with Moosa_')).toBe(true);

    const without = viewerShareText(state, 'https://example.test/live/ABC123', null, events);
    expect(without).not.toContain('YouTube');
    expect(without).toContain('📺 Live score: https://example.test/live/ABC123');
  });
});

describe('93 — highlights and the moment→second mapping', () => {
  const anchor = 1_700_000_000_000;
  const iFour = events.findIndex((e) => e.type === 'ball' && e.boundary && e.runs === 4);
  const iSix = events.findIndex((e) => e.type === 'ball' && e.boundary && e.runs === 6);
  const iWicket = events.findIndex((e) => e.type === 'ball' && e.wicket);
  const times = events.map(() => anchor);
  times[iFour] = anchor + 69_000; // 69 s into the video, less the 4 s lead-in → t=65
  times[iSix] = anchor - 5_000; // scored before the stream started: not in the video
  times[iWicket] = anchor + 125_000;
  const ytWatch: [string, string] = ['https://youtu.be/abcDEF123_-', ''];

  it('maps moments to video seconds from the recording start, honestly', () => {
    const rows = snapshotHighlights({ setup, events, times, recordings: [{ path: 'a.mp4', start: anchor, end: anchor + 900_000 }], watch: ytWatch });
    expect(rows.map((r) => r.kind)).toEqual(['four', 'six', 'wicket']);
    expect(rows[0]).toMatchObject({ over: '0.1', t: 65 });
    expect(rows[0]!.text).toContain('A 1 hits B 1 for four.');
    expect(rows[1]!.t).toBeUndefined(); // before the stream: opens the video, no fake second
    expect(rows[2]).toMatchObject({ t: 121 });
    expect(rows[2]!.text).toContain('A 2 out — wicket for');
  });

  it('without recordings the moments still list, but no second is invented', () => {
    const rows = snapshotHighlights({ setup, events, times, watch: ytWatch });
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.t === undefined)).toBe(true);
  });

  it('no YouTube stream, no highlights — a Facebook-only or absent watch link yields none', () => {
    expect(snapshotHighlights({ setup, events, times, watch: ['https://www.facebook.com/watch/?v=1', ''] })).toEqual([]);
    expect(snapshotHighlights({ setup, events, times })).toEqual([]);
  });

  it('the viewer-side fallback derives the same moments from events, never with seconds', () => {
    const rows = derivedHighlights(setup, events);
    expect(rows.map((r) => r.kind)).toEqual(['four', 'six', 'wicket']);
    expect(rows.every((r) => r.t === undefined)).toBe(true);
  });

  it('watch and embed URLs carry the seek only when a second is known', () => {
    expect(youTubeWatchUrl('abcDEF123_-', 65)).toBe('https://www.youtube.com/watch?v=abcDEF123_-&t=65s');
    expect(youTubeWatchUrl('abcDEF123_-')).toBe('https://www.youtube.com/watch?v=abcDEF123_-');
    expect(youTubeEmbedUrl('abcDEF123_-', 65)).toContain('&start=65');
    expect(youTubeEmbedUrl('abcDEF123_-')).not.toContain('start=');
  });

  it('the snapshot validator accepts a good highlights list and rejects a bad one', () => {
    const snap = (over: Partial<LiveSnapshot> = {}): LiveSnapshot => ({
      v: 1,
      setup,
      events: [],
      designId: 'broadcast',
      teamColours: ['#111111', '#222222'],
      updatedAt: Date.now(),
      ...over,
    });
    expect(isSnapshot(snap({ highlights: [{ kind: 'six', over: '3.2', text: 'A 1 hits B 1 for six.', t: 65 }] }))).toBe(true);
    expect(isSnapshot(snap({ highlights: [{ kind: 'six', over: '3.2', text: 'x', t: -1 }] }))).toBe(false);
    expect(isSnapshot(snap({ highlights: [{ kind: 'fifty', over: '3.2', text: 'x' } as never] }))).toBe(false);
    expect(isSnapshot(snap({ highlights: [{ kind: 'four', over: '3.2', text: 'x'.repeat(201) }] }))).toBe(false);
  });
});

describe('94 + 89 — viewer prefs: followed tournaments and the alerts switch', () => {
  it('remembers followed tournaments and the alerts choice across a reload', async () => {
    const role = await import('../src/store/role');
    await role.loadViewerPrefs();
    await role.setFollowTournament('ramadan', true);
    await role.setFollowTournament('CITY99', true);
    await role.setFollowTournament('RAMADAN', false); // codes are case-insensitive, no duplicates
    await role.setLiveAlerts(false);
    expect(role.currentViewerPrefs().followTournaments).toEqual(['CITY99']);
    expect(role.currentViewerPrefs().liveAlerts).toBe(false);
    // A fresh module (the next launch) reads the same choices back from disk.
    vi.resetModules();
    const again = await import('../src/store/role');
    await again.loadViewerPrefs();
    expect(again.currentViewerPrefs().followTournaments).toEqual(['CITY99']);
    expect(again.currentViewerPrefs().liveAlerts).toBe(false);
  });

  it('alerts default ON for a fresh viewer', async () => {
    const role = await import('../src/store/role');
    await role.loadViewerPrefs();
    expect(role.currentViewerPrefs().liveAlerts).toBe(true);
    expect(role.currentViewerPrefs().followTournaments).toEqual([]);
  });
});
