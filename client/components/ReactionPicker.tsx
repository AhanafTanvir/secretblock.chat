import { useEffect, useRef } from 'react';
import { REACTIONS, type Reaction } from '@/lib/types';

export const REACTION_NAMES: Record<Reaction, string> = {
  '👍': 'Thumbs up',
  '❤️': 'Love',
  '😮': 'Wow',
  '😂': 'Laugh',
  '😢': 'Sad',
};

export interface PickerAnchor {
  messageId: string;
  /** Offset from the top of the conversation area, in pixels. */
  top: number;
  side: 'left' | 'right';
  /** Opened from the keyboard, so focus should move into the picker. */
  viaKeyboard: boolean;
}

interface ReactionPickerProps {
  anchor: PickerAnchor;
  current: Reaction | undefined;
  onPick: (emoji: Reaction | null) => void;
  onClose: () => void;
}

export function ReactionPicker({ anchor, current, onPick, onClose }: ReactionPickerProps) {
  const pickerRef = useRef<HTMLDivElement>(null);
  const { viaKeyboard } = anchor;

  useEffect(() => {
    const returnFocusTo = viaKeyboard ? (document.activeElement as HTMLElement | null) : null;
    if (viaKeyboard) pickerRef.current?.querySelector('button')?.focus();

    const onPointerDown = (event: PointerEvent) => {
      if (!pickerRef.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      // Esc also skips the neighbor; while the picker is open it only closes it.
      event.stopPropagation();
      event.preventDefault();
      onClose();
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown, true);
      returnFocusTo?.focus();
    };
  }, [onClose, viaKeyboard]);

  return (
    <div
      className="pointer-events-none absolute inset-x-0 z-10 mx-auto flex w-full max-w-2xl px-4"
      style={{ top: anchor.top, justifyContent: anchor.side === 'right' ? 'flex-end' : 'flex-start' }}
    >
      <div
        ref={pickerRef}
        role="group"
        aria-label="React to message"
        className={`glass-bar pointer-events-auto flex animate-pop items-center gap-0.5 rounded-full p-1 ${
          anchor.side === 'right' ? 'origin-bottom-right' : 'origin-bottom-left'
        }`}
      >
        {REACTIONS.map((emoji) => {
          const active = emoji === current;
          return (
            <button
              key={emoji}
              type="button"
              aria-label={REACTION_NAMES[emoji]}
              aria-pressed={active}
              // Keeps focus in the message input, and the phone keyboard open
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => onPick(active ? null : emoji)}
              className={`flex size-11 items-center justify-center rounded-full text-2xl transition duration-200 ease-spring select-none hover:scale-120 active:scale-95 ${
                active ? 'bg-flame/20 ring-1 ring-flame/50' : 'hover:bg-flame/10'
              }`}
            >
              {emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
}
