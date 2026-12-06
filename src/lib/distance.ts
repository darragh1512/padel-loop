// Distances between a player and a padel venue, and a rough drive time.
//
// Distance is a straight line over the earth's surface ("as the crow flies").
// Drive time is a rough guide, not a route: roads run about 30% longer than
// the straight line, and Dublin traffic averages about 28 km/h, rounded to the
// nearest 5 minutes and never under 5. Good enough to choose between clubs;
// the venue page's Directions button gives the real route.

export type Point = { latitude: number; longitude: number };

/** "Within 10 km" on Discover. */
export const NEAR_KM = 10;

const EARTH_KM = 6371;
const ROAD_FACTOR = 1.3;
const CITY_KMH = 28;

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Straight-line kilometres between two points (haversine). */
export function distanceKm(a: Point, b: Point): number {
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rough minutes by car, to the nearest 5, at least 5. */
export function driveMinutes(km: number): number {
  const minutes = ((km * ROAD_FACTOR) / CITY_KMH) * 60;
  return Math.max(5, Math.round(minutes / 5) * 5);
}

/** "350 m", "4.3 km", "13 km". */
export function formatDistance(km: number): string {
  const metres = Math.round((km * 1000) / 50) * 50;
  if (metres < 1000) return `${metres} m`;
  if (km < 10) return `${(Math.round(km * 10) / 10).toFixed(1)} km`;
  return `${Math.round(km)} km`;
}

/** "About 25 min drive", "About 1 hr 5 min drive". */
export function formatDrive(minutes: number): string {
  if (minutes < 60) return `About ${minutes} min drive`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `About ${h} hr${m ? ` ${m} min` : ""} drive`;
}

/** Is this distance within NEAR_KM? Unknown distances aren't. */
export function isNear(km: number | null | undefined): boolean {
  return km != null && km <= NEAR_KM;
}
