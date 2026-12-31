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
  'chat:find': (payload: { tags: Tag[]; leaveRoomId: string | null }) => void;
  'chat:leave': () => void;
  'chat:message': (
    payload: { roomId: string; text: string },
    ack: (result: MessageAck) => void,
  ) => void;
  'chat:typing': (payload: { roomId: string; isTyping: boolean }) => void;
  'chat:report': (payload: { roomId: string }, ack: (result: ReportAck) => void) => void;
}

/** idle: lobby. ended: the chat is over but its transcript is still on screen. */
export type ChatStatus = 'idle' | 'searching' | 'chatting' | 'ended';
export type EndReason = 'partner-left' | 'connection-lost' | 'reported';

export interface ChatMessage {
  id: string;
  from: 'me' | 'neighbor';
  text: string;
  at: number;
  /** Set when the server refused the message or never answered. */
  error?: string;
}
