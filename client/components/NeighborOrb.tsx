interface NeighborOrbProps {
  state: 'live' | 'searching' | 'offline';
}

export function NeighborOrb({ state }: NeighborOrbProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative size-10 shrink-0 rounded-full border border-white/20 bg-linear-to-tr from-flame to-coral shadow-[0_0_20px_rgb(253_41_123/0.45),inset_0_1px_2px_rgb(255_255_255/0.4)] transition duration-300 ${
        state === 'offline' ? 'opacity-50 grayscale' : ''
      } ${state === 'searching' ? 'animate-heartbeat' : ''}`}
    >
      {state === 'live' && (
        <>
          <span className="absolute -inset-1 animate-pulse rounded-full border-2 border-flame/60" />
          <span className="absolute -right-0.5 -bottom-0.5 flex size-2.5 rounded-full bg-mint ring-2 ring-bar">
            <span className="absolute inset-0 animate-live rounded-full bg-mint" />
          </span>
        </>
      )}
    </div>
  );
}
