import { friendshipId } from '../accounts/friendshipId';
import type { Account, AccountService, StoredFriend } from '../accounts/types';
import type { MatchmakingManager } from '../matchmaking/MatchmakingManager';
import { RateLimiter } from '../moderation/RateLimiter';
import type {
  Avatar,
  ChatServer,
  ChatSocket,
  Friend,
  FriendAck,
  FriendRequestAck,
  InviteEndReason,
} from '../types';
import { asRecord, parseAvatar, replyTo } from '../utils/payload';

const INVITE_TTL_MS = 45_000;
const MAX_TOKEN_LENGTH = 4096;
const MAX_ACTIONS_PER_MINUTE = 20;
const MAX_SIGN_INS_PER_MINUTE = 10;

interface OnlineUser {
  avatar: Avatar;
  /** Keyed by friendship id. */
  friends: Map<string, StoredFriend>;
}

/** At most one per room; a declined one is kept so it cannot be repeated. */
interface FriendRequest {
  fromSocketId: string;
  fromUserId: string;
  state: 'pending' | 'saving' | 'declined';
}

interface Invite {
  friendshipId: string;
  fromUserId: string;
  toUserId: string;
  timer: NodeJS.Timeout;
}

interface FriendsHubOptions {
  io: ChatServer;
  matchmaking: MatchmakingManager;
  accounts: AccountService | null;
  /** Closes the user's current room, telling the partner. */
  leaveChat: (socketId: string) => void;
}

const userRoom = (userId: string): string => `user:${userId}`;

/**
 * Sign-in state of each connection, and everything between friends.
 *
 * Only friendships and avatars are saved (by the AccountService). Requests,
 * invites and presence live in memory. Clients never receive user ids.
 */
export class FriendsHub {
  /** Signed-in users with at least one open connection. */
  private readonly online = new Map<string, OnlineUser>();
  private readonly requests = new Map<string, FriendRequest>();
  /** Keyed by the inviter's socket id. */
  private readonly invites = new Map<string, Invite>();

  constructor(private readonly options: FriendsHubOptions) {}

  register(socket: ChatSocket): void {
    const actions = new RateLimiter(MAX_ACTIONS_PER_MINUTE, 60_000);
    const signIns = new RateLimiter(MAX_SIGN_INS_PER_MINUTE, 60_000);
    let attempt = 0;

    const authenticate = async (token: unknown): Promise<void> => {
      const current = ++attempt;
      if (typeof token !== 'string' || token === '') {
        return this.setAccount(socket, null, [], false);
      }
      try {
        const { accounts } = this.options;
        if (!accounts || token.length > MAX_TOKEN_LENGTH || !signIns.tryConsume()) {
          throw new Error('sign-in refused');
        }
        const account = await accounts.signIn(token);
        const friends = this.online.has(account.userId)
          ? []
          : await accounts.listFriends(account.userId);
        // A newer sign-in or sign-out, or a disconnect, overtook this one.
        if (current !== attempt || !socket.connected) return;
        this.setAccount(socket, account, friends, false);
      } catch (error) {
        logFailure('sign-in', error);
        if (current === attempt && socket.connected) this.setAccount(socket, null, [], true);
      }
    };

    // Everyone starts as a guest, so a slow sign-in never delays chatting.
    const initialToken: unknown = socket.handshake.auth.token;
    if (initialToken) void authenticate(initialToken);

    socket.on('session:authenticate', (payload: unknown) => {
      void authenticate(asRecord(payload).token);
    });

    socket.on('profile:avatar', (payload: unknown) => {
      if (actions.tryConsume()) void this.saveAvatar(socket, parseAvatar(asRecord(payload).avatar));
    });

    socket.on('send_friend_request', (payload: unknown, ack: unknown) => {
      const reply = replyTo<FriendRequestAck>(ack);
      if (!actions.tryConsume()) return reply({ ok: false, error: 'RATE_LIMITED' });
      void this.sendRequest(socket, asRecord(payload).roomId).then(reply);
    });

    socket.on('respond_friend_request', (payload: unknown, ack: unknown) => {
      const { roomId, accept } = asRecord(payload);
      void this.respondToRequest(socket, roomId, accept === true).then(replyTo<FriendAck>(ack));
    });

    socket.on('friends:invite', (payload: unknown, ack: unknown) => {
      const reply = replyTo<FriendAck>(ack);
      if (!actions.tryConsume()) return reply({ ok: false, error: 'RATE_LIMITED' });
      reply(this.invite(socket, asRecord(payload).friendId));
    });

    socket.on('friends:cancel-invite', () => this.cancelInvite(socket.id));

    socket.on('friends:respond-invite', (payload: unknown, ack: unknown) => {
      const { friendId, accept } = asRecord(payload);
      replyTo<FriendAck>(ack)(this.respondToInvite(socket, friendId, accept === true));
    });

    socket.on('friends:remove', (payload: unknown, ack: unknown) => {
      const { friendId } = asRecord(payload);
      const { userId } = socket.data;
      const friend = userId ? this.friendOf(userId, friendId) : undefined;
      const reply = replyTo<FriendAck>(ack);
      if (!userId || !friend) return reply({ ok: false, error: 'EXPIRED' });
      void this.unfriend(userId, friend.userId).then((ok) =>
        reply(ok ? { ok: true } : { ok: false, error: 'UNAVAILABLE' }),
      );
    });
  }

