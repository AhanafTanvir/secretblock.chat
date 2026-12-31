import { useCallback, useRef, useState } from 'react';
import type { Coordinates } from '@/lib/types';

export type LocationProblem = 'denied' | 'unavailable' | 'insecure';

type Reading = { ok: true; location: Coordinates } | { ok: false; problem: LocationProblem };

function getPosition(options: PositionOptions): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) =>
    navigator.geolocation.getCurrentPosition(resolve, reject, options),
  );
}

async function readLocation(): Promise<Reading> {
  // Browsers only expose location over https or on localhost.
  if (!window.isSecureContext) return { ok: false, problem: 'insecure' };
  if (!('geolocation' in navigator)) return { ok: false, problem: 'unavailable' };

  const isDenied = (error: unknown) =>
    (error as GeolocationPositionError).code === GeolocationPositionError.PERMISSION_DENIED;
  try {
    let position: GeolocationPosition;
    try {
      position = await getPosition({ enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 });
    } catch (error) {
      if (isDenied(error)) throw error;
      // No GPS fix, common indoors and on laptops: accept a Wi-Fi estimate.
      position = await getPosition({ timeout: 8000, maximumAge: 300_000 });
    }
    const { latitude, longitude } = position.coords;
    return { ok: true, location: { lat: latitude, lng: longitude } };
  } catch (error) {
    return { ok: false, problem: isDenied(error) ? 'denied' : 'unavailable' };
  }
}

/** Reads the device location. It is kept in memory only, never in storage. */
export function useLocation() {
  const [requesting, setRequesting] = useState(false);
  const [problem, setProblem] = useState<LocationProblem | null>(null);
  const cachedRef = useRef<Coordinates | null>(null);
  const latestRequestRef = useRef(0);

  /**
   * Resolves to null when there is no location, or when a newer request
   * replaced this one. Some browsers never answer a dismissed prompt, so
   * pressing the button again has to be able to start over.
   */
  const request = useCallback(async (): Promise<Coordinates | null> => {
    const id = ++latestRequestRef.current;
    setRequesting(true);
    const reading = await readLocation();
    if (id !== latestRequestRef.current) return null;

    setRequesting(false);
    cachedRef.current = reading.ok ? reading.location : null;
    setProblem(reading.ok ? null : reading.problem);
    return reading.ok ? reading.location : null;
  }, []);

  /**
   * For "Next": answers at once from the last reading and refreshes it in the
   * background. If location was since turned off, the following call asks again.
   */
  const requestQuick = useCallback(async (): Promise<Coordinates | null> => {
    const cached = cachedRef.current;
    if (!cached) return request();
    const id = latestRequestRef.current;
    void readLocation().then((reading) => {
      if (id === latestRequestRef.current) cachedRef.current = reading.ok ? reading.location : null;
    });
    return cached;
  }, [request]);

  /** Drops any lookup in progress, so a late answer cannot start a search. */
  const cancel = useCallback(() => {
    latestRequestRef.current++;
    setRequesting(false);
    setProblem(null);
  }, []);

  return { requesting, problem, request, requestQuick, cancel };
}
