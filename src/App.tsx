import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BatteryCharging,
  LocateFixed,
  Moon,
  Search,
  Settings,
  Sun,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DriveMap, type DriveMapHandle } from './components/DriveMap';
import { WarningBanner } from './components/WarningBanner';
import { SensorSparkline } from './components/SensorSparkline';
import { BottomDock } from './components/BottomDock';
import {
  ReportSheet,
  type PotholeReportPayload,
} from './components/ReportSheet';
import { HazardDetailPopover } from './components/HazardDetailPopover';
import { SettingsSheet } from './components/SettingsSheet';
import {
  BatterySaverOverlay,
  ManeuverIcon,
} from './components/BatterySaverOverlay';
import { RoutePlannerSheet } from './components/RoutePlannerSheet';
import { RoutePreviewCard } from './components/RoutePreviewCard';
import {
  DEFAULT_CITY_CENTER,
  DEMO_GURUGRAM_END,
  DEMO_GURUGRAM_START,
} from './data/demoRoute';
import {
  HAZARD_META,
  type ActiveAlert,
  type AppSettings,
  type CalculatedRoute,
  type Hazard,
  type HazardType,
  type NavState,
  type PlacePoint,
  type TurnCue,
  type VehicleMode,
} from './types/hazard';
import {
  computeBearing,
  computeRouteMetrics,
  haversineMeters,
  sampleRouteAtDistance,
  shortestAngleDiff,
} from './utils/geo';
import {
  playJoltChime,
  playReportChime,
  speakHazardWarning,
  unlockAudioAndSpeech,
} from './utils/audio';
import {
  fetchOsrmRoutes,
  getTurnCueFromSteps,
  reversePhotonPlace,
} from './utils/routing';
import { gpsService, type GpsSnapshot } from './utils/gpsService';

const SETTINGS_STORAGE_KEY = 'indiaroad_hud_settings_v1';

