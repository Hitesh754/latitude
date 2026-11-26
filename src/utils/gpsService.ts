import { computeBearing, haversineMeters } from './geo';

export type GpsStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'denied'
  | 'unavailable'
  | 'error';

export interface GpsSnapshot {
  status: GpsStatus;
  lng: number | null;
  lat: number | null;
  accuracyMeters: number | null;
  speedKmh: number;
  heading: number | null;
  lastUpdatedAt: number | null;
  errorMessage: string | null;
}

type GpsListener = (snapshot: GpsSnapshot) => void;

class GpsService {
  private watchId: number | null = null;
  private listeners = new Set<GpsListener>();
  private snapshot: GpsSnapshot = {
    status: 'idle',
    lng: null,
    lat: null,
    accuracyMeters: null,
    speedKmh: 0,
    heading: null,
    lastUpdatedAt: null,
    errorMessage: null,
  };

  getSnapshot(): GpsSnapshot {
    return this.snapshot;
  }

  subscribe(listener: GpsListener): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(patch: Partial<GpsSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    for (const fn of this.listeners) {
      fn(this.snapshot);
    }
  }

  private handlePosition = (pos: GeolocationPosition) => {
    const { longitude, latitude, accuracy, speed, heading } = pos.coords;
    const now = pos.timestamp || Date.now();

    let computedHeading =
      heading != null && !Number.isNaN(heading) ? heading : this.snapshot.heading;
    let computedSpeedKmh =
      speed != null && !Number.isNaN(speed) && speed >= 0 ? speed * 3.6 : 0;

    if (this.snapshot.lng != null && this.snapshot.lat != null) {
      const movedMeters = haversineMeters(
        this.snapshot.lng,
        this.snapshot.lat,
        longitude,
        latitude
      );

      if ((heading == null || Number.isNaN(heading)) && movedMeters > 3) {
        computedHeading = computeBearing(
          this.snapshot.lng,
          this.snapshot.lat,
          longitude,
          latitude
        );
      }

      if (
        (speed == null || Number.isNaN(speed)) &&
        this.snapshot.lastUpdatedAt != null
      ) {
        const dtSec = (now - this.snapshot.lastUpdatedAt) / 1000;
        if (dtSec > 0.3 && dtSec < 15 && movedMeters > 1) {
          computedSpeedKmh = (movedMeters / dtSec) * 3.6;
        }
      }
    }

    this.emit({
      status: 'active',
      lng: longitude,
      lat: latitude,
      accuracyMeters: accuracy != null ? Math.round(accuracy) : null,
      speedKmh: Math.min(180, Math.max(0, computedSpeedKmh)),
      heading: computedHeading,
      lastUpdatedAt: now,
      errorMessage: null,
    });
  };

  private handleError = (err: GeolocationPositionError) => {
    if (err.code === err.PERMISSION_DENIED) {
      this.emit({
        status: 'denied',
        errorMessage: 'Location permission denied',
      });
    } else if (err.code === err.POSITION_UNAVAILABLE) {
      this.emit({
        status: 'unavailable',
        errorMessage: 'GPS position unavailable',
      });
    } else {
      this.emit({
        status: 'error',
        errorMessage: err.message || 'GPS signal timeout',
      });
    }
  };

  startWatching(): void {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      this.emit({
        status: 'unavailable',
        errorMessage: 'Geolocation not supported by browser',
      });
      return;
    }

    if (this.watchId !== null) return;

    this.emit({ status: 'requesting', errorMessage: null });

    this.watchId = navigator.geolocation.watchPosition(
      this.handlePosition,
      this.handleError,
      {
        enableHighAccuracy: true,
        maximumAge: 1000,
        timeout: 12000,
      }
    );
  }

  stopWatching(): void {
    if (
      this.watchId !== null &&
      typeof navigator !== 'undefined' &&
      'geolocation' in navigator
    ) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
  }

  requestSingleFix(): Promise<GpsSnapshot> {
    return new Promise((resolve) => {
      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        this.emit({
          status: 'unavailable',
          errorMessage: 'Geolocation not supported',
        });
        resolve(this.snapshot);
        return;
      }

      this.emit({ status: 'requesting', errorMessage: null });
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          this.handlePosition(pos);
          resolve(this.snapshot);
        },
        (err) => {
          this.handleError(err);
          resolve(this.snapshot);
        },
        {
          enableHighAccuracy: true,
          maximumAge: 2000,
          timeout: 10000,
        }
      );
    });
  }
}

export const gpsService = new GpsService();
