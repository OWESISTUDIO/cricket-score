import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { oversText, problemWith, replay } from '@/engine/replay';
import { rosterChangeProblem } from '@/engine/roster';
import type { MatchEvent, MatchSetup, MatchState } from '@/engine/types';
import { LivePublisher, newLiveCode, type LiveSnapshot, type PublicCard } from '@/live/sync';
import { helperRoleFor, type OwnerRole } from '@/team/protocol';
import type { Recording } from '@/engine/clips';

/**
 * Matches live on the phone first: every ball is saved the moment it is recorded, so a closed
 * app, a dead battery or no signal never loses a score. Going live only mirrors this record.
 */
export interface StoredMatch {
  setup: MatchSetup;
  events: MatchEvent[];
  liveCode: string;
  designId: string;
  teamColours: [string, string];
  createdAt: number;
  updatedAt: number;
  /** Set when a second phone is joined: the secret of the join code and this phone's part. */
  team?: { secret: string; ownerRole: OwnerRole };
  /** When each event was scored on this phone (ms), lined up with `events`; 0 where unknown. */
  times?: number[];
  /** Recordings of this match made on this phone while live (for highlights and replays). */
  recordings?: Recording[];
  /** Shown in the public list every app user sees (live score, and video links when live). */
  public?: boolean;
  /** Where the match is live on video (YouTube, Facebook), while it is. */
  watch?: [string, string];
  /** Saved live broadcast IDs/URLs so a paused or dropped live can be resumed on the same link. */
  liveSession?: {
    yt?: { id: string; url: string; watchUrl: string };
    fb?: { id: string; url: string; watchUrl: string; targetId: string };
  };
}

/** `times` the same length as `events` (older matches had none). */
const timesOf = (m: StoredMatch) => Array.from({ length: m.events.length }, (_, i) => m.times?.[i] ?? 0);

const INDEX_KEY = 'cwm:matches';
const keyFor = (id: string) => `cwm:match:${id}`;

let matches = new Map<string, StoredMatch>();
let loaded = false;
const listeners = new Set<() => void>();
const publishers = new Map<string, LivePublisher>();

function emit(): void {
  matches = new Map(matches); // new identity so subscribers re-render
  for (const l of listeners) l();
}

async function persist(m: StoredMatch): Promise<void> {
  await AsyncStorage.setItem(keyFor(m.setup.id), JSON.stringify(m));
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([...matches.keys()]));
}

/** A stored record good enough to show and replay; anything else is skipped, never shown. */
function isUsable(m: unknown): m is StoredMatch {
  const x = m as Partial<StoredMatch> | null;
  return (
    !!x &&
    typeof x.setup?.id === 'string' &&
    Array.isArray(x.setup.teams) &&
    x.setup.teams.length === 2 &&
    x.setup.teams.every((t) => Array.isArray(t?.players)) &&
    Array.isArray(x.events)
  );
}

export async function loadMatches(): Promise<void> {
  if (loaded) return;
  // The index is only a list of ids. If it is damaged, the matches themselves are still there:
  // find every match record by its key instead of showing an empty list.
  let ids: string[];
  try {
    const parsed: unknown = JSON.parse((await AsyncStorage.getItem(INDEX_KEY)) ?? '[]');
    if (!Array.isArray(parsed)) throw new Error('index is not a list');
    ids = parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    const keys = await AsyncStorage.getAllKeys();
    ids = keys.filter((k) => k.startsWith('cwm:match:')).map((k) => k.slice('cwm:match:'.length));
  }
  const entries = await AsyncStorage.multiGet(ids.map(keyFor));
  for (const [, raw] of entries) {
    if (!raw) continue;
    try {
      const m: unknown = JSON.parse(raw);
      if (isUsable(m)) matches.set(m.setup.id, m);
    } catch {
      // A damaged record is skipped rather than taking the whole list down.
    }
  }
  loaded = true;
  emit();
}

