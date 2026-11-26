import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImagePlus,
  LocateFixed,
  MapPin,
  Sparkles,
  X,
} from 'lucide-react';
import {
  HAZARD_LIST,
  type HazardType,
  type PotholeDetectionResult,
} from '../types/hazard';
import {
  detectPotholeImage,
  processRoadPhoto,
  type ProcessedRoadPhoto,
} from '../utils/imageUtils';
import { HazardGlyph } from './WarningBanner';

export type PinLocationSource = 'current' | 'exif' | 'map';

export interface PotholeReportPayload {
  lng: number;
  lat: number;
  verifiedByAi: boolean;
  confidence?: number;
  detectionCount?: number;
  thumbnailDataUrl?: string;
  viaPhotoGpsOrMap?: boolean;
}

interface ReportSheetProps {
  open: boolean;
  isDark: boolean;
  currentCoords: { lng: number; lat: number };
  pickedMapCoords: { lng: number; lat: number } | null;
  onClose: () => void;
  onSelectHazard: (type: HazardType) => void;
  onSubmitPothole: (payload: PotholeReportPayload) => void;
  onRequestMapPickForPin: () => void;
}

export function ReportSheet({
  open,
  isDark,
  currentCoords,
  pickedMapCoords,
  onClose,
  onSelectHazard,
  onSubmitPothole,
  onRequestMapPickForPin,
}: ReportSheetProps) {
  const [mode, setMode] = useState<'grid' | 'pothole_ai'>('grid');
  const [photo, setPhoto] = useState<ProcessedRoadPhoto | null>(null);
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<PotholeDetectionResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [locSource, setLocSource] = useState<PinLocationSource>('current');

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Switch to 'map' source automatically when user returns from map pick
  useEffect(() => {
    if (pickedMapCoords) {
      setMode('pothole_ai');
      setLocSource('map');
    }
  }, [pickedMapCoords]);

  const resetAiState = () => {
    abortRef.current?.abort();
    setPhoto(null);
    setScanning(false);
    setResult(null);
    setScanError(null);
    setLocSource('current');
  };

  const handleCloseAll = () => {
    resetAiState();
    setMode('grid');
    onClose();
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setResult(null);
    setScanError(null);
    setScanning(true);

    try {
      const processed = await processRoadPhoto(file);
      if (controller.signal.aborted) return;

      setPhoto(processed);
      if (processed.exifGps && locSource !== 'map') {
        setLocSource('exif');
      }

      const det = await detectPotholeImage(
        processed.uploadBlob,
        controller.signal
      );
      if (!controller.signal.aborted) {
        setResult(det);
        setScanning(false);
      }
    } catch (err) {
      if (controller.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Inference failed';
      setScanError(
        msg.includes('Failed to fetch') || msg.includes('502') || msg.includes('504')
          ? 'ML backend offline — start it with "npm run ml:dev" or place pin manually.'
          : msg
      );
      setScanning(false);
    }
  };

  const resolvedCoords = (() => {
    if (locSource === 'exif' && photo?.exifGps) {
      return { lng: photo.exifGps.lng, lat: photo.exifGps.lat, moved: true };
    }
    if (locSource === 'map' && pickedMapCoords) {
      return { lng: pickedMapCoords.lng, lat: pickedMapCoords.lat, moved: true };
    }
    return { lng: currentCoords.lng, lat: currentCoords.lat, moved: false };
  })();

  const handleConfirmPin = (verified: boolean) => {
    onSubmitPothole({
      lng: resolvedCoords.lng,
      lat: resolvedCoords.lat,
      verifiedByAi: verified,
      confidence: result?.confidence,
      detectionCount: result?.count,
      thumbnailDataUrl: photo?.thumbnailDataUrl,
      viaPhotoGpsOrMap: resolvedCoords.moved,
    });
    resetAiState();
    setMode('grid');
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleCloseAll}
            className="absolute inset-0 bg-black/60 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 34 }}
            className={`relative z-10 max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl px-5 pt-3 pb-[calc(env(safe-area-inset-bottom,0px)+22px)] ${
              isDark
                ? 'hud-glass-dark text-white'
                : 'hud-glass-light text-slate-900'
            }`}
          >
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-white/20" />

            {mode === 'grid' ? (
              <>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-lg font-extrabold tracking-tight">
                      Report Road Hazard
                    </h2>
                    <p
                      className={`text-xs ${
                        isDark ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      Tap Pothole for AI photo verification, or 1-tap other hazards
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCloseAll}
                    className={`flex h-9 w-9 items-center justify-center rounded-full transition ${
                      isDark
                        ? 'bg-white/10 text-slate-300 hover:bg-white/15'
                        : 'bg-slate-900/10 text-slate-700 hover:bg-slate-900/15'
                    }`}
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {HAZARD_LIST.map((item) => (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => {
                        if (item.type === 'pothole') {
                          setMode('pothole_ai');
                        } else {
                          onSelectHazard(item.type);
                        }
                      }}
                      className={`flex min-h-[64px] items-center gap-3 rounded-2xl px-3.5 py-3 text-left transition active:scale-96 ${
                        isDark
                          ? 'bg-white/[0.06] hover:bg-white/[0.11] border border-white/10'
                          : 'bg-slate-900/[0.04] hover:bg-slate-900/[0.08] border border-slate-900/10'
                      }`}
                    >
                      <div
                        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                        style={{ backgroundColor: item.color }}
                      >
                        <HazardGlyph type={item.type} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold leading-tight">
                          {item.label}
                        </div>
                        {item.type === 'pothole' && (
                          <div className="text-[10px] font-semibold text-blue-400 flex items-center gap-1 mt-0.5">
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>AI Scan</span>
                          </div>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            ) : (
              /* AI Pothole Reporter View */
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        resetAiState();
                        setMode('grid');
                      }}
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${
                        isDark ? 'bg-white/10 text-slate-200' : 'bg-slate-900/10'
                      }`}
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div>
                      <h2 className="text-base font-extrabold tracking-tight flex items-center gap-1.5">
                        <span>AI Pothole Reporter</span>
                        <Sparkles className="w-4 h-4 text-blue-400" />
                      </h2>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectHazard('pothole')}
                    className="text-[11px] font-semibold text-slate-400 underline underline-offset-2 hover:text-white"
                  >
                    Quick drop without photo
                  </button>
                </div>

                {/* Hidden File Inputs */}
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileSelected(e.target.files?.[0])}
                />

                {/* Image Input Buttons (when no photo or retaking) */}
                {!photo && (
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <button
                      type="button"
                      onClick={() => cameraInputRef.current?.click()}
                      className="flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-300 hover:bg-blue-600/30 transition active:scale-96"
                    >
                      <Camera className="w-6 h-6" />
                      <span className="text-xs font-bold">Take Photo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => galleryInputRef.current?.click()}
                      className={`flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border transition active:scale-96 ${
                        isDark
                          ? 'bg-white/[0.06] border-white/15 text-slate-200 hover:bg-white/[0.11]'
                          : 'bg-slate-900/[0.05] border-slate-900/10 text-slate-800'
                      }`}
                    >
                      <ImagePlus className="w-6 h-6" />
                      <span className="text-xs font-bold">Choose from Gallery</span>
                    </button>
                  </div>
                )}

                {/* Preview + Radar Scan Line + SVG Bounding Boxes */}
                {photo && (
                  <div className="relative mb-3 overflow-hidden rounded-2xl border border-white/15 bg-black/50">
                    <img
                      src={photo.previewDataUrl}
                      alt="Road surface preview"
                      className="block w-full max-h-[240px] object-contain mx-auto"
                    />

                    {/* Animated Radar Scan Line */}
                    {scanning && (
                      <div className="absolute inset-0 pointer-events-none bg-black/30">
                        <motion.div
                          initial={{ top: '0%' }}
                          animate={{ top: ['0%', '96%', '0%'] }}
                          transition={{
                            duration: 1.8,
                            repeat: Infinity,
                            ease: 'easeInOut',
                          }}
                          className="absolute inset-x-0 h-1 bg-cyan-400 shadow-[0_0_16px_4px_rgba(34,211,238,0.75)]"
                        />
                        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/80 px-3 py-1 text-xs font-bold text-cyan-300 border border-cyan-400/30">
                          Analyzing road surface…
                        </div>
                      </div>
                    )}

                    {/* Bounding Box SVG Overlay */}
                    {!scanning && result && result.boxes.length > 0 && (
                      <svg
                        viewBox={`0 0 ${photo.width} ${photo.height}`}
                        preserveAspectRatio="xMidYMid meet"
                        className="absolute inset-0 h-full w-full pointer-events-none"
                      >
                        {result.boxes.map((b, i) => {
                          const rx = b.x * photo.width;
                          const ry = b.y * photo.height;
                          const rw = b.w * photo.width;
                          const rh = b.h * photo.height;
                          const pct = Math.round(b.confidence * 100);
                          return (
                            <g key={i}>
                              <rect
                                x={rx}
                                y={ry}
                                width={rw}
                                height={rh}
                                fill="rgba(239, 68, 68, 0.22)"
                                stroke="#EF4444"
                                strokeWidth={Math.max(3, photo.width * 0.005)}
                                rx={6}
                              />
                              <rect
                                x={rx}
                                y={Math.max(0, ry - 26)}
                                width={Math.min(130, Math.max(96, rw))}
                                height={24}
                                fill="#0B0F14"
                                rx={6}
                              />
                              <text
                                x={rx + 8}
                                y={Math.max(16, ry - 9)}
                                fill="#FFFFFF"
                                fontSize={14}
                                fontWeight={800}
                                fontFamily="Inter, system-ui, sans-serif"
                              >
                                {b.label} {pct}%
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    )}
                  </div>
                )}

                {/* Location Selection Pills */}
                <div className="mb-3">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">
                    Pin Location
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setLocSource('current')}
                      className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                        locSource === 'current'
                          ? 'bg-blue-600/25 border-blue-500 text-blue-300'
                          : isDark
                            ? 'bg-white/5 border-white/10 text-slate-300'
                            : 'bg-slate-900/5 border-slate-900/10 text-slate-700'
                      }`}
                    >
                      <LocateFixed className="w-3 h-3" />
                      <span>Use Current Location</span>
                    </button>

                    {photo?.exifGps && (
                      <button
                        type="button"
                        onClick={() => setLocSource('exif')}
                        className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                          locSource === 'exif'
                            ? 'bg-emerald-600/25 border-emerald-500 text-emerald-300'
                            : 'bg-white/5 border-white/10 text-slate-300'
                        }`}
                      >
                        <Camera className="w-3 h-3" />
                        <span>Use Photo GPS</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={onRequestMapPickForPin}
                      className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-bold border transition ${
                        locSource === 'map'
                          ? 'bg-orange-600/25 border-orange-500 text-orange-300'
                          : isDark
                            ? 'bg-white/5 border-white/10 text-slate-300'
                            : 'bg-slate-900/5 border-slate-900/10 text-slate-700'
                      }`}
                    >
                      <MapPin className="w-3 h-3" />
                      <span>
                        {locSource === 'map' && pickedMapCoords
                          ? 'Map Pin Set ✓'
                          : 'Tap Map to Place'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Inference Result / Error Banner & CTAs */}
                {scanError && (
                  <div className="mb-3 rounded-2xl bg-red-500/15 border border-red-500/30 p-3 text-xs text-red-200">
                    <div className="flex items-start gap-2 font-semibold">
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-400 mt-0.5" />
                      <span>{scanError}</span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={resetAiState}
                        className="rounded-xl bg-white/10 py-2 text-xs font-bold text-white"
                      >
                        Retake / Pick Another
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmPin(false)}
                        className="rounded-xl bg-orange-500 py-2 text-xs font-bold text-white"
                      >
                        Place Pin Anyway
                      </button>
                    </div>
                  </div>
                )}

                {!scanning && result?.detected && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between rounded-2xl bg-emerald-500/15 border border-emerald-500/40 px-3.5 py-2.5 text-xs font-bold text-emerald-300">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>
                          AI Verified · {Math.round(result.confidence * 100)}%
                          confidence · {Math.round(result.inferenceMs)}ms
                        </span>
                      </div>
                      <span className="tabular-nums text-emerald-200">
                        {result.count} found
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={resetAiState}
                        className="rounded-2xl bg-white/10 py-3 text-xs font-bold text-slate-200"
                      >
                        Retake
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmPin(true)}
                        className="col-span-2 rounded-2xl bg-emerald-600 hover:bg-emerald-500 py-3 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/30 active:scale-96"
                      >
                        Place Verified Pothole Pin
                      </button>
                    </div>
                  </div>
                )}

                {!scanning && result && !result.detected && (
                  <div className="space-y-2.5">
                    <div className="rounded-2xl bg-amber-500/15 border border-amber-500/35 px-3.5 py-2.5 text-xs font-bold text-amber-300">
                      No pothole detected by AI ({Math.round(result.inferenceMs)}ms)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={resetAiState}
                        className="rounded-2xl bg-white/10 py-3 text-xs font-bold text-white"
                      >
                        Retake / Pick Another
                      </button>
                      <button
                        type="button"
                        onClick={() => handleConfirmPin(false)}
                        className="rounded-2xl bg-orange-500 hover:bg-orange-400 py-3 text-xs font-bold text-white"
                      >
                        Place Pin Anyway
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
