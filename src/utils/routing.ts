import type {
  CalculatedRoute,
  ManeuverKind,
  PlacePoint,
  RouteStep,
  TurnCue,
} from '../types/hazard';
import { seedHazardsAlongRoute } from '../data/demoRoute';
import { haversineMeters } from './geo';

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

function formatPhotonFeature(f: PhotonFeature): PlacePoint | null {
  const coords = f.geometry?.coordinates;
  if (!coords || coords.length < 2) return null;
  const p = f.properties ?? {};
  const primary =
    p.name ||
    [p.housenumber, p.street].filter(Boolean).join(' ') ||
    p.city ||
    p.town ||
    p.village ||
    'Selected location';
  const secondaryParts = [
    p.street && p.name !== p.street ? p.street : undefined,
    p.city || p.town || p.village || p.county,
    p.state,
  ].filter(Boolean);

  return {
    label: primary,
    sublabel: secondaryParts.join(', ') || p.country || undefined,
    lng: coords[0],
    lat: coords[1],
  };
}

export async function searchPhotonPlaces(
  query: string,
  biasLat: number,
  biasLng: number,
  signal?: AbortSignal
): Promise<PlacePoint[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const url = `https://photon.komoot.io/api?q=${encodeURIComponent(
    trimmed
  )}&lat=${biasLat.toFixed(5)}&lon=${biasLng.toFixed(5)}&limit=6`;

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Photon HTTP ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  const features = Array.isArray(data.features) ? data.features : [];

  return features
    .map(formatPhotonFeature)
    .filter((item): item is PlacePoint => item !== null);
}

export async function reversePhotonPlace(
  lng: number,
  lat: number,
  signal?: AbortSignal
): Promise<PlacePoint> {
  const fallback: PlacePoint = {
    label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    sublabel: 'Pinned on map',
    lng,
    lat,
  };

  try {
    const url = `https://photon.komoot.io/reverse?lon=${lng.toFixed(
      6
    )}&lat=${lat.toFixed(6)}`;
    const res = await fetch(url, { signal });
    if (!res.ok) return fallback;
    const data = (await res.json()) as { features?: PhotonFeature[] };
    const first = data.features?.[0];
    return (first && formatPhotonFeature(first)) || fallback;
  } catch {
    return fallback;
  }
}

function mapOsrmManeuver(type: string, modifier?: string): ManeuverKind {
  if (type === 'arrive') return 'arrive';
  if (type === 'roundabout' || type === 'rotary') return 'roundabout';
  if (modifier === 'uturn') return 'uturn';
  if (modifier === 'left' || modifier === 'sharp left') return 'left';
  if (modifier === 'slight left') return 'slight_left';
  if (modifier === 'right' || modifier === 'sharp right') return 'right';
  if (modifier === 'slight right') return 'slight_right';
  return 'straight';
}

function buildStepInstruction(
  type: string,
  modifier: string | undefined,
  roadName: string
): string {
  const target = roadName ? `onto ${roadName}` : 'ahead';
  if (type === 'arrive') return 'Arrive at destination';
  if (type === 'depart') return roadName ? `Head on ${roadName}` : 'Start route';
  if (type === 'roundabout' || type === 'rotary') {
    return roadName ? `Take roundabout onto ${roadName}` : 'Enter roundabout';
  }
  switch (modifier) {
    case 'left':
    case 'sharp left':
      return `Turn left ${target}`;
    case 'slight left':
      return `Keep slight left ${target}`;
    case 'right':
    case 'sharp right':
      return `Turn right ${target}`;
    case 'slight right':
      return `Keep slight right ${target}`;
    case 'uturn':
      return `Make a U-turn ${target}`;
    default:
      return roadName ? `Continue on ${roadName}` : 'Continue straight';
  }
}

interface OsrmStepRaw {
  distance?: number;
  name?: string;
  maneuver?: {
    type?: string;
    modifier?: string;
    location?: [number, number];
  };
}

interface OsrmRouteRaw {
  distance?: number;
  duration?: number;
  geometry?: { coordinates?: [number, number][] };
  legs?: Array<{ steps?: OsrmStepRaw[] }>;
}