/** The match as stored right now (outside React). */
export function getMatch(id: string): StoredMatch | undefined {
  return matches.get(id);
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useMatches(): StoredMatch[] {
  const map = useSyncExternalStore(subscribe, () => matches);
  return [...map.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function useMatch(id: string | undefined): StoredMatch | undefined {
  const map = useSyncExternalStore(subscribe, () => matches);
  return id ? map.get(id) : undefined;
}

const stateCache = new WeakMap<StoredMatch, MatchState>();

/** The match's state, worked out once per version of the match (lists ask for it often). */
export function stateOf(m: StoredMatch): MatchState {
  let st = stateCache.get(m);
  if (!st) {
    st = replay(m.setup, m.events);
    stateCache.set(m, st);
  }
  return st;
}

function snapshot(m: StoredMatch): LiveSnapshot {
  return {
    v: 1,
    setup: m.setup,
    events: m.events,
    designId: m.designId,
    teamColours: m.teamColours,
    updatedAt: m.updatedAt,
    ...(m.team ? { helper: helperRoleFor(m.team.ownerRole) } : {}),
    ...(m.watch && (m.watch[0] || m.watch[1]) ? { watch: m.watch } : {}),
  };
}

/** The match as it appears in everyone's public list. */
function cardFor(m: StoredMatch): PublicCard {
  const st = stateOf(m);
  const inn = st.current;
  const team = (i: 0 | 1) => ({ name: m.setup.teams[i].name, short: m.setup.teams[i].short, colour: m.teamColours[i] });
  return {
    v: 1,
    code: m.liveCode,
    title: m.setup.title,
    teams: [team(0), team(1)],
    overs: m.setup.overs,
    score: inn.order.length ? `${m.setup.teams[inn.batting].short} ${String(inn.runs)}/${String(inn.wickets)} (${oversText(inn.legalBalls, m.setup.rules.ballsPerOver)})` : '',
    ...(m.watch && (m.watch[0] || m.watch[1]) ? { watch: m.watch } : {}),
    updatedAt: Date.now(),
  };
}

/** Mirrors the match to its live link. Cheap to call on every change. */
function broadcast(m: StoredMatch): void {
  let p = publishers.get(m.setup.id);
  if (!p) {
    p = new LivePublisher(m.liveCode);
    publishers.set(m.setup.id, p);
  }
  p.publish(snapshot(m));
  // In the public list while it is being played; out of it once there is a result.
  if (m.public) p.card(stateOf(m).result ? null : cardFor(m));
}

async function save(m: StoredMatch): Promise<void> {
  matches.set(m.setup.id, m);
  emit();
  broadcast(m);
  await persist(m);
}

export async function createMatch(
  setup: MatchSetup,
  look: { designId: string; teamColours: [string, string]; public?: boolean },
): Promise<StoredMatch> {
  const now = Date.now();
  const m: StoredMatch = { setup, events: [], liveCode: newLiveCode(), ...look, createdAt: now, updatedAt: now };
  await save(m);
  return m;
}

/** Adds an event if the rules allow it; returns the reason if not. */
export async function record(id: string, event: MatchEvent): Promise<string | null> {
  const m = matches.get(id);
  if (!m) return 'Match not found.';
  const problem = problemWith(stateOf(m), event);
  if (problem) return problem;
  // Updated time must always move forward, so viewers never take an older score for newer.
  await save({ ...m, events: [...m.events, event], times: [...timesOf(m), Date.now()], updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
  return null;
}

export async function undo(id: string): Promise<void> {
  const m = matches.get(id);
  if (!m || m.events.length === 0) return;
  await save({ ...m, events: m.events.slice(0, -1), times: timesOf(m).slice(0, -1), updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
}

export async function updateLook(id: string, look: Partial<Pick<StoredMatch, 'designId' | 'teamColours'>>): Promise<void> {
  const m = matches.get(id);
  if (!m) return;
  await save({ ...m, ...look, updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
}

/**
 * The first problem in a whole run of events (each checked against the state before it), or null
 * when every one is allowed. One replay pass: each step's state checks the next event.
 */
export function sequenceProblem(setup: MatchSetup, events: readonly MatchEvent[]): string | null {
  if (events.length === 0) return null;
  let problem = problemWith(replay(setup, []), events[0] as MatchEvent);
  let i = 0;
  replay(setup, events, (st) => {
    i++;
    if (!problem && i < events.length) problem = problemWith(st, events[i] as MatchEvent);
  });
  return problem;
}

/**
 * Replaces one recorded event (a ball fixed after the fact), or removes it when `next` is null.
 * Every later ball is checked again; if the change would make any of them wrong, nothing changes
 * and the reason is returned.
 */
export async function editEvent(id: string, index: number, next: MatchEvent | null): Promise<string | null> {
  const m = matches.get(id);
  if (!m) return 'Match not found.';
  if (index < 0 || index >= m.events.length) return 'Ball not found.';
  const events = [...m.events];
  const times = timesOf(m);
  if (next) events[index] = next;
  else {
    events.splice(index, 1);
    times.splice(index, 1);
  }
  const problem = sequenceProblem(m.setup, events);
  if (problem) return `This change is not possible: ${problem}`;
  await save({ ...m, events, times, updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
  return null;
}

/** Changes the overs of a match already started; never fewer than are already bowled. */
export async function setOvers(id: string, overs: number): Promise<string | null> {
  const m = matches.get(id);
  if (!m) return 'Match not found.';
  if (!Number.isInteger(overs) || overs < 1 || overs > 100) return 'Overs must be 1 to 100.';
  const setup = { ...m.setup, overs };
  const bpo = setup.rules.ballsPerOver;
  const most = Math.max(0, ...stateOf(m).innings.map((inn) => inn.legalBalls));
  if (most > overs * bpo) return `${String(Math.ceil(most / bpo))} overs are already bowled. It cannot be less.`;
  const problem = sequenceProblem(setup, m.events);
  if (problem) return `Overs not changed: ${problem}`;
  await save({ ...m, setup, updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
  return null;
}

/** A recording of the match started (or stopped) on this phone. */
export async function noteRecording(id: string, path: string, at: number, state: 'started' | 'stopped'): Promise<void> {
  const m = matches.get(id);
  if (!m || !path) return;
  const now = m.recordings ?? [];
  const list = state === 'started' ? [...now, { path, start: at }] : now.map((x) => (x.path === path ? { ...x, end: at } : x));
  await save({ ...m, recordings: list });
}

/** Turns a second phone on (with this phone's part) or off for a match. */
export async function setTeam(id: string, team: StoredMatch['team'] | null): Promise<void> {
  const m = matches.get(id);
  if (!m) return;
  const next: StoredMatch = { ...m, updatedAt: Math.max(Date.now(), m.updatedAt + 1) };
  if (team) next.team = team;
  else delete next.team;
  await save(next);
}

/** For code outside React that follows the matches (the owner's helper link). */
export function subscribeMatches(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function allMatches(): StoredMatch[] {
  return [...matches.values()];
}

/** Where the match is live on video now (or empty when the live ends); goes to viewers too. */
export async function setWatch(id: string, watch: [string, string]): Promise<void> {
  const m = matches.get(id);
  if (!m || (m.watch?.[0] === watch[0] && m.watch?.[1] === watch[1])) return;
  await save({ ...m, watch, updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
}

/** Saves or clears the active YouTube/Facebook broadcast session for resuming on the same link. */
export async function setLiveSession(id: string, liveSession: StoredMatch['liveSession'] | null): Promise<void> {
  const m = matches.get(id);
  if (!m) return;
  const next: StoredMatch = { ...m, updatedAt: Math.max(Date.now(), m.updatedAt + 1) };
  if (liveSession && (liveSession.yt || liveSession.fb)) next.liveSession = liveSession;
  else delete next.liveSession;
  await save(next);
}

export async function deleteMatch(id: string): Promise<void> {
  matches.delete(id);
  publishers.get(id)?.card(null);
  publishers.get(id)?.close();
  publishers.delete(id);
  emit();
  await AsyncStorage.removeItem(keyFor(id));
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify([...matches.keys()]));
}

/**
 * Fix a name or add a late player during a match. Ids never change, so every ball already
 * recorded stays with the right person; a player cannot be removed once added.
 */
export async function updatePlayers(id: string, team: 0 | 1, players: Array<{ id: string | null; name: string }>): Promise<string | null> {
  const m = matches.get(id);
  if (!m) return 'Match not found.';
  const cleaned = players.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name || p.id);
  if (cleaned.some((p) => !p.name)) return 'Every player needs a name.';
  const lower = cleaned.map((p) => p.name.toLowerCase());
  if (new Set(lower).size !== lower.length) return 'Two players have the same name.';
  const existing = m.setup.teams[team].players;
  if (existing.some((e) => !cleaned.find((p) => p.id === e.id))) return 'A player cannot be removed.';
  const next = cleaned.map((p) => ({ id: p.id ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`, name: p.name }));
  const problem = rosterChangeProblem(m.setup, m.events, team, next);
  if (problem) return problem;
  const teams = [...m.setup.teams] as typeof m.setup.teams;
  teams[team] = { ...teams[team], players: next };
  await save({ ...m, setup: { ...m.setup, teams }, updatedAt: Math.max(Date.now(), m.updatedAt + 1) });
  return null;
}
