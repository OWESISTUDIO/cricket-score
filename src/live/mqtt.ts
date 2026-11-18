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
  return Uint8Array.of(b.length >> 8, b.length & 255, ...b);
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
}

const CONNECT_TIMEOUT_MS = 10_000;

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
  /** Latest retained message per topic, re-sent after a reconnect. */
  private readonly pending = new Map<string, string>();

  constructor(private readonly options: MqttOptions) {
    this.open();
  }

  get isConnected(): boolean {
    return this.connected;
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
    for (;;) {
      if (this.buffer.length < 2) return;
      let multiplier = 1;
      let length = 0;
      let index = 1;
      let byte: number;
      do {
        if (index >= this.buffer.length) return;
        byte = this.buffer[index++] as number;
        length += (byte & 127) * multiplier;
        multiplier *= 128;
      } while (byte & 128);
      if (this.buffer.length < index + length) return;
      const type = (this.buffer[0] as number) >> 4;
      const body = this.buffer.subarray(index, index + length);
      this.buffer = this.buffer.slice(index + length);
      this.handle(type, body);
    }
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
      for (const topic of this.subscriptions) this.sendSubscribe(topic);
      for (const [topic, payload] of this.pending) this.sendPublish(topic, payload);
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
    const id = this.packetId++ & 0xffff || 1;
    this.socket?.send(packet(0x82, Uint8Array.of(id >> 8, id & 255), str(topic), Uint8Array.of(0)));
  }

  /** Publishes a retained message now, or as soon as the connection is up. */
  publish(topic: string, payload: string): void {
    this.pending.set(topic, payload);
    if (this.connected) this.sendPublish(topic, payload);
  }

  subscribe(topic: string): void {
    this.subscriptions.add(topic);
    if (this.connected) this.sendSubscribe(topic);
  }

  close(): void {
    this.closed = true;
    clearInterval(this.ping);
    clearTimeout(this.retry);
    clearTimeout(this.connectTimer);
    try {
      if (this.connected) this.socket?.send(Uint8Array.of(0xe0, 0));
      this.socket?.close();
    } catch {
      // Already gone.
    }
  }
}
