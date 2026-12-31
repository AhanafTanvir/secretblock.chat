interface NeighborOrbProps {
  state: 'live' | 'searching' | 'offline';
}

export function NeighborOrb({ state }: NeighborOrbProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative size-10 shrink-0 rounded-full border border-white/25 bg-linear-to-tr from-primary via-iris to-violet shadow-[0_0_18px_rgb(99_102_241/0.35),inset_0_1px_2px_rgb(255_255_255/0.45)] transition duration-300 ${
        state === 'offline' ? 'opacity-50 grayscale' : ''
      } ${state === 'searching' ? 'animate-pulse' : ''}`}
    >
      {state === 'live' && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-2.5 rounded-full bg-mint ring-2 ring-obsidian">
          <span className="absolute inset-0 animate-live rounded-full bg-mint" />
        </span>
      )}
    </div>
  );
}