  /** Call when a room closes, whatever the reason. */
  onRoomClosed(roomId: string): void {
    this.requests.delete(roomId);
  }

  /** Call after the socket has closed. */
  onDisconnect(socket: ChatSocket): void {
    this.cancelInvite(socket.id);
    const { userId } = socket.data;
    socket.data.userId = null;
    if (userId) this.dropIfOffline(userId);
  }

  /** Withdraws an unanswered private chat invite. */
  cancelInvite(socketId: string): void {
    this.endInvite(socketId, 'cancelled');
  }

  /** Ends a friendship, if there is one. Returns false if that could not be saved. */
  async unfriend(userA: string, userB: string): Promise<boolean> {
    const id = friendshipId(userA, userB);
    try {
      await this.options.accounts?.removeFriendship(id);
    } catch (error) {
      logFailure('unfriend', error);
      return false;
    }
    for (const [socketId, invite] of this.invites) {
      if (invite.friendshipId === id) this.endInvite(socketId, 'cancelled');
    }
    for (const userId of [userA, userB]) {
      if (this.online.get(userId)?.friends.delete(id)) this.pushFriends(userId);
    }
    return true;
  }

  dispose(): void {
    for (const invite of this.invites.values()) clearTimeout(invite.timer);
    this.invites.clear();
    this.requests.clear();
    this.online.clear();
  }

  // --- Accounts and presence ---

  private setAccount(
    socket: ChatSocket,
    account: Account | null,
    friends: StoredFriend[],
    failed: boolean,
  ): void {
    const previous = socket.data.userId;
    const next = account?.userId ?? null;

    if (previous && previous !== next) {
      this.cancelInvite(socket.id);
      this.withdrawRequest(socket);
      void socket.leave(userRoom(previous));
      socket.data.userId = null;
      this.dropIfOffline(previous);
    }

    socket.data.userId = next;
    socket.data.isGuest = next === null;

    if (!account || !next) {
      socket.emit('session:account', { account: null, failed });
      return;
    }

    void socket.join(userRoom(next));
    let user = this.online.get(next);
    const cameOnline = !user;
    if (!user) {
      user = {
        avatar: account.avatar,
        friends: new Map(friends.map((friend) => [friend.friendshipId, friend])),
      };
      this.online.set(next, user);
    }
    socket.emit('session:account', { account: { avatar: user.avatar }, failed: false });
    socket.emit('friends:list', this.viewFriends(user));
    if (cameOnline) this.notifyFriends(user);
    if (previous !== next) {
      // Signing in mid-chat must not leave a report pointing at a guest.
      const reportable = this.roomWithPartner(socket)?.partner.data.lastPartner;
      if (reportable) reportable.userId = next;
      this.resumeRequest(socket);
    }
  }

  private dropIfOffline(userId: string): void {
    if (this.options.io.sockets.adapter.rooms.has(userRoom(userId))) return;
    const user = this.online.get(userId);
    if (!user) return;
    this.online.delete(userId);
    this.notifyFriends(user);
  }

  private async saveAvatar(socket: ChatSocket, avatar: Avatar): Promise<void> {
    const { userId } = socket.data;
    const user = userId ? this.online.get(userId) : undefined;
    if (!userId || !user || user.avatar === avatar) return;

    user.avatar = avatar;
    for (const { userId: friendUserId, friendshipId: id } of user.friends.values()) {
      const mirrored = this.online.get(friendUserId)?.friends.get(id);
      if (!mirrored) continue;
      mirrored.avatar = avatar;
      this.pushFriends(friendUserId);
    }
    try {
      await this.options.accounts?.saveAvatar(userId, avatar);
    } catch (error) {
      logFailure('save avatar', error);
    }
  }

