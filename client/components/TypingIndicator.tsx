const DELAYS = ['0s', '0.15s', '0.3s'];

export function TypingIndicator() {
  return (
    <div className="inline-flex origin-bottom-left animate-pop items-center gap-2 self-start rounded-full border border-edge-soft bg-surface px-3 py-2">
      <span className="flex items-center gap-1" aria-hidden="true">
        {DELAYS.map((animationDelay) => (
          <span
            key={animationDelay}
            className="size-1.5 animate-typing rounded-full bg-accent"
            style={{ animationDelay }}
          />
        ))}
      </span>
      <span className="text-caption font-medium text-muted">Neighbor is typing...</span>
    </div>
  );
}
