import { SmilePlus } from 'lucide-react';
import { useRef } from 'react';
import { useTouchGestures } from '@/hooks/useTouchGestures';
import type { ChatMessage, Reaction } from '@/lib/types';
import { REACTION_NAMES } from './ReactionPicker';

const formatTime = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

interface MessageBubbleProps {
  message: ChatMessage;
  /** False when the next bubble has the same sender and minute. */
  showTime: boolean;
  canReact: boolean;
  onReact: (emoji: Reaction | null) => void;
  onOpenPicker: (bubble: HTMLElement, viaKeyboard: boolean) => void;
}

export function MessageBubble({
  message,
  showTime,
  canReact,
  onReact,
  onOpenPicker,
}: MessageBubbleProps) {
  const bubbleRef = useRef<HTMLParagraphElement>(null);
  const mine = message.from === 'me';
  const { me: myReaction, neighbor: theirReaction } = message.reactions;
  const badges = [...new Set([theirReaction, myReaction])].filter((r) => r !== undefined);

  const openPicker = (viaKeyboard: boolean) => {
    if (canReact && bubbleRef.current) onOpenPicker(bubbleRef.current, viaKeyboard);
  };
  const gestures = useTouchGestures({
    onLongPress: () => openPicker(false),
    onDoubleTap: () => {
      if (canReact) onReact(myReaction === '❤️' ? null : '❤️');
    },
  });

  return (
    <div
      className={`group flex max-w-[82%] animate-pop flex-col gap-1 ${
        mine ? 'origin-bottom-right items-end self-end' : 'origin-bottom-left items-start self-start'
      }`}
    >
      <div className={`relative max-w-full ${badges.length > 0 ? 'mb-3' : ''}`}>
        <p
          ref={bubbleRef}
          dir="auto"
          {...gestures}
          className={`touch-manipulation rounded-2xl px-4 py-3 text-body wrap-anywhere whitespace-pre-wrap pointer-coarse:select-none pointer-coarse:[-webkit-touch-callout:none] ${
            mine
              ? 'flame rounded-br-sm font-medium shadow-[0_6px_22px_rgb(253_41_123/0.28)]'
              : 'rounded-bl-sm border border-edge-soft bg-surface text-fg'
          } ${message.error ? 'opacity-85 saturate-[0.3]' : ''}`}
        >
          <span className="sr-only">{mine ? 'You: ' : 'Neighbor: '}</span>
          {message.text}
        </p>

        {canReact && (
          <button
            type="button"
            aria-label="Add reaction"
            onPointerDown={(event) => event.preventDefault()}
            // detail is 0 when a click comes from the keyboard
            onClick={(event) => openPicker(event.detail === 0)}
            className={`absolute top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-muted opacity-0 transition duration-150 group-hover:opacity-100 hover:scale-110 hover:bg-flame/10 hover:text-accent focus-visible:opacity-100 pointer-coarse:pointer-events-none ${
              mine ? 'right-full mr-1' : 'left-full ml-1'
            }`}
          >
            <SmilePlus className="size-4.5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        )}

        {badges.length > 0 && (
          <div className={`absolute -bottom-3 flex gap-1 ${mine ? 'left-1' : 'right-1'}`}>
            {badges.map((emoji) => {
              const isMine = emoji === myReaction;
              const both = isMine && emoji === theirReaction;
              const who = both ? 'you and neighbor' : isMine ? 'you' : 'neighbor';
              return (
                <button
                  key={emoji}
                  type="button"
                  disabled={!canReact}
                  aria-label={`${REACTION_NAMES[emoji]} from ${who}`}
                  aria-pressed={isMine}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => onReact(isMine ? null : emoji)}
                  className={`flex h-6 min-w-6 animate-pop items-center justify-center gap-0.5 rounded-full border bg-bar px-1 text-sm leading-none shadow-[0_0_12px_rgb(253_41_123/0.3)] select-none ${
                    isMine ? 'border-flame/60' : 'border-edge'
                  }`}
                >
                  {emoji}
                  {both && <span className="pr-0.5 text-caption font-semibold text-accent">2</span>}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {message.error ? (
        <span className="px-1 text-caption font-medium text-warn">{message.error}</span>
      ) : (
        showTime && (
          <time
            dateTime={new Date(message.at).toISOString()}
            className="px-1 text-caption font-medium text-muted tabular-nums"
          >
            {formatTime(message.at)}
          </time>
        )
      )}
    </div>
  );
}

export const sameGroup = (a: ChatMessage, b: ChatMessage | undefined): boolean =>
  b !== undefined && a.from === b.from && formatTime(a.at) === formatTime(b.at);
