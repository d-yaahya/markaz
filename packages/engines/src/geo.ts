/** Geolocation: distances, geofences and bounds. Coordinates are WGS84 degrees. */

export interface Point {
  lat: number;
  lng: number;
}

const R = 6371008.8;
const rad = (d: number): number => (d * Math.PI) / 180;

/** Great-circle distance in meters. */
export function distanceMeters(a: Point, b: Point): number {
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Ray casting; the polygon is a list of vertices, closed implicitly. */
export function pointInPolygon(p: Point, polygon: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (!a || !b) continue;
    if (
      a.lat > p.lat !== b.lat > p.lat &&
      p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng
    )
      inside = !inside;
  }
  return inside;
}

export type Geofence = { center: Point; radiusMeters: number } | { polygon: readonly Point[] };

export function insideGeofence(p: Point, fence: Geofence): boolean {
  return 'center' in fence
    ? distanceMeters(p, fence.center) <= fence.radiusMeters
    : pointInPolygon(p, fence.polygon);
}

export interface Bounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export function boundsOf(points: readonly Point[]): Bounds {
  if (points.length === 0) throw new Error('No points');
  return {
    south: Math.min(...points.map((p) => p.lat)),
    north: Math.max(...points.map((p) => p.lat)),
    west: Math.min(...points.map((p) => p.lng)),
    east: Math.max(...points.map((p) => p.lng)),
  };
}

export function inBounds(p: Point, b: Bounds): boolean {
  return p.lat >= b.south && p.lat <= b.north && p.lng >= b.west && p.lng <= b.east;
}

/** A rough bounding box around Saudi Arabia, to catch swapped or garbage coordinates. */
export const saudiBounds: Bounds = { south: 16.0, west: 34.4, north: 32.3, east: 55.8 };

export function isValidPoint(p: Point): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180 &&
    !(p.lat === 0 && p.lng === 0)
  );
}

export function centroid(points: readonly Point[]): Point {
  if (points.length === 0) throw new Error('No points');
  return {
    lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
    lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
  };
}

/** `24.71360, 46.67530`: 5 decimals is about one meter. */
export function formatPoint(p: Point, decimals = 5): string {
  return `${p.lat.toFixed(decimals)}, ${p.lng.toFixed(decimals)}`;
}
