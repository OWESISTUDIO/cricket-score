import { groupTables, pointsTable, type Tournament } from '@/engine/tournament';
import type { MatchState } from '@/engine/types';
import { BROKERS } from './brokers';
import { MqttClient } from './mqtt';
import { randomId } from './random';
import { isScoringFresh } from './staleness';
import { fitsPayload, isCode, isCount, isRecord, isStamp, isText, isTextList, keepNewest } from './inputLimits';

/**
 * Published tournament pages (item 82) — the same publication model as the
 * team pages (phase 8) and the match archive: a retained MQTT message on
 * the public brokers, no backend, no account. An organizer whose tournament
 * is public (the default; the tournament screen carries the off switch)
 * publishes a snapshot of it: name, teams, the points table, fixtures and
 * results, and the live codes of its matches in progress. The Directory
 * screen subscribes to the whole family of topics and lists whatever is
 * published; a tournament page opens its table and fixtures, and a live
 * match on it opens the existing live viewer.
 *
 * Freshness, honestly: a page is exactly as fresh as the organizer's last
 * publish — the tournament screen republishes when the page's contents
 * change while it is open, and the live codes on it go stale the moment a
 * match ends unless the organizer opens the tournament again. Each live
 * code also carries its match's last-scoring stamp, and readers apply the
 * staleness rule to it (pageLiveCodes): a match abandoned mid-game stops
 * showing as live an hour after its last ball, page republish or not.
 * Scores themselves are never carried here; a live match is followed
 * through its own live page, which is fresh by the second.
 *
 * Topics: `cricketwithmoosa/v1/tournaments/<CODE>` per tournament, the
 * directory reads `cricketwithmoosa/v1/tournaments/+`. (The plural family
 * name is deliberate: `v1/tournament/…` would collide with nothing today,
 * but the directory wildcard must not swallow single-tournament topics of
 * any other shape later.)
 */
export interface TournamentPageRow {
  name: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  nrr: number;
}

