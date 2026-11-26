import type { Hazard, HazardType, PlacePoint } from '../types/hazard';
import { computeRouteMetrics, sampleRouteAtDistance } from '../utils/geo';

export const DEFAULT_CITY_CENTER: [number, number] = [77.0689, 28.4685];

export const DEMO_GURUGRAM_START: PlacePoint = {
  label: 'Sector 29 Market, Gurugram',
  sublabel: 'Haryana',
  lng: 77.0635,
  lat: 28.4712,
};

export const DEMO_GURUGRAM_END: PlacePoint = {
  label: 'Golf Course Rd, Sector 42',
  sublabel: 'Gurugram, Haryana',
  lng: 77.0815,
  lat: 28.4582,
};

const HAZARD_POOL: HazardType[] = [
  'pothole',
  'speed_breaker',
  'pothole',
  'speed_camera',
  'bad_road',
  'speed_breaker',
  'pothole',
  'police',
  'speed_breaker',
  'pothole',
  'bad_road',
  'speed_camera',
];

export function seedHazardsAlongRoute(
  coords: [number, number][],
  count = 10,
  prefix = 'seed'
): Hazard[] {
  if (coords.length < 2) return [];
  const metrics = computeRouteMetrics(coords);
  const now = Date.now();
  const clampedCount = Math.max(6, Math.min(12, count));
  const hazards: Hazard[] = [];

  for (let i = 0; i < clampedCount; i++) {
    const fraction = 0.07 + (i / clampedCount) * 0.86;
    const sample = sampleRouteAtDistance(
      coords,
      metrics,
      fraction * metrics.totalLengthMeters
    );
    const type = HAZARD_POOL[i % HAZARD_POOL.length];
    hazards.push({
      id: `${prefix}-h-${i + 1}`,
      type,
      lng: sample.lng,
      lat: sample.lat,
      bearing: sample.bearing,
      reports: 6 + ((i * 7) % 34),
      createdAt: now - (clampedCount - i) * 60_000,
    });
  }

  return hazards;
}
