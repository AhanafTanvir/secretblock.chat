import { randomUUID } from 'node:crypto';
import type { Tag } from '../types';

export interface MatchUser {
  /** Socket id: unique per connection. */
  id: string;
  /** Browser session id: shared by every tab of the same person. */
  sessionId: string;
  tags: Tag[];
}

export interface Room {
  id: string;
  users: [string, string];
  sharedTags: Tag[];
  /** Set for a private chat between friends. */
  friendshipId: string | null;
}

interface Waiter extends MatchUser {
  /** True once this user accepts anyone (no tags, or the tag window elapsed). */
  flexible: boolean;
  timer: NodeJS.Timeout | null;
}

export interface MatchmakingOptions {
  tagMatchTimeoutMs: number;
  onMatch: (room: Room) => void;
  /** Extra veto on a pairing, e.g. one of them reported the other. */
  canPair?: (a: MatchUser, b: MatchUser) => boolean;
}

/**
 * In-memory matchmaking. A user is always in exactly one of three states:
 * idle, in `waitingQueue`, or in one of `activeRooms`.
 *
 * Two users may pair when they share a tag, or when at least one of them is
 * already willing to match anyone. Shared-tag candidates always win, then
 * whoever has waited longest.
 */
export class MatchmakingManager {
  /** Keyed by socket id (so duplicates are impossible) in arrival order. */
  private readonly waitingQueue = new Map<string, Waiter>();
  private readonly activeRooms = new Map<string, Room>();
  private readonly roomIdByUser = new Map<string, string>();

  constructor(private readonly options: MatchmakingOptions) {}

  /** Returns false when the user is already waiting or already in a room. */
  enqueue(user: MatchUser): boolean {
    if (this.waitingQueue.has(user.id) || this.roomIdByUser.has(user.id)) return false;

    const waiter: Waiter = { ...user, flexible: user.tags.length === 0, timer: null };
    this.waitingQueue.set(waiter.id, waiter);

    if (!this.tryMatch(waiter) && !waiter.flexible) {
      waiter.timer = setTimeout(() => {
        waiter.timer = null;
        waiter.flexible = true;
        this.tryMatch(waiter);
      }, this.options.tagMatchTimeoutMs);
    }
    return true;
  }

  /**
   * Opens a room for two friends, bypassing the queue and its vetoes.
   * Returns null when either of them is still in another room.
   */
  openPrivateRoom(userA: string, userB: string, friendshipId: string): Room | null {
    if (userA === userB || this.roomIdByUser.has(userA) || this.roomIdByUser.has(userB)) {
      return null;
    }
    return this.openRoom(userA, userB, [], friendshipId);
  }

  /**
   * Removes a user from the queue and from their room.
   * Returns the closed room and the abandoned partner, if there was one.
   */
  leave(userId: string): { roomId: string; partnerId: string } | null {
    this.dequeue(userId);

    const room = this.getRoom(userId);
    if (!room) return null;

    this.activeRooms.delete(room.id);
    for (const id of room.users) this.roomIdByUser.delete(id);
    return { roomId: room.id, partnerId: this.partnerOf(room, userId) };
  }

  getRoom(userId: string): Room | null {
    const roomId = this.roomIdByUser.get(userId);
    return roomId ? (this.activeRooms.get(roomId) ?? null) : null;
  }

  getPartnerId(userId: string): string | null {
    const room = this.getRoom(userId);
    return room ? this.partnerOf(room, userId) : null;
  }

  isWaiting(userId: string): boolean {
    return this.waitingQueue.has(userId);
  }

  get stats(): { waiting: number; rooms: number } {
    return { waiting: this.waitingQueue.size, rooms: this.activeRooms.size };
  }

  /** Clears every timer and all state. */
  dispose(): void {
    for (const id of [...this.waitingQueue.keys()]) this.dequeue(id);
    this.activeRooms.clear();
    this.roomIdByUser.clear();
  }

  private tryMatch(user: Waiter): boolean {
    let fallback: Waiter | null = null;

    for (const candidate of this.waitingQueue.values()) {
      if (!this.isEligible(user, candidate)) continue;
      if (sharedTags(user, candidate).length > 0) {
        this.openRoom(user.id, candidate.id, sharedTags(user, candidate), null);
        return true;
      }
      if (!fallback && (user.flexible || candidate.flexible)) fallback = candidate;
    }

    if (!fallback) return false;
    this.openRoom(user.id, fallback.id, [], null);
    return true;
  }

  private isEligible(a: Waiter, b: Waiter): boolean {
    if (a.id === b.id || a.sessionId === b.sessionId) return false;
    return this.options.canPair?.(a, b) ?? true;
  }

  private openRoom(a: string, b: string, tags: Tag[], friendshipId: string | null): Room {
    this.dequeue(a);
    this.dequeue(b);

    const room: Room = { id: randomUUID(), users: [a, b], sharedTags: tags, friendshipId };
    this.activeRooms.set(room.id, room);
    this.roomIdByUser.set(a, room.id);
    this.roomIdByUser.set(b, room.id);
    this.options.onMatch(room);
    return room;
  }

  private dequeue(userId: string): void {
    const waiter = this.waitingQueue.get(userId);
    if (!waiter) return;
    if (waiter.timer) clearTimeout(waiter.timer);
    waiter.timer = null;
    this.waitingQueue.delete(userId);
  }

  private partnerOf(room: Room, userId: string): string {
    return room.users[0] === userId ? room.users[1] : room.users[0];
  }
}

function sharedTags(a: MatchUser, b: MatchUser): Tag[] {
  return a.tags.filter((tag) => b.tags.includes(tag));
}
