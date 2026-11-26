import { Bike, Car, Pause, Play, Plus, Square } from 'lucide-react';
import type { NavState, VehicleMode } from '../types/hazard';

interface BottomDockProps {
  navState: NavState;
  speedKmh: number;
  isDriving: boolean;
  vehicleMode: VehicleMode;
  isDark: boolean;
  onToggleDrive: () => void;
  onEndNavigation: () => void;
  onChangeVehicleMode: (mode: VehicleMode) => void;
  onOpenReport: () => void;
}

export function BottomDock({
  navState,
  speedKmh,
  isDriving,
  vehicleMode,
  isDark,
  onToggleDrive,
  onEndNavigation,
  onChangeVehicleMode,
  onOpenReport,
}: BottomDockProps) {
  const isHighSpeed = speedKmh > 70;
  const isNavigating = navState === 'navigating';

  return (
    <div className="flex items-end justify-between gap-2.5 w-full">
      {/* Left: Circular Speedometer */}
      <div
        className={`flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-full transition-colors ${
          isDark ? 'hud-glass-dark' : 'hud-glass-light'
        } ${isHighSpeed ? 'ring-2 ring-amber-500/80' : ''}`}
      >
        <span
          className={`text-2xl font-black leading-none tracking-tight tabular-nums ${
            isHighSpeed
              ? 'text-amber-400'
              : isDark
                ? 'text-white'
                : 'text-slate-900'
          }`}
        >
          {Math.round(speedKmh)}
        </span>
        <span
          className={`mt-0.5 text-[10px] font-semibold uppercase tracking-wider ${
            isHighSpeed
              ? 'text-amber-400/90'
              : isDark
                ? 'text-slate-400'
                : 'text-slate-500'
          }`}
        >
          km/h
        </span>
      </div>

      {/* Center: Mode Pill + Navigation Controls (only in navigating) */}
      <div
        className={`flex flex-col items-center gap-1.5 rounded-3xl p-1.5 ${
          isDark ? 'hud-glass-dark' : 'hud-glass-light'
        }`}
      >
        <div
          className={`flex items-center rounded-full p-0.5 ${
            isDark ? 'bg-white/5' : 'bg-slate-900/5'
          }`}
        >
          <button
            type="button"
            onClick={() => onChangeVehicleMode('car')}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
              vehicleMode === 'car'
                ? 'bg-blue-600 text-white shadow-sm'
                : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Car className="w-3.5 h-3.5" />
            <span>Car</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeVehicleMode('bike')}
            className={`flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${
              vehicleMode === 'bike'
                ? 'bg-blue-600 text-white shadow-sm'
                : isDark
                  ? 'text-slate-400 hover:text-white'
                  : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Bike className="w-3.5 h-3.5" />
            <span>Bike</span>
          </button>
        </div>

        {isNavigating && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onToggleDrive}
              className={`flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-bold shadow-lg transition active:scale-95 ${
                isDriving
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  : 'bg-blue-600 hover:bg-blue-500 text-white'
              }`}
            >
              {isDriving ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Resume</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onEndNavigation}
              className="flex items-center justify-center gap-1.5 rounded-full bg-red-600 hover:bg-red-500 px-4 py-2 text-xs font-bold text-white shadow-lg transition active:scale-95"
            >
              <Square className="w-3 h-3 fill-current" />
              <span>End</span>
            </button>
          </div>
        )}
      </div>

      {/* Right: High-contrast Report (+) FAB */}
      <button
        type="button"
        onClick={onOpenReport}
        aria-label="Report road hazard"
        className="flex h-[68px] w-[68px] shrink-0 flex-col items-center justify-center rounded-full bg-orange-500 text-white shadow-[0_10px_28px_rgba(249,115,22,0.45)] ring-2 ring-white/20 transition hover:bg-orange-400 active:scale-92"
      >
        <Plus className="w-7 h-7 stroke-[2.75]" />
        <span className="text-[10px] font-extrabold uppercase tracking-wider -mt-0.5">
          Report
        </span>
      </button>
    </div>
  );
}
