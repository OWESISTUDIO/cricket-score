/**
 * A minimal MQTT 3.1.1 client over WebSocket: connect, publish (QoS 0, retained), subscribe,
 * keep-alive, reconnect. Written here instead of pulling in mqtt.js because that library needs
 * Node polyfills that break on React Native; this file works unchanged on web and on phones,
 * which both provide WebSocket with binary frames.
 *
 * Retained messages are the whole trick: the broker keeps the latest scoreboard for a topic,
 * so a viewer who opens the link mid-match gets the current score at once — no server of ours.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

function str(s: string): Uint8Array {
  const b = enc.encode(s);
  if (b.length > 65_535) throw new Error('MQTT string exceeds its UTF-8 byte limit');
  const out = new Uint8Array(b.length + 2);
  out[0] = b.length >> 8;
  out[1] = b.length & 255;
  out.set(b, 2);
  return out;
}

function remainingLength(n: number): number[] {
  const out: number[] = [];
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 128;
    out.push(byte);
  } while (n > 0);
  return out;
}

function packet(header: number, ...parts: Uint8Array[]): Uint8Array {
  const body = parts.reduce((len, p) => len + p.length, 0);
  const head = [header, ...remainingLength(body)];
  const out = new Uint8Array(head.length + body);
  out.set(head, 0);
  let at = head.length;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export interface MqttOptions {
  url: string;
  clientId: string;
  keepAliveSeconds?: number;
  onMessage?: (topic: string, payload: string) => void;
  onStatus?: (connected: boolean) => void;
  /** A subscribe that the broker refused, or that got no SUBACK in time. */
  onSubscribeFailed?: (topic: string, reason: string) => void;
  /** A protocol error (e.g. a malformed packet) that forced the connection to drop. */
  onError?: (error: Error) => void;
}

const CONNECT_TIMEOUT_MS = 10_000;
/** How long to wait for a SUBACK before reporting the subscribe as failed. */
const SUBACK_TIMEOUT_MS = 5_000;
/** MQTT spec maximum for the remaining-length field (256 MB − 1). */
const MAX_REMAINING_LENGTH = 268_435_455;
/** Mobile memory budget, deliberately below the MQTT protocol's 256 MB ceiling. */
export const MAX_MQTT_PACKET_BYTES = 8 * 1024 * 1024;
/** A queued publish older than this is stale: the scorer publishes fresh snapshots on every
 *  save, so resending it after a reconnect would only put an old score back. */
const PENDING_STALE_MS = 5 * 60 * 1000;

