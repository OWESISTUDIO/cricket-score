import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CHAT_RATE_LIMIT_MS, MAX_CHAT_MESSAGES, MAX_CHAT_TEXT, TeamChat, chatTopic, isChatMessage, type TeamChatMessage } from '../src/live/teamChat';

/**
 * Feature (a): private team chat, scorer <-> camera phone, over the match's live MQTT
 * channel on its own topic. The unit tests pin the validator; the end-to-end tests play
 * a fake broker so subscribe / publish / dedupe / cap / rate-limit are checked where
 * they actually run (TeamChat over MqttClient).
 */

const CODE = 'ABC123';
const TOPIC = chatTopic(CODE);

const msg = (over: Partial<TeamChatMessage> = {}): TeamChatMessage => ({
  v: 1,
  code: CODE,
  from: 'scorer',
  text: 'replay lo',
  at: Date.now(),
  ...over,
});

/** A stand-in WebSocket: records what is sent and lets the test play the broker. */
class FakeSocket {
  static all: FakeSocket[] = [];
  binaryType = '';
  sent: Uint8Array[] = [];
  closed = false;
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: ArrayBuffer }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(d: Uint8Array) {
    this.sent.push(d);
  }
  close() {
    this.closed = true;
  }
  /** Broker side: accept the connection (CONNACK accepted). */
  accept() {
    this.onopen?.();
    this.onmessage?.({ data: Uint8Array.of(0x20, 2, 0, 0).buffer });
  }
  /** Broker side: feed raw bytes to the client as one frame. */
  receive(bytes: Uint8Array) {
    const copy = bytes.slice();
    this.onmessage?.({ data: copy.buffer });
  }
  /** Topics this socket was asked to subscribe to. */
  subscribedTopics(): string[] {
    const dec = new TextDecoder();
    return this.sent
      .filter((p) => ((p[0] ?? 0) >> 4) === 8)
      // Topic bytes sit after the 2-byte header and 2-byte packet id; a trailing QoS
      // byte follows the topic, so cut the decoded string at the first NUL.
      .map((p) => dec.decode(p.subarray(6)).replace(/\0.*$/, ''));
  }
  /** PUBLISH packets this socket was sent (first byte, topic, payload). */
  publishes(): { retain: boolean; topic: string; payload: string }[] {
    const dec = new TextDecoder();
    const out: { retain: boolean; topic: string; payload: string }[] = [];
    for (const p of this.sent) {
      if (((p[0] ?? 0) >> 4) !== 3) continue;
      // Remaining length is a varint starting at byte 1; topic length follows it.
      let i = 1;
      let shift = 0;
      let remaining = 0;
      for (;;) {
        const b = p[i++] ?? 0;
        remaining |= (b & 0x7f) << shift;
        shift += 7;
        if ((b & 0x80) === 0) break;
      }
      void remaining;
      const topicLen = (((p[i] ?? 0) << 8) | (p[i + 1] ?? 0));
      const topic = dec.decode(p.subarray(i + 2, i + 2 + topicLen));
      const payload = dec.decode(p.subarray(i + 2 + topicLen));
      out.push({ retain: ((p[0] ?? 0) & 0x01) === 1, topic, payload });
    }
    return out;
  }
}

/** A broker-side PUBLISH packet (QoS 0, not retained) for a topic + JSON payload. */
function publishPacket(topic: string, payload: string): Uint8Array {
  const enc = new TextEncoder();
  const t = enc.encode(topic);
  const p = enc.encode(payload);
  const body = new Uint8Array(2 + t.length + p.length);
  body[0] = t.length >> 8;
  body[1] = t.length & 255;
  body.set(t, 2);
  body.set(p, 2 + t.length);
  // Remaining-length varint.
  const len: number[] = [];
  let n = body.length;
  do {
    let b = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) b |= 128;
    len.push(b);
  } while (n > 0);
  const out = new Uint8Array(1 + len.length + body.length);
  out[0] = 0x30;
  out.set(len, 1);
  out.set(body, 1 + len.length);
  return out;
}

let chat: TeamChat | null = null;

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  chat?.close();
  chat = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** A chat with both brokers connected, ready to send and receive. */
function connectedChat(role: 'scorer' | 'camera' = 'scorer'): TeamChat {
  chat = new TeamChat(CODE, role);
  for (const s of FakeSocket.all) s.accept();
  return chat;
}

