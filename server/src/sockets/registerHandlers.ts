import { createHash, randomUUID } from 'node:crypto';
import type { AppConfig } from '../config';
import { formatDistance, haversineMeters, parseCoordinates } from '../location/distance';
import { MatchmakingManager } from '../matchmaking/MatchmakingManager';
import { checkContent } from '../moderation/contentFilter';
import { RateLimiter } from '../moderation/RateLimiter';
import { ReportStore } from '../moderation/ReportStore';
import { PresenceTracker } from '../presence/PresenceTracker';
import {
  AVATARS,
  MAX_MESSAGE_LENGTH,
  REACTIONS,
  TAGS,
  type Avatar,
  type ChatServer,
  type ChatSocket,
  type MessageAck,
  type PartnerRef,
  type Tag,
} from '../types';
import { resolveClientIp } from '../utils/clientIp';

/** Ceiling on all events from one socket, far above anything the UI produces. */
const MAX_EVENTS_PER_SECOND = 25;
const MESSAGE_ID_PATTERN = /^[0-9a-f-]{36}$/;
const SESSION_ID_PATTERN = /^[A-Za-z0-9-]{16,64}$/;

export interface ChatServices {
  matchmaking: MatchmakingManager;
  dispose: () => void;
}

export function registerHandlers(io: ChatServer, config: AppConfig): ChatServices {
  const reports = new ReportStore(config);
  const presence = new PresenceTracker((count) => io.emit('online:count', count));

  const matchmaking = new MatchmakingManager({
    tagMatchTimeoutMs: config.tagMatchTimeoutMs,
    canPair: (a, b) => reports.arePairable(a.sessionId, b.sessionId),
    onMatch: (room) => {
      const [a, b] = room.users.map((id) => io.sockets.sockets.get(id));
      if (a && b) {
        a.data.lastPartner = partnerRef(room.id, b);
        b.data.lastPartner = partnerRef(room.id, a);
      }
      // Measured once per match. Live updates would let someone fake their own
      // movements to home in on a neighbor.
      const distance =
        a?.data.location && b?.data.location
          ? formatDistance(haversineMeters(a.data.location, b.data.location))
          : null;
      const shared = { roomId: room.id, sharedTags: room.sharedTags, distance };
      a?.emit('chat:matched', { ...shared, avatar: b?.data.avatar ?? 'default' });
      b?.emit('chat:matched', { ...shared, avatar: a?.data.avatar ?? 'default' });
    },
  });

  function leaveChat(userId: string): void {
    const closed = matchmaking.leave(userId);
    if (closed) io.to(closed.partnerId).emit('chat:partner-left', { roomId: closed.roomId });
  }

  function disconnectBlocked(): void {
    for (const socket of io.sockets.sockets.values()) {
      const until = reports.blockedUntil(socket.data);
      if (until === null) continue;
      socket.emit('session:blocked', { until });
      socket.disconnect(true);
    }
  }

  io.use((socket, next) => {
    const requested: unknown = socket.handshake.auth.sessionId;
    socket.data.sessionId =
      typeof requested === 'string' && SESSION_ID_PATTERN.test(requested)
        ? requested
        : randomUUID();
    socket.data.ip = resolveClientIp(
      socket.handshake.headers,
      socket.handshake.address,
      config.trustProxyHops,
    );
    socket.data.lastPartner = null;
    socket.data.location = null;
    socket.data.avatar = 'default';

    const until = reports.blockedUntil(socket.data);
    if (until === null) return next();
    return next(Object.assign(new Error('BLOCKED'), { data: { code: 'BLOCKED', until } }));
  });

  io.on('connection', (socket) => {
    const messageLimiter = new RateLimiter(config.maxMessagesPerSecond, 1000);
    const eventLimiter = new RateLimiter(MAX_EVENTS_PER_SECOND, 1000);

    presence.add(socket.data.sessionId);
    socket.emit('online:count', presence.count);

    // Events past the ceiling are dropped before reaching any handler.
    socket.use((_event, next) => {
      if (eventLimiter.tryConsume()) next();
    });

    socket.on('chat:find', (payload: unknown) => {
      const { tags, leaveRoomId, location: rawLocation, avatar } = asRecord(payload);
      const location = parseCoordinates(rawLocation);
      if (!location) {
        socket.emit('chat:location-required');
        return;
      }
      const room = matchmaking.getRoom(socket.id);
      if (room) {
        // A stale or duplicate request must not close a newer room.
        if (room.id !== leaveRoomId) return;
        leaveChat(socket.id);
      }

      socket.data.location = location;
      socket.data.avatar = parseAvatar(avatar);
      matchmaking.enqueue({
        id: socket.id,
        sessionId: socket.data.sessionId,
        tags: parseTags(tags),
      });
      if (matchmaking.isWaiting(socket.id)) socket.emit('chat:waiting');
    });

    socket.on('chat:leave', () => {
      leaveChat(socket.id);
      socket.data.location = null;
    });

    socket.on('chat:message', (payload: unknown, ack: unknown) => {
      const reply = (result: MessageAck): void => {
        if (typeof ack === 'function') ack(result);
      };
      const { roomId, text: rawText } = asRecord(payload);
      const room = matchmaking.getRoom(socket.id);
      const partnerId = matchmaking.getPartnerId(socket.id);

      if (!room || !partnerId || room.id !== roomId) {
        return reply({ ok: false, error: 'NOT_MATCHED' });
      }
      if (!messageLimiter.tryConsume()) return reply({ ok: false, error: 'RATE_LIMITED' });

      const text = typeof rawText === 'string' ? rawText.trim() : '';
      if (!text) return reply({ ok: false, error: 'EMPTY' });
      if (text.length > MAX_MESSAGE_LENGTH) return reply({ ok: false, error: 'TOO_LONG' });

      const verdict = checkContent(text);
      if (!verdict.ok) return reply({ ok: false, error: verdict.reason });

      // Both sides get the same id, so reactions can refer to the message.
      const id = randomUUID();
      const at = Date.now();
      io.to(partnerId).emit('chat:message', { roomId: room.id, id, text, at });
      return reply({ ok: true, id, at });
    });

    socket.on('chat:typing', (payload: unknown) => {
      const { roomId, isTyping } = asRecord(payload);
      const room = matchmaking.getRoom(socket.id);
      const partnerId = matchmaking.getPartnerId(socket.id);
      if (!room || !partnerId || room.id !== roomId) return;
      io.to(partnerId).emit('chat:typing', { roomId: room.id, isTyping: isTyping === true });
    });

    // Relayed without being stored; the partner's client ignores unknown ids.
    socket.on('message_reaction', (payload: unknown) => {
      const { roomId, messageId, emoji } = asRecord(payload);
      const room = matchmaking.getRoom(socket.id);
      const partnerId = matchmaking.getPartnerId(socket.id);
      if (!room || !partnerId || room.id !== roomId) return;
      if (typeof messageId !== 'string' || !MESSAGE_ID_PATTERN.test(messageId)) return;

      const reaction = REACTIONS.find((allowed) => allowed === emoji) ?? null;
      if (reaction === null && emoji !== null) return;
      io.to(partnerId).emit('message_reaction_updated', {
        roomId: room.id,
        messageId,
        emoji: reaction,
      });
    });

    socket.on('chat:report', (payload: unknown, ack: unknown) => {
      const { roomId } = asRecord(payload);
      const target = socket.data.lastPartner;
      const accepted = target !== null && target.roomId === roomId;

      if (accepted) {
        socket.data.lastPartner = null; // one report per chat
        const outcome = reports.report(socket.data, target);
        logReport(socket, target, outcome);
        if (matchmaking.getRoom(socket.id)?.id === target.roomId) leaveChat(socket.id);
        if (outcome.sessionBlocked || outcome.ipBlocked) disconnectBlocked();
      }
      if (typeof ack === 'function') ack({ ok: accepted });
    });

    socket.on('disconnect', () => {
      leaveChat(socket.id);
      socket.data.location = null;
      presence.remove(socket.data.sessionId);
    });
  });

  return {
    matchmaking,
    dispose: () => {
      matchmaking.dispose();
      presence.dispose();
      reports.dispose();
    },
  };
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

function parseTags(value: unknown): Tag[] {
  return Array.isArray(value) ? TAGS.filter((tag) => value.includes(tag)) : [];
}

/** Avatars are optional, so anything unknown simply means none was chosen. */
function parseAvatar(value: unknown): Avatar {
  return AVATARS.find((avatar) => avatar === value) ?? 'default';
}

function partnerRef(roomId: string, partner: ChatSocket): PartnerRef {
  return { roomId, sessionId: partner.data.sessionId, ip: partner.data.ip };
}

/** Identifiers are hashed and message content is never logged. */
function logReport(
  reporter: ChatSocket,
  target: PartnerRef,
  outcome: { sessionBlocked: boolean; ipBlocked: boolean },
): void {
  const hash = (value: string): string =>
    createHash('sha256').update(value).digest('hex').slice(0, 12);
  console.log(
    JSON.stringify({
      event: 'report',
      at: new Date().toISOString(),
      roomId: target.roomId,
      reporter: hash(reporter.data.sessionId),
      target: hash(target.sessionId),
      ...outcome,
    }),
  );
}
