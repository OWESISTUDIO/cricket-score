import { getRandomBytes } from 'expo-crypto';
import { bytesToHex } from '@noble/hashes/utils';
import { MqttClient } from '@/live/mqtt';
import { BROKERS, randomId } from '@/live/sync';
import { CommandGate, lockCam, lockCameraAds, openCam, openCameraAds, signCommand, teamKeys, topics, type Ack, type CamOrder, type CameraAdCatalog, type Command, type CommandBody, type TeamKeys } from './protocol';

const keyCache = new Map<string, TeamKeys>();
/** The slow key step runs once per match per app session. */
export function keysFor(liveCode: string, secret: string): TeamKeys {
  const id = `${liveCode}:${secret}`;
  let k = keyCache.get(id);
  if (!k) {
    k = teamKeys(liveCode, secret);
    keyCache.set(id, k);
  }
  return k;
}

/**
 * The owner's side: listens for the helper's signed commands, answers each one, and sends the
 * locked stream address to a camera helper.
 */
export class TeamHost {
  private readonly gate: CommandGate;
  private readonly t: ReturnType<typeof topics>;
  private readonly clients: MqttClient[];

  constructor(
    private readonly liveCode: string,
    secret: string,
    onCommand: (c: Command) => Promise<Omit<Ack, 'n'>>,
  ) {
    const keys = keysFor(liveCode, secret);
    this.gate = new CommandGate(keys);
    this.keys = keys;
    this.t = topics(liveCode);
    const handled = new Set<string>();
    this.clients = BROKERS.map(
      (url) =>
        new MqttClient({
          url,
          clientId: randomId('cwm-o'),
          onMessage: (_topic, payload) => {
            let raw: unknown;
            try {
              raw = JSON.parse(payload);
            } catch {
              return;
            }
            // The helper sends to both brokers; the first copy is the one that counts.
            const n = (raw as { n?: unknown } | null)?.n;
            if (typeof n === 'string' && handled.has(n)) return;
            const c = this.gate.check(raw);
            if (!c) return;
            handled.add(c.n);
            void onCommand(c)
              .catch(() => ({ ok: false, why: 'Something went wrong on the owner’s phone. Tap again.' }))
              .then((r) => {
                const ack: Ack = { n: c.n, ...r };
                for (const cl of this.clients) cl.publish(this.t.ack, JSON.stringify(ack));
              });
          },
        }),
    );
    for (const c of this.clients) c.subscribe(this.t.cmd);
  }

  private readonly keys: TeamKeys;

  sendCam(order: CamOrder): void {
    const wire = lockCam(this.keys, order, getRandomBytes(24));
    for (const c of this.clients) c.publish(this.t.cam, wire);
  }

  close(): void {
    for (const c of this.clients) c.close();
  }

  get code(): string {
    return this.liveCode;
  }
}

/**
 * The helper's side: sends signed commands and waits for the owner's answer; hears the locked
 * stream address when it is a camera.
 */
export class TeamHelper {
  private readonly keys: TeamKeys;
  private readonly t: ReturnType<typeof topics>;
  private readonly clients: MqttClient[];
  private readonly waiting = new Map<string, (a: Ack) => void>();
  /** This phone's stable camera id, set once it loads (null while it is only scoring). */
  private cameraId: string | null = null;

  /**
   * An order carrying `forCamera` for another camera is ignored, so two camera phones
   * on one match never both act on the other's order.
   */
  constructor(liveCode: string, secret: string, onCam: (order: CamOrder) => void) {
    this.keys = keysFor(liveCode, secret);
    this.t = topics(liveCode);
    let newest = 0;
    this.clients = BROKERS.map(
      (url) =>
        new MqttClient({
          url,
          clientId: randomId('cwm-h'),
          onMessage: (topic, payload) => {
            if (topic === this.t.cam) {
              const order = openCam(this.keys, payload);
              if (order && order.at > newest) {
                if (order.forCamera && this.cameraId && order.forCamera !== this.cameraId) return;
                newest = order.at;
                onCam(order);
              }
              return;
            }
            try {
              const a = JSON.parse(payload) as Ack;
              this.waiting.get(a.n)?.(a);
            } catch {
              // not ours
            }
          },
        }),
    );
    for (const c of this.clients) {
      c.subscribe(this.t.ack);
      c.subscribe(this.t.cam);
    }
  }

  /** This phone's stable camera id, so orders for the other camera are ignored. */
  setCameraId(id: string | null): void {
    this.cameraId = id;
  }

  /** Sends a command; resolves with the owner's answer, or a plain "no answer" after a while. */
  sendAds(catalog: CameraAdCatalog): Promise<Ack> {
    return this.send({ op: 'ads', payload: lockCameraAds(this.keys, catalog, getRandomBytes(24)) });
  }

  async cameraCatalog(): Promise<CameraAdCatalog | null> {
    const ack = await this.send({ op: 'camera-catalog' });
    return ack.ok && typeof ack.payload === 'string' ? openCameraAds(this.keys, ack.payload) : null;
  }

  send(body: CommandBody, timeoutMs = 9000): Promise<Ack> {
    const n = bytesToHex(getRandomBytes(8));
    const wire = JSON.stringify(signCommand(this.keys, body, n));
    return new Promise((resolve) => {
      const done = (a: Ack) => {
        clearTimeout(timer);
        this.waiting.delete(n);
        resolve(a);
      };
      const timer = setTimeout(() => done({ n, ok: false, why: 'The owner’s phone is not answering. Its app must be open and online.' }), timeoutMs);
      this.waiting.set(n, done);
      for (const c of this.clients) c.publish(this.t.cmd, wire);
    });
  }

  close(): void {
    for (const c of this.clients) c.close();
  }
}
