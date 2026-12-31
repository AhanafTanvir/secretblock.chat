'use client';

import { useState } from 'react';
import { useChat } from '@/hooks/useChat';
import type { Tag } from '@/lib/types';
import { ChatScreen } from './ChatScreen';
import { Landing } from './Landing';

export function SecretBlockApp() {
  const chat = useChat();
  const [tags, setTags] = useState<Tag[]>([]);

  if (chat.state.status === 'idle') {
    return (
      <Landing
        online={chat.state.online}
        connected={chat.state.connected}
        blockedUntil={chat.state.blockedUntil}
        tags={tags}
        onTagsChange={setTags}
        onStart={() => chat.findNeighbor(tags)}
      />
    );
  }
  return <ChatScreen chat={chat} tags={tags} />;
}
