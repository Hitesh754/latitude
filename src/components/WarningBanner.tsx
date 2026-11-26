import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Camera,
  CloudRain,
  Construction,
  ShieldAlert,
  Siren,
  ThumbsDown,
} from 'lucide-react';
import { HAZARD_META, type ActiveAlert, type HazardType } from '../types/hazard';

interface WarningBannerProps {
  alert: ActiveAlert | null;
  isDark: boolean;
  onDismissNotThere: (hazardId: string) => void;
}

export function HazardGlyph({
  type,
  className = 'w-6 h-6',
}: {
  type: HazardType;
  className?: string;
}) {
  switch (type) {
    case 'pothole':
      return <AlertTriangle className={className} />;
    case 'speed_breaker':
      return <Construction className={className} />;
    case 'bad_road':
      return <AlertTriangle className={className} />;
    case 'speed_camera':
      return <Camera className={className} />;
    case 'police':
      return <ShieldAlert className={className} />;
    case 'accident':
      return <Siren className={className} />;
    case 'flooding':
      return <CloudRain className={className} />;
  }
}

export function WarningBanner({
  alert,
  isDark,
  onDismissNotThere,
}: WarningBannerProps) {
  const meta = alert ? HAZARD_META[alert.hazard.type] : null;
  const progress =
    alert && alert.triggerDistanceMeters > 0
      ? Math.max(
          0,
          Math.min(1, 1 - alert.distanceMeters / alert.triggerDistanceMeters)
        )
      : 0;

  return (
    <AnimatePresence>
      {alert && meta && (
        <motion.div
          key={alert.hazard.id}
          initial={{ y: -28, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: -24, opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
          className={`relative overflow-hidden rounded-2xl px-4 py-3 ${
            isDark ? 'hud-glass-dark text-white' : 'hud-glass-light text-slate-900'
          }`}
          style={{
            borderColor: `${meta.color}66`,
            boxShadow: `0 12px 32px ${meta.color}28`,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-inner"
                style={{ backgroundColor: meta.color }}
              >
                <HazardGlyph type={alert.hazard.type} className="w-6 h-6" />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[11px] font-extrabold tracking-wider uppercase"
                    style={{ color: meta.color }}
                  >
                    {meta.alertTitle}
                  </span>
                </div>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="text-2xl font-black tracking-tight tabular-nums leading-none">
                    {Math.max(5, Math.round(alert.distanceMeters / 5) * 5)} m
                  </span>
                  <span
                    className={`text-xs font-medium truncate ${
                      isDark ? 'text-slate-400' : 'text-slate-500'
                    }`}
                  >
                    {alert.hazard.reports} reports
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onDismissNotThere(alert.hazard.id)}
              className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition active:scale-95 ${
                isDark
                  ? 'bg-white/10 hover:bg-white/15 text-slate-200 border border-white/10'
                  : 'bg-slate-900/5 hover:bg-slate-900/10 text-slate-700 border border-slate-900/10'
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Not there?</span>
            </button>
          </div>

          {/* Shrinking proximity progress bar */}
          <div
            className={`mt-2.5 h-1.5 w-full overflow-hidden rounded-full ${
              isDark ? 'bg-white/10' : 'bg-slate-900/10'
            }`}
          >
            <div
              className="h-full rounded-full transition-[width] duration-100 ease-linear"
              style={{
                width: `${Math.max(6, Math.round((1 - progress) * 100))}%`,
                backgroundColor: meta.color,
              }}
            />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
