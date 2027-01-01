export interface Identity {
  sessionId: string;
  ip: string;
}

export interface ReportStoreOptions {
  reportThreshold: number;
  /** 0 disables IP blocking. */
  ipReportThreshold: number;
  blockDurationMs: number;
}

const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Reports and temporary blocks, held in memory only.
 *
 * Only distinct reporters count, so one person cannot get someone blocked
 * alone. Reports expire after the same period as blocks.
 */
export class ReportStore {
  /** target key -> reporter session id -> time of the report */
  private readonly reports = new Map<string, Map<string, number>>();
  /** target key -> time the block ends */
  private readonly blocks = new Map<string, number>();
  /** session or account pair -> time until which they may not be matched again */
  private readonly separatedPairs = new Map<string, number>();
  private readonly sweepTimer: NodeJS.Timeout;

  constructor(private readonly options: ReportStoreOptions) {
    this.sweepTimer = setInterval(() => this.sweep(), SWEEP_INTERVAL_MS);
    this.sweepTimer.unref();
  }

  report(reporter: Identity, target: Identity): { sessionBlocked: boolean; ipBlocked: boolean } {
    const now = Date.now();
    this.separate(reporter.sessionId, target.sessionId, now);

    return {
      sessionBlocked: this.record(
        sessionKey(target.sessionId),
        reporter.sessionId,
        this.options.reportThreshold,
        now,
      ),
      ipBlocked:
        this.options.ipReportThreshold > 0 &&
        this.record(ipKey(target.ip), reporter.sessionId, this.options.ipReportThreshold, now),
    };
  }

  /** Returns the time the block ends, or null when the identity is not blocked. */
  blockedUntil(identity: Identity): number | null {
    const now = Date.now();
    const until = Math.max(
      this.blocks.get(sessionKey(identity.sessionId)) ?? 0,
      this.blocks.get(ipKey(identity.ip)) ?? 0,
    );
    return until > now ? until : null;
  }

  /** Keeps two sessions, or two accounts, from being matched for a while. */
  separate(a: string, b: string, now: number = Date.now()): void {
    this.separatedPairs.set(pairKey(a, b), now + this.options.blockDurationMs);
  }

  arePairable(a: string, b: string): boolean {
    return (this.separatedPairs.get(pairKey(a, b)) ?? 0) <= Date.now();
  }

  dispose(): void {
    clearInterval(this.sweepTimer);
  }

  private record(key: string, reporterId: string, threshold: number, now: number): boolean {
    const reporters = this.reports.get(key) ?? new Map<string, number>();
    this.dropExpired(reporters, now);
    reporters.set(reporterId, now);

    if (reporters.size < threshold) {
      this.reports.set(key, reporters);
      return false;
    }
    this.reports.delete(key);
    this.blocks.set(key, now + this.options.blockDurationMs);
    return true;
  }

  private dropExpired(reporters: Map<string, number>, now: number): void {
    for (const [id, at] of reporters) {
      if (now - at >= this.options.blockDurationMs) reporters.delete(id);
    }
  }

  private sweep(): void {
    const now = Date.now();
    for (const [key, reporters] of this.reports) {
      this.dropExpired(reporters, now);
      if (reporters.size === 0) this.reports.delete(key);
    }
    for (const expiring of [this.blocks, this.separatedPairs]) {
      for (const [key, until] of expiring) if (until <= now) expiring.delete(key);
    }
  }
}

const sessionKey = (sessionId: string): string => `session:${sessionId}`;
const ipKey = (ip: string): string => `ip:${ip}`;
const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);
