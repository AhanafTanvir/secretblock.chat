import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io as connect, type Socket } from 'socket.io-client';
import { createChatApp, type ChatApp } from '../src/createServer';
import {
  REACTIONS,
  type ClientToServerEvents,
  type MessageAck,
  type ServerToClientEvents,
  type Tag,
} from '../src/types';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

const ORIGIN = 'http://localhost:3000';
let app: ChatApp;
let url: string;
let clients: Client[];
let counter = 0;

beforeEach(async () => {
  app = createChatApp({
    port: 0,
    clientOrigins: [ORIGIN],
    tagMatchTimeoutMs: 300,
    maxMessagesPerSecond: 2,
    reportThreshold: 3,
    ipReportThreshold: 10,
    blockDurationMs: 60_000,
    trustProxyHops: 0,
    firebaseServiceAccount: '',
  });
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
  url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
  clients = [];
});

afterEach(async () => {
  clients.forEach((c) => c.disconnect());
  await app.close();
});

function once<E extends keyof ServerToClientEvents>(
  client: Client,
  event: E,
): Promise<Parameters<ServerToClientEvents[E]>[0]> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 2000);
    (client as unknown as Socket).once(event as string, (value: Parameters<ServerToClientEvents[E]>[0]) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

function open(sessionId = `session-number-${++counter}`, origin = ORIGIN): Client {
  const client: Client = connect(url, {
    auth: { sessionId },
    transports: ['websocket'],
    extraHeaders: { origin },
    reconnection: false,
    forceNew: true,
  });
  clients.push(client);
  return client;
}

async function join(sessionId?: string): Promise<Client> {
  const client = open(sessionId);
  await new Promise<void>((resolve, reject) => {
    client.once('connect', resolve);
    client.once('connect_error', reject);
  });
  return client;
}

const HOME = { lat: 23.8155, lng: 90.4255 };
const find = (
  c: Client,
  tags: Tag[] = [],
  leaveRoomId: string | null = null,
  location = HOME,
) => c.emit('chat:find', { tags, leaveRoomId, location, avatar: 'default' });
const send = (c: Client, roomId: string, text: string) =>
  new Promise<MessageAck>((resolve) => c.emit('chat:message', { roomId, text }, resolve));

async function pair(a: Client, b: Client, tags: Tag[] = []) {
  const matched = Promise.all([once(a, 'chat:matched'), once(b, 'chat:matched')]);
  find(a, tags);
  find(b, tags);
  return (await matched)[0];
}

test('match, message, typing and partner-left flow', async () => {
  const [a, b] = [await join(), await join()];
  const room = await pair(a, b, ['AIUB']);
  assert.deepEqual(room.sharedTags, ['AIUB']);

  const [typing, message] = [once(b, 'chat:typing'), once(b, 'chat:message')];
  a.emit('chat:typing', { roomId: room.roomId, isTyping: true });
  assert.equal((await send(a, room.roomId, ' hi ')).ok, true);
  assert.equal((await typing).isTyping, true);
  assert.equal((await message).text, 'hi');

  const left = once(b, 'chat:partner-left');
  a.disconnect();
  assert.equal((await left).roomId, room.roomId);
  assert.deepEqual(app.services.matchmaking.stats, { waiting: 0, rooms: 0 });
  assert.deepEqual(await send(b, room.roomId, 'hello?'), { ok: false, error: 'NOT_MATCHED' });
});

test('server enforces rate limit and content filter', async () => {
  const [a, b] = [await join(), await join()];
  const { roomId } = await pair(a, b);
  const received: string[] = [];
  b.on('chat:message', (m) => received.push(m.text));
  const results = await Promise.all(['1', 'https://bit.ly/x', '3'].map((t) => send(a, roomId, t)));
  assert.equal(results[0]?.ok, true);
  assert.deepEqual(results[1], { ok: false, error: 'BLOCKED_LINK' });
  assert.deepEqual(results[2], { ok: false, error: 'RATE_LIMITED' });
  await sleep(50);
  assert.deepEqual(received, ['1']);
});

test('duplicate Next clicks do not close the newly matched room', async () => {
  const [a, b, c] = [await join(), await join(), await join()];
  const first = await pair(a, b);
  find(c);
  await once(c, 'chat:waiting');
  const next = once(a, 'chat:matched');
  find(a, [], first.roomId);
  find(a, [], first.roomId);
  find(a, [], first.roomId);
  const second = await next;
  await sleep(50);
  assert.equal(app.services.matchmaking.getRoom(a.id!)?.id, second.roomId);
  assert.equal(app.services.matchmaking.stats.rooms, 1);
});

test('tabs sharing a session count once and never match', async () => {
  const [a, b] = [await join('shared-session-id'), await join('shared-session-id')];
  assert.equal(await once(b, 'online:count'), 1);
  find(a);
  find(b);
  await sleep(100);
  assert.deepEqual(app.services.matchmaking.stats, { waiting: 2, rooms: 0 });
});

test('three reporters block a session, even after it left the chat', async () => {
  const bad = await join('troll-session-id-1');
  const blocked = once(bad, 'session:blocked');
  for (let i = 0; i < 3; i++) {
    const reporter = await join();
    const { roomId } = await pair(bad, reporter);
    const left = once(reporter, 'chat:partner-left');
    bad.emit('chat:leave');
    await left;
    const report = () =>
      new Promise<{ ok: boolean }>((resolve) => reporter.emit('chat:report', { roomId }, resolve));
    assert.deepEqual(await report(), { ok: true });
    assert.deepEqual(await report(), { ok: false });
  }
  assert.ok((await blocked).until > Date.now());
  await assert.rejects(join('troll-session-id-1'), /BLOCKED/);
});

test('a match reveals approximate distance and never coordinates', async () => {
  const [a, b] = [await join(), await join()];
  const seen: unknown[] = [];
  for (const c of [a, b]) c.onAny((...args) => seen.push(args));
  const matched = Promise.all([once(a, 'chat:matched'), once(b, 'chat:matched')]);
  find(a);
  find(b, [], null, { lat: HOME.lat + 0.003, lng: HOME.lng }); // 334 m north
  for (const { distance } of await matched) assert.equal(distance, '~350m away');
  assert.doesNotMatch(JSON.stringify(seen), /23\.8|90\.4|"lat"|"lng"/);

  const onServer = app.io.sockets.sockets.get(a.id!)!;
  assert.ok(onServer.data.location);
  a.disconnect();
  await once(b, 'chat:partner-left');
  assert.equal(onServer.data.location, null);
});

test('searching without a valid location is refused', async () => {
  const a = await join();
  for (const location of [undefined, null, { lat: 'x', lng: 1 }, { lat: 200, lng: 1 }]) {
    const refused = once(a, 'chat:location-required');
    (a as unknown as Socket).emit('chat:find', { tags: [], leaveRoomId: null, location });
    await refused;
  }
  assert.deepEqual(app.services.matchmaking.stats, { waiting: 0, rooms: 0 });
});

test('reactions reach only the partner, for allowed emojis in the current room', async () => {
  const [a, b, outsider] = [await join(), await join(), await join()];
  const { roomId } = await pair(a, b);
  const incoming = once(b, 'chat:message');
  const ack = await send(a, roomId, 'hi');
  assert.ok(ack.ok);
  const messageId = ack.id;
  assert.equal((await incoming).id, messageId);

  const seen: unknown[] = [];
  a.on('message_reaction_updated', (r) => seen.push(r));
  const echoed: unknown[] = [];
  for (const c of [b, outsider]) c.on('message_reaction_updated', (r) => echoed.push(r));

  const raw = b as unknown as Socket;
  for (const emoji of [...REACTIONS, null]) raw.emit('message_reaction', { roomId, messageId, emoji });
  for (const bad of [
    { roomId, messageId, emoji: '🔥' },
    { roomId, messageId, emoji: '<b>' },
    { roomId, messageId },
    { roomId, messageId: 'x', emoji: '👍' },
    { roomId: 'other', messageId, emoji: '👍' },
  ]) {
    raw.emit('message_reaction', bad);
  }
  outsider.emit('message_reaction', { roomId, messageId, emoji: '👍' });
  await sleep(80);
  assert.deepEqual(seen, [...REACTIONS, null].map((emoji) => ({ roomId, messageId, emoji })));
  assert.deepEqual(echoed, []);
});

test('each side receives the other avatar, and unknown ones become default', async () => {
  const match = async (avatarA: unknown, avatarB: unknown) => {
    const pairOf = [await join(), await join()] as const;
    const matched = Promise.all(pairOf.map((c) => once(c, 'chat:matched')));
    [avatarA, avatarB].forEach((avatar, i) =>
      (pairOf[i] as unknown as Socket).emit('chat:find', {
        tags: [],
        leaveRoomId: null,
        location: HOME,
        avatar,
      }),
    );
    return (await matched).map((m) => m.avatar);
  };
  assert.deepEqual(await match('boy_22', 'woman_40'), ['woman_40', 'boy_22']);
  assert.deepEqual(await match('../../evil.png', undefined), ['default', 'default']);
});

test('malformed payloads and foreign origins are rejected safely', async () => {
  const a = await join();
  const raw = a as unknown as Socket;
  for (const event of ['chat:find', 'chat:message', 'chat:typing', 'chat:report', 'message_reaction']) {
    raw.emit(event);
    raw.emit(event, null);
    raw.emit(event, { tags: 'x', roomId: {}, text: 5 }, 'not-a-function');
  }
  await sleep(50);
  assert.equal(a.connected, true);

  const foreign = open(undefined, 'https://evil.example');
  await new Promise<void>((resolve) => foreign.once('connect_error', () => resolve()));
  assert.equal(foreign.connected, false);
});
