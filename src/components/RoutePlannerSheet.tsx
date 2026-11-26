import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowUpDown,
  LocateFixed,
  MapPin,
  Navigation,
  Route,
  Search,
  X,
} from 'lucide-react';
import type { PlacePoint } from '../types/hazard';
import { searchPhotonPlaces } from '../utils/routing';

interface RoutePlannerSheetProps {
  open: boolean;
  isDark: boolean;
  startPoint: PlacePoint | null;
  endPoint: PlacePoint | null;
  currentLocation: PlacePoint;
  mapBias: { lng: number; lat: number };
  isCalculating: boolean;
  onClose: () => void;
  onChangeStart: (pt: PlacePoint | null) => void;
  onChangeEnd: (pt: PlacePoint | null) => void;
  onSwap: () => void;
  onRequestMapPick: (target: 'start' | 'end') => void;
  onUseDemoPreset: () => void;
}

export function RoutePlannerSheet({
  open,
  isDark,
  startPoint,
  endPoint,
  currentLocation,
  mapBias,
  isCalculating,
  onClose,
  onChangeStart,
  onChangeEnd,
  onSwap,
  onRequestMapPick,
  onUseDemoPreset,
}: RoutePlannerSheetProps) {
  const [activeField, setActiveField] = useState<'start' | 'end'>('end');
  const [startQuery, setStartQuery] = useState(
    startPoint?.label ?? 'Current Location'
  );
  const [endQuery, setEndQuery] = useState(endPoint?.label ?? '');
  const [results, setResults] = useState<PlacePoint[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const endInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setStartQuery(startPoint?.label ?? 'Current Location');
      setEndQuery(endPoint?.label ?? '');
      setActiveField('end');
      setResults([]);
      window.setTimeout(() => endInputRef.current?.focus(), 120);
    }
  }, [open, startPoint, endPoint]);

  const activeQuery = activeField === 'start' ? startQuery : endQuery;

  // 300ms debounced Photon autocomplete with AbortController
  useEffect(() => {
    if (!open) return;
    const trimmed = activeQuery.trim();
    if (
      trimmed.length < 2 ||
      (activeField === 'start' && trimmed === 'Current Location')
    ) {
      setResults([]);
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    setIsSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const items = await searchPhotonPlaces(
          trimmed,
          mapBias.lat,
          mapBias.lng,
          controller.signal
        );
        if (!controller.signal.aborted) {
          setResults(items);
          setIsSearching(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, activeQuery, activeField, mapBias.lat, mapBias.lng]);

  const handleSelectSuggestion = (place: PlacePoint) => {
    setResults([]);
    if (activeField === 'start') {
      setStartQuery(place.label);
      onChangeStart(place);
      setActiveField('end');
      endInputRef.current?.focus();
    } else {
      setEndQuery(place.label);
      onChangeEnd(place);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0, y: -18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -18 }}
          transition={{ type: 'spring', stiffness: 380, damping: 32 }}
          className={`fixed inset-0 z-40 flex flex-col pt-[calc(env(safe-area-inset-top,0px)+10px)] pb-[calc(env(safe-area-inset-bottom,0px)+14px)] px-3 ${
            isDark
              ? 'bg-[#0B0F14]/96 text-white backdrop-blur-2xl'
              : 'bg-slate-50/96 text-slate-900 backdrop-blur-2xl'
          }`}
        >
          {/* Header */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Navigation className="w-4 h-4 text-blue-500" />
              <h2 className="text-base font-extrabold tracking-tight">
                Plan Route
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close route planner"
              className={`flex h-9 w-9 items-center justify-center rounded-full ${
                isDark
                  ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                  : 'bg-slate-900/10 text-slate-700 hover:bg-slate-900/15'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Start & Destination Inputs + Swap */}
          <div
            className={`relative rounded-2xl p-3 border ${
              isDark
                ? 'bg-white/[0.04] border-white/10'
                : 'bg-white border-slate-200 shadow-sm'
            }`}
          >
            <div className="flex items-center gap-2.5 pr-10">
              <span className="h-3 w-3 shrink-0 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20" />
              <input
                type="text"
                value={startQuery}
                onFocus={() => {
                  setActiveField('start');
                  if (startQuery === 'Current Location') setStartQuery('');
                }}
                onChange={(e) => setStartQuery(e.target.value)}
                placeholder="Choose start location..."
                className={`w-full bg-transparent py-1.5 text-sm font-semibold outline-none ${
                  isDark ? 'placeholder:text-slate-500' : 'placeholder:text-slate-400'
                }`}
              />
              <button
                type="button"
                onClick={() => onRequestMapPick('start')}
                title="Pick start on map"
                className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  isDark
                    ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Pick on map
              </button>
            </div>

            <div
              className={`my-2 ml-6 h-px ${
                isDark ? 'bg-white/10' : 'bg-slate-200'
              }`}
            />

            <div className="flex items-center gap-2.5 pr-10">
              <MapPin className="w-4 h-4 shrink-0 text-red-500 -ml-0.5" />
              <input
                ref={endInputRef}
                type="text"
                value={endQuery}
                onFocus={() => setActiveField('end')}
                onChange={(e) => setEndQuery(e.target.value)}
                placeholder="Search destination..."
                className={`w-full bg-transparent py-1.5 text-sm font-semibold outline-none ${
                  isDark ? 'placeholder:text-slate-500' : 'placeholder:text-slate-400'
                }`}
              />
              <button
                type="button"
                onClick={() => onRequestMapPick('end')}
                title="Pick destination on map"
                className={`shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                  isDark
                    ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                Pick on map
              </button>
            </div>

            {/* Swap button */}
            <button
              type="button"
              onClick={onSwap}
              aria-label="Swap start and destination"
              className={`absolute right-2.5 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full border transition active:scale-90 ${
                isDark
                  ? 'bg-[#0B0F14] border-white/15 text-slate-200 hover:bg-white/10'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ArrowUpDown className="w-4 h-4" />
            </button>
          </div>

          {/* Quick Actions: Current Location + Optional Demo Gurugram Route */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {activeField === 'start' && (
              <button
                type="button"
                onClick={() => {
                  setStartQuery('Current Location');
                  onChangeStart(currentLocation);
                  setActiveField('end');
                  endInputRef.current?.focus();
                }}
                className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                  isDark
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Use Current Location</span>
              </button>
            )}

            <button
              type="button"
              onClick={onUseDemoPreset}
              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                isDark
                  ? 'bg-blue-500/15 text-blue-300 border border-blue-500/30 hover:bg-blue-500/25'
                  : 'bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              <span>Demo Gurugram Route</span>
            </button>
          </div>

          {/* Live Photon Suggestions */}
          <div className="mt-3 flex-1 overflow-y-auto space-y-1.5">
            {isCalculating && (
              <div className="rounded-xl px-3 py-3 text-xs font-semibold text-blue-400 animate-pulse">
                Calculating routes via OSRM…
              </div>
            )}

            {isSearching && (
              <div className="flex items-center gap-2 px-3 py-3 text-xs text-slate-400">
                <Search className="w-3.5 h-3.5 animate-spin" />
                <span>Searching places…</span>
              </div>
            )}

            {!isSearching &&
              results.map((item, idx) => (
                <button
                  key={`${item.lng}-${item.lat}-${idx}`}
                  type="button"
                  onClick={() => handleSelectSuggestion(item)}
                  className={`flex w-full items-start gap-3 rounded-2xl px-3.5 py-3 text-left transition active:scale-[0.99] ${
                    isDark
                      ? 'hover:bg-white/[0.07] border border-transparent hover:border-white/10'
                      : 'hover:bg-white border border-transparent hover:border-slate-200'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                      isDark
                        ? 'bg-white/10 text-slate-300'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold">{item.label}</div>
                    {item.sublabel && (
                      <div
                        className={`truncate text-xs ${
                          isDark ? 'text-slate-400' : 'text-slate-500'
                        }`}
                      >
                        {item.sublabel}
                      </div>
                    )}
                  </div>
                </button>
              ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
