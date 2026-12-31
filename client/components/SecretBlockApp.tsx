'use client';

import { useState } from 'react';
import { useChat } from '@/hooks/useChat';
import { useLocation } from '@/hooks/useLocation';
import type { Avatar, Tag } from '@/lib/types';
import { ChatScreen } from './ChatScreen';
import { Landing } from './Landing';

export function SecretBlockApp() {
  const chat = useChat();
  const location = useLocation();
  const [tags, setTags] = useState<Tag[]>([]);
  const [avatar, setAvatar] = useState<Avatar>('default');

  // Nobody enters the queue without sharing a location first.
  const start = async () => {
    const position = await location.request();
    if (position) chat.findNeighbor(position, { tags, avatar });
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
        avatar={avatar}
        onAvatarChange={setAvatar}
        locating={location.requesting}
        locationProblem={location.problem}
        onDismissProblem={location.cancel}
        onStart={start}
      />
    );
  }
  return <ChatScreen chat={chat} tags={tags} onNext={next} onLeave={leave} />;
}
