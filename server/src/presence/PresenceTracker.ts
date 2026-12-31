const BROADCAST_DELAY_MS = 200;

/** Counts people rather than tabs, and coalesces bursts into one broadcast. */
export class PresenceTracker {
  private readonly connectionsBySession = new Map<string, number>();
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly broadcast: (count: number) => void) {}

  get count(): number {
    return this.connectionsBySession.size;
  }

  add(sessionId: string): void {
    this.connectionsBySession.set(sessionId, (this.connectionsBySession.get(sessionId) ?? 0) + 1);
    this.schedule();
  }

  remove(sessionId: string): void {
    const remaining = (this.connectionsBySession.get(sessionId) ?? 0) - 1;
    if (remaining > 0) this.connectionsBySession.set(sessionId, remaining);
    else this.connectionsBySession.delete(sessionId);
    this.schedule();
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.broadcast(this.count);
    }, BROADCAST_DELAY_MS);
  }
}