  private viewFriends(user: OnlineUser): Friend[] {
    return [...user.friends.values()].map((friend) => this.viewFriend(friend));
  }

  private viewFriend(friend: StoredFriend): Friend {
    return {
      id: friend.friendshipId,
      avatar: friend.avatar,
      online: this.online.has(friend.userId),
    };
  }

  private pushFriends(userId: string): void {
    const user = this.online.get(userId);
    if (user) this.options.io.to(userRoom(userId)).emit('friends:list', this.viewFriends(user));
  }

  private notifyFriends(user: OnlineUser): void {
    for (const friend of user.friends.values()) this.pushFriends(friend.userId);
  }

  private friendOf(userId: string, id: unknown): StoredFriend | undefined {
    return typeof id === 'string' ? this.online.get(userId)?.friends.get(id) : undefined;
  }

  // --- Friend requests, inside a chat ---

  private async sendRequest(socket: ChatSocket, roomId: unknown): Promise<FriendRequestAck> {
    const { userId } = socket.data;
    if (!userId) return { ok: false, error: 'SIGN_IN_REQUIRED' };
    const found = this.roomWithPartner(socket, roomId);
    if (!found) return { ok: false, error: 'NOT_MATCHED' };

    const { room, partner } = found;
    const partnerUserId = partner.data.userId;
    if (partnerUserId === userId) return { ok: false, error: 'SAME_ACCOUNT' };
    if (partnerUserId && this.friendOf(userId, friendshipId(userId, partnerUserId))) {
      return { ok: false, error: 'ALREADY_FRIENDS' };
    }

    const existing = this.requests.get(room.id);
    if (existing?.fromSocketId === socket.id) {
      if (existing.state === 'declined') return { ok: false, error: 'DECLINED' };
      return { ok: true, status: partnerUserId ? 'sent' : 'waiting_for_guest' };
    }
    // They asked first, so asking back is a yes.
    if (existing && existing.state !== 'declined') {
      const result = await this.respondToRequest(socket, room.id, true);
      return result.ok ? { ok: true, status: 'accepted' } : result;
    }

    this.requests.set(room.id, { fromSocketId: socket.id, fromUserId: userId, state: 'pending' });
    partner.emit('friend_request_received', { roomId: room.id, needsSignIn: !partnerUserId });
    return { ok: true, status: partnerUserId ? 'sent' : 'waiting_for_guest' };
  }

  private async respondToRequest(
    socket: ChatSocket,
    roomId: unknown,
    accept: boolean,
  ): Promise<FriendAck> {
    const found = this.roomWithPartner(socket, roomId);
    const request = found && this.requests.get(found.room.id);
    if (!found || !request || request.fromSocketId === socket.id) {
      return { ok: false, error: 'EXPIRED' };
    }
    if (request.state !== 'pending') return { ok: false, error: 'EXPIRED' };

    const { room, partner } = found;
    if (!accept) {
      request.state = 'declined';
      partner.emit('friend_request_updated', { roomId: room.id, status: 'declined' });
      return { ok: true };
    }

    const { accounts } = this.options;
    const { userId } = socket.data;
    const otherId = request.fromUserId;
    if (!userId || !accounts) return { ok: false, error: 'SIGN_IN_REQUIRED' };
    if (userId === otherId) return { ok: false, error: 'SAME_ACCOUNT' };

    const avatars = {
      mine: this.online.get(userId)?.avatar ?? 'default',
      theirs: this.online.get(otherId)?.avatar ?? 'default',
    };
    request.state = 'saving';
    try {
      await accounts.addFriendship(userId, otherId);
    } catch (error) {
      logFailure('save friendship', error);
      request.state = 'pending';
      return { ok: false, error: 'UNAVAILABLE' };
    }
    this.requests.delete(room.id);

    const id = friendshipId(userId, otherId);
    const forMe = { friendshipId: id, userId: otherId, avatar: avatars.theirs };
    const forThem = { friendshipId: id, userId, avatar: avatars.mine };
    this.online.get(userId)?.friends.set(id, forMe);
    this.online.get(otherId)?.friends.set(id, forThem);
    this.pushFriends(userId);
    this.pushFriends(otherId);
    socket.emit('friend_request_accepted', { roomId: room.id, friend: this.viewFriend(forMe) });
    partner.emit('friend_request_accepted', { roomId: room.id, friend: this.viewFriend(forThem) });
    return { ok: true };
  }

