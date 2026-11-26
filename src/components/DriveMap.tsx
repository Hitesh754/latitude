import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  HAZARD_LIST,
  type CalculatedRoute,
  type Hazard,
  type HazardType,
  type PlacePoint,
} from '../types/hazard';
import { buildHeadingConePolygon, lerp, lerpAngle } from '../utils/geo';

const NIGHT_STYLE = 'https://tiles.openfreemap.org/styles/dark';
const DAY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const INITIAL_CENTER: [number, number] = [77.0689, 28.4685];
const EXPLORE_ZOOM = 15.2;
const NAV_ZOOM = 16.8;
const NAV_PITCH = 52;

export interface DriveMapHandle {
  updateVehicle: (
    lng: number,
    lat: number,
    bearing: number,
    follow: boolean,
    pulsePhase?: number,
    pitch?: number
  ) => void;
  recenterTo: (lng: number, lat: number, bearing: number, pitch?: number) => void;
  fitRouteBounds: (coords: [number, number][]) => void;
  resetExploreCamera: (lng: number, lat: number) => void;
  getCenter: () => { lng: number; lat: number };
}

interface DriveMapProps {
  isDark: boolean;
  isNavigating: boolean;
  routes: CalculatedRoute[];
  selectedRouteIndex: number;
  hazards: Hazard[];
  startPoint: PlacePoint | null;
  endPoint: PlacePoint | null;
  pickTarget: 'start' | 'end' | 'pin' | null;
  initialVehicle: { lng: number; lat: number; bearing: number };
  onUserPan: () => void;
  onSelectRoute: (index: number) => void;
  onMapPick: (lng: number, lat: number) => void;
  onHazardClick: (hazardId: string) => void;
}

function createHazardCanvasImage(color: string, shortCode: string): ImageData {
  const size = 84;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 38);
  grad.addColorStop(0, `${color}88`);
  grad.addColorStop(1, `${color}00`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0B0F14';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.88)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 15px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(shortCode, cx, cy + 1);

  return ctx.getImageData(0, 0, size, size);
}

function createVehicleChevronImage(): ImageData {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.arc(cx, cy + 2, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 22, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 15);
  ctx.lineTo(cx + 12, cy + 10);
  ctx.lineTo(cx, cy + 4);
  ctx.lineTo(cx - 12, cy + 10);
  ctx.closePath();
  ctx.fill();

  return ctx.getImageData(0, 0, size, size);
}

function createStartPinImage(): ImageData {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(16, 185, 129, 0.28)';
  ctx.beginPath();
  ctx.arc(cx, cy, 26, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(cx, cy, 11, 0, Math.PI * 2);
  ctx.fill();

  return ctx.getImageData(0, 0, size, size);
}

function createEndPinImage(): ImageData {
  const size = 76;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(cx, 66, 11, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Teardrop pin
  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(cx, 28, 18, Math.PI, 0, false);
  ctx.lineTo(cx, 64);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, 28, 7, 0, Math.PI * 2);
  ctx.fill();

  return ctx.getImageData(0, 0, size, size);
}

function createAiVerifiedPotholeImage(): ImageData {
  const size = 92;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  // Emerald AI verification glow
  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 42);
  grad.addColorStop(0, 'rgba(16, 185, 129, 0.72)');
  grad.addColorStop(1, 'rgba(16, 185, 129, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 42, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0B0F14';
  ctx.beginPath();
  ctx.arc(cx, cy, 24, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#EF4444';
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 20, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 14px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PH', cx, cy + 1);

  // Small green checkmark badge on top-right
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.arc(cx + 15, cy - 15, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 11, cy - 15);
  ctx.lineTo(cx + 14, cy - 12);
  ctx.lineTo(cx + 19, cy - 18);
  ctx.stroke();

  return ctx.getImageData(0, 0, size, size);
}

function createVehicleDotImage(): ImageData {
  const size = 56;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.arc(cx, cy + 1.5, 16, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(cx, cy, 10, 0, Math.PI * 2);
  ctx.fill();

  return ctx.getImageData(0, 0, size, size);
}

function registerCanvasImages(map: maplibregl.Map) {
  for (const meta of HAZARD_LIST) {
    const id = `hazard-${meta.type}`;
    if (!map.hasImage(id)) {
      map.addImage(id, createHazardCanvasImage(meta.color, meta.shortCode), {
        pixelRatio: 2,
      });
    }
  }
  if (!map.hasImage('hazard-pothole-ai')) {
    map.addImage('hazard-pothole-ai', createAiVerifiedPotholeImage(), {
      pixelRatio: 2,
    });
  }
  if (!map.hasImage('vehicle-chevron')) {
    map.addImage('vehicle-chevron', createVehicleChevronImage(), {
      pixelRatio: 2,
    });
  }
  if (!map.hasImage('vehicle-dot')) {
    map.addImage('vehicle-dot', createVehicleDotImage(), {
      pixelRatio: 2,
    });
  }
  if (!map.hasImage('pin-start')) {
    map.addImage('pin-start', createStartPinImage(), { pixelRatio: 2 });
  }
  if (!map.hasImage('pin-end')) {
    map.addImage('pin-end', createEndPinImage(), { pixelRatio: 2 });
  }
}

function buildHazardsGeoJSON(hazards: Hazard[]): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: hazards.map((h) => ({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: [h.lng, h.lat],
      },
      properties: {
        id: h.id,
        type: h.type as HazardType,
        icon:
          h.verifiedByAi && h.type === 'pothole'
            ? 'hazard-pothole-ai'
            : `hazard-${h.type}`,
        reports: h.reports,
      },
    })),
  };
}

