/** Invite-only relay prototype. Provisioning credentials belong on the operator's
 * machine, never in the mobile app or a viewer URL. No MQTT fallback. */
const MAX_BODY = 200_000;
const DAY = 24 * 60 * 60 * 1000;
const ROOM_ID = /^[a-f0-9]{32}$/;
const TOKEN = /^[a-f0-9]{64}$/;

export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  put<T>(key: string, value: T): Promise<void>;
  transaction<T>(work: (store: Store) => Promise<T>): Promise<T>;
  setAlarm(time: number): Promise<void>;
  deleteAll(): Promise<void>;
}
interface RoomState {
  storage: Store;
  acceptWebSocket(socket: WebSocket): void;
  getWebSockets(): WebSocket[];
}
export interface RelayEnv {
  PROVISION_KEY?: string;
  ROOMS: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request): Promise<Response> };
  };
}
declare const WebSocketPair: { new(): { 0: WebSocket; 1: WebSocket } };
interface RecordState {
  tokenHash: string;
  expiresAt: number;
  revision: number;
  snapshot: unknown;
  revoked: boolean;
  lastWriteAt: number;
}
const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
const randomHex = (length: number) => hex(crypto.getRandomValues(new Uint8Array(length)));
const hash = async (text: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))));
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
});
const bearer = (request: Request) => request.headers.get('Authorization')?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
async function sameSecret(a: string, b: string): Promise<boolean> {
  const x = await hash(a);
  const y = await hash(b);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return difference === 0;
}
async function boundedJson(request: Request): Promise<Record<string, unknown>> {
  if (!request.body) throw new Error('missing body');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      length += chunk.value.byteLength;
      if (length > MAX_BODY) throw new Error('body too large');
      chunks.push(chunk.value);
    }
  } catch (error) {
    await reader.cancel().catch(() => undefined);
    throw error;
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const value: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('expected object');
  return value as Record<string, unknown>;
}

export default {
  async fetch(request: Request, env: RelayEnv): Promise<Response> {
    const url = new URL(request.url);
    if (url.protocol !== 'https:') return reply(400, { error: 'HTTPS required' });
    if (url.pathname === '/v2/rooms' && request.method === 'POST') {
      const credential = bearer(request);
      if (!env.PROVISION_KEY || !TOKEN.test(env.PROVISION_KEY)) return reply(503, { error: 'Provisioning unavailable' });
      if (!credential || !(await sameSecret(credential, env.PROVISION_KEY))) return reply(401, { error: 'Unauthorized' });
      const room = randomHex(16);
      const token = randomHex(32);
      const expiresAt = Date.now() + DAY;
      const response = await env.ROOMS.get(env.ROOMS.idFromName(room)).fetch(new Request('https://room/internal/init', {
        method: 'POST', body: JSON.stringify({ tokenHash: await hash(token), expiresAt }),
      }));
      if (!response.ok) return reply(503, { error: 'Room creation failed' });
      return reply(201, { room, writeToken: token, expiresAt, revision: 0 });
    }
    const match = /^\/v2\/rooms\/([a-f0-9]{32})(\/stream)?$/.exec(url.pathname);
    if (!match || !ROOM_ID.test(match[1])) return reply(404, { error: 'Not found' });
    // Only fixed public paths reach a room; /internal/init is never forwarded.
    const forwarded = new URL('https://room' + (match[2] ?? '/state'));
    return env.ROOMS.get(env.ROOMS.idFromName(match[1])).fetch(new Request(forwarded, request));
  },
};

export class MatchRoom {
  constructor(private readonly ctx: RoomState) {}

  async fetch(request: Request): Promise<Response> {
    try { return await this.handle(request); }
    catch { return reply(503, { error: 'Room temporarily unavailable' }); }
  }

