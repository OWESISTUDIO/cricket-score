import { afterEach, describe, expect, it, vi } from 'vitest';
import worker, { MatchRoom, type RelayEnv, type Store } from '../backend/live-relay/worker';

/** Serialized fake persistence: tests the HTTP/security contract, not the CF runtime. */
class MemoryStore implements Store {
  data = new Map<string, unknown>();
  alarmAt = 0;
  tail: Promise<unknown> = Promise.resolve();
  async get<T>(key: string): Promise<T | undefined> { return structuredClone(this.data.get(key)) as T | undefined; }
  async put<T>(key: string, value: T) { this.data.set(key, structuredClone(value)); }
  async setAlarm(time: number) { this.alarmAt = time; }
  async deleteAll() { this.data.clear(); }
  transaction<T>(work: (store: Store) => Promise<T>): Promise<T> {
    const run = this.tail.then(() => work(this));
    this.tail = run.catch(() => undefined);
    return run;
  }
}
const provisionKey = 'a'.repeat(64);
function harness() {
  const rooms = new Map<string, { room: MatchRoom; store: MemoryStore; sockets: WebSocket[] }>();
  const env: RelayEnv = {
    PROVISION_KEY: provisionKey,
    ROOMS: {
      idFromName: (name) => name,
      get: (id) => {
        const name = String(id);
        if (!rooms.has(name)) {
          const store = new MemoryStore();
          const sockets: WebSocket[] = [];
          rooms.set(name, { store, sockets, room: new MatchRoom({
            storage: store, getWebSockets: () => sockets, acceptWebSocket: (socket) => { sockets.push(socket); },
          }) });
        }
        return rooms.get(name)!.room;
      },
    },
  };
  const call = (path: string, method = 'GET', token?: string, body?: unknown) => worker.fetch(new Request(`https://relay.test${path}`, {
    method, headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env);
  const create = async () => {
    const response = await call('/v2/rooms', 'POST', provisionKey);
    expect(response.status).toBe(201);
    return await response.json() as { room: string; writeToken: string; expiresAt: number };
  };
  return { rooms, env, call, create };
}
afterEach(() => vi.restoreAllMocks());

describe('invite-only live relay security contract', () => {
  it('requires operator credentials and never exposes internal initialization', async () => {
    const h = harness();
    expect((await h.call('/v2/rooms', 'POST')).status).toBe(401);
    expect((await h.call('/v2/rooms', 'POST', 'b'.repeat(64))).status).toBe(401);
    expect((await h.call(`/v2/rooms/${'c'.repeat(32)}/internal/init`, 'POST', provisionKey, {})).status).toBe(404);
    expect(h.rooms.size).toBe(0);
    h.env.PROVISION_KEY = undefined;
    expect((await h.call('/v2/rooms', 'POST', provisionKey)).status).toBe(503);
  });

  it('isolates write credentials by room and does not disclose them to readers', async () => {
    const h = harness();
    const a = await h.create();
    const b = await h.create();
    const path = `/v2/rooms/${a.room}`;
    expect(a.room).toMatch(/^[a-f0-9]{32}$/);
    expect(a.writeToken).toMatch(/^[a-f0-9]{64}$/);
    const body = { expectedRevision: 0, snapshot: { score: 10 } };
    expect((await h.call(path, 'PUT', undefined, body)).status).toBe(401);
    expect((await h.call(path, 'PUT', b.writeToken, body)).status).toBe(401);
    expect((await h.call(path, 'PUT', a.writeToken, body)).status).toBe(200);
    const read = await (await h.call(path)).json();
    expect(read).toEqual({ revision: 1, snapshot: { score: 10 }, expiresAt: a.expiresAt });
    expect(JSON.stringify(read)).not.toContain(a.writeToken);
    expect(JSON.stringify(read)).not.toContain('tokenHash');
  });

  it('accepts only one concurrent update and rejects stale replay', async () => {
    const h = harness();
    const a = await h.create();
    const path = `/v2/rooms/${a.room}`;
    const write = () => h.call(path, 'PUT', a.writeToken, { expectedRevision: 0, snapshot: { score: 1 } });
    const responses = await Promise.all([write(), write()]);
    expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await write()).status).toBe(409);
  });

  it('enforces a write rate and revokes the room without waiting for that rate', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const h = harness();
    const a = await h.create();
    const path = `/v2/rooms/${a.room}`;
    expect((await h.call(path, 'PUT', a.writeToken, { expectedRevision: 0, snapshot: {} })).status).toBe(200);
    expect((await h.call(path, 'PUT', a.writeToken, { expectedRevision: 1, snapshot: {} })).status).toBe(429);
    const socket = { send: vi.fn(), close: vi.fn() };
    h.rooms.get(a.room)!.sockets.push(socket as unknown as WebSocket);
    expect((await h.call(path, 'DELETE', a.writeToken, { expectedRevision: 1 })).status).toBe(200);
    expect(socket.close).toHaveBeenCalledWith(1000, 'Room closed');
    expect((await h.call(path)).status).toBe(410);
    expect((await h.call(path, 'PUT', a.writeToken, { expectedRevision: 2, snapshot: {} })).status).toBe(410);
  });

  it('expires reads/writes and removes retained state and sockets via the alarm', async () => {
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const h = harness();
    const a = await h.create();
    const room = h.rooms.get(a.room)!;
    expect(room.store.alarmAt).toBe(a.expiresAt);
    const socket = { close: vi.fn() };
    room.sockets.push(socket as unknown as WebSocket);
    clock.mockReturnValue(a.expiresAt);
    expect((await h.call(`/v2/rooms/${a.room}`)).status).toBe(410);
    expect((await h.call(`/v2/rooms/${a.room}`, 'PUT', a.writeToken, { expectedRevision: 0, snapshot: {} })).status).toBe(410);
    await room.room.alarm();
    expect(socket.close).toHaveBeenCalledWith(1000, 'Room expired');
    expect(room.store.data.size).toBe(0);
  });

  it('rejects oversized and malformed bodies without replacing the last snapshot', async () => {
    const h = harness();
    const a = await h.create();
    const path = `/v2/rooms/${a.room}`;
    for (const body of [[], { expectedRevision: -1, snapshot: {} }, { expectedRevision: 0, snapshot: [] },
      { expectedRevision: 0, snapshot: { data: 'x'.repeat(200_000) } }]) {
      expect((await h.call(path, 'PUT', a.writeToken, body)).status).toBe(400);
    }
    expect(await (await h.call(path)).json()).toEqual({ revision: 0, snapshot: null, expiresAt: a.expiresAt });
  });

  it('reports storage failure as unavailable and rejects viewer socket writes', async () => {
    const h = harness();
    const a = await h.create();
    const r = h.rooms.get(a.room)!;
    const socket = { close: vi.fn() };
    r.room.webSocketMessage(socket as unknown as WebSocket);
    expect(socket.close).toHaveBeenCalledWith(1008, 'Read-only connection');
    vi.spyOn(r.store, 'get').mockRejectedValue(new Error('quota exhausted'));
    expect((await h.call(`/v2/rooms/${a.room}`)).status).toBe(503);
  });
});
