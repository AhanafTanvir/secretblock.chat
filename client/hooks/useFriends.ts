import { useCallback, useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import type { ToastMessage } from '@/components/Toast';
import type { Avatar, Friend, FriendAck, FriendError, ServerToClientEvents } from '@/lib/types';
import type { useAuth } from './useAuth';
import type { ChatSocket } from './useChat';

const ACK_TIMEOUT_MS = 8000;
const AVATAR_SAVE_DELAY_MS = 600;

const ERROR_TEXT: Record<FriendError, string> = {
  SIGN_IN_REQUIRED: 'Still signing you in. Try again in a moment.',
  NOT_MATCHED: 'Your neighbor already left.',
  ALREADY_FRIENDS: 'You’re already friends with this neighbor.',
  DECLINED: 'They passed on your request this time.',
  SAME_ACCOUNT: 'You’re both signed in to the same account.',
  OFFLINE: 'Your friend just went offline.',
  EXPIRED: 'That’s no longer available.',
  RATE_LIMITED: 'Slow down a little and try again.',
  UNAVAILABLE: 'Couldn’t save that. Please try again.',
};
const NO_ANSWER = 'No answer from the server. Please try again.';

export type SentStatus = 'sending' | 'sent' | 'waiting_for_guest' | 'declined' | 'friends';

interface UseFriendsOptions {
  socket: ChatSocket | null;
  connected: boolean;
  auth: ReturnType<typeof useAuth>;
  expectFriend: (friendId: string | null) => void;
  notify: (toast: ToastMessage) => void;
}

/**
 * The signed-in side of the app: account, friends, requests and invites.
 * Requests carry their room id, so one from an earlier chat never shows up in
 * the next.
 */
export function useFriends({ socket, connected, auth, expectFriend, notify }: UseFriendsOptions) {
  const { uid, getToken, tokenUidRef } = auth;
  const [account, setAccount] = useState<{ avatar: Avatar } | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  /** Room in which the neighbor asked to be friends. */
  const [receivedIn, setReceivedIn] = useState<string | null>(null);
  const [sent, setSent] = useState<{ roomId: string; status: SentStatus } | null>(null);
  const [invite, setInvite] = useState<{ friendId: string; avatar: Avatar } | null>(null);
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const outgoingRef = useRef<string | null>(null);
  const avatarTimer = useRef<number | undefined>(undefined);

  const trackOutgoing = useCallback((friendId: string | null) => {
    outgoingRef.current = friendId;
    setOutgoing(friendId);
  }, []);

  // The connection carries a token when it opens; this covers signing in or
  // out afterwards, which must not interrupt a chat.
  useEffect(() => {
    if (!socket || !connected || tokenUidRef.current === uid) return;
    let active = true;
    void getToken().then((token) => {
      if (active && (token || uid === null)) socket.emit('session:authenticate', { token });
    });
    return () => {
      active = false;
    };
  }, [socket, connected, uid, getToken, tokenUidRef]);

  useEffect(() => {
    if (!socket) return;
    const handlers: Partial<ServerToClientEvents> & { disconnect: () => void } = {
      disconnect: () => {
        setInvite(null);
        trackOutgoing(null);
      },
      'session:account': ({ account: next, failed }) => {
        setAccount(next);
        if (!next) {
          setFriends([]);
          setInvite(null);
          trackOutgoing(null);
        }
        if (failed) {
          notify({ text: 'Friends aren’t available right now. You can still chat as a guest.' });
        }
      },
      'friends:list': setFriends,
      friend_request_received: ({ roomId }) => setReceivedIn(roomId),
      friend_request_updated: ({ roomId, status }) => {
        if (status === 'cancelled') return setReceivedIn(null);
        setSent({ roomId, status });
        notify({
          text:
            status === 'sent'
              ? 'They signed in. Waiting for their answer…'
              : ERROR_TEXT.DECLINED,
        });
      },
      friend_request_accepted: ({ roomId }) => {
        setReceivedIn(null);
        setSent({ roomId, status: 'friends' });
        notify({ text: 'You’re now Anonymous Friends! ❤️', celebrate: true });
      },
      'friends:invited': setInvite,
      'friends:invite-ended': ({ friendId, reason }) => {
        setInvite((current) => (current?.friendId === friendId ? null : current));
        if (outgoingRef.current !== friendId) return;
        trackOutgoing(null);
        expectFriend(null);
        if (reason === 'cancelled') return;
        notify({
          text:
            reason === 'declined'
              ? 'Your friend can’t chat right now.'
              : 'Your friend didn’t answer. Try again later.',
        });
      },
      'chat:matched': () => trackOutgoing(null),
    };
    const raw: Socket = socket as unknown as Socket;
    for (const [event, handler] of Object.entries(handlers)) raw.on(event, handler);
    return () => {
      for (const [event, handler] of Object.entries(handlers)) raw.off(event, handler);
    };
  }, [socket, expectFriend, notify, trackOutgoing]);

  useEffect(() => () => window.clearTimeout(avatarTimer.current), []);

  const sendRequest = useCallback(
    (roomId: string) => {
      if (!socket?.connected) return;
      setSent({ roomId, status: 'sending' });
      socket.timeout(ACK_TIMEOUT_MS).emit('send_friend_request', { roomId }, (error, result) => {
        if (!error && result.ok) {
          // An accepted request is announced by friend_request_accepted.
          if (result.status === 'accepted') return;
          setSent({ roomId, status: result.status });
          notify({
            text:
              result.status === 'sent'
                ? 'Friend request sent.'
                : 'Partner is in Guest Mode. Waiting for them to sign in…',
          });
          return;
        }
        const reason = error ? null : !result.ok ? result.error : null;
        setSent(
          reason === 'ALREADY_FRIENDS'
            ? { roomId, status: 'friends' }
            : reason === 'DECLINED'
              ? { roomId, status: 'declined' }
              : null,
        );
        notify({ text: reason ? ERROR_TEXT[reason] : NO_ANSWER });
      });
    },
    [socket, notify],
  );

  /** Explains a failed action; does nothing when it worked. */
  const explain = useCallback(
    (error: Error | null, result: FriendAck): boolean => {
      if (!error && result.ok) return false;
      notify({ text: !error && !result.ok ? ERROR_TEXT[result.error] : NO_ANSWER });
      return true;
    },
    [notify],
  );

  const respondToRequest = useCallback(
    (roomId: string, accept: boolean) => {
      if (!socket?.connected) return;
      if (!accept) setReceivedIn(null);
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit('respond_friend_request', { roomId, accept }, (error, result) => {
          if (accept) explain(error, result);
        });
    },
    [socket, explain],
  );

  const inviteFriend = useCallback(
    (friendId: string) => {
      if (!socket?.connected) return;
      trackOutgoing(friendId);
      expectFriend(friendId);
      socket.timeout(ACK_TIMEOUT_MS).emit('friends:invite', { friendId }, (error, result) => {
        if (explain(error, result) && outgoingRef.current === friendId) {
          trackOutgoing(null);
          expectFriend(null);
        }
      });
    },
    [socket, expectFriend, explain, trackOutgoing],
  );

  const cancelInvite = useCallback(() => {
    trackOutgoing(null);
    expectFriend(null);
    socket?.emit('friends:cancel-invite');
  }, [socket, expectFriend, trackOutgoing]);

  const respondToInvite = useCallback(
    (friendId: string, accept: boolean) => {
      setInvite(null);
      if (!socket?.connected) return;
      if (accept) {
        trackOutgoing(null);
        expectFriend(friendId);
      }
      socket
        .timeout(ACK_TIMEOUT_MS)
        .emit('friends:respond-invite', { friendId, accept }, (error, result) => {
          if (accept && explain(error, result)) expectFriend(null);
        });
    },
    [socket, expectFriend, explain, trackOutgoing],
  );

  const removeFriend = useCallback(
    (friendId: string) => {
      socket?.timeout(ACK_TIMEOUT_MS).emit('friends:remove', { friendId }, explain);
    },
    [socket, explain],
  );

  /** Waits for a pause, so browsing through the pictures saves only once. */
  const saveAvatar = useCallback(
    (avatar: Avatar) => {
      window.clearTimeout(avatarTimer.current);
      avatarTimer.current = window.setTimeout(
        () => socket?.emit('profile:avatar', { avatar }),
        AVATAR_SAVE_DELAY_MS,
      );
    },
    [socket],
  );

  return {
    account,
    friends,
    receivedIn,
    sent,
    invite,
    outgoing,
    sendRequest,
    respondToRequest,
    inviteFriend,
    cancelInvite,
    respondToInvite,
    removeFriend,
    saveAvatar,
  };
}