describe('isChatMessage — validation', () => {
  it('accepts a valid message from either side', () => {
    expect(isChatMessage(msg(), CODE)).toBe(true);
    expect(isChatMessage(msg({ from: 'camera', text: 'ad dikhao' }), CODE)).toBe(true);
    expect(isChatMessage(msg({ code: 'abc123' }), CODE)).toBe(true);
    expect(isChatMessage(msg({ text: 'x'.repeat(MAX_CHAT_TEXT) }), CODE)).toBe(true);
  });

  it('rejects a non-object, a wrong version, and a message for another match', () => {
    expect(isChatMessage(null, CODE)).toBe(false);
    expect(isChatMessage('hello', CODE)).toBe(false);
    expect(isChatMessage([msg()], CODE)).toBe(false);
    expect(isChatMessage(msg({ v: 2 as 1 }), CODE)).toBe(false);
    expect(isChatMessage(msg({ code: 'ZZZ999' }), CODE)).toBe(false);
    expect(isChatMessage(msg({ code: 123 as unknown as string }), CODE)).toBe(false);
  });

  it('rejects a wrong role', () => {
    expect(isChatMessage(msg({ from: 'viewer' as unknown as 'scorer' }), CODE)).toBe(false);
    expect(isChatMessage(msg({ from: '' as unknown as 'scorer' }), CODE)).toBe(false);
  });

  it('rejects empty, whitespace-only, and over-long text', () => {
    expect(isChatMessage(msg({ text: '' }), CODE)).toBe(false);
    expect(isChatMessage(msg({ text: '   ' }), CODE)).toBe(false);
    expect(isChatMessage(msg({ text: 'x'.repeat(MAX_CHAT_TEXT + 1) }), CODE)).toBe(false);
    expect(isChatMessage(msg({ text: 42 as unknown as string }), CODE)).toBe(false);
  });

  it('rejects a bad or far-future timestamp', () => {
    expect(isChatMessage(msg({ at: Number.NaN }), CODE)).toBe(false);
    expect(isChatMessage(msg({ at: 0 }), CODE)).toBe(false);
    expect(isChatMessage(msg({ at: -5 }), CODE)).toBe(false);
    expect(isChatMessage(msg({ at: 'now' as unknown as number }), CODE)).toBe(false);
    expect(isChatMessage(msg({ at: Date.now() + 2 * 60 * 1000 + 1000 }), CODE)).toBe(false);
    expect(isChatMessage(msg({ at: Date.now() - 60_000 }), CODE)).toBe(true);
  });
});

describe('TeamChat — over the fake brokers', () => {
  it('subscribes to the chat topic only, never the state or public topics', () => {
    connectedChat();
    const topics = FakeSocket.all.flatMap((s) => s.subscribedTopics());
    expect(topics).toHaveLength(2);
    expect(topics.every((t) => t === TOPIC)).toBe(true);
    expect(topics.some((t) => t.includes('/state') || t.includes('/public'))).toBe(false);
  });

  it('receives a valid line and drops an invalid one silently', () => {
    const c = connectedChat('camera');
    const [s] = FakeSocket.all;
    s?.receive(publishPacket(TOPIC, JSON.stringify(msg({ from: 'scorer', text: 'bowler change' }))));
    s?.receive(publishPacket(TOPIC, JSON.stringify(msg({ from: 'viewer' as unknown as 'scorer', text: 'hello viewers' }))));
    s?.receive(publishPacket(TOPIC, 'not json at all'));
    s?.receive(publishPacket(TOPIC, JSON.stringify(msg({ text: 'x'.repeat(MAX_CHAT_TEXT + 1) }))));
    expect(c.getMessages()).toHaveLength(1);
    expect(c.getMessages()[0]?.text).toBe('bowler change');
  });

  it('dedupes the same line arriving from both brokers, and its own echo', () => {
    const c = connectedChat();
    expect(c.send('ad dikhao')).toBe('ok');
    const packet = publishPacket(TOPIC, JSON.stringify(msg({ text: 'ad dikhao', at: c.getMessages()[0]?.at })));
    for (const s of FakeSocket.all) s.receive(packet);
    expect(c.getMessages()).toHaveLength(1);
  });

  it('keeps only the last 50 messages', () => {
    const c = connectedChat('camera');
    const [s] = FakeSocket.all;
    const base = Date.now();
    for (let i = 0; i < MAX_CHAT_MESSAGES + 5; i++) {
      s?.receive(publishPacket(TOPIC, JSON.stringify(msg({ text: `line ${String(i)}`, at: base + i }))));
    }
    const kept = c.getMessages();
    expect(kept).toHaveLength(MAX_CHAT_MESSAGES);
    expect(kept[0]?.text).toBe('line 5');
    expect(kept[MAX_CHAT_MESSAGES - 1]?.text).toBe(`line ${String(MAX_CHAT_MESSAGES + 4)}`);
  });

  it('publishes non-retained, to the chat topic only, and rate-limits sends', () => {
    const c = connectedChat();
    expect(c.send('first')).toBe('ok');
    expect(c.send('too fast')).toBe('slow');
    expect(c.send('   ')).toBe('empty');
    vi.advanceTimersByTime(CHAT_RATE_LIMIT_MS);
    expect(c.send('second')).toBe('ok');
    const pubs = FakeSocket.all.flatMap((s) => s.publishes());
    // One publish per broker per accepted send.
    expect(pubs).toHaveLength(4);
    expect(pubs.every((p) => p.retain === false)).toBe(true);
    expect(pubs.every((p) => p.topic === TOPIC)).toBe(true);
    const texts = pubs.map((p) => (JSON.parse(p.payload) as TeamChatMessage).text);
    // Grouped per socket (each broker got both sends), so compare unordered.
    expect([...texts].sort()).toEqual(['first', 'first', 'second', 'second']);
    expect(c.getMessages().map((m) => m.text)).toEqual(['first', 'second']);
  });

  it('does not send while offline', () => {
    chat = new TeamChat(CODE, 'scorer');
    expect(chat.connected).toBe(false);
    expect(chat.send('hello?')).toBe('offline');
    expect(chat.getMessages()).toHaveLength(0);
    expect(FakeSocket.all.flatMap((s) => s.publishes())).toHaveLength(0);
  });
});