const DEFAULT_SETTINGS: AppSettings = {
  voiceEnabled: true,
  driveSource: 'sim',
  simSpeedKmh: 52,
  vehicleMode: 'car',
  sensitivity: {
    car: { pothole: 6, speedBreaker: 5, badRoad: 6 },
    bike: { pothole: 8, speedBreaker: 7, badRoad: 8 },
  },
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      sensitivity: {
        car: {
          ...DEFAULT_SETTINGS.sensitivity.car,
          ...(parsed.sensitivity?.car ?? {}),
        },
        bike: {
          ...DEFAULT_SETTINGS.sensitivity.bike,
          ...(parsed.sensitivity?.bike ?? {}),
        },
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [isDark, setIsDark] = useState(true);
  const [navState, setNavState] = useState<NavState>('idle');
  const [isDriving, setIsDriving] = useState(false);
  const [isFollowing, setIsFollowing] = useState(true);
  const [batterySaver, setBatterySaver] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Location & Route Planning state
  const [currentLocation, setCurrentLocation] = useState<PlacePoint>({
    label: 'Current Location',
    sublabel: 'Gurugram',
    lng: DEFAULT_CITY_CENTER[0],
    lat: DEFAULT_CITY_CENTER[1],
    isCurrentLocation: true,
  });
  const [startPoint, setStartPoint] = useState<PlacePoint | null>(null);
  const [endPoint, setEndPoint] = useState<PlacePoint | null>(null);
  const [pickTarget, setPickTarget] = useState<'start' | 'end' | 'pin' | null>(null);
  const [pickedPinCoords, setPickedPinCoords] = useState<{
    lng: number;
    lat: number;
  } | null>(null);
  const [selectedHazardId, setSelectedHazardId] = useState<string | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);

  // Multi-route state
  const [routes, setRoutes] = useState<CalculatedRoute[]>([]);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);
  const [localHazards, setLocalHazards] = useState<Hazard[]>([]);

  const [hudSpeedKmh, setHudSpeedKmh] = useState(0);
  const [activeAlert, setActiveAlert] = useState<ActiveAlert | null>(null);
  const [turnCue, setTurnCue] = useState<TurnCue>({
    distanceMeters: 0,
    instruction: 'Follow route',
    roadName: '',
    maneuver: 'straight',
  });
  const [joltPulseTick, setJoltPulseTick] = useState(0);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [gps, setGps] = useState<GpsSnapshot>(() => gpsService.getSnapshot());
  const hasCenteredInitialGpsRef = useRef(false);

  const mapRef = useRef<DriveMapHandle | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const routeAbortRef = useRef<AbortController | null>(null);

  const activeRoute = routes[selectedRouteIndex] ?? null;
  const routeCoords = activeRoute?.coords ?? [];
  const hazards = useMemo(() => {
    const routeHazards = activeRoute?.hazards ?? [];
    return [...routeHazards, ...localHazards];
  }, [activeRoute, localHazards]);

  const routeMetrics = useMemo(
    () => computeRouteMetrics(routeCoords),
    [routeCoords]
  );

  const routeDistRef = useRef(0);
  const vehicleRef = useRef({
    lng: DEFAULT_CITY_CENTER[0],
    lat: DEFAULT_CITY_CENTER[1],
    bearing: 0,
    speedKmh: 0,
  });

  const navStateRef = useRef(navState);
  navStateRef.current = navState;
  const isDrivingRef = useRef(isDriving);
  isDrivingRef.current = isDriving;
  const isFollowingRef = useRef(isFollowing);
  isFollowingRef.current = isFollowing;
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const hazardsRef = useRef(hazards);
  hazardsRef.current = hazards;
  const activeRouteRef = useRef(activeRoute);
  activeRouteRef.current = activeRoute;

  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const spokenIdsRef = useRef<Set<string>>(new Set());

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2800);
  }, []);

  // Persist settings to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Subscribe to dedicated GPS Service for live position, speed, heading, and accuracy
  useEffect(() => {
    const unsubscribe = gpsService.subscribe((snap) => {
      setGps(snap);

      if (snap.status === 'active' && snap.lng != null && snap.lat != null) {
        setCurrentLocation({
          label: 'Current Location',
          sublabel:
            snap.accuracyMeters != null ? `GPS ±${snap.accuracyMeters} m` : 'Live GPS',
          lng: snap.lng,
          lat: snap.lat,
          isCurrentLocation: true,
        });

        // Update vehicle puck in explore mode or when navigating with real GPS
        if (
          navStateRef.current !== 'navigating' ||
          settingsRef.current.driveSource === 'gps'
        ) {
          vehicleRef.current = {
            lng: snap.lng,
            lat: snap.lat,
            bearing: snap.heading ?? vehicleRef.current.bearing,
            speedKmh: snap.speedKmh,
          };
        }

        if (!hasCenteredInitialGpsRef.current && navStateRef.current === 'idle') {
          hasCenteredInitialGpsRef.current = true;
          mapRef.current?.resetExploreCamera(snap.lng, snap.lat);
        }
      }
    });

    gpsService.startWatching();
    return () => {
      unsubscribe();
      gpsService.stopWatching();
    };
  }, []);

  // Calculate OSRM routes when both Start & End are set
  const calculateRoutes = useCallback(
    async (start: PlacePoint, end: PlacePoint) => {
      routeAbortRef.current?.abort();
      const controller = new AbortController();
      routeAbortRef.current = controller;
      setIsCalculating(true);

      try {
        const fetched = await fetchOsrmRoutes(start, end, controller.signal);
        if (controller.signal.aborted) return;

        setRoutes(fetched);
        setSelectedRouteIndex(0);
        setNavState('preview');
        setPickTarget(null);
        dismissedIdsRef.current.clear();
        spokenIdsRef.current.clear();

        if (fetched[0]?.coords.length >= 2) {
          mapRef.current?.fitRouteBounds(fetched[0].coords);
        }
      } catch (err) {
        if (controller.signal.aborted) return;
        const message =
          err instanceof Error ? err.message : 'Route calculation failed';
        showToast(`Could not calculate route (${message})`);
      } finally {
        if (!controller.signal.aborted) {
          setIsCalculating(false);
        }
      }
    },
    [showToast]
  );

  // Evaluate nearest upcoming hazard along heading
  const evaluateUpcomingHazard = useCallback(
    (lng: number, lat: number, bearing: number, speedKmh: number) => {
      const speedMps = Math.max(speedKmh / 3.6, 4);
      let best: ActiveAlert | null = null;

      for (const h of hazardsRef.current) {
        if (dismissedIdsRef.current.has(h.id)) continue;
        const dist = haversineMeters(lng, lat, h.lng, h.lat);
        const meta = HAZARD_META[h.type];
        const triggerDist = Math.max(
          meta.minAlertMeters,
          speedMps * meta.lookaheadSeconds
        );

        if (dist > triggerDist) continue;

        const bearingToHazard = computeBearing(lng, lat, h.lng, h.lat);
        const headingDelta = Math.abs(
          shortestAngleDiff(bearing, bearingToHazard)
        );
        if (headingDelta > 65 && dist > 30) continue;

        if (!best || dist < best.distanceMeters) {
          best = {
            hazard: h,
            distanceMeters: dist,
            triggerDistanceMeters: triggerDist,
          };
        }
      }

      setActiveAlert(best);

      if (best && !spokenIdsRef.current.has(best.hazard.id)) {
        spokenIdsRef.current.add(best.hazard.id);
        const meta = HAZARD_META[best.hazard.type];
        const roundedMeters = Math.max(
          20,
          Math.round(best.distanceMeters / 10) * 10
        );
        speakHazardWarning(
          `${meta.speechName} ahead in ${roundedMeters} meters`,
          settingsRef.current.voiceEnabled
        );
      }
    },
    []
  );

  // 60fps requestAnimationFrame loop
  useEffect(() => {
    let rafId = 0;
    let lastFrameTime = performance.now();
    let lastHudUpdate = 0;

    const tick = (now: number) => {
      const dt = Math.min((now - lastFrameTime) / 1000, 0.1);
      lastFrameTime = now;

      const s = settingsRef.current;
      const isNav = navStateRef.current === 'navigating';
      let currentSpeedKmh = 0;

      if (isNav && isDrivingRef.current && s.driveSource === 'sim' && routeCoords.length >= 2) {
        const variance = Math.sin(now * 0.0012) * 1.8;
        currentSpeedKmh = Math.max(20, s.simSpeedKmh + variance);
        const speedMps = currentSpeedKmh / 3.6;
        routeDistRef.current =
          (routeDistRef.current + speedMps * dt) %
          Math.max(routeMetrics.totalLengthMeters, 1);

        const sample = sampleRouteAtDistance(
          routeCoords,
          routeMetrics,
          routeDistRef.current
        );
        vehicleRef.current = {
          lng: sample.lng,
          lat: sample.lat,
          bearing: sample.bearing,
          speedKmh: currentSpeedKmh,
        };
      } else if (isNav && isDrivingRef.current && s.driveSource === 'gps') {
        currentSpeedKmh = vehicleRef.current.speedKmh;
      }

      const v = vehicleRef.current;
      const shouldFollow = isNav && isDrivingRef.current && isFollowingRef.current;
      mapRef.current?.updateVehicle(
        v.lng,
        v.lat,
        v.bearing,
        shouldFollow,
        now * 0.004,
        isNav ? 52 : 0
      );

      // Throttle React HUD state updates to ~10 Hz
      if (now - lastHudUpdate >= 100) {
        lastHudUpdate = now;
        setHudSpeedKmh(isNav && isDrivingRef.current ? currentSpeedKmh : 0);

        if (isNav && isDrivingRef.current) {
          const steps = activeRouteRef.current?.steps ?? [];
          setTurnCue(
            getTurnCueFromSteps(
              steps,
              routeDistRef.current,
              v.lng,
              v.lat,
              s.driveSource === 'gps'
            )
          );
          evaluateUpcomingHazard(v.lng, v.lat, v.bearing, currentSpeedKmh);
        } else {
          setActiveAlert(null);
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [routeCoords, routeMetrics, evaluateUpcomingHazard]);

  // Ensure GPS watcher is active when navigating with Real GPS
  useEffect(() => {
    if (navState === 'navigating' && isDriving && settings.driveSource === 'gps') {
      gpsService.startWatching();
      if (gps.status === 'denied' || gps.status === 'unavailable') {
        showToast(gps.errorMessage || 'GPS unavailable on this device');
      }
    }
  }, [navState, isDriving, settings.driveSource, gps.status, gps.errorMessage, showToast]);

  const handleOpenPlanner = () => {
    if (!startPoint) setStartPoint(currentLocation);
    setNavState('planning');
  };

  const handleChangeStart = (pt: PlacePoint | null) => {
    setStartPoint(pt);
    if (pt && endPoint) {
      calculateRoutes(pt, endPoint);
    }
  };

  const handleChangeEnd = (pt: PlacePoint | null) => {
    setEndPoint(pt);
    const effectiveStart = startPoint ?? currentLocation;
    if (!startPoint) setStartPoint(effectiveStart);
    if (pt) {
      calculateRoutes(effectiveStart, pt);
    }
  };

  const handleSwapEndpoints = () => {
    const prevStart = startPoint ?? currentLocation;
    const prevEnd = endPoint;
    setStartPoint(prevEnd);
    setEndPoint(prevStart);
    if (prevEnd && prevStart) {
      calculateRoutes(prevEnd, prevStart);
    }
  };

  const handleUseDemoPreset = () => {
    setStartPoint(DEMO_GURUGRAM_START);
    setEndPoint(DEMO_GURUGRAM_END);
    calculateRoutes(DEMO_GURUGRAM_START, DEMO_GURUGRAM_END);
  };

  const handleMapPick = async (lng: number, lat: number) => {
    const target = pickTarget;
    setPickTarget(null);
    if (target === 'pin') {
      setPickedPinCoords({ lng, lat });
      setReportOpen(true);
      return;
    }
    const place = await reversePhotonPlace(lng, lat);
    if (target === 'start') {
      handleChangeStart(place);
    } else if (target === 'end') {
      handleChangeEnd(place);
    }
  };

  const beginNavigation = (mode: 'gps' | 'sim') => {
    if (!activeRoute || activeRoute.coords.length < 2) return;
    unlockAudioAndSpeech();

    setSettings((p) => ({ ...p, driveSource: mode }));
    routeDistRef.current = 0;
    const startSample = sampleRouteAtDistance(
      activeRoute.coords,
      computeRouteMetrics(activeRoute.coords),
      0
    );
    vehicleRef.current = {
      lng: startSample.lng,
      lat: startSample.lat,
      bearing: startSample.bearing,
      speedKmh: mode === 'sim' ? settings.simSpeedKmh : 0,
    };
    dismissedIdsRef.current.clear();
    spokenIdsRef.current.clear();
    setIsFollowing(true);
    setIsDriving(true);
    setNavState('navigating');
    mapRef.current?.recenterTo(startSample.lng, startSample.lat, startSample.bearing, 52);
  };

  const handleClearOrEndNavigation = () => {
    routeAbortRef.current?.abort();
    setIsDriving(false);
    setBatterySaver(false);
    setNavState('idle');
    setRoutes([]);
    setSelectedRouteIndex(0);
    setStartPoint(null);
    setEndPoint(null);
    setActiveAlert(null);
    setHudSpeedKmh(0);
    setIsFollowing(true);
    const v = vehicleRef.current;
    mapRef.current?.resetExploreCamera(v.lng, v.lat);
  };

  const handleToggleDrive = () => {
    unlockAudioAndSpeech();
    setIsDriving((prev) => {
      const next = !prev;
      if (next) {
        setIsFollowing(true);
        const v = vehicleRef.current;
        mapRef.current?.recenterTo(v.lng, v.lat, v.bearing, 52);
      }
      return next;
    });
  };

  const handleRecenter = () => {
    setIsFollowing(true);
    const v = vehicleRef.current;
    mapRef.current?.recenterTo(
      v.lng,
      v.lat,
      v.bearing,
      navState === 'navigating' ? 52 : 0
    );
  };

  const handleSimulateJolt = () => {
    unlockAudioAndSpeech();
    setJoltPulseTick((t) => t + 1);
    navigator.vibrate?.([40, 30, 80]);
    playJoltChime();

    const v = vehicleRef.current;
    const newHazard: Hazard = {
      id: `jolt-${Date.now()}`,
      type: 'pothole',
      lng: v.lng,
      lat: v.lat,
      bearing: v.bearing,
      reports: 1,
      autoDetected: true,
      createdAt: Date.now(),
    };
    dismissedIdsRef.current.add(newHazard.id);
    spokenIdsRef.current.add(newHazard.id);
    setLocalHazards((prev) => [...prev, newHazard]);
    showToast('Pothole auto-detected · Added to map');
  };

  const handleReportHazard = (type: HazardType) => {
    unlockAudioAndSpeech();
    navigator.vibrate?.(30);
    playReportChime();

    const v = vehicleRef.current;
    const newHazard: Hazard = {
      id: `user-${Date.now()}`,
      type,
      lng: v.lng,
      lat: v.lat,
      bearing: v.bearing,
      reports: 1,
      createdAt: Date.now(),
    };
    dismissedIdsRef.current.add(newHazard.id);
    spokenIdsRef.current.add(newHazard.id);
    setLocalHazards((prev) => [...prev, newHazard]);
    setReportOpen(false);
    showToast(`${HAZARD_META[type].label} reported · Pin dropped`);
  };

  const handleSubmitPothole = (payload: PotholeReportPayload) => {
    unlockAudioAndSpeech();
    navigator.vibrate?.(40);
    playReportChime();

    const v = vehicleRef.current;
    const newHazard: Hazard = {
      id: `pothole-${Date.now()}`,
      type: 'pothole',
      lng: payload.lng,
      lat: payload.lat,
      bearing: v.bearing,
      reports: 1,
      verifiedByAi: payload.verifiedByAi,
      confidence: payload.confidence,
      detectionCount: payload.detectionCount,
      thumbnailDataUrl: payload.thumbnailDataUrl,
      createdAt: Date.now(),
    };
    dismissedIdsRef.current.add(newHazard.id);
    spokenIdsRef.current.add(newHazard.id);
    setLocalHazards((prev) => [...prev, newHazard]);
    setPickedPinCoords(null);
    setReportOpen(false);

    if (payload.viaPhotoGpsOrMap) {
      mapRef.current?.recenterTo(
        payload.lng,
        payload.lat,
        0,
        navState === 'navigating' ? 52 : 0
      );
    }

    showToast(
      payload.verifiedByAi
        ? 'Verified pothole pinned on map'
        : 'Pothole pinned on map'
    );
  };

  const selectedHazard = useMemo(
    () => hazards.find((h) => h.id === selectedHazardId) ?? null,
    [hazards, selectedHazardId]
  );

  const handleDismissNotThere = (hazardId: string) => {
    dismissedIdsRef.current.add(hazardId);
    setLocalHazards((prev) => prev.filter((h) => h.id !== hazardId));
    setRoutes((prev) =>
      prev.map((r) => ({
        ...r,
        hazards: r.hazards.filter((h) => h.id !== hazardId),
      }))
    );
    setSelectedHazardId((prev) => (prev === hazardId ? null : prev));
    setActiveAlert(null);
    showToast('Thanks! Hazard downvoted & cleared');
  };

  const handleVehicleModeChange = (mode: VehicleMode) => {
    setSettings((prev) => ({ ...prev, vehicleMode: mode }));
  };

  const handleLocateMe = async () => {
    const snap = await gpsService.requestSingleFix();
    if (snap.status === 'active' && snap.lng != null && snap.lat != null) {
      setIsFollowing(true);
      mapRef.current?.recenterTo(
        snap.lng,
        snap.lat,
        snap.heading ?? 0,
        navState === 'navigating' ? 52 : 0
      );
      showToast(
        snap.accuracyMeters != null
          ? `GPS centered (±${snap.accuracyMeters} m)`
          : 'GPS centered'
      );
    } else {
      showToast(snap.errorMessage || 'Unable to acquire GPS fix');
    }
  };

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden select-none touch-none bg-[#0B0F14]">
      {/* 60fps MapLibre GL JS Engine */}
      <DriveMap
        ref={mapRef}
        isDark={isDark}
        isNavigating={navState === 'navigating'}
        routes={routes}
        selectedRouteIndex={selectedRouteIndex}
        hazards={hazards}
        startPoint={navState !== 'idle' ? startPoint : null}
        endPoint={navState !== 'idle' ? endPoint : null}
        pickTarget={pickTarget}
        initialVehicle={vehicleRef.current}
        onUserPan={() => setIsFollowing(false)}
        onSelectRoute={(idx) => setSelectedRouteIndex(idx)}
        onMapPick={handleMapPick}
        onHazardClick={(id) => setSelectedHazardId(id)}
      />

      {/* Top Bar */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-2.5 px-3 pt-[calc(env(safe-area-inset-top,0px)+10px)]">
        {pickTarget ? (
          <div
            className={`pointer-events-auto flex items-center justify-between rounded-2xl px-4 py-3 ${
              isDark
                ? 'hud-glass-dark text-white'
                : 'hud-glass-light text-slate-900'
            }`}
          >
            <span className="text-xs font-bold">
              Tap anywhere on the map to set{' '}
              <span className="text-blue-400">
                {pickTarget === 'start'
                  ? 'Start'
                  : pickTarget === 'end'
                    ? 'Destination'
                    : 'Pothole Pin'}
              </span>
            </span>
            <button
              type="button"
              onClick={() => {
                if (pickTarget === 'pin') setReportOpen(true);
                setPickTarget(null);
              }}
              className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="pointer-events-auto flex items-center justify-between gap-2">
            {navState === 'navigating' ? (
              /* Active Turn-by-Turn OSRM Banner */
              <div
                className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-3.5 py-2.5 ${
                  isDark
                    ? 'hud-glass-dark text-white'
                    : 'hud-glass-light text-slate-900'
                }`}
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white">
                  <ManeuverIcon
                    maneuver={turnCue.maneuver}
                    className="w-4 h-4 stroke-[2.5]"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-sm font-black tabular-nums">
                      {turnCue.distanceMeters} m
                    </span>
                    <span
                      className={`truncate text-xs font-semibold ${
                        isDark ? 'text-slate-300' : 'text-slate-700'
                      }`}
                    >
                      · {turnCue.instruction}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              /* Idle / Preview "Where to?" Search Pill */
              <button
                type="button"
                onClick={handleOpenPlanner}
                className={`flex min-w-0 flex-1 items-center gap-2.5 rounded-2xl px-4 py-3 text-left transition active:scale-[0.99] ${
                  isDark
                    ? 'hud-glass-dark text-white'
                    : 'hud-glass-light text-slate-900'
                }`}
              >
                <Search className="w-4 h-4 shrink-0 text-blue-400" />
                <span
                  className={`truncate text-sm font-semibold ${
                    endPoint
                      ? ''
                      : isDark
                        ? 'text-slate-300'
                        : 'text-slate-600'
                  }`}
                >
                  {endPoint ? endPoint.label : 'Where to?'}
                </span>
              </button>
            )}

            {/* Quick Action Toggles */}
            <div
              className={`flex shrink-0 items-center gap-1 rounded-2xl p-1 ${
                isDark
                  ? 'hud-glass-dark text-slate-200'
                  : 'hud-glass-light text-slate-700'
              }`}
            >
              <button
                type="button"
                aria-label="Toggle voice alerts"
                onClick={() =>
                  setSettings((p) => ({ ...p, voiceEnabled: !p.voiceEnabled }))
                }
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10 active:scale-95"
              >
                {settings.voiceEnabled ? (
                  <Volume2 className="w-4 h-4 text-blue-400" />
                ) : (
                  <VolumeX className="w-4 h-4 text-slate-400" />
                )}
              </button>

              <button
                type="button"
                aria-label="Toggle Day/Night mode"
                onClick={() => setIsDark((d) => !d)}
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10 active:scale-95"
              >
                {isDark ? (
                  <Moon className="w-4 h-4 text-indigo-300" />
                ) : (
                  <Sun className="w-4 h-4 text-amber-500" />
                )}
              </button>

              {navState === 'navigating' && (
                <button
                  type="button"
                  aria-label="OLED Battery Saver"
                  onClick={() => setBatterySaver(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10 active:scale-95"
                >
                  <BatteryCharging className="w-4 h-4 text-emerald-400" />
                </button>
              )}

              <button
                type="button"
                aria-label="Open settings"
                onClick={() => setSettingsOpen(true)}
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-white/10 active:scale-95"
              >
                <Settings className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Dynamic Hazard Alert Banner (during navigation) */}
        {navState === 'navigating' && (
          <div className="pointer-events-auto">
            <WarningBanner
              alert={activeAlert}
              isDark={isDark}
              onDismissNotThere={handleDismissNotThere}
            />
          </div>
        )}
      </header>

      {/* Left Floating Sensor Jolt Simulator & Z-Axis Sparkline */}
      {navState !== 'preview' && !pickTarget && (
        <div className="pointer-events-auto fixed left-3 bottom-[calc(env(safe-area-inset-bottom,0px)+118px)] z-20">
          <SensorSparkline
            isDriving={isDriving}
            isDark={isDark}
            joltPulseTick={joltPulseTick}
            onSimulateJolt={handleSimulateJolt}
          />
        </div>
      )}

      {/* Right Floating GPS Status & Re-center Controls */}
      {navState !== 'planning' && !pickTarget && (
        <div className="fixed right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+124px)] z-20 flex flex-col items-end gap-2">
          <button
            type="button"
            onClick={handleLocateMe}
            title="Center on live GPS"
            className={`flex items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-bold shadow-lg active:scale-95 ${
              isDark
                ? 'hud-glass-dark text-slate-200'
                : 'hud-glass-light text-slate-700'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                gps.status === 'active'
                  ? 'bg-emerald-400'
                  : gps.status === 'requesting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-red-400'
              }`}
            />
            <span className="tabular-nums">
              {gps.status === 'active'
                ? gps.accuracyMeters != null
                  ? `GPS ±${gps.accuracyMeters}m`
                  : 'GPS'
                : gps.status === 'requesting'
                  ? 'GPS…'
                  : 'Locate'}
            </span>
          </button>

          <AnimatePresence>
            {!isFollowing && (
              <motion.button
                type="button"
                initial={{ x: 24, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 24, opacity: 0 }}
                onClick={handleRecenter}
                className={`flex items-center gap-2 rounded-full px-4 py-2.5 text-xs font-bold shadow-xl active:scale-95 ${
                  isDark
                    ? 'hud-glass-dark text-blue-400'
                    : 'hud-glass-light text-blue-600'
                }`}
              >
                <LocateFixed className="w-4 h-4" />
                <span>Re-center</span>
              </motion.button>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Toast Confirmation */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ y: 16, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 12, opacity: 0 }}
            className={`pointer-events-none fixed left-1/2 -translate-x-1/2 bottom-[calc(env(safe-area-inset-bottom,0px)+106px)] z-50 whitespace-nowrap rounded-full px-4 py-2 text-xs font-bold shadow-2xl ${
              isDark
                ? 'hud-glass-dark text-emerald-300 border-emerald-500/30'
                : 'hud-glass-light text-emerald-700 border-emerald-500/30'
            }`}
          >
            {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Area: RoutePreviewCard in 'preview', BottomDock in 'idle' / 'navigating' */}
      <footer className="pointer-events-auto fixed inset-x-0 bottom-0 z-20 px-3 pb-[calc(env(safe-area-inset-bottom,0px)+14px)]">
        <AnimatePresence mode="wait">
          {navState === 'preview' && routes.length > 0 ? (
            <RoutePreviewCard
              key="preview-card"
              routes={routes}
              selectedIndex={selectedRouteIndex}
              startPoint={startPoint}
              endPoint={endPoint}
              isDark={isDark}
              onSelectRoute={(idx) => setSelectedRouteIndex(idx)}
              onStartNavigation={() => beginNavigation('gps')}
              onSimulateDrive={() => beginNavigation('sim')}
              onClearRoute={handleClearOrEndNavigation}
            />
          ) : (
            <BottomDock
              key="bottom-dock"
              navState={navState}
              speedKmh={hudSpeedKmh}
              isDriving={isDriving}
              vehicleMode={settings.vehicleMode}
              isDark={isDark}
              onToggleDrive={handleToggleDrive}
              onEndNavigation={handleClearOrEndNavigation}
              onChangeVehicleMode={handleVehicleModeChange}
              onOpenReport={() => setReportOpen(true)}
            />
          )}
        </AnimatePresence>
      </footer>

      {/* Route Planner Sheet */}
      <RoutePlannerSheet
        open={navState === 'planning' && pickTarget === null}
        isDark={isDark}
        startPoint={startPoint}
        endPoint={endPoint}
        currentLocation={currentLocation}
        mapBias={mapRef.current?.getCenter() ?? { lng: DEFAULT_CITY_CENTER[0], lat: DEFAULT_CITY_CENTER[1] }}
        isCalculating={isCalculating}
        onClose={() => setNavState(routes.length > 0 ? 'preview' : 'idle')}
        onChangeStart={handleChangeStart}
        onChangeEnd={handleChangeEnd}
        onSwap={handleSwapEndpoints}
        onRequestMapPick={(target) => setPickTarget(target)}
        onUseDemoPreset={handleUseDemoPreset}
      />

      {/* Hazard Detail Popover when tapping a pin */}
      <HazardDetailPopover
        hazard={selectedHazard}
        isDark={isDark}
        onClose={() => setSelectedHazardId(null)}
        onDismissNotThere={handleDismissNotThere}
      />

      {/* 1-Tap & AI Pothole Report Bottom Sheet */}
      <ReportSheet
        open={reportOpen}
        isDark={isDark}
        currentCoords={
          gps.status === 'active' && gps.lng != null && gps.lat != null
            ? { lng: gps.lng, lat: gps.lat }
            : { lng: vehicleRef.current.lng, lat: vehicleRef.current.lat }
        }
        pickedMapCoords={pickedPinCoords}
        onClose={() => setReportOpen(false)}
        onSelectHazard={handleReportHazard}
        onSubmitPothole={handleSubmitPothole}
        onRequestMapPickForPin={() => {
          setReportOpen(false);
          setPickTarget('pin');
        }}
      />

      {/* Settings Drawer / Sheet */}
      <SettingsSheet
        open={settingsOpen}
        isDark={isDark}
        settings={settings}
        gps={gps}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={setSettings}
        onRefreshGps={handleLocateMe}
      />

      {/* OLED Battery Saver Overlay */}
      <AnimatePresence>
        {batterySaver && (
          <BatterySaverOverlay
            turnCue={turnCue}
            speedKmh={hudSpeedKmh}
            activeAlert={activeAlert}
            onExit={() => setBatterySaver(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
