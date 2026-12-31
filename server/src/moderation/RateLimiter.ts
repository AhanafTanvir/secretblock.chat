/** Sliding-window limiter: at most `limit` hits in any `windowMs` span. */
export class RateLimiter {
  private hits: number[] = [];

  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
  ) {}

  tryConsume(now: number = Date.now()): boolean {
    this.hits = this.hits.filter((at) => now - at < this.windowMs);
    if (this.hits.length >= this.limit) return false;
    this.hits.push(now);
    return true;
  }
}