function buildActiveRouteGeoJSON(
  routes: CalculatedRoute[],
  selectedIndex: number
): GeoJSON.FeatureCollection {
  const active = routes[selectedIndex];
  if (!active || active.coords.length < 2) {
    return { type: 'FeatureCollection', features: [] };
  }
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'LineString', coordinates: active.coords },
        properties: { routeIndex: selectedIndex },
      },
    ],
  };
}

function buildAltRoutesGeoJSON(
  routes: CalculatedRoute[],
  selectedIndex: number
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: routes
      .map((r, idx) => ({ r, idx }))
      .filter(({ r, idx }) => idx !== selectedIndex && r.coords.length >= 2)
      .map(({ r, idx }) => ({
        type: 'Feature' as const,
        geometry: { type: 'LineString' as const, coordinates: r.coords },
        properties: { routeIndex: idx },
      })),
  };
}

function buildEndpointsGeoJSON(
  startPoint: PlacePoint | null,
  endPoint: PlacePoint | null
): GeoJSON.FeatureCollection {
  const features: GeoJSON.Feature[] = [];
  if (startPoint) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [startPoint.lng, startPoint.lat] },
      properties: { icon: 'pin-start' },
    });
  }
  if (endPoint) {
    features.push({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [endPoint.lng, endPoint.lat] },
      properties: { icon: 'pin-end' },
    });
  }
  return { type: 'FeatureCollection', features };
}

function buildVehicleGeoJSON(
  lng: number,
  lat: number,
  bearing: number
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [lng, lat] },
        properties: { bearing },
      },
    ],
  };
}

function buildConeGeoJSON(
  lng: number,
  lat: number,
  bearing: number
): GeoJSON.FeatureCollection {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: {
          type: 'Polygon',
          coordinates: [buildHeadingConePolygon(lng, lat, bearing, 60, 48)],
        },
        properties: {},
      },
    ],
  };
}

