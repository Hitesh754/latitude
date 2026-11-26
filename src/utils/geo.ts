const EARTH_RADIUS_M = 6371000;

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

export function haversineMeters(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number
): number {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function computeBearing(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number
): number {
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dLambda = toRad(lng2 - lng1);
  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function shortestAngleDiff(fromDeg: number, toDegVal: number): number {
  let diff = ((toDegVal - fromDeg + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngle(fromDeg: number, toDegVal: number, t: number): number {
  const diff = shortestAngleDiff(fromDeg, toDegVal);
  return (fromDeg + diff * t + 360) % 360;
}

export interface RouteMetrics {
  cumDist: number[];
  segmentBearings: number[];
  totalLengthMeters: number;
}

export function computeRouteMetrics(coords: [number, number][]): RouteMetrics {
  const cumDist: number[] = [0];
  const segmentBearings: number[] = [];
  let total = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const [lng1, lat1] = coords[i];
    const [lng2, lat2] = coords[i + 1];
    const segLen = haversineMeters(lng1, lat1, lng2, lat2);
    total += segLen;
    cumDist.push(total);
    segmentBearings.push(
      segLen > 0.05 ? computeBearing(lng1, lat1, lng2, lat2) : segmentBearings[i - 1] ?? 0
    );
  }

  if (segmentBearings.length === 0) {
    segmentBearings.push(0);
  }

  return { cumDist, segmentBearings, totalLengthMeters: total };
}

export function sampleRouteAtDistance(
  coords: [number, number][],
  metrics: RouteMetrics,
  distanceMeters: number
): { lng: number; lat: number; bearing: number; segmentIndex: number } {
  if (coords.length === 0) {
    return { lng: 77.0689, lat: 28.4685, bearing: 0, segmentIndex: 0 };
  }
  if (coords.length === 1 || metrics.totalLengthMeters <= 0) {
    return { lng: coords[0][0], lat: coords[0][1], bearing: 0, segmentIndex: 0 };
  }

  const clamped =
    ((distanceMeters % metrics.totalLengthMeters) + metrics.totalLengthMeters) %
    metrics.totalLengthMeters;

  let lo = 0;
  let hi = metrics.cumDist.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (metrics.cumDist[mid] <= clamped) {
      lo = mid;
    } else {
      hi = mid - 1;
    }
  }

  const segStart = metrics.cumDist[lo];
  const segEnd = metrics.cumDist[lo + 1];
  const segLen = segEnd - segStart;
  const t = segLen > 0 ? (clamped - segStart) / segLen : 0;

  const [lng1, lat1] = coords[lo];
  const [lng2, lat2] = coords[lo + 1];

  return {
    lng: lerp(lng1, lng2, t),
    lat: lerp(lat1, lat2, t),
    bearing: metrics.segmentBearings[lo] ?? 0,
    segmentIndex: lo,
  };
}

export function buildHeadingConePolygon(
  lng: number,
  lat: number,
  bearingDeg: number,
  radiusMeters = 56,
  spreadDeg = 46
): [number, number][] {
  const latScale = 1 / 111320;
  const lngScale = 1 / (111320 * Math.cos(toRad(lat)));
  const halfSpread = spreadDeg / 2;
  const steps = 8;
  const ring: [number, number][] = [[lng, lat]];

  for (let i = 0; i <= steps; i++) {
    const angle = bearingDeg - halfSpread + (spreadDeg * i) / steps;
    const rad = toRad(angle);
    const dx = Math.sin(rad) * radiusMeters * lngScale;
    const dy = Math.cos(rad) * radiusMeters * latScale;
    ring.push([lng + dx, lat + dy]);
  }
  ring.push([lng, lat]);
  return ring;
}
