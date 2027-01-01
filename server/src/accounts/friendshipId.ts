import { createHash } from 'node:crypto';

/**
 * The same id for a pair in either order, so a friendship cannot be saved
 * twice. Hashed because clients see it and must not learn each other's anonId.
 */
export function friendshipId(userA: string, userB: string): string {
  const pair = [userA, userB].sort().join('|');
  return createHash('sha256').update(pair).digest('hex').slice(0, 40);
}
