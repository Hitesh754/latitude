import { motion } from 'framer-motion';
import { Navigation, Play, X } from 'lucide-react';
import type { CalculatedRoute, PlacePoint } from '../types/hazard';

interface RoutePreviewCardProps {
  routes: CalculatedRoute[];
  selectedIndex: number;
  startPoint: PlacePoint | null;
  endPoint: PlacePoint | null;
  isDark: boolean;
  onSelectRoute: (index: number) => void;
  onStartNavigation: () => void;
  onSimulateDrive: () => void;
  onClearRoute: () => void;
}

function formatDuration(seconds: number): string {
  const mins = Math.max(1, Math.round(seconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return `${hrs}h ${rem}m`;
}

function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(1)} km`;
}

export function RoutePreviewCard({
  routes,
  selectedIndex,
  startPoint,
  endPoint,
  isDark,
  onSelectRoute,
  onStartNavigation,
  onSimulateDrive,
  onClearRoute,
}: RoutePreviewCardProps) {
  return (
    <motion.div
      initial={{ y: 40, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: 40, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
      className={`w-full rounded-3xl p-4 ${
        isDark ? 'hud-glass-dark text-white' : 'hud-glass-light text-slate-900'
      }`}
    >
      {/* Header row with destination & Clear Route */}
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <div
            className={`text-[11px] font-bold uppercase tracking-wider ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            {startPoint?.label ?? 'Start'} →
          </div>
          <div className="truncate text-base font-extrabold tracking-tight">
            {endPoint?.label ?? 'Destination'}
          </div>
        </div>

        <button
          type="button"
          onClick={onClearRoute}
          aria-label="Clear route"
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-90 ${
            isDark
              ? 'bg-white/10 text-slate-300 hover:bg-white/15'
              : 'bg-slate-900/10 text-slate-700 hover:bg-slate-900/15'
          }`}
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Selectable Route Pills */}
      <div className="flex gap-2 overflow-x-auto pb-2.5 no-scrollbar">
        {routes.map((route, idx) => {
          const active = idx === selectedIndex;
          return (
            <button
              key={route.id}
              type="button"
              onClick={() => onSelectRoute(idx)}
              className={`shrink-0 rounded-2xl px-3.5 py-2 text-left transition border ${
                active
                  ? 'bg-blue-600/20 border-blue-500 text-white'
                  : isDark
                    ? 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/[0.08]'
                    : 'bg-slate-900/[0.04] border-slate-900/10 text-slate-700 hover:bg-slate-900/[0.08]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold tabular-nums">
                <span className={active ? 'text-blue-400' : ''}>
                  {idx === 0 ? 'Fastest' : `Alt ${idx}`}
                </span>
                <span>·</span>
                <span>{formatDuration(route.durationSeconds)}</span>
              </div>
              <div
                className={`mt-0.5 text-[11px] font-semibold tabular-nums ${
                  active
                    ? 'text-blue-200'
                    : isDark
                      ? 'text-slate-400'
                      : 'text-slate-500'
                }`}
              >
                {formatDistance(route.distanceMeters)} · {route.hazards.length}{' '}
                hazards
              </div>
            </button>
          );
        })}
      </div>

      {/* Dual CTAs: Start Navigation (GPS) & Simulate Drive */}
      <div className="mt-1 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onStartNavigation}
          className="flex items-center justify-center gap-2 rounded-2xl bg-blue-600 hover:bg-blue-500 py-3 px-3 text-sm font-bold text-white shadow-lg shadow-blue-600/30 transition active:scale-96"
        >
          <Navigation className="w-4 h-4 fill-current" />
          <span>Start Navigation</span>
        </button>

        <button
          type="button"
          onClick={onSimulateDrive}
          className={`flex items-center justify-center gap-2 rounded-2xl py-3 px-3 text-sm font-bold transition active:scale-96 border ${
            isDark
              ? 'bg-white/10 hover:bg-white/15 text-white border-white/15'
              : 'bg-slate-900/10 hover:bg-slate-900/15 text-slate-900 border-slate-900/10'
          }`}
        >
          <Play className="w-4 h-4 fill-current" />
          <span>Simulate Drive</span>
        </button>
      </div>
    </motion.div>
  );
}