export const DriveMap = forwardRef<DriveMapHandle, DriveMapProps>(
  function DriveMap(
    {
      isDark,
      isNavigating,
      routes,
      selectedRouteIndex,
      hazards,
      startPoint,
      endPoint,
      pickTarget,
      initialVehicle,
      onUserPan,
      onSelectRoute,
      onMapPick,
      onHazardClick,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<maplibregl.Map | null>(null);
    const styleReadyRef = useRef(false);
    const isDarkRef = useRef(isDark);

    const routesRef = useRef(routes);
    const isNavigatingRef = useRef(isNavigating);
    isNavigatingRef.current = isNavigating;
    const selectedIdxRef = useRef(selectedRouteIndex);
    const hazardsRef = useRef(hazards);
    const startRef = useRef(startPoint);
    const endRef = useRef(endPoint);
    const pickTargetRef = useRef(pickTarget);
    const vehicleRef = useRef(initialVehicle);
    const cameraStateRef = useRef({
      lng: initialVehicle.lng,
      lat: initialVehicle.lat,
      bearing: initialVehicle.bearing,
    });

    const onUserPanRef = useRef(onUserPan);
    const onSelectRouteRef = useRef(onSelectRoute);
    const onMapPickRef = useRef(onMapPick);
    const onHazardClickRef = useRef(onHazardClick);

    onUserPanRef.current = onUserPan;
    onSelectRouteRef.current = onSelectRoute;
    onMapPickRef.current = onMapPick;
    onHazardClickRef.current = onHazardClick;

    routesRef.current = routes;
    selectedIdxRef.current = selectedRouteIndex;
    hazardsRef.current = hazards;
    startRef.current = startPoint;
    endRef.current = endPoint;
    pickTargetRef.current = pickTarget;

    const attachCustomLayers = (map: maplibregl.Map) => {
      registerCanvasImages(map);

      if (!map.getSource('alt-routes-source')) {
        map.addSource('alt-routes-source', {
          type: 'geojson',
          data: buildAltRoutesGeoJSON(routesRef.current, selectedIdxRef.current),
        });
      }

      if (!map.getLayer('alt-routes-layer')) {
        map.addLayer({
          id: 'alt-routes-layer',
          type: 'line',
          source: 'alt-routes-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#64748B',
            'line-width': 6,
            'line-opacity': 0.78,
          },
        });
      }

      if (!map.getSource('route-source')) {
        map.addSource('route-source', {
          type: 'geojson',
          data: buildActiveRouteGeoJSON(routesRef.current, selectedIdxRef.current),
        });
      }

      if (!map.getLayer('route-casing')) {
        map.addLayer({
          id: 'route-casing',
          type: 'line',
          source: 'route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#1E3A8A',
            'line-width': 12,
            'line-opacity': 0.88,
          },
        });
      }

      if (!map.getLayer('route-glow')) {
        map.addLayer({
          id: 'route-glow',
          type: 'line',
          source: 'route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#60A5FA',
            'line-width': 16,
            'line-blur': 8,
            'line-opacity': 0.42,
          },
        });
      }

      if (!map.getLayer('route-line')) {
        map.addLayer({
          id: 'route-line',
          type: 'line',
          source: 'route-source',
          layout: { 'line-join': 'round', 'line-cap': 'round' },
          paint: {
            'line-color': '#3B82F6',
            'line-width': 6.5,
            'line-opacity': 0.98,
          },
        });
      }

      if (!map.getSource('endpoints-source')) {
        map.addSource('endpoints-source', {
          type: 'geojson',
          data: buildEndpointsGeoJSON(startRef.current, endRef.current),
        });
      }

      if (!map.getLayer('endpoints-layer')) {
        map.addLayer({
          id: 'endpoints-layer',
          type: 'symbol',
          source: 'endpoints-source',
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': 0.9,
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      if (!map.getSource('hazards-source')) {
        map.addSource('hazards-source', {
          type: 'geojson',
          data: buildHazardsGeoJSON(hazardsRef.current),
        });
      }

      if (!map.getLayer('hazards-layer')) {
        map.addLayer({
          id: 'hazards-layer',
          type: 'symbol',
          source: 'hazards-source',
          layout: {
            'icon-image': ['get', 'icon'],
            'icon-size': [
              'interpolate',
              ['linear'],
              ['zoom'],
              12,
              0.62,
              17,
              1.0,
            ],
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      const v = vehicleRef.current;

      if (!map.getSource('vehicle-cone-source')) {
        map.addSource('vehicle-cone-source', {
          type: 'geojson',
          data: buildConeGeoJSON(v.lng, v.lat, v.bearing),
        });
      }

      if (!map.getLayer('vehicle-cone-layer')) {
        map.addLayer({
          id: 'vehicle-cone-layer',
          type: 'fill',
          source: 'vehicle-cone-source',
          layout: {
            visibility: isNavigatingRef.current ? 'visible' : 'none',
          },
          paint: {
            'fill-color': '#3B82F6',
            'fill-opacity': 0.22,
          },
        });
      }

      if (!map.getSource('vehicle-source')) {
        map.addSource('vehicle-source', {
          type: 'geojson',
          data: buildVehicleGeoJSON(v.lng, v.lat, v.bearing),
        });
      }

      if (!map.getLayer('vehicle-halo')) {
        map.addLayer({
          id: 'vehicle-halo',
          type: 'circle',
          source: 'vehicle-source',
          paint: {
            'circle-radius': 24,
            'circle-color': '#3B82F6',
            'circle-opacity': 0.24,
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#60A5FA',
            'circle-stroke-opacity': 0.55,
          },
        });
      }

      if (!map.getLayer('vehicle-puck')) {
        map.addLayer({
          id: 'vehicle-puck',
          type: 'symbol',
          source: 'vehicle-source',
          layout: {
            'icon-image': isNavigatingRef.current
              ? 'vehicle-chevron'
              : 'vehicle-dot',
            'icon-size': isNavigatingRef.current ? 0.92 : 0.72,
            'icon-rotate': ['get', 'bearing'],
            'icon-rotation-alignment': 'map',
            'icon-allow-overlap': true,
            'icon-ignore-placement': true,
          },
        });
      }

      styleReadyRef.current = true;
    };

    // Initialize MapLibre ONCE
    useEffect(() => {
      if (!containerRef.current || mapRef.current) return;

      const map = new maplibregl.Map({
        container: containerRef.current,
        style: isDarkRef.current ? NIGHT_STYLE : DAY_STYLE,
        center: INITIAL_CENTER,
        zoom: EXPLORE_ZOOM,
        pitch: 0,
        bearing: 0,
        attributionControl: false,
        maxPitch: 65,
      });

      map.addControl(
        new maplibregl.AttributionControl({ compact: true }),
        'bottom-right'
      );

      map.once('load', () => {
        attachCustomLayers(map);
      });

      map.on('dragstart', () => {
        onUserPanRef.current();
      });

      map.on('click', (e) => {
        if (pickTargetRef.current) {
          onMapPickRef.current(e.lngLat.lng, e.lngLat.lat);
          return;
        }
        if (map.getLayer('hazards-layer')) {
          const hazardHits = map.queryRenderedFeatures(e.point, {
            layers: ['hazards-layer'],
          });
          const hazardId = hazardHits[0]?.properties?.id;
          if (typeof hazardId === 'string') {
            onHazardClickRef.current(hazardId);
            return;
          }
        }
        if (map.getLayer('alt-routes-layer')) {
          const hits = map.queryRenderedFeatures(e.point, {
            layers: ['alt-routes-layer'],
          });
          const idx = hits[0]?.properties?.routeIndex;
          if (typeof idx === 'number') {
            onSelectRouteRef.current(idx);
          }
        }
      });

      mapRef.current = map;

      return () => {
        styleReadyRef.current = false;
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Cursor feedback when picking on map
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;
      map.getCanvas().style.cursor = pickTarget ? 'crosshair' : '';
    }, [pickTarget]);

    // Switch Day / Night basemap cleanly without recreating Map instance
    useEffect(() => {
      if (isDarkRef.current === isDark) return;
      isDarkRef.current = isDark;
      const map = mapRef.current;
      if (!map) return;

      styleReadyRef.current = false;
      map.once('style.load', () => {
        attachCustomLayers(map);
      });
      map.setStyle(isDark ? NIGHT_STYLE : DAY_STYLE);
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isDark]);

    // Update active & alternative route GeoJSON
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const activeSrc = map.getSource('route-source') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (activeSrc) {
        activeSrc.setData(buildActiveRouteGeoJSON(routes, selectedRouteIndex));
      }
      const altSrc = map.getSource('alt-routes-source') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (altSrc) {
        altSrc.setData(buildAltRoutesGeoJSON(routes, selectedRouteIndex));
      }
    }, [routes, selectedRouteIndex]);

    // Update start/end markers
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const src = map.getSource('endpoints-source') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (src) {
        src.setData(buildEndpointsGeoJSON(startPoint, endPoint));
      }
    }, [startPoint, endPoint]);

    // Toggle small blue dot (idle/planning/preview) vs directional arrow (navigating)
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      if (map.getLayer('vehicle-puck')) {
        map.setLayoutProperty(
          'vehicle-puck',
          'icon-image',
          isNavigating ? 'vehicle-chevron' : 'vehicle-dot'
        );
        map.setLayoutProperty(
          'vehicle-puck',
          'icon-size',
          isNavigating ? 0.92 : 0.72
        );
      }
      if (map.getLayer('vehicle-cone-layer')) {
        map.setLayoutProperty(
          'vehicle-cone-layer',
          'visibility',
          isNavigating ? 'visible' : 'none'
        );
      }
    }, [isNavigating]);

    // Update hazards GeoJSON
    useEffect(() => {
      const map = mapRef.current;
      if (!map || !styleReadyRef.current) return;
      const src = map.getSource('hazards-source') as
        | maplibregl.GeoJSONSource
        | undefined;
      if (src) {
        src.setData(buildHazardsGeoJSON(hazards));
      }
    }, [hazards]);

    useImperativeHandle(ref, () => ({
      updateVehicle(lng, lat, bearing, follow, pulsePhase = 0, pitch = NAV_PITCH) {
        vehicleRef.current = { lng, lat, bearing };
        const map = mapRef.current;
        if (!map || !styleReadyRef.current) return;

        const vSrc = map.getSource('vehicle-source') as
          | maplibregl.GeoJSONSource
          | undefined;
        if (vSrc) {
          vSrc.setData(buildVehicleGeoJSON(lng, lat, bearing));
        }

        const cSrc = map.getSource('vehicle-cone-source') as
          | maplibregl.GeoJSONSource
          | undefined;
        if (cSrc) {
          cSrc.setData(buildConeGeoJSON(lng, lat, bearing));
        }

        if (map.getLayer('vehicle-halo')) {
          const pulse = 0.5 + 0.5 * Math.sin(pulsePhase);
          map.setPaintProperty('vehicle-halo', 'circle-radius', 21 + pulse * 8);
          map.setPaintProperty('vehicle-halo', 'circle-opacity', 0.28 - pulse * 0.12);
        }

        if (follow) {
          const cam = cameraStateRef.current;
          cam.lng = lerp(cam.lng, lng, 0.16);
          cam.lat = lerp(cam.lat, lat, 0.16);
          cam.bearing = lerpAngle(cam.bearing, bearing, 0.1);

          map.jumpTo({
            center: [cam.lng, cam.lat],
            bearing: cam.bearing,
            pitch,
          });
        }
      },
      recenterTo(lng, lat, bearing, pitch = NAV_PITCH) {
        cameraStateRef.current = { lng, lat, bearing };
        const map = mapRef.current;
        if (!map) return;
        map.easeTo({
          center: [lng, lat],
          bearing,
          pitch,
          zoom: pitch > 0 ? NAV_ZOOM : EXPLORE_ZOOM,
          duration: 550,
        });
      },
      fitRouteBounds(coords) {
        const map = mapRef.current;
        if (!map || coords.length < 2) return;
        const bounds = new maplibregl.LngLatBounds(coords[0], coords[0]);
        for (const c of coords) {
          bounds.extend(c);
        }
        map.fitBounds(bounds, {
          padding: { top: 140, bottom: 240, left: 48, right: 48 },
          pitch: 0,
          bearing: 0,
          duration: 650,
        });
      },
      resetExploreCamera(lng, lat) {
        cameraStateRef.current = { lng, lat, bearing: 0 };
        const map = mapRef.current;
        if (!map) return;
        map.easeTo({
          center: [lng, lat],
          pitch: 0,
          bearing: 0,
          zoom: EXPLORE_ZOOM,
          duration: 600,
        });
      },
      getCenter() {
        const map = mapRef.current;
        if (!map) return { lng: INITIAL_CENTER[0], lat: INITIAL_CENTER[1] };
        const c = map.getCenter();
        return { lng: c.lng, lat: c.lat };
      },
    }));

    return (
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive road hazard navigation map"
      />
    );
  }
);
