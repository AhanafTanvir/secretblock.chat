import type { DefaultEventsMap, Server, Socket } from 'socket.io';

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

export const MAX_MESSAGE_LENGTH = 1000;

export type MessageError =
  | 'EMPTY'
  | 'TOO_LONG'
  | 'NOT_MATCHED'
  | 'RATE_LIMITED'
  | 'BLOCKED_LINK'
  | 'PROFANITY';

export type MessageAck = { ok: true; at: number } | { ok: false; error: MessageError };
export type ReportAck = { ok: boolean };

export interface ServerToClientEvents {
  'online:count': (count: number) => void;
  'chat:waiting': () => void;
  'chat:matched': (payload: { roomId: string; sharedTags: Tag[] }) => void;
  'chat:message': (payload: { roomId: string; id: string; text: string; at: number }) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
  'chat:partner-left': (payload: { roomId: string }) => void;
  'session:blocked': (payload: { until: number }) => void;
}

export interface ClientToServerEvents {
  /**
   * Start searching. `leaveRoomId` names the room the client believes it is
   * leaving, so a duplicate click can never tear down a room it has not seen.
   */
  'chat:find': (payload: { tags: Tag[]; leaveRoomId: string | null }) => void;
  /** Stop searching and/or leave the current room. */
  'chat:leave': () => void;
  'chat:message': (
    payload: { roomId: string; text: string },
    ack: (result: MessageAck) => void,
  ) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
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
