import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { io as connect, type Socket } from 'socket.io-client';
import { createChatApp, type ChatApp } from '../src/createServer';
import type {
  ClientToServerEvents,
  FriendAck,
  FriendRequestAck,
  ServerToClientEvents,
} from '../src/types';
import { MemoryAccounts } from './MemoryAccounts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;
type Payload<E extends keyof ServerToClientEvents> = Parameters<ServerToClientEvents[E]>[0];

let app: ChatApp;
let accounts: MemoryAccounts;
let url: string;
let clients: Client[];
/** Everything the server ever sent, to check that nothing private leaks. */
let wire: string[];
let counter = 0;

beforeEach(async () => {
  accounts = new MemoryAccounts();
  app = createChatApp(
    {
      port: 0,
      clientOrigins: ['http://localhost:3000'],
      tagMatchTimeoutMs: 100,
      maxMessagesPerSecond: 2,
      reportThreshold: 3,
      ipReportThreshold: 0,
      blockDurationMs: 60_000,
      trustProxyHops: 0,
      firebaseServiceAccount: '',
    },
    accounts,
  );
  await new Promise<void>((resolve) => app.httpServer.listen(0, resolve));
  url = `http://localhost:${(app.httpServer.address() as AddressInfo).port}`;
  clients = [];
  wire = [];
});

afterEach(async () => {
  clients.forEach((client) => client.disconnect());
  await app.close();
  assert.ok(!wire.join('\n').includes('anon-'), 'a user id was sent to a client');
});

function next<E extends keyof ServerToClientEvents>(
  client: Client,
  event: E,
  accept: (payload: Payload<E>) => boolean = () => true,
): Promise<Payload<E>> {
  const raw: Socket = client as unknown as Socket;
  const name: string = event;
  return new Promise((resolve, reject) => {
    const listener = (payload: Payload<E>) => {
      if (!accept(payload)) return;
      clearTimeout(timer);
      raw.off(name, listener);
      resolve(payload);
    };
    const timer = setTimeout(() => reject(new Error(`timed out waiting for ${event}`)), 2000);
    raw.on(name, listener);
  });
}

async function join(name?: string): Promise<Client> {
  const client: Client = connect(url, {
    auth: { sessionId: `friend-session-${++counter}`, token: name ? `user:${name}` : null },
    transports: ['websocket'],
    reconnection: false,
    forceNew: true,
  });
  clients.push(client);
  client.onAny((event, payload) => wire.push(JSON.stringify([event, payload])));
  const ready = name
    ? next(client, 'friends:list')
    : new Promise<void>((resolve) => client.once('connect', resolve));
  await ready;
  return client;
}

const find = (client: Client) =>
  client.emit('chat:find', {
    tags: [],
    leaveRoomId: null,
    location: { lat: 23.8155, lng: 90.4255 },
    avatar: 'default',
  });

async function pair(a: Client, b: Client): Promise<string> {
  const matched = Promise.all([next(a, 'chat:matched'), next(b, 'chat:matched')]);
  find(a);
  find(b);
  return (await matched)[0].roomId;
}

const ask = (client: Client, roomId: string) =>
  new Promise<FriendRequestAck>((done) => client.emit('send_friend_request', { roomId }, done));
const answer = (client: Client, roomId: string, accept: boolean) =>
  new Promise<FriendAck>((done) =>
    client.emit('respond_friend_request', { roomId, accept }, done),
  );
const invite = (client: Client, friendId: string) =>
  new Promise<FriendAck>((done) => client.emit('friends:invite', { friendId }, done));
const answerInvite = (client: Client, friendId: string, accept: boolean) =>
  new Promise<FriendAck>((done) =>
    client.emit('friends:respond-invite', { friendId, accept }, done),
  );

async function befriend(a: Client, b: Client): Promise<string> {
  const roomId = await pair(a, b);
  await ask(a, roomId);
  const accepted = next(a, 'friend_request_accepted');
  assert.deepEqual(await answer(b, roomId, true), { ok: true });
  const { friend } = await accepted;
  const left = next(b, 'chat:partner-left');
  a.emit('chat:leave');
  await left;
  return friend.id;
}

