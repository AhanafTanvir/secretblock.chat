import { Flag, SkipForward, X, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChatStatus, Tag } from '@/lib/types';
import { NeighborOrb } from './NeighborOrb';

const CONFIRM_WINDOW_MS = 3000;
/** Longer text than this needs the whole status line on a phone. */
const LONG_DISTANCE = 15;

type HeaderAction = 'report' | 'skip' | 'disconnect';

interface ChatHeaderProps {
  status: ChatStatus;
  connected: boolean;
  sharedTags: Tag[];
  distance: string | null;
  canReport: boolean;
  onReport: () => void;
  onNext: () => void;
  onLeave: () => void;
}

export function ChatHeader({
  status,
  connected,
  sharedTags,
  distance,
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
      ? (distance ?? 'Bashundhara R/A')
      : 'Chat ended';

  return (
    <header className="glass-bar flex items-center justify-between gap-2 rounded-full px-3 py-2">
      <div className="flex min-w-0 items-center gap-3">
        <NeighborOrb state={chatting ? 'live' : searching ? 'searching' : 'offline'} />
        <div className="flex min-w-0 flex-col">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="truncate font-display text-headline font-semibold">
              {searching ? 'Finding…' : 'Neighbor'}
            </h1>
            {chatting && sharedTags.length > 0 && (
              <span
                className={`truncate rounded-full border border-flame/25 bg-flame/8 dark:border-flame/40 dark:bg-flame/15 px-2 py-0.5 text-caption font-medium text-accent ${
                  armed ? 'max-sm:hidden' : ''
                }`}
              >
                <span className="max-sm:hidden">Matched on: </span>
                {sharedTags[0]}
                {sharedTags.length > 1 && ` +${sharedTags.length - 1}`}
              </span>
            )}
          </div>
          <span className="truncate text-caption font-medium text-muted">
            {/* On narrow phones the distance matters more; the green dot shows online */}
            {chatting && (
              <span className={armed || (distance && distance.length > LONG_DISTANCE)
                    ? 'max-sm:sr-only'
                    : 'max-[379px]:sr-only'}>
                Online<span className="max-sm:hidden"> now</span> •{' '}
              </span>
            )}
            {subtitle}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1">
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
      className={`inline-flex h-9 items-center justify-center rounded-full border transition duration-200 ease-spring hover:scale-105 active:scale-95 ${
        armed
          ? 'flame border-white/20 px-3 text-label font-semibold shadow-[0_0_18px_rgb(253_41_123/0.45)]'
          : 'w-9 border-edge bg-ink/60 text-fg/75 hover:border-flame/40 hover:bg-flame/8 dark:text-muted dark:hover:border-flame/50 dark:hover:bg-flame/15 hover:text-accent'
      }`}
    >
      {armed ? 'Really?' : <Icon className="size-4" strokeWidth={1.75} aria-hidden="true" />}
    </button>
  );
}
