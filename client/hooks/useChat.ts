import { useCallback, useEffect, useReducer, useRef } from 'react';
import { io, type Socket } from 'socket.io-client';
import { createId, getSessionId } from '@/lib/session';
import type {
  ChatMessage,
  ChatStatus,
  ClientToServerEvents,
  Coordinates,
  EndReason,
  MessageError,
  ServerToClientEvents,
  Tag,
} from '@/lib/types';

const SERVER_URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';
const ACK_TIMEOUT_MS = 6000;
const TYPING_IDLE_MS = 1500;
const TYPING_REFRESH_MS = 2500;
/** Clears a stuck indicator if the "stopped typing" event never arrives. */
const TYPING_EXPIRY_MS = 5000;

const ERROR_TEXT: Record<MessageError, string> = {
  EMPTY: 'Not sent. The message was empty.',
  TOO_LONG: 'Not sent. That message is too long.',
  NOT_MATCHED: 'Not sent. Your neighbor already left.',
  RATE_LIMITED: 'Not sent. Slow down a little and try again.',
  BLOCKED_LINK: 'Not sent. That kind of link isn’t allowed here.',
  PROFANITY: 'Not sent. Please keep it friendly.',
};

type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

export interface ChatState {
  connected: boolean;
  blockedUntil: number | null;
  online: number | null;
  status: ChatStatus;
  sharedTags: Tag[];
  /** Approximate distance text from the server, e.g. "~350m away". */
  distance: string | null;
  messages: ChatMessage[];
  neighborTyping: boolean;
  endReason: EndReason | null;
}

const initialState: ChatState = {
  connected: false,
  blockedUntil: null,
  online: null,
  status: 'idle',
  sharedTags: [],
  distance: null,
  messages: [],
  neighborTyping: false,
  endReason: null,
};

const emptyChat = {
  sharedTags: [],
  distance: null,
  messages: [],
  neighborTyping: false,
  endReason: null,
};

type Action =
  | { type: 'connected' }
  | { type: 'disconnected' }
  | { type: 'blocked'; until: number }
  | { type: 'online'; count: number }
  | { type: 'searching' }
  | { type: 'idle' }
  | { type: 'matched'; sharedTags: Tag[]; distance: string | null }
  | { type: 'message'; message: ChatMessage }
  | { type: 'message-failed'; id: string; error: string }
  | { type: 'typing'; isTyping: boolean }
  | { type: 'ended'; reason: EndReason };

function reducer(state: ChatState, action: Action): ChatState {
  switch (action.type) {
    case 'connected':
      return { ...state, connected: true };
    case 'disconnected':
      return { ...state, connected: false, online: null };
    case 'blocked':
      return { ...initialState, blockedUntil: action.until };
    case 'online':
      return { ...state, online: action.count };
    case 'searching':
      return { ...state, ...emptyChat, status: 'searching' };
    case 'idle':
      return { ...state, ...emptyChat, status: 'idle' };
    case 'matched':
      return {
        ...state,
        ...emptyChat,
        status: 'chatting',
        sharedTags: action.sharedTags,
        distance: action.distance,
      };
    case 'message':
      return {
        ...state,
        messages: [...state.messages, action.message],
        neighborTyping: action.message.from === 'neighbor' ? false : state.neighborTyping,
      };
    case 'message-failed':
      return {
        ...state,
        messages: state.messages.map((message) =>
          message.id === action.id ? { ...message, error: action.error } : message,
        ),
      };
    case 'typing':
      return { ...state, neighborTyping: action.isTyping };
    case 'ended':
      return { ...state, status: 'ended', neighborTyping: false, endReason: action.reason };
  }
}

