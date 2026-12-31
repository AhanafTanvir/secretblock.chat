interface OnlinePillProps {
  online: number | null;
  connected: boolean;
}

export function OnlinePill({ online, connected }: OnlinePillProps) {
  const live = connected && online !== null;
  return (
    <div className="glass-pill inline-flex items-center gap-2 rounded-full px-4 py-2">
      <span className="relative flex size-2" aria-hidden="true">
        {live && <span className="absolute inset-0 animate-live rounded-full bg-mint" />}
        <span className={`relative size-2 rounded-full ${live ? 'bg-mint' : 'bg-silver'}`} />
      </span>
      <span className="text-label font-medium tabular-nums">
        {live
          ? `${online} ${online === 1 ? 'neighbor' : 'neighbors'} online in Bashundhara`
          : 'Connecting to Bashundhara…'}
      </span>
    </div>
  );
}
