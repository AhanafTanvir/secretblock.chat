import { AVATAR_SRC } from '@/lib/avatars';
import type { Avatar } from '@/lib/types';

interface NeighborOrbProps {
  state: 'live' | 'searching' | 'offline';
  avatar: Avatar;
}

export function NeighborOrb({ state, avatar }: NeighborOrbProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative size-10 shrink-0 rounded-full bg-linear-to-tr from-flame to-coral p-0.5 shadow-[0_0_20px_rgb(253_41_123/0.45)] transition duration-300 ${
        state === 'offline' ? 'opacity-50 grayscale' : ''
      } ${state === 'searching' ? 'animate-heartbeat' : ''}`}
    >
      {/* Nobody to show while searching: the plain gradient beats instead */}
      {state !== 'searching' && (
        <img
          src={AVATAR_SRC[avatar]}
          alt=""
          width={256}
          height={256}
          draggable={false}
          className="size-full animate-enter rounded-full object-cover select-none"
        />
      )}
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