test('two signed-in users become friends, once, and both lists update', async () => {
  const [a, b] = [await join('ann'), await join('bob')];
  const roomId = await pair(a, b);
  const received = next(b, 'friend_request_received');
  assert.deepEqual(await ask(a, roomId), { ok: true, status: 'sent' });
  assert.deepEqual(await received, { roomId, needsSignIn: false });

  const done = Promise.all(
    [a, b].flatMap((c) => [next(c, 'friend_request_accepted'), next(c, 'friends:list')]),
  );
  assert.deepEqual(await answer(b, roomId, true), { ok: true });
  const [, listA, , listB] = await done;
  assert.deepEqual(listA, listB);
  assert.deepEqual([...accounts.friendships.values()], [['anon-bob', 'anon-ann']]);
  assert.deepEqual(await ask(a, roomId), { ok: false, error: 'ALREADY_FRIENDS' });
});

test('guests cannot send or accept, and a guest can sign in mid-chat to accept', async () => {
  const [a, guest] = [await join('ann'), await join()];
  const roomId = await pair(a, guest);
  assert.deepEqual(await ask(guest, roomId), { ok: false, error: 'SIGN_IN_REQUIRED' });

  const received = next(guest, 'friend_request_received');
  assert.deepEqual(await ask(a, roomId), { ok: true, status: 'waiting_for_guest' });
  assert.equal((await received).needsSignIn, true);
  assert.deepEqual(await answer(guest, roomId, true), { ok: false, error: 'SIGN_IN_REQUIRED' });

  const [again, updated] = [
    next(guest, 'friend_request_received'),
    next(a, 'friend_request_updated'),
  ];
  guest.emit('session:authenticate', { token: 'user:gus' });
  assert.equal((await again).needsSignIn, false);
  assert.equal((await updated).status, 'sent');
  assert.equal(app.services.matchmaking.getRoom(guest.id!)?.id, roomId, 'the chat stayed open');
  assert.deepEqual(await answer(guest, roomId, true), { ok: true });
  assert.equal(accounts.friendships.size, 1);
});

test('declining tells the sender and stops repeats; asking back accepts', async () => {
  const [a, b] = [await join('ann'), await join('bob')];
  const roomId = await pair(a, b);
  await ask(a, roomId);
  const declined = next(a, 'friend_request_updated');
  await answer(b, roomId, false);
  assert.equal((await declined).status, 'declined');
  assert.deepEqual(await ask(a, roomId), { ok: false, error: 'DECLINED' });

  assert.deepEqual(await ask(b, roomId), { ok: true, status: 'sent' });
  assert.deepEqual(await ask(a, roomId), { ok: true, status: 'accepted' });
  assert.equal(accounts.friendships.size, 1);
});

test('requests are refused outside the room and after it closes', async () => {
  const [a, b, c] = [await join('ann'), await join('bob'), await join('cat')];
  const roomId = await pair(a, b);
  assert.deepEqual(await ask(c, roomId), { ok: false, error: 'NOT_MATCHED' });
  assert.deepEqual(await answer(a, roomId, true), { ok: false, error: 'EXPIRED' });
  await ask(a, roomId);
  assert.deepEqual(await answer(a, roomId, true), { ok: false, error: 'EXPIRED' });
  a.emit('chat:leave');
  await next(b, 'chat:partner-left');
  assert.deepEqual(await answer(b, roomId, true), { ok: false, error: 'EXPIRED' });
  assert.equal(accounts.friendships.size, 0);
});

test('a failed save keeps the request open for another try', async () => {
  const [a, b] = [await join('ann'), await join('bob')];
  const roomId = await pair(a, b);
  await ask(a, roomId);
  accounts.failWrites = true;
  assert.deepEqual(await answer(b, roomId, true), { ok: false, error: 'UNAVAILABLE' });
  accounts.failWrites = false;
  assert.deepEqual(await answer(b, roomId, true), { ok: true });
});

test('presence and avatar changes reach friends', async () => {
  const [a, b] = [await join('ann'), await join('bob')];
  await befriend(a, b);
  const avatar = next(b, 'friends:list', (list) => list[0]?.avatar === 'boy_22');
  a.emit('profile:avatar', { avatar: 'boy_22' });
  await avatar;
  assert.equal(accounts.users.get('anon-ann'), 'boy_22');

  const offline = next(b, 'friends:list', (list) => list[0]?.online === false);
  a.disconnect();
  await offline;
  const online = next(b, 'friends:list', (list) => list[0]?.online === true);
  await join('ann');
  assert.equal((await online)[0]?.avatar, 'boy_22');
});

