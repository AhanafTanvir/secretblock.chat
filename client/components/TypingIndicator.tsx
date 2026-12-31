const DELAYS = ['0s', '0.15s', '0.3s'];

export function TypingIndicator() {
  return (
    <div className="glass-bubble inline-flex animate-enter items-center gap-2 self-start rounded-full px-3 py-2">
      <span className="flex items-center gap-1" aria-hidden="true">
        {DELAYS.map((animationDelay) => (
          <span
            key={animationDelay}
            className="size-1.5 animate-typing rounded-full bg-silver"
            style={{ animationDelay }}
          />
        ))}
      </span>
      <span className="text-caption font-medium text-silver">Neighbor is typing...</span>
    </div>
  );
}
