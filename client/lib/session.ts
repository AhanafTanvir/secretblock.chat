const STORAGE_KEY = 'secretblock.session';

export function createId(): string {
  // randomUUID needs a secure context, which plain-http LAN testing lacks.
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

/**
 * Random id shared by every tab in this browser. It lets the server avoid
 * matching someone with themselves and makes temporary blocks stick.
 */
export function getSessionId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) return existing;
    const id = createId();
    localStorage.setItem(STORAGE_KEY, id);
    return id;
  } catch {
    return createId(); // storage unavailable, e.g. blocked by the browser
  }
}
