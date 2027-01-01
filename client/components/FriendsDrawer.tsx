import { LogOut, MessageCircle, UserMinus, Users, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AVATAR_SRC } from '@/lib/avatars';
import type { Friend } from '@/lib/types';
import { Overlay } from './Overlay';

const CONFIRM_WINDOW_MS = 3000;

interface FriendsDrawerProps {
  friends: Friend[];
  /** Friend who has been invited and has not answered yet. */
  waitingFor: string | null;
  onChat: (friendId: string) => void;
  onCancel: () => void;
  onRemove: (friendId: string) => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function FriendsDrawer({
  friends,
  waitingFor,
  onChat,
  onCancel,
  onRemove,
  onSignOut,
  onClose,
}: FriendsDrawerProps) {
  const sorted = [...friends].sort((a, b) => Number(b.online) - Number(a.online));
  return (
    <Overlay label="Friends" placement="side" onClose={onClose}>
      <header className="flex items-center justify-between px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4">
        <h2 className="font-display text-xl font-bold tracking-tight">Friends</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close friends"
          className="flex size-9 items-center justify-center rounded-full border border-edge bg-ink/60 text-muted transition duration-200 ease-spring hover:scale-105 hover:text-accent active:scale-95"
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </header>

      {sorted.length > 0 ? (
        <ul className="flex flex-1 flex-col gap-2 overflow-y-auto px-4 pb-4">
          {sorted.map((friend) => (
            <FriendRow
              key={friend.id}
              friend={friend}
              waiting={waitingFor === friend.id}
              onChat={() => onChat(friend.id)}
              onCancel={onCancel}
              onRemove={() => onRemove(friend.id)}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-10 text-center">
          <Users className="size-9 text-accent" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-body font-semibold">No friends yet</p>
          <p className="text-label text-pretty text-muted">
            Enjoying a chat? Tap Add Friend at the top before you leave.
          </p>
        </div>
      )}

      <footer className="flex flex-col gap-3 border-t border-edge px-5 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p className="text-caption font-medium text-pretty text-muted">
          Friends see only your avatar and when you’re online. Chats are never saved.
        </p>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 self-start rounded-full text-label font-medium text-muted transition-colors duration-150 hover:text-accent"
        >
          <LogOut className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Sign out
        </button>
      </footer>
    </Overlay>
  );
}

interface FriendRowProps {
  friend: Friend;
  waiting: boolean;
  onChat: () => void;
  onCancel: () => void;
  onRemove: () => void;
}

function FriendRow({ friend, waiting, onChat, onCancel, onRemove }: FriendRowProps) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = window.setTimeout(() => setConfirming(false), CONFIRM_WINDOW_MS);
    return () => window.clearTimeout(timer);
  }, [confirming]);

  return (
    <li className="flex items-center gap-3 rounded-3xl border border-edge-soft bg-surface/70 p-3">
      <span className="relative size-12 shrink-0">
        <img
          src={AVATAR_SRC[friend.avatar]}
          alt=""
          width={256}
          height={256}
          draggable={false}
          className={`size-full rounded-full object-cover transition duration-300 select-none ${
            friend.online ? '' : 'opacity-60 grayscale'
          }`}
        />
        <span
          aria-hidden="true"
          className={`absolute right-0 bottom-0 size-3 rounded-full ring-2 ring-bar ${
            friend.online ? 'bg-mint' : 'bg-muted'
          }`}
        />
      </span>
      <span className="min-w-0 flex-1 truncate text-label font-medium text-muted">
        {waiting ? 'Waiting for a reply…' : friend.online ? 'Online' : 'Offline'}
      </span>

      <button
        type="button"
        onClick={() => (confirming ? onRemove() : setConfirming(true))}
        aria-label={confirming ? 'Really? Press again to remove this friend' : 'Remove friend'}
        title="Remove friend"
        className={`inline-flex h-9 items-center justify-center rounded-full text-label font-semibold transition duration-200 ease-spring active:scale-95 ${
          confirming ? 'border border-flame/60 px-3 text-accent' : 'w-9 text-muted hover:text-accent'
        }`}
      >
        {confirming ? 'Remove?' : <UserMinus className="size-4" strokeWidth={1.75} aria-hidden="true" />}
      </button>
      {waiting ? (
        <button
          type="button"
          onClick={onCancel}
          className="h-9 rounded-full border border-edge bg-bar px-4 text-label font-semibold transition duration-200 ease-spring hover:text-accent active:scale-95"
        >
          Cancel
        </button>
      ) : (
        <button
          type="button"
          onClick={onChat}
          disabled={!friend.online}
          className="flame inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-4 text-label font-semibold transition duration-200 ease-spring enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-40 disabled:grayscale"
        >
          <MessageCircle className="size-4" strokeWidth={2} aria-hidden="true" />
          Chat
        </button>
      )}
    </li>
  );
}
