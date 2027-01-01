import { AVATARS, type Avatar } from '../types';

/** Payloads come from the network, so nothing about their shape is assumed. */
export function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
}

/** Avatars are optional, so anything unknown simply means none was chosen. */
export function parseAvatar(value: unknown): Avatar {
  return AVATARS.find((avatar) => avatar === value) ?? 'default';
}

/** Calls an acknowledgement only if the client supplied one. */
export function replyTo<T>(ack: unknown): (result: T) => void {
  return (result) => {
    if (typeof ack === 'function') ack(result);
  };
}