export function useChat() {
  const [state, dispatch] = useReducer(reducer, initialState);

  const socketRef = useRef<ChatSocket | null>(null);
  /** Room currently open on the server; null whenever there is no partner. */
  const roomIdRef = useRef<string | null>(null);
  /** Last room, kept so a neighbor who just left can still be reported. */
  const reportableRoomRef = useRef<string | null>(null);
  /** Room whose transcript is on screen, open or ended. */
  const viewedRoomRef = useRef<string | null>(null);
  /** True between asking for a match and getting one. */
  const searchingRef = useRef(false);
  const tagsRef = useRef<Tag[]>([]);
  /** Held only while in a search or chat, to resume after a network drop. */
  const locationRef = useRef<Coordinates | null>(null);
  const typingRef = useRef<{ sentAt: number; idleTimer: number | undefined }>({
    sentAt: 0,
    idleTimer: undefined,
  });

  const resetTyping = useCallback(() => {
    window.clearTimeout(typingRef.current.idleTimer);
    typingRef.current = { sentAt: 0, idleTimer: undefined };
  }, []);

  useEffect(() => {
    const socket: ChatSocket = io(SERVER_URL, {
      auth: { sessionId: getSessionId() },
      transports: ['websocket', 'polling'],
      reconnectionDelayMax: 4000,
    });
    socketRef.current = socket;
    let typingExpiry: number | undefined;
    let retryTimer: number | undefined;

    const block = (until: number) => {
      roomIdRef.current = null;
      searchingRef.current = false;
      dispatch({ type: 'blocked', until });
    };

    socket.on('connect', () => {
      dispatch({ type: 'connected' });
      // Resume a search interrupted by a network drop.
      if (searchingRef.current && locationRef.current) {
        socket.emit('chat:find', {
          tags: tagsRef.current,
          leaveRoomId: null,
          location: locationRef.current,
        });
      }
    });

    socket.on('connect_error', (error) => {
      const { data } = error as Error & { data?: { code?: string; until?: number } };
      if (data?.code === 'BLOCKED' && typeof data.until === 'number') block(data.until);
    });

    socket.on('disconnect', (reason) => {
      dispatch({ type: 'disconnected' });
      if (roomIdRef.current) {
        roomIdRef.current = null;
        reportableRoomRef.current = null;
        dispatch({ type: 'ended', reason: 'connection-lost' });
      }
      // Socket.io does not retry by itself after a server-side disconnect.
      // If this was a block, the retry is refused with BLOCKED and stops.
      if (reason === 'io server disconnect') {
        retryTimer = window.setTimeout(() => socket.connect(), 1500);
      }
    });

    socket.on('session:blocked', ({ until }) => block(until));
    socket.on('online:count', (count) => dispatch({ type: 'online', count }));

    socket.on('chat:waiting', () => {
      if (!searchingRef.current) return;
      roomIdRef.current = null;
      dispatch({ type: 'searching' });
    });

    socket.on('chat:location-required', () => {
      searchingRef.current = false;
      dispatch({ type: 'idle' });
    });

    socket.on('chat:matched', ({ roomId, sharedTags, distance }) => {
      // Cancelled while the match was in flight; the server is already closing it.
      if (!searchingRef.current) return;
      searchingRef.current = false;
      roomIdRef.current = roomId;
      reportableRoomRef.current = roomId;
      viewedRoomRef.current = roomId;
      dispatch({ type: 'matched', sharedTags, distance });
    });

    socket.on('chat:message', ({ roomId, id, text, at }) => {
      if (roomId !== roomIdRef.current) return;
      window.clearTimeout(typingExpiry);
      dispatch({ type: 'message', message: { id, from: 'neighbor', text, at } });
    });

    socket.on('chat:typing', ({ roomId, isTyping }) => {
      if (roomId !== roomIdRef.current) return;
      window.clearTimeout(typingExpiry);
      dispatch({ type: 'typing', isTyping });
      if (isTyping) {
        typingExpiry = window.setTimeout(
          () => dispatch({ type: 'typing', isTyping: false }),
          TYPING_EXPIRY_MS,
        );
      }
    });

    socket.on('chat:partner-left', ({ roomId }) => {
      if (roomId !== roomIdRef.current) return;
      roomIdRef.current = null;
      dispatch({ type: 'ended', reason: 'partner-left' });
    });

    return () => {
      window.clearTimeout(typingExpiry);
      window.clearTimeout(retryTimer);
      resetTyping();
      socket.removeAllListeners();
      socket.disconnect();
      socketRef.current = null;
    };
  }, [resetTyping]);

  /** Starts a search, leaving the current neighbor first if there is one. */
  const findNeighbor = useCallback(
    (location: Coordinates, tags?: Tag[]) => {
      if (searchingRef.current) return;
      locationRef.current = location;
      if (tags) tagsRef.current = tags;
      const leaveRoomId = roomIdRef.current;
      searchingRef.current = true;
      roomIdRef.current = null;
      reportableRoomRef.current = null;
      viewedRoomRef.current = null;
      resetTyping();
      dispatch({ type: 'searching' });
      // While offline, the connect handler sends this instead.
      if (socketRef.current?.connected) {
        socketRef.current.emit('chat:find', {
          tags: tagsRef.current,
          leaveRoomId,
          location,
        });
      }
    },
    [resetTyping],
  );

  const leave = useCallback(() => {
    locationRef.current = null;
    searchingRef.current = false;
    roomIdRef.current = null;
    reportableRoomRef.current = null;
    viewedRoomRef.current = null;
    resetTyping();
    if (socketRef.current?.connected) socketRef.current.emit('chat:leave');
    dispatch({ type: 'idle' });
  }, [resetTyping]);

  const report = useCallback(() => {
    const roomId = reportableRoomRef.current;
    const socket = socketRef.current;
    if (!roomId || !socket?.connected) return;
    reportableRoomRef.current = null;
    socket.timeout(ACK_TIMEOUT_MS).emit('chat:report', { roomId }, (error, result) => {
      // The user may have moved on to another chat or the lobby meanwhile.
      if (viewedRoomRef.current !== roomId) return;
      if (error || !result.ok) {
        reportableRoomRef.current = roomId; // allow another try
        return;
      }
      roomIdRef.current = null;
      dispatch({ type: 'ended', reason: 'reported' });
    });
  }, []);

  const setTyping = useCallback(
    (isTyping: boolean) => {
      const roomId = roomIdRef.current;
      const socket = socketRef.current;
      if (!roomId || !socket?.connected) return;
      const typing = typingRef.current;
      window.clearTimeout(typing.idleTimer);

      if (!isTyping) {
        if (typing.sentAt > 0) socket.emit('chat:typing', { roomId, isTyping: false });
        resetTyping();
        return;
      }
      if (Date.now() - typing.sentAt > TYPING_REFRESH_MS) {
        socket.emit('chat:typing', { roomId, isTyping: true });
        typing.sentAt = Date.now();
      }
      typing.idleTimer = window.setTimeout(() => {
        if (roomIdRef.current === roomId) socket.emit('chat:typing', { roomId, isTyping: false });
        resetTyping();
      }, TYPING_IDLE_MS);
    },
    [resetTyping],
  );

  /** Returns false when there is nobody to send to. */
  const sendMessage = useCallback(
    (rawText: string): boolean => {
      const text = rawText.trim();
      const roomId = roomIdRef.current;
      const socket = socketRef.current;
      if (!text || !roomId || !socket?.connected) return false;

      const id = createId();
      setTyping(false);
      dispatch({ type: 'message', message: { id, from: 'me', text, at: Date.now() } });
      socket.timeout(ACK_TIMEOUT_MS).emit('chat:message', { roomId, text }, (error, result) => {
        if (error) {
          dispatch({ type: 'message-failed', id, error: 'May not have been delivered.' });
        } else if (!result.ok) {
          dispatch({ type: 'message-failed', id, error: ERROR_TEXT[result.error] });
        }
      });
      return true;
    },
    [setTyping],
  );

  return { state, findNeighbor, leave, report, setTyping, sendMessage };
}
