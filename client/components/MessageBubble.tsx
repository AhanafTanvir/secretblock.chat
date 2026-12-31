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
      className={`flex max-w-[82%] animate-enter flex-col gap-1 ${
        mine ? 'items-end self-end' : 'items-start self-start'
      }`}
    >
      <p
        dir="auto"
        className={`rounded-bubble px-4 py-3 text-body wrap-anywhere whitespace-pre-wrap ${
          mine
            ? 'rounded-br-lg border border-white/20 bg-linear-to-br from-primary to-iris text-white shadow-[0_8px_24px_rgb(99_102_241/0.3),inset_0_1px_0_rgb(255_255_255/0.28)]'
            : 'glass-bubble rounded-bl-lg'
        } ${message.error ? 'opacity-55' : ''}`}
      >
        <span className="sr-only">{mine ? 'You: ' : 'Neighbor: '}</span>
        {message.text}
      </p>
      {message.error ? (
        <span className="px-1 text-caption font-medium text-rose">{message.error}</span>
      ) : (
        showTime && (
          <time
            dateTime={new Date(message.at).toISOString()}
            className="px-1 text-caption font-medium text-silver tabular-nums"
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
