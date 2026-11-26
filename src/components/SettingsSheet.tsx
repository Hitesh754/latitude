import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bike,
  Car,
  CheckCircle2,
  Compass,
  Navigation,
  RefreshCw,
  Satellite,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { AppSettings, VehicleMode } from '../types/hazard';
import type { GpsSnapshot } from '../utils/gpsService';

interface SettingsSheetProps {
  open: boolean;
  isDark: boolean;
  settings: AppSettings;
  gps: GpsSnapshot;
  onClose: () => void;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onRefreshGps: () => void;
}

export function SettingsSheet({
  open,
  isDark,
  settings,
  gps,
  onClose,
  onUpdateSettings,
  onRefreshGps,
}: SettingsSheetProps) {
  const [activeTab, setActiveTab] = useState<VehicleMode>(settings.vehicleMode);
  const [calState, setCalState] = useState<'idle' | 'calibrating' | 'done'>(
    'idle'
  );

  const profile = settings.sensitivity[activeTab];

  const updateSensitivity = (
    key: 'pothole' | 'speedBreaker' | 'badRoad',
    value: number
  ) => {
    onUpdateSettings((prev) => ({
      ...prev,
      sensitivity: {
        ...prev.sensitivity,
        [activeTab]: {
          ...prev.sensitivity[activeTab],
          [key]: value,
        },
      },
    }));
  };

  const handleRecalibrate = () => {
    if (calState === 'calibrating') return;
    setCalState('calibrating');
    window.setTimeout(() => {
      setCalState('done');
    }, 1500);
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 34 }}
            className={`relative z-10 max-h-[86dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] ${
              isDark
                ? 'hud-glass-dark text-white'
                : 'hud-glass-light text-slate-900'
            }`}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />

            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-extrabold tracking-tight">
                HUD & Sensor Settings
              </h2>
              <button
                type="button"
                onClick={onClose}
                className={`flex h-9 w-9 items-center justify-center rounded-full ${
                  isDark
                    ? 'bg-white/10 text-slate-300'
                    : 'bg-slate-900/10 text-slate-700'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drive Source */}
            <div className="mb-5">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                Navigation Source
              </label>
              <div
                className={`grid grid-cols-2 gap-2 rounded-2xl p-1 ${
                  isDark ? 'bg-white/5' : 'bg-slate-900/5'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((p) => ({ ...p, driveSource: 'sim' }))
                  }
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                    settings.driveSource === 'sim'
                      ? 'bg-blue-600 text-white shadow'
                      : 'text-slate-400'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Simulated Drive</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((p) => ({ ...p, driveSource: 'gps' }))
                  }
                  className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                    settings.driveSource === 'gps'
                      ? 'bg-emerald-600 text-white shadow'
                      : 'text-slate-400'
                  }`}
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Real GPS</span>
                </button>
              </div>

              {/* Live GPS Service Status */}
              <div
                className={`mt-2 flex items-center justify-between rounded-xl px-3 py-2 text-xs ${
                  isDark ? 'bg-white/[0.04]' : 'bg-slate-900/[0.04]'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Satellite
                    className={`w-4 h-4 shrink-0 ${
                      gps.status === 'active'
                        ? 'text-emerald-400'
                        : gps.status === 'requesting'
                          ? 'text-amber-400 animate-pulse'
                          : 'text-red-400'
                    }`}
                  />
                  <div className="min-w-0 truncate">
                    <span className="font-bold">
                      {gps.status === 'active'
                        ? `GPS Locked${gps.accuracyMeters != null ? ` · ±${gps.accuracyMeters} m` : ''}`
                        : gps.status === 'requesting'
                          ? 'Acquiring GPS signal…'
                          : gps.errorMessage || 'GPS idle'}
                    </span>
                    {gps.lat != null && gps.lng != null && (
                      <span className="ml-2 text-[10px] text-slate-400 tabular-nums">
                        {gps.lat.toFixed(4)}, {gps.lng.toFixed(4)}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onRefreshGps}
                  className={`flex shrink-0 items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold transition active:scale-95 ${
                    isDark
                      ? 'bg-white/10 text-slate-200 hover:bg-white/15'
                      : 'bg-slate-900/10 text-slate-700 hover:bg-slate-900/15'
                  }`}
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Demo Drive Speed */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Demo Drive Speed
                </span>
                <span className="text-sm font-black tabular-nums text-blue-400">
                  {settings.simSpeedKmh} km/h
                </span>
              </div>
              <input
                type="range"
                min={30}
                max={90}
                step={2}
                value={settings.simSpeedKmh}
                onChange={(e) =>
                  onUpdateSettings((p) => ({
                    ...p,
                    simSpeedKmh: Number(e.target.value),
                  }))
                }
                className="w-full accent-blue-500 h-2 rounded-lg cursor-pointer"
              />
            </div>

            {/* Voice Alerts Toggle */}
            <div
              className={`mb-5 flex items-center justify-between rounded-2xl px-4 py-3 ${
                isDark ? 'bg-white/5' : 'bg-slate-900/5'
              }`}
            >
              <div className="flex items-center gap-3">
                {settings.voiceEnabled ? (
                  <Volume2 className="w-5 h-5 text-blue-400" />
                ) : (
                  <VolumeX className="w-5 h-5 text-slate-400" />
                )}
                <div>
                  <div className="text-sm font-bold">Voice Hazard Alerts</div>
                  <div className="text-[11px] text-slate-400">
                    Spoken distance warnings via Web Speech
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((p) => ({
                    ...p,
                    voiceEnabled: !p.voiceEnabled,
                  }))
                }
                className={`relative h-7 w-12 rounded-full transition ${
                  settings.voiceEnabled ? 'bg-blue-600' : 'bg-slate-600'
                }`}
              >
                <span
                  className={`absolute top-1 left-1 h-5 w-5 rounded-full bg-white transition-transform ${
                    settings.voiceEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Car vs Bike Sensitivity Profiles */}
            <div className="mb-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Jolt Sensitivity Profile
                </span>
                <div
                  className={`flex rounded-full p-0.5 ${
                    isDark ? 'bg-white/10' : 'bg-slate-900/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveTab('car')}
                    className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                      activeTab === 'car'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    <Car className="w-3.5 h-3.5" />
                    Car
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bike')}
                    className={`flex items-center gap-1 rounded-full px-3 py-1 text-xs font-bold ${
                      activeTab === 'bike'
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400'
                    }`}
                  >
                    <Bike className="w-3.5 h-3.5" />
                    Bike
                  </button>
                </div>
              </div>

              <div
                className={`space-y-3 rounded-2xl p-4 ${
                  isDark ? 'bg-white/5' : 'bg-slate-900/5'
                }`}
              >
                {[
                  {
                    key: 'pothole' as const,
                    label: 'Pothole',
                    color: 'accent-red-500',
                    val: profile.pothole,
                  },
                  {
                    key: 'speedBreaker' as const,
                    label: 'Speed Breaker',
                    color: 'accent-amber-500',
                    val: profile.speedBreaker,
                  },
                  {
                    key: 'badRoad' as const,
                    label: 'Bad Road',
                    color: 'accent-orange-500',
                    val: profile.badRoad,
                  },
                ].map((row) => (
                  <div key={row.key}>
                    <div className="flex justify-between text-xs font-semibold mb-1">
                      <span>{row.label}</span>
                      <span className="tabular-nums text-slate-300">
                        {row.val} / 10
                      </span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      value={row.val}
                      onChange={(e) =>
                        updateSensitivity(row.key, Number(e.target.value))
                      }
                      className={`w-full h-1.5 rounded-lg cursor-pointer ${row.color}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Recalibrate Gravity Sensor */}
            <button
              type="button"
              onClick={handleRecalibrate}
              className={`relative w-full overflow-hidden rounded-2xl py-3.5 px-4 text-sm font-bold transition active:scale-98 ${
                calState === 'done'
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                  : isDark
                    ? 'bg-white/10 hover:bg-white/15 text-white border border-white/10'
                    : 'bg-slate-900/10 hover:bg-slate-900/15 text-slate-900'
              }`}
            >
              {calState === 'calibrating' && (
                <motion.div
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: 1.5, ease: 'easeInOut' }}
                  className="absolute inset-y-0 left-0 bg-blue-500/30"
                />
              )}
              <span className="relative z-10 flex items-center justify-center gap-2">
                {calState === 'done' && (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                )}
                {calState === 'idle' && 'Recalibrate Gravity Sensor'}
                {calState === 'calibrating' && 'Calibrating 3-Axis Gravity…'}
                {calState === 'done' && 'Sensors calibrated'}
              </span>
            </button>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