export async function fetchOsrmRoutes(
  start: PlacePoint,
  end: PlacePoint,
  signal?: AbortSignal
): Promise<CalculatedRoute[]> {
  const url = `https://router.project-osrm.org/route/v1/driving/${start.lng},${start.lat};${end.lng},${end.lat}?overview=full&geometries=geojson&steps=true&alternatives=true`;

  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
  const data = (await res.json()) as { routes?: OsrmRouteRaw[] };

  if (!Array.isArray(data.routes) || data.routes.length === 0) {
    throw new Error('No driving route found');
  }

  return data.routes
    .filter((r) => Array.isArray(r.geometry?.coordinates) && r.geometry!.coordinates!.length >= 2)
    .map((r, idx) => {
      const coords = r.geometry!.coordinates!;
      const rawSteps = r.legs?.[0]?.steps ?? [];
      let cumulative = 0;

      const steps: RouteStep[] = rawSteps.map((s) => {
        const dist = s.distance ?? 0;
        cumulative += dist;
        const mType = s.maneuver?.type ?? 'continue';
        const mod = s.maneuver?.modifier;
        const roadName = s.name?.trim() || '';
        return {
          maneuverType: mType,
          modifier: mod,
          maneuver: mapOsrmManeuver(mType, mod),
          location: s.maneuver?.location ?? coords[0],
          name: roadName || 'Unnamed road',
          distanceMeters: dist,
          cumulativeEndMeters: cumulative,
          instruction: buildStepInstruction(mType, mod, roadName),
        };
      });

      const distanceMeters = r.distance ?? cumulative;
      const hazardCount = Math.min(
        12,
        Math.max(6, Math.round(distanceMeters / 450))
      );
      const hazards = seedHazardsAlongRoute(coords, hazardCount, `route-${idx}`);

      return {
        id: `route-${idx}`,
        coords,
        durationSeconds: r.duration ?? Math.round(distanceMeters / 11),
        distanceMeters,
        steps,
        hazards,
      };
    });
}

export function getTurnCueFromSteps(
  steps: RouteStep[],
  traveledMeters: number,
  vehicleLng?: number,
  vehicleLat?: number,
  useDirectDistance = false
): TurnCue {
  if (steps.length === 0) {
    return {
      distanceMeters: 0,
      instruction: 'Follow route',
      roadName: '',
      maneuver: 'straight',
    };
  }

  if (useDirectDistance && vehicleLng != null && vehicleLat != null) {
    // Find upcoming step closest to vehicle along the remaining steps
    let bestIdx = 0;
    let minD = Infinity;
    for (let i = 0; i < steps.length; i++) {
      const d = haversineMeters(
        vehicleLng,
        vehicleLat,
        steps[i].location[0],
        steps[i].location[1]
      );
      if (d < minD) {
        minD = d;
        bestIdx = i;
      }
    }
    const nextStep = steps[Math.min(bestIdx + 1, steps.length - 1)];
    const distToNext = Math.round(
      haversineMeters(
        vehicleLng,
        vehicleLat,
        nextStep.location[0],
        nextStep.location[1]
      )
    );
    return {
      distanceMeters: Math.max(10, distToNext),
      instruction: nextStep.instruction,
      roadName: nextStep.name,
      maneuver: nextStep.maneuver,
    };
  }

  // Simulated drive: use cumulative distance along route
  const activeIdx = steps.findIndex(
    (s) => traveledMeters < s.cumulativeEndMeters
  );
  const idx = activeIdx === -1 ? steps.length - 1 : activeIdx;
  const currentStep = steps[idx];
  const nextStep = steps[Math.min(idx + 1, steps.length - 1)];
  const remainingInStep = Math.max(
    10,
    Math.round(currentStep.cumulativeEndMeters - traveledMeters)
  );

  // Show the upcoming maneuver (nextStep) when approaching end of current step, or current instruction
  const targetStep =
    idx < steps.length - 1 && currentStep.maneuverType === 'depart'
      ? nextStep
      : idx < steps.length - 1
        ? nextStep
        : currentStep;

  return {
    distanceMeters: remainingInStep,
    instruction: targetStep.instruction,
    roadName: targetStep.name,
    maneuver: targetStep.maneuver,
  };
}
