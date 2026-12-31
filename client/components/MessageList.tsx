import { ArrowDown } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ChatMessage, Reaction, Tag } from '@/lib/types';
import { MessageBubble, sameGroup } from './MessageBubble';
import { ReactionPicker, type PickerAnchor } from './ReactionPicker';
import { TypingIndicator } from './TypingIndicator';

const NEAR_BOTTOM_PX = 120;
/** Picker height plus a small gap. */
const PICKER_SPACE_PX = 60;
/** Areas covered by the floating header and input bar. */
const HEADER_SPACE_PX = 84;
const INPUT_SPACE_PX = 84;

interface MessageListProps {
  messages: ChatMessage[];
  sharedTags: Tag[];
  neighborTyping: boolean;
  canReact: boolean;
  onReact: (sharedId: string, emoji: Reaction | null) => void;
  /** Shown after the last message, e.g. the end-of-chat notice. */
  children?: ReactNode;
}

export function MessageList({
  messages,
  sharedTags,
  neighborTyping,
  canReact,
  onReact,
  children,
}: MessageListProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const [hasUnseen, setHasUnseen] = useState(false);
  const [picker, setPicker] = useState<PickerAnchor | null>(null);
  const pickerOpenRef = useRef(false);
  const closePicker = useCallback(() => {
    pickerOpenRef.current = false;
    setPicker(null);
  }, []);
  const last = messages.at(-1);
  const lastId = last?.id;
  const lastIsMine = last?.from === 'me';
  const lastHasReaction = Boolean(last?.reactions.me || last?.reactions.neighbor);
  const ended = Boolean(children);

  const scrollToEnd = useCallback((behavior: ScrollBehavior) => {
    const scroller = scrollerRef.current;
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior });
  }, []);

  // Follow the conversation unless the reader has scrolled up.
  useEffect(() => {
    if (!lastId) return;
    // An arriving message must not move the page under someone picking a reaction.
    if (lastIsMine || (nearBottomRef.current && !pickerOpenRef.current)) scrollToEnd('smooth');
    else setHasUnseen(true);
  }, [lastId, lastIsMine, scrollToEnd]);

  useEffect(() => {
    if (pickerOpenRef.current || !nearBottomRef.current) return;
    if (neighborTyping || ended || lastHasReaction) scrollToEnd('smooth');
  }, [neighborTyping, ended, lastHasReaction, scrollToEnd]);

  // Catch up on anything that arrived while the picker held the page still.
  useEffect(() => {
    if (picker || !hasUnseen || !nearBottomRef.current) return;
    setHasUnseen(false);
    scrollToEnd('smooth');
  }, [picker, hasUnseen, scrollToEnd]);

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

  // Drawn outside the scroller, so it is never clipped or under the header.
  const openPicker = (message: ChatMessage, bubble: HTMLElement, viaKeyboard: boolean) => {
    const scroller = scrollerRef.current;
    if (!scroller || !message.sharedId) return;
    const area = scroller.getBoundingClientRect();
    const box = bubble.getBoundingClientRect();
    const above = box.top - area.top - PICKER_SPACE_PX;
    const below = box.bottom - area.top + 8;
    const lowest = area.height - INPUT_SPACE_PX - PICKER_SPACE_PX;
    pickerOpenRef.current = true;
    setPicker({
      messageId: message.sharedId,
      top: above >= HEADER_SPACE_PX ? Math.min(above, lowest) : Math.min(below, lowest),
      side: message.from === 'me' ? 'right' : 'left',
      viaKeyboard,
    });
  };
  const pickedMessage = picker && messages.find((m) => m.sharedId === picker.messageId);

  const onScroll = () => {
    closePicker();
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
              canReact={canReact && message.sharedId !== undefined}
              onReact={(emoji) => message.sharedId && onReact(message.sharedId, emoji)}
              onOpenPicker={(bubble, viaKeyboard) => openPicker(message, bubble, viaKeyboard)}
            />
          ))}
          {neighborTyping && <TypingIndicator />}
          {children}
        </div>
      </div>

      {canReact && picker && pickedMessage && (
        <ReactionPicker
          key={picker.messageId}
          anchor={picker}
          current={pickedMessage.reactions.me}
          onPick={(emoji) => {
            onReact(picker.messageId, emoji);
            closePicker();
          }}
          onClose={closePicker}
        />
      )}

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
