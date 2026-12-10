import type { MatchEvent, MatchSetup } from '@/engine/types';
import { BROKERS } from './brokers';
import { MqttClient } from './mqtt';
import { isCardLive } from './staleness';
import { randomId, randomInt } from './random';
import { sanitizeSetupLogos } from '@/team/teamLogo';
import { fitsPayload, keepNewest } from './inputLimits';

export { randomId } from './random';

export { BROKERS } from './brokers';

/**
 * What a live link carries: everything a viewer needs to rebuild the scoreboard itself. The
 * viewer replays the events with the same engine as the scorer, so both always agree.
 */
/**
 * A live viewer poll, as the host publishes it inside the snapshot: the question, the
 * options, the host's tallied counts and whether voting is still open. The host is the
 * only tally authority — viewers send votes on the poll-votes topic (see poll.ts) and
 * read results from here, so every viewer sees the same numbers. Counts are bounded
 * (MAX_POLL_COUNT) so a spoofed snapshot cannot render absurd totals.
 */
export interface PollSnapshot {
  id: string;
  question: string;
  options: string[];
  counts: number[];
  status: 'open' | 'closed';
  startedAt: number;
  endedAt?: number;
  updatedAt: number;
}

/** The most votes one option may ever show; anything past it is not a real tally. */
export const MAX_POLL_COUNT = 1_000_000;

/**
 * One highlight of a YouTube-streamed match, as the scorer's phone publishes
 * it inside the snapshot (item 93): a big moment (a four, a six, a wicket)
 * and, when the phone can honestly place it, the second of the YouTube
 * video it happens at. `t` is derived on the scorer's phone from the ball's
 * scored time against the stream recording's start — a moment scored before
 * the recording began, or a match with no recording times, carries no `t`
 * and simply opens the video. Viewers never compute timestamps themselves:
 * everything they need rides in this list.
 */
export interface SnapshotHighlight {
  kind: 'four' | 'six' | 'wicket';
  /** "12.3" — the over after the ball, as the scorer sees it. */
  over: string;
  /** One line: "Ahmed Raza hits Bilal Khan for six." */
  text: string;
  /** Seconds into the YouTube video, when honestly known. */
  t?: number;
}

export interface LiveSnapshot {
  v: 1;
  setup: MatchSetup;
  events: MatchEvent[];
  designId: string;
  teamColours: [string, string];
  updatedAt: number;
  /** The current viewer poll (open, or just closed with its final counts), when one exists. */
  poll?: PollSnapshot;
  /**
   * When the latest ball was scored on the scorer's phone (see live/staleness):
   * the live page shows one plain line when it is over an hour old, instead of
   * faking a live pulse for a match nobody is scoring. Absent on snapshots
   * from older app versions, which simply show no such line.
   */
  lastScoringAt?: number;
  /** The big moments of a YouTube-streamed match (item 93), newest state of the list. */
  highlights?: SnapshotHighlight[];
  /** When a second phone is joined, what that phone does ('score' or 'camera'). */
  helper?: 'score' | 'camera';
  /** Which camera angle is live (1 = main camera, 2 = second camera), when two are joined. */
  angle?: 1 | 2;
  /** Where the match is live on video (YouTube, Facebook), when it is. */
  watch?: [string, string];
  /**
   * The day the match is planned for (ms at local midnight), as the scorer set it in
   * Create Match step 3. Display-only for viewers who join before the first ball (the
   * live screen's pre-start panel); it is not part of the scoring setup, so it never
   * reaches the engine. Starting the match clears it on the scorer's phone, so a
   * started match's newer snapshots stop carrying it.
   */
  scheduledDay?: number;
  /** The planned start time as 'HH:MM' (24h), when one was picked with the day. */
  scheduledTime?: string;
  /** Where the match is played, when the creator named a ground. */
  venue?: string;
}

/**
 * A match in the public list every app user sees: small, no personal data — the teams, the
 * score and, when the match is live on video, where to watch it.
 */
