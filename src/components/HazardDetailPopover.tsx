import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Sparkles, ThumbsDown, X } from 'lucide-react';
import { HAZARD_META, type Hazard } from '../types/hazard';
import { HazardGlyph } from './WarningBanner';

interface HazardDetailPopoverProps {
  hazard: Hazard | null;
  isDark: boolean;
  onClose: () => void;
  onDismissNotThere: (hazardId: string) => void;
}

export function HazardDetailPopover({
  hazard,
  isDark,
  onClose,
  onDismissNotThere,
}: HazardDetailPopoverProps) {
  const meta = hazard ? HAZARD_META[hazard.type] : null;

  return (
    <AnimatePresence>
      {hazard && meta && (
        <motion.div
          initial={{ y: 20, opacity: 0, scale: 0.96 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={{ y: 16, opacity: 0, scale: 0.96 }}
          transition={{ type: 'spring', stiffness: 400, damping: 32 }}
          className={`fixed left-3 right-3 bottom-[calc(env(safe-area-inset-bottom,0px)+104px)] z-30 mx-auto max-w-md rounded-3xl p-4 ${
            isDark
              ? 'hud-glass-dark text-white'
              : 'hud-glass-light text-slate-900'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: meta.color }}
              >
                <HazardGlyph type={hazard.type} className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold">{meta.label}</span>
                  {hazard.verifiedByAi && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 border border-emerald-500/30">
                      <CheckCircle2 className="w-3 h-3" />
                      AI Verified
                    </span>
                  )}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {new Date(hazard.createdAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                  {hazard.confidence != null && (
                    <span className="inline-flex items-center gap-1 text-blue-300 font-semibold">
                      <Sparkles className="w-3 h-3" />
                      {Math.round(hazard.confidence * 100)}%
                      {hazard.detectionCount != null
                        ? ` · ${hazard.detectionCount} det`
                        : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {hazard.thumbnailDataUrl && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-white/10 bg-black/40">
              <img
                src={hazard.thumbnailDataUrl}
                alt="Reported pothole"
                className="w-full max-h-[140px] object-cover"
              />
            </div>
          )}

          <div className="mt-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-400 tabular-nums">
              {hazard.reports} community report{hazard.reports === 1 ? '' : 's'}
            </span>
            <button
              type="button"
              onClick={() => onDismissNotThere(hazard.id)}
              className="flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 py-1.5 text-xs font-bold text-slate-200 transition active:scale-95"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              <span>Not there?</span>
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
