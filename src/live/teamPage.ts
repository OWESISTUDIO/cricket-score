import { playerStats } from '@/engine/stats';
import { batsmanForm, formLine, teamRecord } from '@/engine/history';
import type { MatchState } from '@/engine/types';
import type { StoredTeam } from '@/team/teams';
import type { Tournament } from '@/engine/tournament';
import { BROKERS } from './brokers';
import { MqttClient } from './mqtt';
import { randomId } from './random';
import { fitsPayload, isCode, isCount, isRecord, isStamp, isText, isTextList } from './inputLimits';

/**
 * Published team pages (phase 8) — ONE publication model with the match
 * archive (phase 5): a retained MQTT message on the public brokers. The
 * organizer's app publishes a snapshot of a team's page; any phone that
 * knows the team's code (or its exact name) reads the retained copy. No
 * backend, no account: the page is exactly as fresh as the organizer's
 * last publish, and it lives while the broker keeps the retained message.
 *
 * What a page carries: the team's record (W/L/T/NR), its results and
 * upcoming fixtures (from the organizer's stored matches and tournaments),
 * the squad, and per-player career-on-that-phone numbers — enough for a
 * follower to see his team's story and find his own stats. It does NOT
 * carry ball-by-ball history: the page stays small enough for the public
 * brokers' retained-message limits.
 *
 * Topics: the canonical page lives at `cricketwithmoosa/v1/team/<CODE>`
 * and an alias at `cricketwithmoosa/v1/teambyname/<slug>` so a viewer can
 * also find a team by its exact name. Two different teams with the same
 * name would collide on the alias — the code topic is always the truth.
 */
export interface TeamPagePlayer {
  name: string;
  matches: number;
  runs: number;
  wickets: number;
  /** Boundary counts — carried for the viewer's own stats card (item 91). Absent on pages published by older apps. */
  fours?: number;
  sixes?: number;
  /** "33*" form, or "—" when he has not batted. */
  highest: string;
  /** "3/12" form, or null when he has not taken a wicket. */
  bestBowling: string | null;
  /** Last-5-innings form line ("8*, 16, 4*"), '' when he has not batted. */
  form: string;
}

export interface TeamPage {
  v: 1;
  kind: 'team';
  code: string;
  name: string;
  colour: string;
  record: { played: number; won: number; lost: number; tied: number; noResult: number };
  topScorer?: { name: string; runs: number };
  topBowler?: { name: string; wickets: number };
  squad: string[];
  players: TeamPagePlayer[];
  /** Played matches, newest first: "Alpha Aces 126/4 beat Bravo Blasters 120/8". */
  results: string[];
  /** Unplayed fixtures involving the team: "v Bravo Blasters · Ramadan Cup". */
  fixtures: string[];
  /**
   * The team's next SCHEDULED match (item 88), when the organizer has one
   * planned with a day: the opponent line and its "Sat, 20 Dec · 5:30 PM"
   * when-text, both worked out at publish time (tournament fixtures carry
   * no dates, so this comes from the organizer's scheduled matches).
   */
  nextFixture?: { text: string; when?: string };
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * A team's stable page code, derived from its stored id (FNV-1a hash into
 * the same unambiguous alphabet as live codes): the same team always gets
 * the same code on the organizer's phone, so the code can be printed,
 * shared on WhatsApp and typed by a follower months later.
 */