export class MqttClient {
  private socket: WebSocket | null = null;
  private buffer = new Uint8Array(0);
  private connected = false;
  private closed = false;
  private ping: ReturnType<typeof setInterval> | undefined;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;
  /** When anything last arrived from the broker; a silent link is a dead link. */
  private lastHeard = 0;
  private connectTimer: ReturnType<typeof setTimeout> | undefined;
  private packetId = 1;
  private readonly subscriptions = new Set<string>();
  /** Topics whose SUBACK has arrived on this connection (a reconnect forgets them). */
  private readonly acknowledged = new Set<string>();
  /** Subscribe requests still waiting for their SUBACK, by packet id. */
  private readonly pendingSubscribes = new Map<number, { topic: string; timer: ReturnType<typeof setTimeout> }>();
  /** Latest retained message per topic, re-sent after a reconnect, with when it was queued. */
  private readonly pending = new Map<string, { payload: string; at: number }>();
  /** Set when closeAfterFlush() is waiting for a connection to flush the queue. */
  private closeAfterConnect = false;
  /** Fires closeAfterFlush()'s grace timeout. */
  private flushCloseTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly options: MqttOptions) {
    this.open();
  }

  get isConnected(): boolean {
    return this.connected;
  }

  /** True once the broker has acknowledged this topic's subscription on this connection. */
  isSubscribed(topic: string): boolean {
    return this.acknowledged.has(topic);
  }

  private open(): void {
    if (this.closed) return;
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.options.url, ['mqtt']);
    } catch {
      this.scheduleReconnect();
      return;
    }
    socket.binaryType = 'arraybuffer';
    this.socket = socket;
    // A connect that hangs (common on weak mobile data) is abandoned and retried.
    clearTimeout(this.connectTimer);
    this.connectTimer = setTimeout(() => {
      if (!this.connected && this.socket === socket) this.drop(socket);
    }, CONNECT_TIMEOUT_MS);
    socket.onopen = () => {
      const keepAlive = this.options.keepAliveSeconds ?? 30;
      const variable = Uint8Array.of(...str('MQTT'), 4, 0x02, keepAlive >> 8, keepAlive & 255);
      socket.send(packet(0x10, variable, str(this.options.clientId)));
    };
    socket.onmessage = (event: MessageEvent) => {
      if (this.socket !== socket) return;
      this.lastHeard = Date.now();
      const data = event.data instanceof ArrayBuffer ? new Uint8Array(event.data) : enc.encode(String(event.data));
      if (this.buffer.length + data.length > MAX_MQTT_PACKET_BYTES) {
        this.protocolError(socket, 'MQTT receive buffer exceeds the mobile memory limit');
        return;
      }
      const merged = new Uint8Array(this.buffer.length + data.length);
      merged.set(this.buffer, 0);
      merged.set(data, this.buffer.length);
      this.buffer = merged;
      this.drain();
    };
    socket.onclose = () => {
      if (this.socket === socket) this.lost();
    };
    socket.onerror = () => {
      // onclose follows; reconnection happens there.
    };
  }

  /** Reads every complete packet in the buffer; keeps a partial one for the next frame. */
  private drain(): void {
    this.pruneStalePending();
    const socket = this.socket;
    for (;;) {
      if (this.buffer.length < 2) return;
      let multiplier = 1;
      let length = 0;
      let index = 1;
      let byte = 0;
      let bytesRead = 0;
      let malformed = false;
      do {
        if (index >= this.buffer.length) return;
        byte = this.buffer[index++] as number;
        bytesRead++;
        // The remaining length is at most 4 bytes, and the 4th byte must not carry a
        // continuation bit — anything else is a malformed packet, not a long one. The old
        // loop kept multiplying forever on such bytes and waited for a packet that could
        // never arrive, hanging the client.
        if (bytesRead > 4 || (bytesRead === 4 && (byte & 128) !== 0) || length > MAX_REMAINING_LENGTH) {
          malformed = true;
          break;
        }
        length += (byte & 127) * multiplier;
        multiplier *= 128;
      } while (byte & 128);
      if (malformed || length > MAX_REMAINING_LENGTH) {
        this.protocolError(socket, 'Malformed MQTT remaining length');
        return;
      }
      if (index + length > MAX_MQTT_PACKET_BYTES) {
        this.protocolError(socket, 'MQTT packet exceeds the mobile memory limit');
        return;
      }
      if (this.buffer.length < index + length) return;
      const type = (this.buffer[0] as number) >> 4;
      const body = this.buffer.subarray(index, index + length);
      this.buffer = this.buffer.slice(index + length);
      this.handle(type, body);
      // handle() may have dropped the connection (e.g. a refused CONNACK); never keep
      // draining packets from a dead socket.
      if (this.socket !== socket) return;
    }
  }

  /** Drops the connection on a protocol error instead of hanging, and reports it. */
  private protocolError(socket: WebSocket | null, message: string): void {
    this.buffer = new Uint8Array(0);
    this.options.onError?.(new Error(message));
    if (socket) this.drop(socket);
  }

  /** Drops queued publishes too old to be worth re-sending after a reconnect. */
  private pruneStalePending(): void {
    const now = Date.now();
    for (const [topic, entry] of this.pending) {
      if (now - entry.at > PENDING_STALE_MS) this.pending.delete(topic);
    }
  }

  private clearPendingSubscribes(): void {
    for (const { timer } of this.pendingSubscribes.values()) clearTimeout(timer);
    this.pendingSubscribes.clear();
  }

  private handle(type: number, body: Uint8Array): void {
    if (type === 2) {
      // CONNACK: 0 = accepted.
      if (body[1] !== 0) return this.socket?.close();
      this.connected = true;
      this.attempts = 0;
      clearTimeout(this.connectTimer);
      this.lastHeard = Date.now();
      this.options.onStatus?.(true);
      // A new connection forgot every subscription, so each one needs a fresh SUBACK.
      this.acknowledged.clear();
      for (const topic of this.subscriptions) this.sendSubscribe(topic);
      for (const [topic, entry] of this.pending) this.sendPublish(topic, entry.payload);
      // The queue has just gone out: a closeAfterFlush() that was waiting on a connection
      // can close now instead of holding the socket open.
      if (this.closeAfterConnect) {
        this.closeAfterConnect = false;
        clearTimeout(this.flushCloseTimer);
        this.close();
        return;
      }
      clearInterval(this.ping);
      const keepAliveMs = (this.options.keepAliveSeconds ?? 30) * 1000;
      const socket = this.socket;
      this.ping = setInterval(() => {
        if (!socket || this.socket !== socket) return;
        // No reply to our pings for 1.5 keep-alives: the link died without telling us. Drop it
        // now and reconnect, instead of waiting minutes for the OS to notice.
        if (Date.now() - this.lastHeard > keepAliveMs * 1.5) return this.drop(socket);
        try {
          socket.send(Uint8Array.of(0xc0, 0));
        } catch {
          this.drop(socket);
        }
      }, keepAliveMs * 0.5);
    } else if (type === 3) {
      const topicLength = ((body[0] ?? 0) << 8) | (body[1] ?? 0);
      const topic = dec.decode(body.subarray(2, 2 + topicLength));
      this.options.onMessage?.(topic, dec.decode(body.subarray(2 + topicLength)));
    } else if (type === 9) {
      // SUBACK: packet id, then one granted QoS per subscription — 0x80 means refused.
      // Until this arrives the subscription is not live, however "connected" the client is.
      if (body.length < 2) return;
      const id = ((body[0] ?? 0) << 8) | (body[1] ?? 0);
      const entry = this.pendingSubscribes.get(id);
      if (!entry) return;
      clearTimeout(entry.timer);
      this.pendingSubscribes.delete(id);
      if (Array.from(body.subarray(2)).some((qos) => qos === 0x80)) {
        this.acknowledged.delete(entry.topic);
        this.options.onSubscribeFailed?.(entry.topic, 'Broker refused the subscription');
      } else {
        this.acknowledged.add(entry.topic);
      }
    }
  }

  /** Forgets a socket that has gone quiet and reconnects at once on a fresh one. */
  private drop(socket: WebSocket): void {
    socket.onopen = null;
    socket.onmessage = null;
    socket.onclose = null;
    socket.onerror = null;
    try {
      socket.close();
    } catch {
      // Already gone.
    }
    if (this.socket === socket) this.socket = null;
    this.lost();
  }

  private lost(): void {
    const was = this.connected;
    this.connected = false;
    clearInterval(this.ping);
    clearTimeout(this.connectTimer);
    // The connection is gone, so no SUBACK can arrive for these; the subscriptions
    // themselves are re-sent (and re-acknowledged) on the next CONNACK. Queued publishes
    // are deliberately kept here: they are what the reconnect re-sends — only stale ones
    // are dropped, when the next packet arrives (see pruneStalePending).
    this.clearPendingSubscribes();
    if (was) this.options.onStatus?.(false);
    this.scheduleReconnect();
  }

  private scheduleReconnect(): void {
    if (this.closed) return;
    clearTimeout(this.retry);
    // 1s, 2s, 4s … up to 30s: quick after a blip, gentle on a dead network.
    const wait = Math.min(30_000, 1000 * 2 ** this.attempts++);
    this.retry = setTimeout(() => this.open(), wait);
  }

  private sendPublish(topic: string, payload: string): void {
    try {
      this.socket?.send(packet(0x31, str(topic), enc.encode(payload)));
    } catch {
      // The socket died mid-send; the latest payload is kept and goes out after reconnecting.
    }
  }

  private sendSubscribe(topic: string): void {
    const id = (this.packetId++ & 0xffff) || 1;
    const timer = setTimeout(() => {
      this.pendingSubscribes.delete(id);
      this.options.onSubscribeFailed?.(topic, 'SUBACK timeout');
    }, SUBACK_TIMEOUT_MS);
    this.pendingSubscribes.set(id, { topic, timer });
    this.socket?.send(packet(0x82, Uint8Array.of(id >> 8, id & 255), str(topic), Uint8Array.of(0)));
  }

  /** Publishes a retained message now, or as soon as the connection is up. */
  publish(topic: string, payload: string): void {
    this.pending.set(topic, { payload, at: Date.now() });
    if (this.connected) this.sendPublish(topic, payload);
  }

  /**
   * Publishes a best-effort, non-retained message (QoS 0, retain flag clear — 0x30, not
   * 0x31) and never queues it: if no connection is up right now the message is dropped,
   * not re-sent after a reconnect. For the private team chat: a phone joining mid-match
   * must see nothing old, and a stale chat line must never come back after a reconnect.
   */
  publishVolatile(topic: string, payload: string): void {
    if (!this.connected) return;
    try {
      this.socket?.send(packet(0x30, str(topic), enc.encode(payload)));
    } catch {
      // Best effort: the socket died mid-send and there is nothing to retry.
    }
  }

  subscribe(topic: string): void {
    this.subscriptions.add(topic);
    if (this.connected) this.sendSubscribe(topic);
  }

  close(): void {
    this.closed = true;
    this.closeAfterConnect = false;
    clearTimeout(this.flushCloseTimer);
    clearInterval(this.ping);
    clearTimeout(this.retry);
    clearTimeout(this.connectTimer);
    this.clearPendingSubscribes();
    this.acknowledged.clear();
    // A closed client never reconnects, so anything queued here must not linger: the old
    // map kept payloads (and, via them, whole scoreboards) forever after close().
    this.pending.clear();
    try {
      if (this.connected) this.socket?.send(Uint8Array.of(0xe0, 0));
      this.socket?.close();
    } catch {
      // Already gone.
    }
  }

  /**
   * Close once the queued publishes have gone out — at once when connected, or as soon as
   * a connection comes up, and at the latest after `graceMs`. Plain close() discards the
   * queue, which silently drops a clear or final publish queued while offline: a deleted
   * match's retained snapshot, or a finished match's final snapshot and card removal,
   * never reached the broker. Use this after a clear or a final publish, never close().
   * Best effort only: if no connection comes up within the grace window the client
   * closes anyway and the queued publishes are lost with it.
   */
  closeAfterFlush(graceMs = 10_000): void {
    if (this.closed || this.closeAfterConnect) return;
    if (this.connected) {
      for (const [topic, entry] of this.pending) this.sendPublish(topic, entry.payload);
      this.pending.clear();
      this.close();
      return;
    }
    this.closeAfterConnect = true;
    this.flushCloseTimer = setTimeout(() => this.close(), graceMs);
  }
}
