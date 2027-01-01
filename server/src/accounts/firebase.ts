import { randomUUID } from 'node:crypto';
import { cert, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, Filter, getFirestore } from 'firebase-admin/firestore';
import type { AppConfig } from '../config';
import { AVATARS, type Avatar } from '../types';
import { friendshipId } from './friendshipId';
import type { AccountService, StoredFriend } from './types';

/**
 * Firestore layout:
 * - accounts/{firebase uid}: { anonId }   the only link to a sign-in
 * - users/{anonId}: { avatar, createdAt }
 * - friendships/{hash of the pair}: { userA_id, userB_id, createdAt }
 *
 * Names, emails, phone numbers and photos are never read or stored here.
 * Returns null when Firebase is not configured, which leaves Guest Mode only.
 */
export function createFirebaseAccounts(config: AppConfig): AccountService | null {
  const emulated =
    process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST;
  if (!config.firebaseServiceAccount && !emulated) return null;

  const app = initializeApp(
    config.firebaseServiceAccount
      ? { credential: cert(parseServiceAccount(config.firebaseServiceAccount)) }
      : { projectId: process.env.FIREBASE_PROJECT_ID || 'demo-secretblock' },
  );
  const auth = getAuth(app);
  const db = getFirestore(app);
  const accounts = db.collection('accounts');
  const users = db.collection('users');
  const friendships = db.collection('friendships');

  return {
    async signIn(token) {
      const { uid } = await auth.verifyIdToken(token);
      return db.runTransaction(async (transaction) => {
        const account = await transaction.get(accounts.doc(uid));
        if (account.exists) {
          const userId = account.get('anonId') as string;
          const user = await transaction.get(users.doc(userId));
          return { userId, avatar: toAvatar(user.get('avatar')) };
        }
        const userId = randomUUID();
        transaction.create(accounts.doc(uid), { anonId: userId });
        transaction.create(users.doc(userId), {
          avatar: 'default',
          createdAt: FieldValue.serverTimestamp(),
        });
        return { userId, avatar: 'default' as const };
      });
    },

    async saveAvatar(userId, avatar) {
      await users.doc(userId).update({ avatar });
    },

    async listFriends(userId) {
      const found = await friendships
        .where(
          Filter.or(Filter.where('userA_id', '==', userId), Filter.where('userB_id', '==', userId)),
        )
        .get();
      if (found.empty) return [];

      const friends = found.docs.map((doc) => ({
        friendshipId: doc.id,
        userId: (doc.get('userA_id') === userId
          ? doc.get('userB_id')
          : doc.get('userA_id')) as string,
      }));
      const profiles = await db.getAll(...friends.map((friend) => users.doc(friend.userId)));
      return friends.map(
        (friend, index): StoredFriend => ({
          ...friend,
          avatar: toAvatar(profiles[index]?.get('avatar')),
        }),
      );
    },

    async addFriendship(userA, userB) {
      const ref = friendships.doc(friendshipId(userA, userB));
      await db.runTransaction(async (transaction) => {
        if ((await transaction.get(ref)).exists) return;
        transaction.create(ref, {
          userA_id: userA,
          userB_id: userB,
          createdAt: FieldValue.serverTimestamp(),
        });
      });
    },

    async removeFriendship(id) {
      await friendships.doc(id).delete();
    },
  };
}

function toAvatar(value: unknown): Avatar {
  return AVATARS.find((avatar) => avatar === value) ?? 'default';
}

function parseServiceAccount(raw: string): ServiceAccount {
  try {
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    return JSON.parse(json) as ServiceAccount;
  } catch {
    // The original error quotes part of the key, so it must not be shown.
    throw new Error('FIREBASE_SERVICE_ACCOUNT is not valid JSON or base64-encoded JSON');
  }
}