export interface PublicCard {
  v: 1;
  code: string;
  title: string;
  teams: [{ name: string; short: string; colour: string }, { name: string; short: string; colour: string }];
  overs: number;
  /** The batting side's score, e.g. "LHR 124/3 (14.2)"; empty before the first ball. */
  score: string;
  watch?: [string, string];
  updatedAt: number;
  /**
   * When the latest ball was scored on the creator's phone (see live/staleness).
   * The Live list ages a card out on THIS, not on updatedAt: republishes (poll
   * votes, watch links, look changes) move updatedAt without a ball being
   * bowled, and must not keep an abandoned match listed. Absent on cards from
   * older app versions, which fall back to updatedAt as the list always did.
   */
  lastScoringAt?: number;
}

const publicTopic = (code: string) => `cricketwithmoosa/v1/public/${code.toUpperCase()}`;
const PUBLIC_ALL = 'cricketwithmoosa/v1/public/+';
/**
 * A conservative cap for a published live snapshot. Public brokers silently drop messages
 * over their size limit (and QoS 0 never tells us), so anything bigger is skipped rather
 * than published — see LivePublisher.publish. 200_000 bytes sits under the common limits
 * while leaving room for a long match's full event list.
 */
const MAX_SNAPSHOT_BYTES = 200_000;
export const MAX_DIRECTORY_CARDS = 500;
const MAX_CARD_BYTES = 8_192;

/** How often an open directory re-checks card staleness (see watchDirectory). */
const DIRECTORY_TICK_MS = 60 * 1000;

/**
 * Clock-skew window: how far ahead of this phone's clock a live timestamp may be before it is
 * treated as an attack, not skew. Phones' clocks drift, so a small window is needed — but a
 * snapshot or card dated far in the future used to win every "newest wins" comparison
 * forever, blocking all real updates for the rest of the session (issue #2), and a
 * future-dated card's negative age made it look fresh forever (issue #4). Both are rejected
 * past this window.
 *
 * This is NOT authentication. Anyone who knows the 6-letter live code can still publish a
 * fake snapshot or card with a *current* timestamp and it will be accepted — the public
 * brokers have no write access control and the payload carries no signature. A real fix
 * needs a separate write secret / owner key that the broker (or a server of ours) checks,
 * which is a breaking protocol change: every scorer and viewer would have to upgrade
 * together. This window only stops the far-future timestamp trick, the cheapest spoof.
 */
export const CLOCK_SKEW_MS = 2 * 60 * 1000;

/** The only hosts a watch link may point to — the only places this app ever streams to. */
const WATCH_HOSTS = ['youtube.com', 'youtu.be', 'facebook.com', 'fb.watch'] as const;

/**
 * A watch link is either an empty slot (that platform isn't live — the app publishes
 * `['https://youtu.be/…', '']` when only YouTube is live) or an https URL on one of the
 * streaming hosts above, including their subdomains (www.youtube.com, m.facebook.com).
 * Anything else — http, javascript:/data:, an off-domain host, a lookalike domain
 * (youtube.com.evil.com), or a userinfo/port trick (youtube.com@evil.com) — is rejected, so
 * a spam card cannot send viewers to a phishing page. Fail-closed: an unparsable link is
 * not a watch link.
 */
function isAllowedWatchUrl(link: string): boolean {
  if (link === '') return true;
  if (link.length > 2048 || /[\\\s\u0000-\u001f\u007f]/.test(link)) return false;
  try {
    const url = new URL(link);
    if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) return false;
    return WATCH_HOSTS.some((base) => url.hostname === base || url.hostname.endsWith(`.${base}`));
  } catch { return false; }
}

/** A watch pair is two links (YouTube, Facebook), each either empty or an allowed URL. */
function isWatchLinks(watch: unknown): watch is [string, string] {
  return Array.isArray(watch) && watch.length === 2 && watch.every((w) => typeof w === 'string' && isAllowedWatchUrl(w));
}

/** One team on a public card: the directory renders name and colour unconditionally, so a
 * null or wrongly-typed team entry used to throw on render. Bounds mirror isTeam/isPlayer
 * (short ≤ 12, name ≤ 120); colour is a short string, not a validated colour — any string
 * the app itself wrote is one. Empty strings are allowed: they render as blank, never crash. */
function isCardTeam(x: unknown): boolean {
  return (
    isRecord(x) &&
    isStr(x.name) &&
    x.name.length <= 120 &&
    isStr(x.short) &&
    x.short.length <= 12 &&
    isStr(x.colour) &&
    x.colour.length <= 64
  );
}

