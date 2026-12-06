import { useCallback, useEffect, useRef, useState } from 'react';
import { BROKERS } from './brokers';
import { MqttClient } from './mqtt';
import { randomId } from './random';
import { CLOCK_SKEW_MS } from './sync';

/**
 * Private team chat for one live match: scorer (web / owner phone) <-> camera phone.
 * Short notes like "ad dikhao", "replay lo", "bowler change".
 *
 * Transport is the match's existing live MQTT channel (same brokers, same live code),
 * but a SEPARATE topic from the score snapshot and the public card, so viewers never
 * receive these messages: watchLive subscribes only to the state topic and watchDirectory
 * only to the public topics, and nothing here touches the overlay / scorebar code.
 *
 * Security scope — same trust model as the live snapshot itself (see sync.ts): only
 * devices holding the match's live/join credentials are meant to be on this topic, but
 * the public brokers have no write access control, so anyone who knows the 6-char live
 * code could publish to it. No new auth scheme is invented here; keep chat to short
 * operational notes and never put secrets or stream keys in it. Messages are
 * best-effort QoS 0 and NOT retained, so a phone joining mid-match sees nothing old.
 */

export type ChatRole = 'scorer' | 'camera';

export interface TeamChatMessage {
  v: 1;
  code: string;
  from: ChatRole;
  text: string;
  at: number;
}

/** One chat line is a short note, not a paragraph. */
export const MAX_CHAT_TEXT = 280;
/** Only recent lines are kept: the chat is for right now, not a log. */
export const MAX_CHAT_MESSAGES = 50;
/** One message per device per window — fast taps are dropped, not queued. */
export const CHAT_RATE_LIMIT_MS = 3000;

export const chatTopic = (code: string) => `cricketwithmoosa/v1/${code.toUpperCase()}/chat`;

const isRecord = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

/**
 * A chat message from a public broker is untrusted: validate the whole shape before it
 * is ever shown. Invalid messages are dropped silently — no error, no crash, no render
 * of a stranger's payload. The timestamp rule mirrors the live snapshot (sync.ts): a
 * message dated far ahead of this phone's clock is a spoof attempt, not clock skew.
 */
export function isChatMessage(value: unknown, code: string): value is TeamChatMessage {
  const v = value as Partial<TeamChatMessage> | null;
  if (!isRecord(v)) return false;
  if (v.v !== 1) return false;
  if (typeof v.code !== 'string' || v.code.toUpperCase() !== code.toUpperCase()) return false;
  if (v.from !== 'scorer' && v.from !== 'camera') return false;
  if (typeof v.text !== 'string') return false;
  const text = v.text.trim();
  if (text.length === 0 || text.length > MAX_CHAT_TEXT) return false;
  if (typeof v.at !== 'number' || !Number.isFinite(v.at) || v.at <= 0) return false;
  if (v.at > Date.now() + CLOCK_SKEW_MS) return false;
  return true;
}

export type ChatSendResult = 'ok' | 'slow' | 'empty' | 'offline';

const dedupeKey = (m: TeamChatMessage) => `${m.from}|${m.at}|${m.text}`;

/** One match's chat: subscribes on every live broker, publishes non-retained. */
export class TeamChat {
  private readonly clients: MqttClient[];
  private readonly seen = new Set<string>();
  private messages: TeamChatMessage[] = [];
  private readonly listeners = new Set<() => void>();
  private lastSentAt = 0;
  private connectedCount = 0;

  constructor(
    private readonly code: string,
    private readonly role: ChatRole,
  ) {
    const topic = chatTopic(code);
    this.clients = BROKERS.map(
      (url) =>
        new MqttClient({
          url,
          clientId: randomId('cwm-c'),
          onStatus: (connected) => {
            // Each client reports its own status; count the ones up right now.
            this.connectedCount += connected ? 1 : -1;
            if (this.connectedCount < 0) this.connectedCount = 0;
            this.emit();
          },
          onMessage: (_topic, payload) => {
            try {
              const parsed: unknown = JSON.parse(payload);
              if (isChatMessage(parsed, code)) this.add({ ...parsed, text: parsed.text.trim() });
            } catch {
              // A malformed message on a public broker is simply ignored.
            }
          },
        }),
    );
    for (const c of this.clients) c.subscribe(topic);
  }

  /** True when at least one broker is up. */
  get connected(): boolean {
    return this.connectedCount > 0;
  }

