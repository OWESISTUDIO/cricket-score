import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MqttClient } from '../src/live/mqtt';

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
  /** Broker side. */
  accept() {
    this.onopen?.();
    this.onmessage?.({ data: Uint8Array.of(0x20, 2, 0, 0).buffer });
  }
  pong() {
    this.onmessage?.({ data: Uint8Array.of(0xd0, 0).buffer });
  }
  published(text: string) {
    const dec = new TextDecoder();
    return this.sent.some((p) => (p[0] ?? 0) >> 4 === 3 && dec.decode(p).includes(text));
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  vi.stubGlobal('WebSocket', FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('live link on a weak signal', () => {
  it('a link that goes silent is dropped and the latest score goes out on a fresh one', () => {
    const c = new MqttClient({ url: 'wss://x', clientId: 't', keepAliveSeconds: 30 });
    FakeSocket.all[0]?.accept();
    c.publish('t/state', '{"over":"1.1"}');
    c.publish('t/state', '{"over":"1.2"}');
    vi.advanceTimersByTime(60_000); // no pings answered: dropped within two keep-alives
    expect(FakeSocket.all[0]?.closed).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    const fresh = FakeSocket.all[1];
    fresh?.accept();
    expect(fresh?.published('"over":"1.2"')).toBe(true);
    expect(fresh?.published('"over":"1.1"')).toBe(false);
    c.close();
  });

  it('a connect that hangs is given up after 10 seconds and tried again', () => {
    const c = new MqttClient({ url: 'wss://x', clientId: 't' });
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.all[0]?.closed).toBe(true);
    vi.advanceTimersByTime(1_000);
    expect(FakeSocket.all).toHaveLength(2);
    c.close();
  });

  it('a link that answers its pings stays up', () => {
    const c = new MqttClient({ url: 'wss://x', clientId: 't', keepAliveSeconds: 30 });
    const s = FakeSocket.all[0];
    s?.accept();
    for (let i = 0; i < 10; i++) {
      vi.advanceTimersByTime(15_000);
      s?.pong();
    }
    expect(FakeSocket.all).toHaveLength(1);
    expect(c.isConnected).toBe(true);
    c.close();
  });
});