/**
 * A live code is 6 characters, as newLiveCode() makes them (its alphabet is a subset of
 * A-Z0-9; join.tsx likewise only checks length 6). Upper-cased first, as the topics are.
 */
const LIVE_CODE_PATTERN = /^[A-Z0-9]{6}$/;

export function isCard(value: unknown): value is PublicCard {
  const v = value as Partial<PublicCard> | null;
  if (!v || v.v !== 1 || typeof v.code !== 'string' || !LIVE_CODE_PATTERN.test(v.code.toUpperCase()) || !isNum(v.updatedAt) || !Array.isArray(v.teams) || v.teams.length !== 2) return false;
  // A card dated ahead of now is not "fresh": the old freshness check (age < 4h) treated a
  // negative age as fresh forever. Reject anything past the clock-skew window.
  if (v.updatedAt > Date.now() + CLOCK_SKEW_MS) return false;
  // The directory dereferences teams[0].name/.colour and calls score.replace(...) with no
  // error boundary, so every field it touches must be the right shape here: a card with
  // teams:[null,null] or a numeric score/title used to pass and crash the screen on render.
  if (!v.teams.every(isCardTeam)) return false;
  if (!isStr(v.title) || v.title.length > 200) return false;
  if (!isStr(v.score) || v.score.length > 200) return false;
  if (!isIntIn(v.overs, 1, 200)) return false;
  if (v.watch !== undefined && !isWatchLinks(v.watch)) return false;
  // The staleness stamp gets the same far-future rejection as updatedAt: a
  // year-3000 stamp would otherwise read as "just scored" forever and defeat
  // the abandoned-match rule entirely.
  if (v.lastScoringAt !== undefined && (!isNum(v.lastScoringAt) || v.lastScoringAt > Date.now() + CLOCK_SKEW_MS)) return false;
  return true;
}

/**
 * Everyone's live matches, newest first, as they come and go. A card is only
 * listed while scoring is actually happening in its match (see live/staleness):
 * an abandoned match ages out an hour after its last ball even though its
 * retained card is still on the broker, and a fresh ball brings it straight
 * back. The visible list is re-checked on a timer, so a match that crosses
 * the hour while this list sits open drops off without a reload.
 */
