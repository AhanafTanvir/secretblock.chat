import type { ReactNode } from 'react';
import type { useChat } from '@/hooks/useChat';
import type { SentStatus } from '@/hooks/useFriends';
import { useVisualViewport } from '@/hooks/useVisualViewport';
import type { EndReason, Tag } from '@/lib/types';
import { Aurora } from './Aurora';
import { ChatHeader } from './ChatHeader';
import { ChatInput } from './ChatInput';
import { MessageList } from './MessageList';

const END_TEXT: Record<EndReason, string> = {
  'partner-left': 'Your neighbor left the chat.',
  'connection-lost': 'Your connection dropped, so this chat ended.',
  reported: 'Thanks, report received. You won’t be matched with them again.',
};

interface ChatScreenProps {
  chat: ReturnType<typeof useChat>;
  tags: Tag[];
  onNext: () => void;
  onLeave: () => void;
  addFriend: { status: SentStatus | 'none'; onClick: () => void } | null;
  /** Requests from others, shown under the header. */
  banner: ReactNode;
}

export function ChatScreen({ chat, tags, onNext, onLeave, addFriend, banner }: ChatScreenProps) {
  const { state, report, sendMessage, setTyping, react } = chat;
  const { status, endReason } = state;
  const chatting = status === 'chatting';
  useVisualViewport();

  return (
    <div className="chat-viewport overflow-hidden">
      <Aurora variant="chat" />

      <main className="absolute inset-0">
        {status === 'searching' ? (
          <SearchingView tags={tags} connected={state.connected} />
        ) : (
          <MessageList
            messages={state.messages}
            sharedTags={state.sharedTags}
            neighborTyping={state.neighborTyping}
            canReact={chatting}
            onReact={react}
          >
            {endReason && (
              <div
                role="status"
                className="glass-card mt-3 flex w-full max-w-sm animate-enter flex-col items-center gap-4 self-center rounded-3xl p-5 text-center"
              >
                <p className="text-body text-pretty">{END_TEXT[endReason]}</p>
                <button
                  type="button"
                  onClick={onNext}
                  className="flame cta w-full rounded-full px-6 py-3 text-body font-semibold transition-transform duration-200 ease-spring hover:scale-[1.03] active:scale-[0.97]"
                >
                  Find another neighbor
                </button>
              </div>
            )}
          </MessageList>
        )}
      </main>

      <div className="absolute inset-x-0 top-0 z-20 mx-auto w-full max-w-2xl px-4 pt-[max(1rem,env(safe-area-inset-top))]">
        <ChatHeader
          status={status}
          connected={state.connected}
          avatar={state.neighborAvatar}
          distance={state.distance}
          withFriend={state.withFriend}
          addFriend={chatting && !state.withFriend ? addFriend : null}
          canReport={chatting || endReason === 'partner-left'}
          onReport={report}
          onNext={onNext}
          onLeave={onLeave}
        />
        {banner && <div className="mx-auto mt-2 max-w-md">{banner}</div>}
      </div>

      <div className="absolute inset-x-0 bottom-0 z-20 mx-auto w-full max-w-2xl px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <ChatInput
          disabled={!chatting}
          placeholder={
            chatting
              ? 'Message neighbor...'
              : status === 'searching'
                ? 'Waiting for a neighbor...'
                : 'This chat has ended'
          }
          onSend={sendMessage}
          onTyping={setTyping}
        />
      </div>
    </div>
  );
}

function SearchingView({ tags, connected }: { tags: Tag[]; connected: boolean }) {
  return (
    <div
      role="status"
      className="flex h-full flex-col items-center justify-center gap-16 px-8 text-center"
    >
      <div className="relative flex size-24 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-4 animate-radar rounded-full border border-flame bg-flame/15 opacity-0" />
        <span className="absolute inset-4 animate-radar rounded-full border border-ember bg-ember/10 opacity-0 [animation-delay:1s]" />
        <span className="absolute inset-4 animate-radar rounded-full border border-coral bg-coral/10 opacity-0 [animation-delay:2s]" />
        <span className="flame relative size-16 animate-heartbeat rounded-full border border-white/20 shadow-[0_0_44px_rgb(253_41_123/0.55),inset_0_1px_2px_rgb(255_255_255/0.4)]" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-display text-headline font-semibold">
          {connected ? 'Finding a neighbor' : 'Reconnecting'}
        </p>
        <p className="max-w-72 text-body text-pretty text-muted">
          {tags.length > 0
            ? `Checking ${tags.join(', ')} first, then anyone who’s up.`
            : 'You’ll be matched with whoever’s up.'}
        </p>
      </div>
    </div>
  );
}
