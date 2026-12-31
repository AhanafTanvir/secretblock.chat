import type { DefaultEventsMap, Server, Socket } from 'socket.io';
import type { Coordinates } from './location/distance';

/** Keep in sync with client/lib/types.ts */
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
  /** `distance` is approximate text; coordinates are never sent to anyone. */
  'chat:matched': (payload: {
    roomId: string;
    sharedTags: Tag[];
    distance: string | null;
    /** The neighbor's chosen avatar. */
    avatar: Avatar;
  }) => void;
  'chat:message': (payload: { roomId: string; id: string; text: string; at: number }) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
  /** The partner set, replaced or (null) removed their reaction to a message. */
  message_reaction_updated: (payload: {
    roomId: string;
    messageId: string;
    emoji: Reaction | null;
  }) => void;
  'chat:partner-left': (payload: { roomId: string }) => void;
  'session:blocked': (payload: { until: number }) => void;
}

export interface ClientToServerEvents {
  /**
   * Start searching. `leaveRoomId` names the room the client believes it is
   * leaving, so a duplicate click can never tear down a room it has not seen.
   */
  'chat:find': (payload: {
    tags: Tag[];
    leaveRoomId: string | null;
    location: Coordinates;
    avatar: Avatar;
  }) => void;
  /** Stop searching and/or leave the current room. */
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

/** The most recent partner, kept so a user can still report someone who just left. */
export interface PartnerRef {
  roomId: string;
  sessionId: string;
  ip: string;
}

export interface SocketData {
  sessionId: string;
  ip: string;
  lastPartner: PartnerRef | null;
  /** Coarse, in memory only, and cleared on leave and disconnect. Never log this. */
  location: Coordinates | null;
  avatar: Avatar;
}

export type ChatServer = Server<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;
export type ChatSocket = Socket<
  ClientToServerEvents,
  ServerToClientEvents,
  DefaultEventsMap,
  SocketData
>;
