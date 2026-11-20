import type { MatchEvent, MatchSetup } from '@/engine/types';
import { MqttClient } from './mqtt';

/**
 * What a live link carries: everything a viewer needs to rebuild the scoreboard itself. The
 * viewer replays the events with the same engine as the scorer, so both always agree.
 */
export interface LiveSnapshot {
  v: 1;
  setup: MatchSetup;
  events: MatchEvent[];
  designId: string;
  teamColours: [string, string];
  updatedAt: number;
  /** When a second phone is joined, what that phone does ('score' or 'camera'). */
  helper?: 'score' | 'camera';
  /** Where the match is live on video (YouTube, Facebook), when it is. */
  watch?: [string, string];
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
}

const publicTopic = (code: string) => `cricketwithmoosa/v1/public/${code.toUpperCase()}`;
const PUBLIC_ALL = 'cricketwithmoosa/v1/public/+';
/** A card not refreshed for this long is a phone that went away; it leaves the list. */
const STALE_MS = 4 * 60 * 60 * 1000;

function isCard(value: unknown): value is PublicCard {
  const v = value as Partial<PublicCard> | null;
  return !!v && v.v === 1 && typeof v.code === 'string' && typeof v.updatedAt === 'number' && Array.isArray(v.teams) && v.teams.length === 2;
}

/** Everyone's live matches, newest first, as they come and go. */
export function watchDirectory(onCards: (cards: PublicCard[]) => void, onConnected?: (connected: boolean) => void): () => void {
  const cards = new Map<string, PublicCard>();
  const up = new Set<number>();
  const emit = () => onCards([...cards.values()].filter((c) => Date.now() - c.updatedAt < STALE_MS).sort((a, b) => b.updatedAt - a.updatedAt));
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-d'),
        onStatus: (connected) => {
          if (connected) up.add(i);
          else up.delete(i);
          onConnected?.(up.size > 0);
        },
        onMessage: (topic, payload) => {
          const code = topic.split('/').pop() ?? '';
          if (!payload) {
            if (cards.delete(code)) emit();
            return;
          }
          try {
            const parsed: unknown = JSON.parse(payload);
            if (!isCard(parsed)) return;
            const old = cards.get(code);
            if (!old || parsed.updatedAt > old.updatedAt) {
              cards.set(code, parsed);
              emit();
            }
          } catch {
            // Anything malformed on a public broker is ignored.
          }
        },
      }),
  );
  for (const c of clients) c.subscribe(PUBLIC_ALL);
  return () => {
    for (const c of clients) c.close();
  };
}

/** Two free public brokers; the scorer publishes to both, viewers read whichever is newer. */
export const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

const topicFor = (code: string) => `cricketwithmoosa/v1/${code.toUpperCase()}/state`;

/** Crypto randomness where the platform has it (web, newer Hermes), Math.random otherwise. */
function randomInt(max: number): number {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint32Array) => Uint32Array } }).crypto;
  if (c?.getRandomValues) return (c.getRandomValues(new Uint32Array(1))[0] ?? 0) % max;
  return Math.floor(Math.random() * max);
}

/** Short, unambiguous match codes (no 0/O, 1/I/L). */
export function newLiveCode(): string {
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
}

export const randomId = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 10)}`;

export function isSnapshot(value: unknown): value is LiveSnapshot {
  const v = value as Partial<LiveSnapshot> | null;
  return !!v && v.v === 1 && typeof v.updatedAt === 'number' && Array.isArray(v.events) && !!v.setup;
}

/** Scorer side: keeps the latest snapshot published (and re-published after reconnects). */
export class LivePublisher {
  private readonly clients = BROKERS.map((url) => new MqttClient({ url, clientId: randomId('cwm-s') }));

  constructor(private readonly code: string) {}

  publish(snapshot: LiveSnapshot): void {
    const payload = JSON.stringify(snapshot);
    for (const c of this.clients) c.publish(topicFor(this.code), payload);
  }

  /** Puts the match in the public list, or (null) takes it out. */
  card(card: PublicCard | null): void {
    const payload = card ? JSON.stringify(card) : '';
    for (const c of this.clients) c.publish(publicTopic(this.code), payload);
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
  let newest = 0;
  const up = new Set<number>();
  const clients = BROKERS.map(
    (url, i) =>
      new MqttClient({
        url,
        clientId: randomId('cwm-v'),
        onStatus: (connected) => {
          if (connected) up.add(i);
          else up.delete(i);
          onConnected(up.size > 0);
        },
        onMessage: (_topic, payload) => {
          try {
            const parsed: unknown = JSON.parse(payload);
            if (isSnapshot(parsed) && parsed.updatedAt > newest) {
              newest = parsed.updatedAt;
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
    for (const c of clients) c.close();
  };
}
