import type { useChat } from '@/hooks/useChat';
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
}

export function ChatScreen({ chat, tags }: ChatScreenProps) {
  const { state, findNeighbor, leave, report, sendMessage, setTyping } = chat;
  const { status, endReason } = state;
  const chatting = status === 'chatting';
  useVisualViewport();

  const next = () => findNeighbor();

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
          >
            {endReason && (
              <div
                role="status"
                className="glass-card mt-3 flex w-full max-w-sm animate-enter flex-col items-center gap-4 self-center rounded-3xl p-5 text-center"
              >
                <p className="text-body text-pretty">{END_TEXT[endReason]}</p>
                <button
                  type="button"
                  onClick={next}
                  className="cta w-full rounded-full px-6 py-3 text-body font-semibold text-white transition-transform duration-150 ease-spring hover:scale-[1.02] active:scale-[0.98]"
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
          sharedTags={state.sharedTags}
          canReport={chatting || endReason === 'partner-left'}
          onReport={report}
          onNext={next}
          onLeave={leave}
        />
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
      className="flex h-full flex-col items-center justify-center gap-8 px-8 text-center"
    >
      <div className="relative flex size-24 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-3 animate-live rounded-full bg-iris/50" />
        <span className="absolute inset-3 animate-live rounded-full bg-violet/40 [animation-delay:1s]" />
        <span className="relative size-16 rounded-full border border-white/25 bg-linear-to-tr from-primary via-iris to-violet shadow-[0_0_40px_rgb(99_102_241/0.5),inset_0_1px_2px_rgb(255_255_255/0.45)]" />
      </div>
      <div className="flex flex-col gap-2">
        <p className="font-display text-headline font-semibold">
          {connected ? 'Finding a neighbor' : 'Reconnecting'}
        </p>
        <p className="max-w-72 text-body text-pretty text-silver">
          {tags.length > 0
            ? `Checking ${tags.join(', ')} first, then anyone who’s up.`
            : 'You’ll be matched with whoever’s up.'}
        </p>
      </div>
    </div>
  );
}
