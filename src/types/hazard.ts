export type NavState = 'idle' | 'planning' | 'preview' | 'navigating';

export type HazardType =
  | 'pothole'
  | 'speed_breaker'
  | 'bad_road'
  | 'speed_camera'
  | 'police'
  | 'accident'
  | 'flooding';

export interface HazardMeta {
  type: HazardType;
  label: string;
  alertTitle: string;
  speechName: string;
  color: string;
  shortCode: string;
  minAlertMeters: number;
  lookaheadSeconds: number;
}

export const HAZARD_META: Record<HazardType, HazardMeta> = {
  pothole: {
    type: 'pothole',
    label: 'Pothole',
    alertTitle: 'POTHOLE AHEAD',
    speechName: 'Pothole',
    color: '#EF4444',
    shortCode: 'PH',
    minAlertMeters: 100,
    lookaheadSeconds: 10,
  },
  speed_breaker: {
    type: 'speed_breaker',
    label: 'Speed Breaker',
    alertTitle: 'SPEED BREAKER AHEAD',
    speechName: 'Speed breaker',
    color: '#F59E0B',
    shortCode: 'SB',
    minAlertMeters: 100,
    lookaheadSeconds: 10,
  },
  bad_road: {
    type: 'bad_road',
    label: 'Bad Road',
    alertTitle: 'BAD ROAD STRETCH',
    speechName: 'Bad road ahead',
    color: '#F97316',
    shortCode: 'BR',
    minAlertMeters: 100,
    lookaheadSeconds: 10,
  },
  speed_camera: {
    type: 'speed_camera',
    label: 'Speed Camera',
    alertTitle: 'SPEED CAMERA AHEAD',
    speechName: 'Speed camera',
    color: '#06B6D4',
    shortCode: 'SC',
    minAlertMeters: 200,
    lookaheadSeconds: 15,
  },
  police: {
    type: 'police',
    label: 'Police',
    alertTitle: 'POLICE CHECKPOINT',
    speechName: 'Police ahead',
    color: '#3B82F6',
    shortCode: 'PL',
    minAlertMeters: 150,
    lookaheadSeconds: 12,
  },
  accident: {
    type: 'accident',
    label: 'Accident',
    alertTitle: 'ACCIDENT REPORTED',
    speechName: 'Accident ahead',
    color: '#DC2626',
    shortCode: 'AC',
    minAlertMeters: 150,
    lookaheadSeconds: 12,
  },
  flooding: {
    type: 'flooding',
    label: 'Flooding',
    alertTitle: 'WATERLOGGING AHEAD',
    speechName: 'Flooding ahead',
    color: '#14B8A6',
    shortCode: 'FL',
    minAlertMeters: 120,
    lookaheadSeconds: 11,
  },
};

export const HAZARD_LIST: HazardMeta[] = [
  HAZARD_META.pothole,
  HAZARD_META.speed_breaker,
  HAZARD_META.bad_road,
  HAZARD_META.speed_camera,
  HAZARD_META.police,
  HAZARD_META.accident,
  HAZARD_META.flooding,
];

export interface Hazard {
  id: string;
  type: HazardType;
  lng: number;
  lat: number;
  bearing: number;
  reports: number;
  autoDetected?: boolean;
  verifiedByAi?: boolean;
  confidence?: number;
  detectionCount?: number;
  thumbnailDataUrl?: string;
  createdAt: number;
}

export interface DetectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
  label: string;
}

export interface PotholeDetectionResult {
  detected: boolean;
  confidence: number;
  count: number;
  boxes: DetectionBox[];
  inferenceMs: number;
}

export interface ActiveAlert {
  hazard: Hazard;
  distanceMeters: number;
  triggerDistanceMeters: number;
}

export type VehicleMode = 'car' | 'bike';
export type DriveSource = 'sim' | 'gps';

export interface ProfileSensitivity {
  pothole: number;
  speedBreaker: number;
  badRoad: number;
}

export interface AppSettings {
  voiceEnabled: boolean;
  driveSource: DriveSource;
  simSpeedKmh: number;
  vehicleMode: VehicleMode;
  sensitivity: Record<VehicleMode, ProfileSensitivity>;
}

export type ManeuverKind =
  | 'straight'
  | 'left'
  | 'right'
  | 'slight_left'
  | 'slight_right'
  | 'uturn'
  | 'roundabout'
  | 'arrive';

export interface TurnCue {
  distanceMeters: number;
  instruction: string;
  roadName: string;
  maneuver: ManeuverKind;
}

export interface PlacePoint {
  label: string;
  sublabel?: string;
  lng: number;
  lat: number;
  isCurrentLocation?: boolean;
}

export interface RouteStep {
  maneuverType: string;
  modifier?: string;
  maneuver: ManeuverKind;
  location: [number, number];
  name: string;
  distanceMeters: number;
  cumulativeEndMeters: number;
  instruction: string;
}

export interface CalculatedRoute {
  id: string;
  coords: [number, number][];
  durationSeconds: number;
  distanceMeters: number;
  steps: RouteStep[];
  hazards: Hazard[];
}
