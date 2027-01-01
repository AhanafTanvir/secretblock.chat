import type { Avatar } from '../types';

/** An account as the rest of the server sees it: no name, phone, email or photo. */
export interface Account {
  /** Permanent random id (`anonId`), unrelated to the sign-in provider's id. */
  userId: string;
  avatar: Avatar;
}

export interface StoredFriend {
  friendshipId: string;
  userId: string;
  avatar: Avatar;
}

export interface AccountService {
  /** Verifies a sign-in token and returns its account, created on first use. */
  signIn(token: string): Promise<Account>;
  saveAvatar(userId: string, avatar: Avatar): Promise<void>;
  listFriends(userId: string): Promise<StoredFriend[]>;
  /** Saving the same pair twice keeps the first record. */
  addFriendship(userA: string, userB: string): Promise<void>;
  removeFriendship(friendshipId: string): Promise<void>;
}