  /** A guest who was asked has signed in, so both sides can move on. */
  private resumeRequest(socket: ChatSocket): void {
    const found = this.roomWithPartner(socket);
    const request = found && this.requests.get(found.room.id);
    if (!found || request?.state !== 'pending' || request.fromSocketId === socket.id) return;
    socket.emit('friend_request_received', { roomId: found.room.id, needsSignIn: false });
    found.partner.emit('friend_request_updated', { roomId: found.room.id, status: 'sent' });
  }

  /** The sender signed out before getting an answer. */
  private withdrawRequest(socket: ChatSocket): void {
    const found = this.roomWithPartner(socket);
    const request = found && this.requests.get(found.room.id);
    if (!found || request?.state !== 'pending' || request.fromSocketId !== socket.id) return;
    this.requests.delete(found.room.id);
    found.partner.emit('friend_request_updated', { roomId: found.room.id, status: 'cancelled' });
  }

  private roomWithPartner(socket: ChatSocket, roomId?: unknown) {
    const { io, matchmaking } = this.options;
    const room = matchmaking.getRoom(socket.id);
    const partner = io.sockets.sockets.get(matchmaking.getPartnerId(socket.id) ?? '');
    if (!room || !partner || (roomId !== undefined && room.id !== roomId)) return null;
    return { room, partner };
  }

  // --- Private chats between friends ---

  private invite(socket: ChatSocket, friendId: unknown): FriendAck {
    const { io, matchmaking } = this.options;
    const { userId } = socket.data;
    if (!userId) return { ok: false, error: 'SIGN_IN_REQUIRED' };
    const friend = this.friendOf(userId, friendId);
    // Invites come from the lobby: nobody is pulled out of a chat by surprise.
    if (!friend || matchmaking.getRoom(socket.id)) return { ok: false, error: 'EXPIRED' };
    if (!this.online.has(friend.userId)) return { ok: false, error: 'OFFLINE' };

    // They already invited me, so start right away.
    if (this.findInvite(friend.friendshipId, userId)) {
      return this.respondToInvite(socket, friend.friendshipId, true);
    }

    this.cancelInvite(socket.id);
    const timer = setTimeout(() => this.endInvite(socket.id, 'expired'), INVITE_TTL_MS);
    this.invites.set(socket.id, {
      friendshipId: friend.friendshipId,
      fromUserId: userId,
      toUserId: friend.userId,
      timer,
    });
    io.to(userRoom(friend.userId)).emit('friends:invited', {
      friendId: friend.friendshipId,
      avatar: this.online.get(userId)?.avatar ?? 'default',
    });
    return { ok: true };
  }

  private respondToInvite(socket: ChatSocket, friendId: unknown, accept: boolean): FriendAck {
    const { matchmaking, leaveChat } = this.options;
    const { userId } = socket.data;
    const inviterId = userId ? this.findInvite(friendId, userId) : undefined;
    const invite = inviterId ? this.invites.get(inviterId) : undefined;
    if (!inviterId || !invite) return { ok: false, error: 'EXPIRED' };

    if (!accept) {
      this.endInvite(inviterId, 'declined');
      return { ok: true };
    }
    this.endInvite(inviterId, 'cancelled', { notifyInviter: false });
    this.cancelInvite(socket.id);
    leaveChat(socket.id);
    const room = matchmaking.openPrivateRoom(socket.id, inviterId, invite.friendshipId);
    return room ? { ok: true } : { ok: false, error: 'EXPIRED' };
  }

  private findInvite(id: unknown, toUserId: string): string | undefined {
    for (const [socketId, invite] of this.invites) {
      if (invite.friendshipId === id && invite.toUserId === toUserId) return socketId;
    }
    return undefined;
  }

  private endInvite(
    inviterId: string,
    reason: InviteEndReason,
    { notifyInviter = true } = {},
  ): void {
    const invite = this.invites.get(inviterId);
    if (!invite) return;
    clearTimeout(invite.timer);
    this.invites.delete(inviterId);

    const ended = { friendId: invite.friendshipId, reason };
    // Dismisses the invite on every device of the person invited.
    this.options.io.to(userRoom(invite.toUserId)).emit('friends:invite-ended', ended);
    if (notifyInviter) this.options.io.to(inviterId).emit('friends:invite-ended', ended);
  }
}

/** Error codes only: messages could carry tokens or account details. */
function logFailure(action: string, error: unknown): void {
  const code = (error as { code?: unknown } | null)?.code;
  console.error(JSON.stringify({ event: 'account-error', action, code: code ?? 'unknown' }));
}
