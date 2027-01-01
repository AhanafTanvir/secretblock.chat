import {
  Flag,
  Hourglass,
  SkipForward,
  UserCheck,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SentStatus } from '@/hooks/useFriends';
import type { Avatar, ChatStatus } from '@/lib/types';
import { NeighborOrb } from './NeighborOrb';

const CONFIRM_WINDOW_MS = 3000;

type HeaderAction = 'report' | 'skip' | 'disconnect';

const ADD_FRIEND: Record<SentStatus | 'none', { icon: LucideIcon; label: string }> = {
  none: { icon: UserPlus, label: 'Add Friend' },
  sending: { icon: Hourglass, label: 'Sending friend request' },
  sent: { icon: Hourglass, label: 'Friend request sent' },
  waiting_for_guest: { icon: Hourglass, label: 'Waiting for partner to sign in' },
  declined: { icon: UserPlus, label: 'They passed on your friend request' },
  friends: { icon: UserCheck, label: 'You are friends' },
};

interface ChatHeaderProps {
  status: ChatStatus;
  connected: boolean;
  avatar: Avatar;
  distance: string | null;
  withFriend: boolean;
  /** Null hides the Add Friend button. */
  addFriend: { status: SentStatus | 'none'; onClick: () => void } | null;
  canReport: boolean;
  onReport: () => void;
  onNext: () => void;
  onLeave: () => void;
}

export function ChatHeader({
  status,
  connected,
  avatar,
  distance,
  withFriend,
  addFriend,
  canReport,
  onReport,
  onNext,
  onLeave,
}: ChatHeaderProps) {
  const [armed, setArmed] = useState<HeaderAction | null>(null);
  const armedRef = useRef<HeaderAction | null>(null);
  const timerRef = useRef<number | undefined>(undefined);

  const arm = useCallback((action: HeaderAction | null) => {
    window.clearTimeout(timerRef.current);
    armedRef.current = action;
    setArmed(action);
    if (action) timerRef.current = window.setTimeout(() => arm(null), CONFIRM_WINDOW_MS);
  }, []);

  const press = useCallback(
    (action: HeaderAction) => {
      // Reports always confirm; skip and disconnect only while someone is there.
      const needsConfirm = action === 'report' || status === 'chatting';
      if (needsConfirm && armedRef.current !== action) return arm(action);
      arm(null);
      if (action === 'report') onReport();
      else if (action === 'skip') onNext();
      else onLeave();
    },
    [arm, onLeave, onNext, onReport, status],
  );

  // A confirmation armed in one chat must not carry over to the next state.
  useEffect(() => {
    arm(null);
    return () => window.clearTimeout(timerRef.current);
  }, [arm, status]);

  useEffect(() => {
    if (status !== 'chatting' && status !== 'ended') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.repeat || event.isComposing) return;
      event.preventDefault();
      press('skip');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [press, status]);

  const chatting = status === 'chatting';
  const searching = status === 'searching';
  const subtitle = searching
    ? connected
      ? 'Looking around Bashundhara R/A'
      : 'Reconnecting…'
    : chatting
      ? withFriend
        ? 'Private chat'
        : (distance ?? 'Bashundhara R/A')
      : 'Chat ended';

  return (
    <header className="glass-bar flex items-center justify-between gap-1.5 rounded-full px-2.5 py-2 sm:gap-2 sm:px-3">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <NeighborOrb state={chatting ? 'live' : searching ? 'searching' : 'offline'} avatar={avatar} />
        <div className="flex min-w-0 flex-col">
          <h1 className="truncate font-display text-headline font-semibold">
            {searching ? 'Finding…' : withFriend ? 'Your friend' : 'Anonymous'}
          </h1>
          <span className="truncate text-caption font-medium text-muted max-[389px]:text-[11px] max-[389px]:tracking-normal">
            {/* Phones need the room for the distance; the green dot shows online */}
            {chatting && <span className="max-sm:sr-only">Online now • </span>}
            {subtitle}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
        {addFriend && (
          <AddFriendButton
            {...ADD_FRIEND[addFriend.status]}
            disabled={addFriend.status !== 'none'}
            // Makes room for "Really?" on phones
            className={armed ? 'max-sm:hidden' : ''}
            onClick={addFriend.onClick}
          />
        )}
        {canReport && (
          <HeaderButton
            icon={Flag}
            label="Report neighbor"
            title="Report"
            armed={armed === 'report'}
            onClick={() => press('report')}
          />
        )}
        {!searching && (
          <HeaderButton
            icon={SkipForward}
            label="Skip to next neighbor"
            title="Next / Skip (Esc)"
            armed={armed === 'skip'}
            onClick={() => press('skip')}
          />
        )}
        <HeaderButton
          icon={X}
          label={searching ? 'Cancel search' : 'Disconnect and go back'}
          title={searching ? 'Cancel' : 'Disconnect'}
          armed={armed === 'disconnect'}
          onClick={() => press('disconnect')}
        />
      </div>
    </header>
  );
}

interface AddFriendButtonProps {
  icon: LucideIcon;
  label: string;
  disabled: boolean;
  className: string;
  onClick: () => void;
}

function AddFriendButton({ icon: Icon, label, disabled, className, onClick }: AddFriendButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`inline-flex size-9 items-center justify-center rounded-full transition max-[389px]:size-8 duration-200 ease-spring ${className} ${
        disabled
          ? 'border border-flame/40 bg-flame/10 text-accent'
          : 'flame border border-white/20 shadow-[0_0_16px_rgb(253_41_123/0.45)] hover:scale-110 active:scale-95'
      }`}
    >
      <Icon className="size-4" strokeWidth={2} aria-hidden="true" />
    </button>
  );
}

interface HeaderButtonProps {
  icon: LucideIcon;
  label: string;
  title: string;
  armed: boolean;
  onClick: () => void;
}

function HeaderButton({ icon: Icon, label, title, armed, onClick }: HeaderButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={armed ? `Really? Press again to confirm: ${label}` : label}
      className={`inline-flex h-9 items-center justify-center rounded-full border transition max-[389px]:h-8 duration-200 ease-spring hover:scale-105 active:scale-95 ${
        armed
          ? 'flame border-white/20 px-3 text-label font-semibold shadow-[0_0_18px_rgb(253_41_123/0.45)]'
          : 'w-9 max-[389px]:w-8 border-edge bg-ink/60 text-fg/75 hover:border-flame/40 hover:bg-flame/8 dark:text-muted dark:hover:border-flame/50 dark:hover:bg-flame/15 hover:text-accent'
      }`}
    >
      {armed ? 'Really?' : <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
}