export function teamCodeFor(team: Pick<StoredTeam, 'id' | 'name'>): string {
  const seed = `${team.id}|${team.name}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  let out = '';
  let x = h >>> 0;
  for (let i = 0; i < 6; i++) {
    out += CODE_ALPHABET[x % CODE_ALPHABET.length];
    x = Math.floor(x / CODE_ALPHABET.length) + (i + 1) * 7919;
  }
  return out;
}

export const teamTopic = (code: string) => `cricketwithmoosa/v1/team/${code.toUpperCase()}`;
export const nameSlug = (name: string) => name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export const teamNameTopic = (name: string) => `cricketwithmoosa/v1/teambyname/${nameSlug(name)}`;

const scoreText = (st: MatchState): string =>
  st.innings.map((inn) => `${st.setup.teams[inn.batting]?.short ?? ''} ${String(inn.runs)}/${String(inn.wickets)}`).join(' · ');

/**
 * Builds the page from the organizer's stored data: the same aggregation
 * the team history section uses (teamRecord over the team's finished
 * matches), the squad from My Teams, per-player numbers from playerStats
 * filtered to this team, and fixtures from the tournaments the team plays
 * in. Pure — the publisher and the tests both use it.
 */
export function teamPageData(
  team: StoredTeam,
  states: readonly MatchState[],
  tournaments: readonly Tournament[] = [],
  nextFixture?: { text: string; when?: string },
): TeamPage {
  const mine = states.filter((st) => st.setup.teams.some((t) => t.name.trim().toLowerCase() === team.name.trim().toLowerCase()));
  const record = teamRecord(team.name, mine);
  const rows = playerStats(mine).filter((r) => r.team.trim().toLowerCase() === team.name.trim().toLowerCase());
  const players: TeamPagePlayer[] = rows
    .map((r) => ({
      name: r.name,
      matches: r.matches,
      runs: r.runs,
      wickets: r.wickets,
      fours: r.fours,
      sixes: r.sixes,
      highest: r.innings > 0 ? `${String(r.highest)}${r.highestNotOut ? '*' : ''}` : '—',
      bestBowling: r.bestWickets > 0 ? `${String(r.bestWickets)}/${String(r.bestRuns)}` : null,
      form: formLine(batsmanForm(r.name, team.name, mine)),
    }))
    .sort((a, b) => b.runs - a.runs || b.wickets - a.wickets || a.name.localeCompare(b.name));
  const finished = mine
    .filter((st) => st.result)
    .sort((a, b) => b.setup.title.localeCompare(a.setup.title))
    .slice(0, 20)
    .map((st) => {
      const r = st.result;
      const verdict =
        r?.kind === 'won'
          ? `${st.setup.teams[r.winner]?.name ?? 'A team'} won by ${String(r.margin)} ${r.by === 'runs' ? 'runs' : 'wickets'}`
          : r?.kind === 'tie'
            ? 'Match tied'
            : 'No result';
      return `${scoreText(st)} — ${verdict}`;
    });
  const fixtures: string[] = [];
  for (const t of tournaments) {
    const mine2 = t.teams.find((x) => x.name.trim().toLowerCase() === team.name.trim().toLowerCase());
    if (!mine2) continue;
    for (const f of t.fixtures) {
      if (f.matchId) continue;
      if (f.home !== mine2.id && f.away !== mine2.id) continue;
      const other = t.teams.find((x) => x.id === (f.home === mine2.id ? f.away : f.home));
      if (other) fixtures.push(`v ${other.name} · ${t.name}${f.stage === 'semi' ? ' · Semi-final' : f.stage === 'final' ? ' · Final' : ''}`);
    }
  }
  return {
    v: 1,
    kind: 'team',
    code: teamCodeFor(team),
    name: team.name,
    colour: team.colour,
    record: { played: record.played, won: record.won, lost: record.lost, tied: record.tied, noResult: record.noResult },
    ...(record.topScorer ? { topScorer: record.topScorer } : {}),
    ...(record.topBowler ? { topBowler: record.topBowler } : {}),
    squad: [...team.players],
    players,
    results: finished,
    fixtures: fixtures.slice(0, 20),
    ...(nextFixture ? { nextFixture } : {}),
    updatedAt: Date.now(),
  };
}

export function isTeamPage(x: unknown): x is TeamPage {
  if (!isRecord(x)) return false;
  const p = x as Partial<TeamPage>;
  return (
    p.v === 1 &&
    p.kind === 'team' &&
    isCode(p.code) && isText(p.name) && isText(p.colour, 64) &&
    isRecord(p.record) && ['played', 'won', 'lost', 'tied', 'noResult'].every((key) => isCount((p.record as unknown as Record<string, unknown>)[key])) &&
    (p.topScorer === undefined || (isRecord(p.topScorer) && isText(p.topScorer.name) && isCount(p.topScorer.runs))) &&
    (p.topBowler === undefined || (isRecord(p.topBowler) && isText(p.topBowler.name) && isCount(p.topBowler.wickets))) &&
    isTextList(p.squad, 100, 200) &&
    Array.isArray(p.players) && p.players.length <= 100 && p.players.every((player) =>
      isRecord(player) && isText(player.name) && isCount(player.matches) && isCount(player.runs) && isCount(player.wickets) &&
      isText(player.highest, 64) && (player.bestBowling === null || isText(player.bestBowling, 64)) && isText(player.form, 500) &&
      (player.fours === undefined || isCount(player.fours)) && (player.sixes === undefined || isCount(player.sixes))) &&
    isTextList(p.results, 200) && isTextList(p.fixtures, 200) &&
    (p.nextFixture === undefined ||
      (!!p.nextFixture &&
        typeof p.nextFixture.text === 'string' &&
        p.nextFixture.text.length <= 160 &&
        (p.nextFixture.when === undefined || (typeof p.nextFixture.when === 'string' && p.nextFixture.when.length <= 80)))) &&
    isStamp(p.updatedAt)
  );
}

const MAX_PAGE_BYTES = 60_000;

/** Publishes the page (retained) on both topics, best-effort on both brokers. */
export function publishTeamPage(page: TeamPage): boolean {
  const payload = JSON.stringify(page);
  if (new TextEncoder().encode(payload).length > MAX_PAGE_BYTES) return false;
  const clients = BROKERS.map((url) => new MqttClient({ url, clientId: randomId('cwm-tp') }));
  for (const c of clients) {
    c.publish(teamTopic(page.code), payload);
    c.publish(teamNameTopic(page.name), payload);
    c.closeAfterFlush(2500);
  }
  return true;
}

/** Follows a team page by topic; calls back with each newer page. Returns an unsubscribe. */
export function watchTeamPageTopic(topic: string, onPage: (p: TeamPage) => void, onConnected?: (connected: boolean) => void): () => void {
  let newest = 0;
  const up = new Set<number>();
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-tw'),
        onStatus: (connected) => {
          if (connected) up.add(i);
          else up.delete(i);
          onConnected?.(up.size > 0);
        },
        onMessage: (receivedTopic, payload) => {
          if (receivedTopic !== topic || !fitsPayload(payload, MAX_PAGE_BYTES)) return;
          try {
            const parsed: unknown = JSON.parse(payload);
            if (isTeamPage(parsed) && (topic === teamTopic(parsed.code) || topic === teamNameTopic(parsed.name)) && parsed.updatedAt > newest) {
              newest = parsed.updatedAt;
              onPage(parsed);
            }
          } catch {
            // A malformed message on a public broker is simply ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(topic);
  return () => {
    for (const c of clients) c.close();
  };
}

export const watchTeamPage = (code: string, onPage: (p: TeamPage) => void, onConnected?: (c: boolean) => void) =>
  watchTeamPageTopic(teamTopic(code), onPage, onConnected);

export const watchTeamByName = (name: string, onPage: (p: TeamPage) => void, onConnected?: (c: boolean) => void) =>
  watchTeamPageTopic(teamNameTopic(name), onPage, onConnected);
