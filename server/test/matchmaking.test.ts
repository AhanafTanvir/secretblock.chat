import assert from 'node:assert/strict';
import { beforeEach, mock, test } from 'node:test';
import { MatchmakingManager, type Room } from '../src/matchmaking/MatchmakingManager';
import type { Tag } from '../src/types';

let rooms: Room[];
let mm: MatchmakingManager;
const user = (id: string, tags: Tag[] = [], sessionId = `s-${id}`) => ({ id, sessionId, tags });

beforeEach(() => {
  mock.timers.reset();
  mock.timers.enable({ apis: ['setTimeout'] });
  rooms = [];
  mm = new MatchmakingManager({ tagMatchTimeoutMs: 3000, onMatch: (r) => rooms.push(r) });
});

test('untagged users match immediately', () => {
  mm.enqueue(user('a'));
  mm.enqueue(user('b'));
  assert.deepEqual(rooms[0]?.users, ['b', 'a']);
  assert.deepEqual(mm.stats, { waiting: 0, rooms: 1 });
});

test('a shared tag wins over someone who waited longer', () => {
  mm.enqueue(user('nsu', ['NSU']));
  mm.enqueue(user('aiub', ['AIUB', 'Tech']));
  mm.enqueue(user('c', ['AIUB']));
  assert.deepEqual(rooms[0]?.users, ['c', 'aiub']);
  assert.deepEqual(rooms[0]?.sharedTags, ['AIUB']);
});

test('different tags match only after 3 seconds', () => {
  mm.enqueue(user('a', ['NSU']));
  mm.enqueue(user('b', ['IUB']));
  mock.timers.tick(2999);
  assert.equal(rooms.length, 0);
  mock.timers.tick(1);
  assert.equal(rooms.length, 1);
  assert.deepEqual(rooms[0]?.sharedTags, []);
  mock.timers.tick(10_000);
  assert.equal(rooms.length, 1);
});

test('never matches a user with themselves, including across tabs', () => {
  mm.enqueue(user('tab1', [], 'same'));
  mm.enqueue(user('tab2', ['AIUB'], 'same'));
  mock.timers.tick(5000);
  assert.equal(rooms.length, 0);
});

test('rapid enqueue creates one queue entry', () => {
  assert.equal(mm.enqueue(user('a', ['AIUB'])), true);
  assert.equal(mm.enqueue(user('a', ['AIUB'])), false);
  assert.equal(mm.stats.waiting, 1);
});

test('leaving clears the queue, timers and both sides of a room', () => {
  mm.enqueue(user('a', ['AIUB']));
  mm.leave('a');
  mm.enqueue(user('b', ['NSU']));
  mock.timers.tick(5000);
  assert.equal(rooms.length, 0);

  mm.enqueue(user('c'));
  assert.equal(mm.leave('b')?.partnerId, 'c');
  assert.equal(mm.leave('c'), null);
  assert.deepEqual(mm.stats, { waiting: 0, rooms: 0 });
});

test('canPair vetoes a pairing', () => {
  mm = new MatchmakingManager({
    tagMatchTimeoutMs: 3000,
    onMatch: (r) => rooms.push(r),
    canPair: () => false,
  });
  mm.enqueue(user('a'));
  mm.enqueue(user('b'));
  assert.equal(rooms.length, 0);
});
