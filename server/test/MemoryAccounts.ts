import { friendshipId } from '../src/accounts/friendshipId';
import type { Account, AccountService, StoredFriend } from '../src/accounts/types';
import type { Avatar } from '../src/types';

/** Stands in for Firebase. Any token `user:<name>` signs in as that person. */
export class MemoryAccounts implements AccountService {
  readonly users = new Map<string, Avatar>();
  readonly friendships = new Map<string, [string, string]>();
  failWrites = false;

  async signIn(token: string): Promise<Account> {
    const name = /^user:(\w+)$/.exec(token)?.[1];
    if (!name) throw new Error('bad token');
    const userId = `anon-${name}`;
    if (!this.users.has(userId)) this.users.set(userId, 'default');
    return { userId, avatar: this.users.get(userId)! };
  }

  async saveAvatar(userId: string, avatar: Avatar): Promise<void> {
    this.users.set(userId, avatar);
  }

  async listFriends(userId: string): Promise<StoredFriend[]> {
    return [...this.friendships]
      .filter(([, pair]) => pair.includes(userId))
      .map(([id, [a, b]]) => {
        const other = a === userId ? b : a;
        return { friendshipId: id, userId: other, avatar: this.users.get(other) ?? 'default' };
      });
  }

  async addFriendship(a: string, b: string): Promise<void> {
    if (this.failWrites) throw new Error('offline');
    this.friendships.set(friendshipId(a, b), [a, b]);
  }

  async removeFriendship(id: string): Promise<void> {
    this.friendships.delete(id);
  }
}