  getMessages(): TeamChatMessage[] {
    return [...this.messages];
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    for (const l of this.listeners) l();
  }

  private add(message: TeamChatMessage): void {
    const key = dedupeKey(message);
    // The same message arrives once per broker, and our own send echoes back: keep one copy.
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.messages = [...this.messages, message].slice(-MAX_CHAT_MESSAGES);
    // The dedupe set only needs the window that can still be re-delivered: prune it so
    // a long match does not grow it without bound.
    if (this.seen.size > 200) {
      const keep = new Set(this.messages.map(dedupeKey));
      for (const k of this.seen) if (!keep.has(k)) this.seen.delete(k);
    }
    this.emit();
  }

  /**
   * Sends one line. Too fast after the previous send → 'slow' (dropped, not queued);
   * empty → 'empty'; no broker up → 'offline' (dropped — a volatile message has no
   * queue to wait in). On 'ok' the line is shown at once and also published.
   */
  send(rawText: string): ChatSendResult {
    const text = rawText.trim();
    if (text.length === 0) return 'empty';
    if (text.length > MAX_CHAT_TEXT) return 'empty';
    const now = Date.now();
    if (now - this.lastSentAt < CHAT_RATE_LIMIT_MS) return 'slow';
    if (!this.connected) return 'offline';
    this.lastSentAt = now;
    const message: TeamChatMessage = { v: 1, code: this.code.toUpperCase(), from: this.role, text, at: now };
    for (const c of this.clients) c.publishVolatile(chatTopic(this.code), JSON.stringify(message));
    this.add(message);
    return 'ok';
  }

  close(): void {
    for (const c of this.clients) c.close();
  }
}

export interface TeamChatHandle {
  /** Which side of the chat this device is on. */
  role: ChatRole;
  messages: TeamChatMessage[];
  connected: boolean;
  /** Sends a line; returns why it did not go out, when it did not. */
  send: (text: string) => ChatSendResult;
  /** True briefly after a send was dropped for going too fast. */
  slowDown: boolean;
  /** Valid lines from the other side that arrived since markRead(). */
  unread: number;
  markRead: () => void;
}

/**
 * One match's chat for a React screen. The TeamChat instance lives in a ref for the
 * code + role and closes when either changes or the screen unmounts; state is only
 * ever set from its subscription callback, never synchronously in the effect body.
 */
export function useTeamChat(code: string | undefined, role: ChatRole): TeamChatHandle {
  const key = `${code ?? ''}|${role}`;
  const chatRef = useRef<TeamChat | null>(null);
  const [prevKey, setPrevKey] = useState(key);
  const [messages, setMessages] = useState<TeamChatMessage[]>([]);
  const [connected, setConnected] = useState(false);
  const [slowDown, setSlowDown] = useState(false);
  const [readAt, setReadAt] = useState(0);
  const slowTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // A new code or role means a new match: drop the old lines while rendering, so the
  // panel shows the new match's chat instead of the previous one's. (Adjusting state
  // during render is the documented replacement for resetting it in an effect.)
  if (prevKey !== key) {
    setPrevKey(key);
    setMessages([]);
    setConnected(false);
    setSlowDown(false);
    setReadAt(0);
  }

  useEffect(() => {
    if (!code) return;
    const c = new TeamChat(code, role);
    chatRef.current = c;
    const sync = () => {
      setMessages(c.getMessages());
      setConnected(c.connected);
    };
    const unsub = c.subscribe(sync);
    return () => {
      unsub();
      c.close();
      chatRef.current = null;
    };
  }, [code, role]);

  useEffect(
    () => () => {
      clearTimeout(slowTimer.current);
    },
    [],
  );

  // Derived during render: lines from the other side that arrived since markRead().
  const unread = messages.filter((m) => m.from !== role && m.at > readAt).length;

  const send = useCallback((text: string): ChatSendResult => {
    const c = chatRef.current;
    if (!c) return 'offline';
    const result = c.send(text);
    if (result === 'slow') {
      setSlowDown(true);
      clearTimeout(slowTimer.current);
      slowTimer.current = setTimeout(() => setSlowDown(false), CHAT_RATE_LIMIT_MS);
    }
    return result;
  }, []);

  const markRead = useCallback(() => {
    setReadAt(Date.now());
  }, []);

  return { role, messages, connected, send, slowDown, unread, markRead };
}