  private async handle(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === '/internal/init' && request.method === 'POST') {
      const body = await boundedJson(request).catch(() => null);
      if (!body) return reply(400, { error: 'Invalid body' });
      if (typeof body.tokenHash !== 'string' || !TOKEN.test(body.tokenHash) ||
          typeof body.expiresAt !== 'number' || !Number.isSafeInteger(body.expiresAt) ||
          body.expiresAt <= Date.now() || body.expiresAt > Date.now() + DAY) return reply(400, { error: 'Invalid initialization' });
      return this.ctx.storage.transaction(async (store) => {
        if (await store.get('state')) return reply(409, { error: 'Already initialized' });
        await store.put<RecordState>('state', {
          tokenHash: body.tokenHash as string, expiresAt: body.expiresAt as number,
          revision: 0, snapshot: null, revoked: false, lastWriteAt: 0,
        });
        await store.setAlarm(body.expiresAt as number);
        return reply(201, { ok: true });
      });
    }
    const state = await this.ctx.storage.get<RecordState>('state');
    if (!state) return reply(404, { error: 'Not found' });
    if (state.revoked || state.expiresAt <= Date.now()) return reply(410, { error: 'Room closed' });
    if (path === '/stream' && request.method === 'GET') {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return reply(426, { error: 'WebSocket required' });
      if (this.ctx.getWebSockets().length >= 1000) return reply(429, { error: 'Room viewer limit reached' });
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1]);
      pair[1].send(JSON.stringify({ revision: state.revision, snapshot: state.snapshot, expiresAt: state.expiresAt }));
      return new Response(null, { status: 101, webSocket: pair[0] } as ResponseInit);
    }
    if (path !== '/state') return reply(404, { error: 'Not found' });
    if (request.method === 'GET') return reply(200, { revision: state.revision, snapshot: state.snapshot, expiresAt: state.expiresAt });
    if (request.method !== 'PUT' && request.method !== 'DELETE') return reply(405, { error: 'Method not allowed' });
    const token = bearer(request);
    if (!token || !(await sameSecret(await hash(token), state.tokenHash))) return reply(401, { error: 'Unauthorized' });
    const body = await boundedJson(request).catch(() => null);
    if (!body) return reply(400, { error: 'Invalid body' });
    if (!Number.isSafeInteger(body.expectedRevision) || (body.expectedRevision as number) < 0) return reply(400, { error: 'Invalid revision' });
    if (request.method === 'PUT' && (!body.snapshot || typeof body.snapshot !== 'object' || Array.isArray(body.snapshot))) {
      return reply(400, { error: 'Snapshot object required' });
    }
    const result = await this.ctx.storage.transaction(async (store) => {
      const current = await store.get<RecordState>('state');
      if (!current || current.revoked || current.expiresAt <= Date.now()) return reply(410, { error: 'Room closed' });
      if (current.revision !== body.expectedRevision) return reply(409, { error: 'Revision conflict', revision: current.revision });
      if (request.method === 'PUT' && Date.now() - current.lastWriteAt < 250) return reply(429, { error: 'Publish rate exceeded' });
      const next: RecordState = {
        ...current, revision: current.revision + 1, lastWriteAt: Date.now(),
        revoked: request.method === 'DELETE', snapshot: request.method === 'DELETE' ? null : body.snapshot,
      };
      await store.put('state', next);
      return reply(200, { revision: next.revision, snapshot: next.snapshot, expiresAt: next.expiresAt, closed: next.revoked });
    });
    if (result.ok) {
      const payload = await result.clone().text();
      for (const socket of this.ctx.getWebSockets()) {
        try {
          socket.send(payload);
          if (request.method === 'DELETE') socket.close(1000, 'Room closed');
        } catch { try { socket.close(); } catch { /* disconnected peer */ } }
      }
    }
    return result;
  }

  /** Viewers cannot publish or invoke control operations on their read-only socket. */
  webSocketMessage(socket: WebSocket): void { socket.close(1008, 'Read-only connection'); }
  webSocketClose(socket: WebSocket): void { try { socket.close(); } catch { /* already closed */ } }
  webSocketError(socket: WebSocket): void { try { socket.close(); } catch { /* already closed */ } }

  async alarm(): Promise<void> {
    const state = await this.ctx.storage.get<RecordState>('state');
    if (state && state.expiresAt > Date.now()) {
      await this.ctx.storage.setAlarm(state.expiresAt);
      return;
    }
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.close(1000, 'Room expired'); } catch { /* disconnected peer */ }
    }
    await this.ctx.storage.deleteAll();
  }
}
