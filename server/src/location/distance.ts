export interface Coordinates {
  lat: number;
  lng: number;
}

const EARTH_RADIUS_M = 6_371_000;
/** About 55 m. See `parseCoordinates`. */
const GRID_DEGREES = 0.0005;

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180;
const snap = (degrees: number): number => Math.round(degrees / GRID_DEGREES) * GRID_DEGREES;

/**
 * Validates client input and snaps it to a coarse grid, so the exact position
 * is never stored. Without this, someone faking their own position over several
 * matches could combine the distances to pinpoint a neighbor.
 */
export function parseCoordinates(value: unknown): Coordinates | null {
  if (typeof value !== 'object' || value === null) return null;
  const { lat, lng } = value as Record<string, unknown>;
  if (typeof lat !== 'number' || typeof lng !== 'number') return null;
  // Written so that NaN fails too
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return null;
  return { lat: snap(lat), lng: snap(lng) };
}

/** Great-circle distance in meters. */
export function haversineMeters(a: Coordinates, b: Coordinates): number {
  const dLat = toRadians(b.lat - a.lat);
  const dLng = toRadians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(a.lat)) * Math.cos(toRadians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** The only form in which distance ever leaves the server. */
export function formatDistance(meters: number): string {
  if (meters < 100) return 'Less than 100m away';
  const rounded = Math.round(meters / 50) * 50;
  if (rounded < 1000) return `~${rounded}m away`;
  return `~${(meters / 1000).toFixed(1)} km away`;
}
