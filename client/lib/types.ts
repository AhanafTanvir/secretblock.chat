/** Keep in sync with server/src/types.ts */
export const TAGS = [
  'AIUB',
  'NSU',
  'IUB',
  'Block A-E',
  'Block F-L',
  'Hangout',
  'Study',
  'Late Night',
  'Tech',
] as const;

export type Tag = (typeof TAGS)[number];

export interface Coordinates {
  lat: number;
  lng: number;
}

/** Keys of the images in client/public/avatars. */
export const AVATARS = ['default', 'boy_22', 'girl_22', 'man_40', 'woman_40'] as const;

export type Avatar = (typeof AVATARS)[number];

export const REACTIONS = ['👍', '❤️', '😮', '😂', '😢'] as const;

export type Reaction = (typeof REACTIONS)[number];

export const MAX_MESSAGE_LENGTH = 1000;

export type MessageError =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'NOT_MATCHED'
  | 'RATE_LIMITED'
  | 'BLOCKED_LINK'
  | 'PROFANITY';

export type MessageAck = { ok: true; id: string; at: number } | { ok: false; error: MessageError };
export type ReportAck = { ok: boolean };

export interface ServerToClientEvents {
  'online:count': (count: number) => void;
  'chat:waiting': () => void;
  /** A search was refused because it carried no usable location. */
  'chat:location-required': () => void;
  'chat:matched': (payload: {
    roomId: string;
    sharedTags: Tag[];
    distance: string | null;
    /** The neighbor's chosen avatar. */
    avatar: Avatar;
  }) => void;
  'chat:message': (payload: { roomId: string; id: string; text: string; at: number }) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
  message_reaction_updated: (payload: {
    roomId: string;
    messageId: string;
    emoji: Reaction | null;
  }) => void;
  'chat:partner-left': (payload: { roomId: string }) => void;
  'session:blocked': (payload: { until: number }) => void;
}

export interface ClientToServerEvents {
  'chat:find': (payload: {
    tags: Tag[];
    leaveRoomId: string | null;
    location: Coordinates;
    avatar: Avatar;
  }) => void;
  'chat:leave': () => void;
  'chat:message': (
    payload: { roomId: string; text: string },
    ack: (result: MessageAck) => void,
  ) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
  message_reaction: (payload: {
    roomId: string;
    messageId: string;
    emoji: Reaction | null;
  }) => void;
  'chat:report': (payload: { roomId: string }, ack: (result: ReportAck) => void) => void;
}

/** idle: lobby. ended: the chat is over but its transcript is still on screen. */
export type ChatStatus = 'idle' | 'searching' | 'chatting' | 'ended';
export type EndReason = 'partner-left' | 'connection-lost' | 'reported';

export interface ChatMessage {
  /** Local id, stable from the moment the bubble appears. */
  id: string;
  /** Id shared with the neighbor; missing until the server accepts the message. */
  sharedId?: string;
  reactions: { me?: Reaction; neighbor?: Reaction };
  from: 'me' | 'neighbor';
  text: string;
  at: number;
  /** Set when the server refused the message or never answered. */
  error?: string;
}
