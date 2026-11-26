import { motion } from 'framer-motion';
import {
  ArrowUp,
  CornerUpLeft,
  CornerUpRight,
  Flag,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import {
  HAZARD_META,
  type ActiveAlert,
  type ManeuverKind,
  type TurnCue,
} from '../types/hazard';
import { HazardGlyph } from './WarningBanner';

interface BatterySaverOverlayProps {
  turnCue: TurnCue;
  speedKmh: number;
  activeAlert: ActiveAlert | null;
  onExit: () => void;
}

export function ManeuverIcon({
  maneuver,
  className = 'w-4 h-4',
}: {
  maneuver: ManeuverKind;
  className?: string;
}) {
  switch (maneuver) {
    case 'left':
    case 'slight_left':
      return <CornerUpLeft className={className} />;
    case 'right':
    case 'slight_right':
      return <CornerUpRight className={className} />;
    case 'uturn':
      return <Undo2 className={className} />;
    case 'roundabout':
      return <RotateCcw className={className} />;
    case 'arrive':
      return <Flag className={className} />;
    default:
      return <ArrowUp className={className} />;
  }
}

export function BatterySaverOverlay({
  turnCue,
  speedKmh,
  activeAlert,
  onExit,
}: BatterySaverOverlayProps) {
  const meta = activeAlert ? HAZARD_META[activeAlert.hazard.type] : null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onExit}
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-black px-6 pt-[calc(env(safe-area-inset-top,0px)+28px)] pb-[calc(env(safe-area-inset-bottom,0px)+32px)] text-white"
    >
      <div className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">
        OLED Battery Saver · Tap anywhere to exit
      </div>

      {/* Center Giant Arrow & Next Turn */}
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 flex h-32 w-32 items-center justify-center rounded-full border border-white/15">
          <ManeuverIcon
            maneuver={turnCue.maneuver}
            className="w-20 h-20 text-white stroke-[2.2]"
          />
        </div>
        <div className="text-5xl font-black tracking-tight tabular-nums">
          {turnCue.distanceMeters} m
        </div>
        <div className="mt-2 text-base font-semibold text-neutral-400 max-w-xs">
          {turnCue.instruction}
        </div>
      </div>

      {/* Active Hazard Alert (if any) */}
      <div className="w-full max-w-md min-h-[84px] flex items-center justify-center">
        {activeAlert && meta ? (
          <div
            className="flex w-full items-center justify-between rounded-2xl border px-4 py-3"
            style={{ borderColor: meta.color }}
          >
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: meta.color }}
              >
                <HazardGlyph type={activeAlert.hazard.type} className="w-6 h-6" />
              </div>
              <div>
                <div
                  className="text-xs font-extrabold uppercase tracking-wider"
                  style={{ color: meta.color }}
                >
                  {meta.alertTitle}
                </div>
                <div className="text-2xl font-black tabular-nums">
                  {Math.max(5, Math.round(activeAlert.distanceMeters / 5) * 5)} m
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="text-xs font-medium text-neutral-600">
            No immediate hazards ahead
          </div>
        )}
      </div>

      {/* Bottom Live Speed */}
      <div className="flex items-baseline gap-2">
        <span className="text-6xl font-black tracking-tight tabular-nums">
          {Math.round(speedKmh)}
        </span>
        <span className="text-sm font-bold uppercase tracking-widest text-neutral-500">
          km/h
        </span>
      </div>
    </motion.div>
  );
}