export interface TournamentPage {
  v: 1;
  kind: 'tournament';
  code: string;
  name: string;
  overs: number;
  /** 'league' | 'double' | 'groups' — how the fixtures were generated. */
  format: string;
  /** A two-team series wears the same page without a table. */
  series: boolean;
  teams: { name: string; short: string }[];
  /** One entry per group (group null for a single-table tournament). */
  tables: { group: string | null; rows: TournamentPageRow[] }[];
  /** Played fixtures, newest first: "AA 126/4 · BB 120/8 — Alpha Aces won by 6 wickets". */
  results: string[];
  /** Unplayed fixtures: "Alpha Aces v Bravo Blasters · Round 2". */
  fixtures: string[];
  /** Live codes of this tournament's matches in progress right now. */
  liveCodes: string[];
  /**
   * Per live code, when that match last had a ball scored (the staleness
   * rule's stamp, derived from ball times only — see live/staleness).
   * Optional: pages published by older builds carry none, and readers then
   * fall back to the page's own publish time for those codes.
   */
  liveScoring?: Record<string, number>;
  updatedAt: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/**
 * A tournament's stable directory code, derived from its stored id and
 * name (FNV-1a into the live-code alphabet, the team pages' recipe with a
 * different seed): the same tournament always gets the same code on the
 * organizer's phone.
 */
export function tournamentCodeFor(t: Pick<Tournament, 'id' | 'name'>): string {
  const seed = `tournament|${t.id}|${t.name}`;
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

export const tournamentTopic = (code: string) => `cricketwithmoosa/v1/tournaments/${code.toUpperCase()}`;
const TOURNAMENTS_ALL = 'cricketwithmoosa/v1/tournaments/+';

const scoreText = (st: MatchState): string =>
  st.innings.map((inn) => `${st.setup.teams[inn.batting]?.short ?? ''} ${String(inn.runs)}/${String(inn.wickets)}`).join(' · ');

/**
 * Builds the page from the organizer's stored data: the table(s) from the
 * same engine the tournament screen shows, results and fixtures as lines,
 * and the live codes of fixtures whose match is in progress (started, no
 * result). Pure — the publisher and the tests both use it.
 */
export function tournamentPageData(
  t: Tournament,
  stateFor: (matchId: string) => MatchState | undefined,
  liveCodeFor: (matchId: string) => string | undefined = () => undefined,
  /** When each match last had a ball scored — stamped beside its live code. */
  scoringFor: (matchId: string) => number | undefined = () => undefined,
): TournamentPage {
  const row = (r: { team: { name: string }; played: number; won: number; lost: number; tied: number; noResult: number; points: number; nrr: number }): TournamentPageRow => ({
    name: r.team.name,
    played: r.played,
    won: r.won,
    lost: r.lost,
    tied: r.tied,
    noResult: r.noResult,
    points: r.points,
    nrr: Math.round(r.nrr * 100) / 100,
  });
  const tables: TournamentPage['tables'] =
    t.kind === 'series'
      ? []
      : t.format === 'groups'
        ? groupTables(t, stateFor).map((g) => ({ group: g.group, rows: g.rows.map(row) }))
        : [{ group: null, rows: pointsTable(t, stateFor).map(row) }];

  const teamName = (tid: string) => t.teams.find((x) => x.id === tid)?.name ?? '?';
  const stageLabel = (stage: string | undefined, round: number, group: string | undefined): string =>
    stage === 'semi' ? 'Semi-final' : stage === 'final' ? 'Final' : group ? `Group ${group} · Round ${String(round)}` : `Round ${String(round)}`;

  const results: string[] = [];
  const fixtures: string[] = [];
  const liveCodes: string[] = [];
  const liveScoring: Record<string, number> = {};
  for (const f of t.fixtures) {
    const st = f.matchId ? stateFor(f.matchId) : undefined;
    if (st?.result) {
      const r = st.result;
      const verdict =
        r.kind === 'won'
          ? `${st.setup.teams[r.winner]?.name ?? 'A team'} won by ${String(r.margin)} ${r.by === 'runs' ? 'runs' : 'wickets'}`
          : r.kind === 'tie'
            ? 'Match tied'
            : 'No result';
      results.push(`${scoreText(st)} — ${verdict}`);
    } else {
      fixtures.push(`${teamName(f.home)} v ${teamName(f.away)} · ${stageLabel(f.stage, f.round, f.group)}`);
      // In progress: a linked match with balls bowled and no result yet.
      if (f.matchId && st && st.innings.some((inn) => inn.order.length > 0)) {
        const code = liveCodeFor(f.matchId);
        if (code) {
          const up = code.toUpperCase();
          liveCodes.push(up);
          const scored = scoringFor(f.matchId);
          if (typeof scored === 'number' && scored > 0) liveScoring[up] = scored;
        }
      }
    }
  }
  return {
    v: 1,
    kind: 'tournament',
    code: tournamentCodeFor(t),
    name: t.name,
    overs: t.overs,
    format: t.format ?? 'league',
    series: t.kind === 'series',
    teams: t.teams.map((x) => ({ name: x.name, short: x.short })),
    tables,
    results: results.slice(0, 30),
    fixtures: fixtures.slice(0, 40),
    liveCodes,
    ...(Object.keys(liveScoring).length ? { liveScoring } : {}),
    updatedAt: Date.now(),
  };
}

/**
 * The page's live codes that are still live under the staleness rule: a match
 * whose scoring stopped over an hour ago (its creator walked away) must not
 * wear a LIVE badge here either — the same rule the Live list applies. Codes
 * without a stamp (older publishers) age from the page's own publish time,
 * exactly as unstamped directory cards do.
 */
export function pageLiveCodes(page: TournamentPage, now: number): string[] {
  return page.liveCodes.filter((code) => isScoringFresh(page.liveScoring?.[code] ?? page.updatedAt, now));
}

export function isTournamentPage(x: unknown): x is TournamentPage {
  if (!isRecord(x)) return false;
  const p = x as Partial<TournamentPage>;
  return (
    p.v === 1 &&
    p.kind === 'tournament' &&
    isCode(p.code) && isText(p.name) &&
    isCount(p.overs) && p.overs >= 1 && p.overs <= 200 &&
    isText(p.format, 40) &&
    typeof p.series === 'boolean' &&
    Array.isArray(p.teams) && p.teams.length <= 100 &&
    p.teams.every((tm) => isRecord(tm) && isText(tm.name) && isText(tm.short, 12)) &&
    Array.isArray(p.tables) && p.tables.length <= 100 &&
    p.tables.every(
      (tb) =>
        isRecord(tb) &&
        (tb.group === null || isText(tb.group)) &&
        Array.isArray(tb.rows) && tb.rows.length <= 100 &&
        tb.rows.every((r) => isRecord(r) && isText(r.name) &&
          ['played', 'won', 'lost', 'tied', 'noResult', 'points'].every((key) => isCount(r[key])) &&
          typeof r.nrr === 'number' && Number.isFinite(r.nrr)),
    ) &&
    isTextList(p.results, 1000) && isTextList(p.fixtures, 1000) &&
    Array.isArray(p.liveCodes) && p.liveCodes.length <= 100 && p.liveCodes.every(isCode) &&
    (p.liveScoring === undefined ||
      (isRecord(p.liveScoring) && Object.keys(p.liveScoring).length <= 100 &&
        Object.entries(p.liveScoring).every(([code, stamp]) => isCode(code) && isStamp(stamp)))) &&
    isStamp(p.updatedAt)
  );
}

const MAX_PAGE_BYTES = 60_000;

/** Publishes the page (retained), best-effort on both brokers. False when it cannot fit. */
export function publishTournamentPage(page: TournamentPage): boolean {
  const payload = JSON.stringify(page);
  if (new TextEncoder().encode(payload).length > MAX_PAGE_BYTES) return false;
  const clients = BROKERS.map((url) => new MqttClient({ url, clientId: randomId('cwm-up') }));
  for (const c of clients) {
    c.publish(tournamentTopic(page.code), payload);
    c.closeAfterFlush(2500);
  }
  return true;
}

/** Takes a page down: an empty retained publish clears the broker's copy. */
export function unpublishTournamentPage(code: string): void {
  const clients = BROKERS.map((url) => new MqttClient({ url, clientId: randomId('cwm-up') }));
  for (const c of clients) {
    c.publish(tournamentTopic(code), '');
    c.closeAfterFlush(2500);
  }
}

/** Follows one tournament page by code; calls back with each newer page. Returns an unsubscribe. */
export function watchTournamentPage(code: string, onPage: (p: TournamentPage) => void, onConnected?: (connected: boolean) => void): () => void {
  let newest = 0;
  const up = new Set<number>();
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-uw'),
        onStatus: (connected) => {
          if (connected) up.add(i);
          else up.delete(i);
          onConnected?.(up.size > 0);
        },
        onMessage: (topic, payload) => {
          if (topic !== tournamentTopic(code) || !fitsPayload(payload, MAX_PAGE_BYTES)) return;
          try {
            const parsed: unknown = JSON.parse(payload);
            if (isTournamentPage(parsed) && tournamentTopic(parsed.code) === topic && parsed.updatedAt > newest) {
              newest = parsed.updatedAt;
              onPage(parsed);
            }
          } catch {
            // A malformed message on a public broker is simply ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(tournamentTopic(code));
  return () => {
    for (const c of clients) c.close();
  };
}

/**
 * The directory: every published tournament page, freshest copy per code,
 * newest first. Retained pages live as long as the broker keeps them, so
 * there is no staleness cut-off like the live directory's — a tournament
 * between match days is still a tournament. The list is capped so a busy
 * broker cannot grow it without bound.
 */
export function watchTournamentDirectory(onPages: (pages: TournamentPage[]) => void, onConnected?: (connected: boolean) => void): () => void {
  const pages = new Map<string, TournamentPage>();
  const up = new Set<number>();
  const emit = () => onPages([...pages.values()].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 60));
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-ud'),
        onStatus: (connected) => {
          if (connected) up.add(i);
          else up.delete(i);
          onConnected?.(up.size > 0);
        },
        onMessage: (topic, payload) => {
          const code = topic.split('/').pop() ?? '';
          if (!isCode(code) || topic !== tournamentTopic(code) || !fitsPayload(payload, MAX_PAGE_BYTES)) return;
          if (!payload) {
            if (pages.delete(code)) emit();
            return;
          }
          try {
            const parsed: unknown = JSON.parse(payload);
            if (!isTournamentPage(parsed) || parsed.code !== code) return;
            if (keepNewest(pages, code, parsed, 60)) emit();
          } catch {
            // Anything malformed on a public broker is ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(TOURNAMENTS_ALL);
  return () => {
    for (const c of clients) c.close();
  };
}