test('friends can start a private chat, leaving the current one', async () => {
  const [a, b, c] = [await join('ann'), await join('bob'), await join()];
  const friendId = await befriend(a, b);
  const other = await pair(b, c);

  const invited = next(b, 'friends:invited');
  assert.deepEqual(await invite(a, friendId), { ok: true });
  assert.equal((await invited).friendId, friendId);

  const [left, matchedA, matchedB] = [
    next(c, 'chat:partner-left'),
    next(a, 'chat:matched'),
    next(b, 'chat:matched'),
  ];
  assert.deepEqual(await answerInvite(b, friendId, true), { ok: true });
  assert.equal((await left).roomId, other);
  const [roomA, roomB] = [await matchedA, await matchedB];
  assert.equal(roomA.roomId, roomB.roomId);
  assert.equal(roomA.friendId, friendId);
  assert.equal(roomA.distance, null);
});

test('invites end when declined, cancelled, or the inviter searches or leaves', async () => {
  const [a, b] = [await join('ann'), await join('bob')];
  const friendId = await befriend(a, b);

  await invite(a, friendId);
  const declined = next(a, 'friends:invite-ended');
  await answerInvite(b, friendId, false);
  assert.equal((await declined).reason, 'declined');

  for (const end of [
    () => a.emit('friends:cancel-invite'),
    () => find(a),
    () => a.disconnect(),
  ]) {
    await invite(a, friendId);
    const ended = next(b, 'friends:invite-ended');
    end();
    assert.equal((await ended).reason, 'cancelled');
    assert.deepEqual(await answerInvite(b, friendId, true), { ok: false, error: 'EXPIRED' });
    a.emit('chat:leave');
  }
  assert.deepEqual(await invite(b, friendId), { ok: false, error: 'OFFLINE' });
});

test('strangers cannot invite, and removing a friend works for both sides', async () => {
  const [a, b, c] = [await join('ann'), await join('bob'), await join('cat')];
  const friendId = await befriend(a, b);
  assert.deepEqual(await invite(c, friendId), { ok: false, error: 'EXPIRED' });
  assert.deepEqual(
    await new Promise((done) => c.emit('friends:remove', { friendId }, done)),
    { ok: false, error: 'EXPIRED' },
  );
  const gone = next(b, 'friends:list', (list) => list.length === 0);
  a.emit('friends:remove', { friendId }, () => undefined);
  await gone;
  assert.equal(accounts.friendships.size, 0);
});

test('reporting a friend ends the friendship, even if they signed in mid-chat', async () => {
  const [a, b] = [await join('ann'), await join()];
  const roomId = await pair(a, b);
  const signedIn = next(b, 'friends:list');
  b.emit('session:authenticate', { token: 'user:bob' });
  await signedIn;
  await ask(a, roomId);
  await answer(b, roomId, true);
  assert.equal(accounts.friendships.size, 1);

  const gone = next(b, 'friends:list', (list) => list.length === 0);
  a.emit('chat:report', { roomId }, () => undefined);
  await gone;
  assert.equal(accounts.friendships.size, 0);

  // New browser, same account: still kept apart.
  const again = await join('bob');
  a.emit('chat:leave');
  find(a);
  find(again);
  await sleep(200);
  assert.equal(app.services.matchmaking.stats.rooms, 0);
});

test('one account on two devices never matches itself', async () => {
  const [a, b] = [await join('ann'), await join('ann')];
  find(a);
  find(b);
  await sleep(200);
  assert.equal(app.services.matchmaking.stats.rooms, 0);
});

test('a bad token or sign-out leaves a working guest', async () => {
  const [a, b] = [await join('ann'), await join()];
  const failed = next(b, 'session:account');
  b.emit('session:authenticate', { token: 'forged' });
  assert.deepEqual(await failed, { account: null, failed: true });

  const roomId = await pair(a, b);
  await ask(a, roomId);
  const cancelled = next(b, 'friend_request_updated');
  a.emit('session:authenticate', { token: null });
  assert.equal((await cancelled).status, 'cancelled');
  assert.deepEqual(await ask(a, roomId), { ok: false, error: 'SIGN_IN_REQUIRED' });
  assert.equal(app.services.matchmaking.getRoom(a.id!)?.id, roomId);
});
