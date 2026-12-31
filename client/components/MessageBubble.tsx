import type { ChatMessage } from '@/lib/types';

const formatTime = (at: number): string =>
  new Date(at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

interface MessageBubbleProps {
  message: ChatMessage;
  /** False when the next bubble has the same sender and minute. */
  showTime: boolean;
}

export function MessageBubble({ message, showTime }: MessageBubbleProps) {
  const mine = message.from === 'me';
  return (
    <div
      className={`flex max-w-[82%] animate-pop flex-col gap-1 ${
        mine ? 'origin-bottom-right items-end self-end' : 'origin-bottom-left items-start self-start'
      }`}
    >
      <p
        dir="auto"
        className={`rounded-2xl px-4 py-3 text-body wrap-anywhere whitespace-pre-wrap ${
          mine
            ? 'flame rounded-br-sm font-medium shadow-[0_6px_22px_rgb(253_41_123/0.28)]'
            : 'rounded-bl-sm border border-edge-soft bg-surface text-fg'
        } ${message.error ? 'opacity-85 saturate-[0.3]' : ''}`}
      >
        <span className="sr-only">{mine ? 'You: ' : 'Neighbor: '}</span>
        {message.text}
      </p>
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
