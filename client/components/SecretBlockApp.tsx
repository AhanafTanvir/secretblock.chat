'use client';

import { useState } from 'react';
import { useChat } from '@/hooks/useChat';
import { useLocation } from '@/hooks/useLocation';
import type { Tag } from '@/lib/types';
import { ChatScreen } from './ChatScreen';
import { Landing } from './Landing';

export function SecretBlockApp() {
  const chat = useChat();
  const location = useLocation();
  const [tags, setTags] = useState<Tag[]>([]);

  // Nobody enters the queue without sharing a location first.
  const start = async () => {
    const position = await location.request();
    if (position) chat.findNeighbor(position, tags);
  };
  const next = async () => {
    const position = await location.requestQuick();
    if (position) chat.findNeighbor(position);
    else chat.leave(); // back to the lobby, which explains the problem
  };

  const leave = () => {
    location.cancel();
    chat.leave();
  };

  if (chat.state.status === 'idle') {
    return (
      <Landing
        online={chat.state.online}
        connected={chat.state.connected}
        blockedUntil={chat.state.blockedUntil}
        tags={tags}
        onTagsChange={setTags}
        locating={location.requesting}
        locationProblem={location.problem}
        onDismissProblem={location.cancel}
        onStart={start}
      />
    );
  }
  return <ChatScreen chat={chat} tags={tags} onNext={next} onLeave={leave} />;
}
