import { ArrowDown } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatMessage, Tag } from '@/lib/types';
import { MessageBubble, sameGroup } from './MessageBubble';
import { TypingIndicator } from './TypingIndicator';

const NEAR_BOTTOM_PX = 120;

interface MessageListProps {
  messages: ChatMessage[];
  sharedTags: Tag[];
  neighborTyping: boolean;
  /** Shown after the last message, e.g. the end-of-chat notice. */
  children?: ReactNode;
}

export function MessageList({ messages, sharedTags, neighborTyping, children }: MessageListProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [hasUnseen, setHasUnseen] = useState(false);
  const last = messages.at(-1);
  const ended = Boolean(children);

  const scrollToEnd = useCallback((behavior: ScrollBehavior) => {
    const scroller = scrollerRef.current;
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior });
  }, []);

  // Follow the conversation unless the reader has scrolled up.
  useEffect(() => {
    if (!last) return;
    if (last.from === 'me' || nearBottomRef.current) scrollToEnd('smooth');
    else setHasUnseen(true);
  }, [last, scrollToEnd]);

  useEffect(() => {
    if ((neighborTyping || ended) && nearBottomRef.current) scrollToEnd('smooth');
  }, [neighborTyping, ended, scrollToEnd]);

  // Keep the latest message visible when the keyboard opens.
  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const observer = new ResizeObserver(() => {
      if (nearBottomRef.current) scrollToEnd('auto');
    });
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [scrollToEnd]);

  const onScroll = () => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    nearBottomRef.current =
      scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < NEAR_BOTTOM_PX;
    if (nearBottomRef.current) setHasUnseen(false);
  };

  return (
    <>
      <div
        ref={scrollerRef}
        onScroll={onScroll}
        className="absolute inset-0 overflow-y-auto overscroll-contain [scrollbar-width:none]"
      >
        <div
          role="log"
          aria-label="Conversation"
          className="mx-auto flex min-h-full w-full max-w-2xl flex-col justify-end gap-3 px-4 pt-[calc(6.5rem+env(safe-area-inset-top))] pb-[calc(6rem+env(safe-area-inset-bottom))]"
        >
          <SystemNote>
            {sharedTags.length > 0
              ? `Matched on: ${sharedTags.join(', ')}`
              : 'You’re both anonymous • Say hi'}
          </SystemNote>
          {messages.map((message, index) => (
            <MessageBubble
              key={message.id}
              message={message}
              showTime={!sameGroup(message, messages[index + 1])}
            />
          ))}
          {neighborTyping && <TypingIndicator />}
          {children}
        </div>
      </div>

      {hasUnseen && (
        <button
          type="button"
          onClick={() => scrollToEnd('smooth')}
          className="flame cta absolute bottom-[calc(5.5rem+env(safe-area-inset-bottom))] left-1/2 z-10 inline-flex -translate-x-1/2 animate-pop items-center gap-1.5 rounded-full px-4 py-2 text-label font-semibold"
        >
          New message
          <ArrowDown className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </>
  );
}

function SystemNote({ children }: { children: ReactNode }) {
  return (
    <p className="mb-2 animate-enter self-center rounded-full border border-flame/20 bg-flame/8 dark:border-flame/25 dark:bg-flame/10 px-3 py-2 text-center text-caption font-medium text-accent">
      {children}
    </p>
  );
}
