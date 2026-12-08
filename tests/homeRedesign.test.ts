import { describe, expect, it } from 'vitest';
import { joinTarget } from '../src/team/joinTarget';
import { teamsFromMatches } from '../src/team/myTeams';
import { joinCode, newSecret } from '../src/team/protocol';
import type { StoredMatch } from '../src/store/matches';

const bytes = (n: number, seed = 1) => Uint8Array.from({ length: n }, (_, i) => (i * 37 + seed * 11) % 256);

/** A match just whole enough for teamsFromMatches: two teams, colours, players. */
function match(
  id: string,
  updatedAt: number,
  teams: { name: string; short: string; players: string[]; logoUrl?: string }[],
  colours: [string, string] = ['#D62828', '#118AB2'],
): StoredMatch {
  return {
    setup: {
      id,
      title: `${teams[0]?.name ?? ''} vs ${teams[1]?.name ?? ''}`,
      teams: teams.map((t) => ({ name: t.name, short: t.short, players: t.players.map((n, i) => ({ id: `${id}-${t.short}-${i}`, name: n })), logoUrl: t.logoUrl })),
      overs: 10,
      battingFirst: 0,
      toss: { winner: 0, chose: 'bat' },
      rules: { freeHit: true, lastManStands: false, wideRuns: 1, noBallRuns: 1, ballsPerOver: 6 },
    },
    events: [],
    liveCode: 'K7PQ2M',
    designId: 'broadcast',
    teamColours: colours,
    createdAt: updatedAt,
    updatedAt,
  } as unknown as StoredMatch;
}

describe('teamsFromMatches', () => {
  it('returns nothing with no matches', () => {
    expect(teamsFromMatches([])).toEqual([]);
  });

  it('dedupes the same team across matches and unions its players', () => {
    const teams = teamsFromMatches([
      match('m1', 1000, [
        { name: 'Gurmani Lions', short: 'GL', players: ['Moosa', 'Ali'] },
        { name: 'City Strikers', short: 'CS', players: ['Usman'] },
      ]),
      match('m2', 2000, [
        { name: 'gurmani lions', short: 'GL', players: ['Moosa', 'Bilal'], logoUrl: 'file:///logo.png' },
        { name: 'Young Stars', short: 'YS', players: ['Shani'] },
      ]),
    ]);
    expect(teams.map((t) => t.name)).toEqual(['City Strikers', 'Gurmani Lions', 'Young Stars']);
    const lions = teams.find((t) => t.name === 'Gurmani Lions');
    expect(lions?.players).toEqual(['Ali', 'Bilal', 'Moosa']);
    expect(lions?.matches).toHaveLength(2);
    // Colour and logo come from the newest match.
    expect(lions?.colour).toBe('#D62828');
    expect(lions?.logoUrl).toBe('file:///logo.png');
    expect(lions?.matches[0]?.setup.id).toBe('m2');
  });

  it('keeps each team’s matches newest first', () => {
    const teams = teamsFromMatches([
      match('m1', 1000, [
        { name: 'A', short: 'A', players: [] },
        { name: 'B', short: 'B', players: [] },
      ]),
      match('m2', 3000, [
        { name: 'A', short: 'A', players: [] },
        { name: 'C', short: 'C', players: [] },
      ]),
    ]);
    expect(teams.find((t) => t.name === 'A')?.matches.map((m) => m.setup.id)).toEqual(['m2', 'm1']);
  });
});

describe('joinTarget (scoring only — watching needs no code)', () => {
  it('resolves a bare join code to the remote screen', () => {
    const secret = newSecret((n) => bytes(n));
    expect(joinTarget(joinCode('K7M3PX', secret))).toBe(`/remote/K7M3PX-${secret}`);
  });

  it('resolves a remote link', () => {
    const secret = newSecret((n) => bytes(n, 2));
    expect(joinTarget(`https://owesistudio.github.io/cricket-live/remote/K7M3PX-${secret}`)).toBe(`/remote/K7M3PX-${secret}`);
  });

  it('does not resolve watch codes or live links — they are not scoring codes', () => {
    expect(joinTarget('k7pq2m')).toBeNull();
    expect(joinTarget('https://example.com/live/K7PQ2M')).toBeNull();
  });

  it('rejects anything that is not a code', () => {
    expect(joinTarget('hello')).toBeNull();
    expect(joinTarget('K7PQ2')).toBeNull();
    expect(joinTarget('')).toBeNull();
  });
});
