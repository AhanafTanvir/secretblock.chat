import { MapPin, ShieldCheck } from 'lucide-react';
import type { LocationProblem } from '@/hooks/useLocation';

const HELP: Record<LocationProblem, string> = {
  denied:
    'Location is blocked for this site. Allow it from the icon beside the address bar or in your browser settings, then try again.',
  unavailable:
    'We couldn’t get your location. Check that location services are on for your device and browser, then try again.',
  insecure:
    'Browsers only share location over a secure connection. Open SecretBlock using its https:// address.',
};

interface LocationGateProps {
  problem: LocationProblem;
  requesting: boolean;
  onRetry: () => void;
  onBack: () => void;
}

/** Replaces the lobby card's contents until location is shared. */
export function LocationGate({ problem, requesting, onRetry, onBack }: LocationGateProps) {
  return (
    <div className="flex w-full animate-enter flex-col items-center gap-6">
      <div className="relative flex size-20 items-center justify-center" aria-hidden="true">
        <span className="absolute inset-3 animate-live rounded-full bg-flame/40" />
        <span className="flame relative flex size-16 items-center justify-center rounded-full border border-white/20 shadow-[0_8px_36px_rgb(253_41_123/0.45),inset_0_1px_1px_rgb(255_255_255/0.4)]">
          <MapPin className="size-7" strokeWidth={1.75} />
        </span>
      </div>

      <div className="flex flex-col gap-2">
        <h1 className="font-display text-2xl font-bold tracking-tight text-balance">
          Enable Location to Find Nearby Neighbors
        </h1>
        <p role="alert" className="text-body text-pretty text-muted">
          {HELP[problem]}
        </p>
      </div>

      <div className="flex w-full flex-col items-center gap-2 md:max-w-xs">
        <button
          type="button"
          onClick={onRetry}
          className="flame cta w-full rounded-full px-6 py-4 text-body font-semibold transition-transform duration-200 ease-spring hover:scale-[1.03] active:scale-[0.97]"
        >
          {requesting ? 'Finding you…' : 'Try again'}
        </button>
        <button
          type="button"
          onClick={onBack}
          className="rounded-full px-4 py-2 text-label font-medium text-muted transition-colors duration-150 hover:text-accent"
        >
          Back
        </button>
      </div>

      <p className="flex items-start gap-2 text-left text-caption font-medium text-muted">
        <ShieldCheck className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        Neighbors only see a rough distance, never where you are. We don’t save your location.
      </p>
    </div>
  );
}