export function watchDirectory(onCards: (cards: PublicCard[]) => void, onConnected?: (connected: boolean) => void): () => void {
  const cards = new Map<string, PublicCard>();
  const up = new Set<number>();
  let active = true;
  let lastSignature: string | null = null;
  const emit = () => {
    if (!active) return;
    for (const [code, card] of cards) if (!isCardLive(card, Date.now())) cards.delete(code);
    const list = [...cards.values()].sort((a, b) => b.updatedAt - a.updatedAt);
    // The timer below re-runs this every minute; only a real change in what
    // is listed (a card arriving, updated, removed, or aged out) is emitted.
    const signature = list.map((c) => `${c.code}:${String(c.updatedAt)}:${String(c.lastScoringAt ?? 0)}`).join('|');
    if (signature === lastSignature) return;
    lastSignature = signature;
    onCards(list);
  };
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-d'),
        onStatus: (connected) => {
          if (!active) return;
          if (connected) up.add(i);
          else up.delete(i);
          onConnected?.(up.size > 0);
        },
        onMessage: (topic, payload) => {
          if (!active) return;
          const code = topic.split('/').pop() ?? '';
          if (!LIVE_CODE_PATTERN.test(code) || topic !== publicTopic(code) || !fitsPayload(payload, MAX_CARD_BYTES)) return;
          if (!payload) {
            if (cards.delete(code)) emit();
            return;
          }
          try {
            const parsed: unknown = JSON.parse(payload);
            if (!isCard(parsed) || parsed.code.toUpperCase() !== code) return;
            const old = cards.get(code);
            if (!old || parsed.updatedAt > old.updatedAt) {
              if (!isCardLive(parsed, Date.now())) {
                cards.delete(code);
                emit();
                return;
              }
              if (keepNewest(cards, code, parsed, MAX_DIRECTORY_CARDS)) emit();
            }
          } catch {
            // Anything malformed on a public broker is ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(PUBLIC_ALL);
  const tick = setInterval(emit, DIRECTORY_TICK_MS);
  return () => {
    active = false;
    clearInterval(tick);
    for (const c of clients) c.close();
  };
}

/** Two free public brokers; the scorer publishes to both, viewers read whichever is newer. */

const topicFor = (code: string) => `cricketwithmoosa/v1/${code.toUpperCase()}/state`;

/** Short, unambiguous match codes (no 0/O, 1/I/L). */
export function newLiveCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
}

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const isIntIn = (x: unknown, min: number, max: number): boolean => typeof x === 'number' && Number.isInteger(x) && x >= min && x <= max;

function isPlayer(x: unknown): boolean {
  return isRecord(x) && isStr(x.id) && x.id.length > 0 && x.id.length <= 128 && isStr(x.name) && x.name.length <= 120;
}

function isTeam(x: unknown): boolean {
  if (!isRecord(x) || !isStr(x.name) || !isStr(x.short) || x.short.length > 12 || !Array.isArray(x.players)) return false;
  if (x.players.length === 0 || x.players.length > 30 || !x.players.every(isPlayer)) return false;
  const ids = new Set<string>();
  for (const p of x.players as { id: string }[]) {
    if (ids.has(p.id)) return false;
    ids.add(p.id);
  }
  if (x.logoUrl !== undefined && !isStr(x.logoUrl)) return false;
  return true;
}

function isRules(x: unknown): boolean {
  return (
    isRecord(x) &&
    isIntIn(x.ballsPerOver, 1, 12) &&
    isIntIn(x.wideRuns, 0, 10) &&
    isIntIn(x.noBallRuns, 0, 10) &&
    typeof x.freeHit === 'boolean' &&
    typeof x.lastManStands === 'boolean'
  );
}

function isSetup(x: unknown): boolean {
  if (
    !isRecord(x) ||
    !isStr(x.id) ||
    !isStr(x.title) ||
    !Array.isArray(x.teams) ||
    x.teams.length !== 2 ||
    !x.teams.every(isTeam) ||
    !isIntIn(x.overs, 1, 200) ||
    (x.battingFirst !== 0 && x.battingFirst !== 1) ||
    !isRules(x.rules)
  ) {
    return false;
  }
  if (x.toss !== undefined) {
    if (!isRecord(x.toss) || (x.toss.winner !== 0 && x.toss.winner !== 1) || (x.toss.chose !== 'bat' && x.toss.chose !== 'bowl')) return false;
  }
  return true;
}

const EXTRAS = new Set(['wide', 'noball', 'bye', 'legbye']);
const DISMISSALS = new Set(['bowled', 'caught', 'lbw', 'stumped', 'runout', 'hitwicket', 'obstructing', 'handled', 'retired']);

function isWicket(x: unknown): boolean {
  return (
    isRecord(x) &&
    isStr(x.kind) &&
    DISMISSALS.has(x.kind) &&
    isStr(x.out) &&
    (x.fielder === undefined || isStr(x.fielder))
  );
}

function isEvent(x: unknown): boolean {
  if (!isRecord(x) || !isStr(x.type)) return false;
  switch (x.type) {
    case 'openers':
      return isStr(x.striker) && isStr(x.nonStriker) && isStr(x.bowler);
    case 'batter':
      return isStr(x.player) && typeof x.onStrike === 'boolean';
    case 'bowler':
      return isStr(x.player);
    case 'swap':
      return true;
    case 'end-innings':
      return x.reason === 'declared' || x.reason === 'abandoned';
    case 'ball':
      if (!isIntIn(x.runs, 0, 100)) return false;
      if (x.speedKmh !== undefined && !isIntIn(x.speedKmh, 40, 200)) return false;
      if (x.extra !== undefined && (!isStr(x.extra) || !EXTRAS.has(x.extra))) return false;
      if (x.noBallRunsFrom !== undefined && x.noBallRunsFrom !== 'bat' && x.noBallRunsFrom !== 'bye' && x.noBallRunsFrom !== 'legbye') return false;
      if (x.boundary !== undefined && typeof x.boundary !== 'boolean') return false;
      if (x.wicket !== undefined && !isWicket(x.wicket)) return false;
      return true;
    default:
      return false;
  }
}

/**
 * A live snapshot from a public broker is untrusted: anyone who knows the code can publish to
 * its topic. Validate the whole shape before `replay()` ever touches it — a malformed setup or
 * event used to reach the engine and crash the viewer's app. Shape-valid but rule-breaking
 * events are still refused by the engine's own checks where they apply.
 */
/**
 * A poll riding in a snapshot is untrusted like the rest of it: shape, lengths and
 * count bounds are all checked before any screen renders a question or a total. A
 * far-future poll timestamp is rejected for the same reason as the snapshot's own
 * (issue #2): it must never win a newest-wins comparison it has no right to.
 */
export function isPollSnapshot(x: unknown): x is PollSnapshot {
  if (!isRecord(x)) return false;
  if (!isStr(x.id) || x.id.length === 0 || x.id.length > 64) return false;
  if (!isStr(x.question) || x.question.trim().length === 0 || x.question.length > 120) return false;
  if (!Array.isArray(x.options) || x.options.length < 2 || x.options.length > 4) return false;
  if (!x.options.every((o) => isStr(o) && o.trim().length > 0 && o.length <= 40)) return false;
  if (!Array.isArray(x.counts) || x.counts.length !== x.options.length) return false;
  if (!x.counts.every((n) => isIntIn(n, 0, MAX_POLL_COUNT))) return false;
  if (x.status !== 'open' && x.status !== 'closed') return false;
  if (!isNum(x.startedAt) || x.startedAt <= 0) return false;
  if (!isNum(x.updatedAt) || x.updatedAt <= 0 || x.updatedAt > Date.now() + CLOCK_SKEW_MS) return false;
  if (x.endedAt !== undefined && !isNum(x.endedAt)) return false;
  if (x.status === 'closed' && x.endedAt === undefined) return false;
  return true;
}

export function isSnapshot(value: unknown): value is LiveSnapshot {
  const v = value as Partial<LiveSnapshot> | null;
  if (!v || v.v !== 1 || !isNum(v.updatedAt) || !isSetup(v.setup)) return false;
  // Far-future timestamps are the spoof in issue #2: watchLive only accepts newer snapshots,
  // so one far-future fake would block every real update for the rest of the session. A small
  // clock-skew window is allowed; anything past it is rejected. (This stops the timestamp
  // trick only — see the CLOCK_SKEW_MS comment: a current-timestamp fake is still accepted,
  // because the payload carries no signature.)
  if (v.updatedAt > Date.now() + CLOCK_SKEW_MS) return false;
  if (!Array.isArray(v.events) || v.events.length > 5000 || !v.events.every(isEvent)) return false;
  if (!isStr(v.designId) || v.designId.length > 64) return false;
  if (!Array.isArray(v.teamColours) || v.teamColours.length !== 2 || !v.teamColours.every((c) => isStr(c))) return false;
  if (v.helper !== undefined && v.helper !== 'score' && v.helper !== 'camera') return false;
  if (v.angle !== undefined && v.angle !== 1 && v.angle !== 2) return false;
  // Viewers open these links from the live screen, so the same allowlist as cards applies.
  if (v.watch !== undefined && !isWatchLinks(v.watch)) return false;
  // The schedule is display-only, but it still comes from an untrusted publisher: a
  // non-string venue or a non-finite day must not reach the viewer's screen.
  if (v.scheduledDay !== undefined && !isNum(v.scheduledDay)) return false;
  if (v.scheduledTime !== undefined && (!isStr(v.scheduledTime) || v.scheduledTime.length > 8)) return false;
  if (v.venue !== undefined && (!isStr(v.venue) || v.venue.length > 120)) return false;
  if (v.poll !== undefined && !isPollSnapshot(v.poll)) return false;
  if (v.highlights !== undefined && !isHighlights(v.highlights)) return false;
  if (v.lastScoringAt !== undefined && (!isNum(v.lastScoringAt) || v.lastScoringAt > Date.now() + CLOCK_SKEW_MS)) return false;
  return true;
}

/** A highlights list from a public broker is untrusted like the rest of the snapshot: kinds, lengths and the timestamp bound are all checked before a screen renders a row or opens a link with it. */
function isHighlights(x: unknown): x is SnapshotHighlight[] {
  if (!Array.isArray(x) || x.length > 80) return false;
  return x.every(
    (h) =>
      isRecord(h) &&
      (h.kind === 'four' || h.kind === 'six' || h.kind === 'wicket') &&
      isStr(h.over) &&
      h.over.length <= 8 &&
      isStr(h.text) &&
      h.text.length > 0 &&
      h.text.length <= 200 &&
      (h.t === undefined || (isIntIn(h.t, 0, 86_400) && typeof h.t === 'number')),
  );
}

/** Scorer side: keeps the latest snapshot published (and re-published after reconnects). */
export class LivePublisher {
  private readonly clients = BROKERS.map((url) => new MqttClient({ url, clientId: randomId('cwm-s') }));
  /** False when the latest publish() was skipped (oversize); true after a normal publish. */
  lastPublishOk = true;
  /** Why the latest publish() was skipped, when it was. */
  publishError: string | undefined;

  constructor(private readonly code: string) {}

  publish(snapshot: LiveSnapshot): void {
    const payload = JSON.stringify(snapshot);
    const bytes = new TextEncoder().encode(payload).length;
    if (bytes > MAX_SNAPSHOT_BYTES) {
      // QoS 0 gives no acknowledgement, and public brokers silently drop messages over
      // their size limit — publishing this would look fine while viewers see nothing, and
      // queuing it as retained would also replace the good snapshot. So skip it, keep the
      // last successfully published snapshot in place, and say so instead of failing silently.
      this.lastPublishOk = false;
      this.publishError = `Live snapshot is ${String(bytes)} bytes, over the ${String(MAX_SNAPSHOT_BYTES)}-byte broker limit; kept the last published snapshot.`;
      console.warn(this.publishError);
      return;
    }
    this.lastPublishOk = true;
    this.publishError = undefined;
    for (const c of this.clients) c.publish(topicFor(this.code), payload);
  }

  /** Puts the match in the public list, or (null) takes it out. */
  card(card: PublicCard | null): void {
    const payload = card ? JSON.stringify(card) : '';
    for (const c of this.clients) c.publish(publicTopic(this.code), payload);
  }

  /**
   * Clears the retained live snapshot (publishing an empty retained message). A deleted match
   * must not stay viewable by its code: the broker keeps the last snapshot until told otherwise.
   * Best effort when offline — the empty message is queued and goes out on the next connection —
   * so pair this with closeAfterFlush(), not close(): close() discards the queue, and a clear
   * queued while offline would never reach the broker.
   */
  clearState(): void {
    for (const c of this.clients) c.publish(topicFor(this.code), '');
  }

  /**
   * Close once the queued publishes have gone out (or a short grace timeout) — see
   * MqttClient.closeAfterFlush. Use after a clear or a final publish so an offline
   * delete/finish is not silently dropped by an immediate close().
   */
  closeAfterFlush(graceMs?: number): void {
    for (const c of this.clients) c.closeAfterFlush(graceMs);
  }

  close(): void {
    for (const c of this.clients) c.close();
  }
}

/** Viewer side: calls back with each newer snapshot and with connection state. */
export function watchLive(
  code: string,
  onSnapshot: (s: LiveSnapshot) => void,
  onConnected: (connected: boolean) => void,
): () => void {
  if (!LIVE_CODE_PATTERN.test(code.toUpperCase())) {
    onConnected(false);
    return () => {};
  }
  let active = true;
  let newest = 0;
  const up = new Set<number>();
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-v'),
        onStatus: (connected) => {
          if (!active) return;
          if (connected) up.add(i);
          else up.delete(i);
          onConnected(up.size > 0);
        },
        onMessage: (topic, payload) => {
          if (!active || topic !== topicFor(code) || !fitsPayload(payload, MAX_SNAPSHOT_BYTES)) return;
          try {
            const parsed: unknown = JSON.parse(payload);
            if (isSnapshot(parsed) && parsed.updatedAt > newest) {
              newest = parsed.updatedAt;
              // A remote logo URL in a snapshot is treated as no logo: the viewer's
              // phone must never fetch an arbitrary URL a stranger published to this
              // public topic. The snapshot itself stays viewable.
              sanitizeSetupLogos(parsed.setup);
              onSnapshot(parsed);
            }
          } catch {
            // A malformed message on a public broker is simply ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(topicFor(code));
  return () => {
    active = false;
    for (const c of clients) c.close();
  };
}
