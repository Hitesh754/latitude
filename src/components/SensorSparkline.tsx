import { useEffect, useRef } from 'react';
import { Activity } from 'lucide-react';

interface SensorSparklineProps {
  isDriving: boolean;
  isDark: boolean;
  joltPulseTick: number;
  onSimulateJolt: () => void;
}

const SAMPLE_COUNT = 36;

export function SensorSparkline({
  isDriving,
  isDark,
  joltPulseTick,
  onSimulateJolt,
}: SensorSparklineProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const samplesRef = useRef<number[]>(new Array(SAMPLE_COUNT).fill(0));
  const spikeQueueRef = useRef<number[]>([]);
  const lastTickRef = useRef(joltPulseTick);

  useEffect(() => {
    if (joltPulseTick !== lastTickRef.current) {
      lastTickRef.current = joltPulseTick;
      // Realistic downward-then-upward vertical acceleration (a_z) jolt signature
      spikeQueueRef.current.push(-0.88, -0.52, 0.96, 0.68, -0.32, 0.18, -0.08);
    }
  }, [joltPulseTick]);

  useEffect(() => {
    let timerId = 0;

    const draw = () => {
      const arr = samplesRef.current;
      arr.shift();

      if (spikeQueueRef.current.length > 0) {
        arr.push(spikeQueueRef.current.shift()!);
      } else if (isDriving) {
        // Subtle road micro-vibration
        arr.push((Math.random() - 0.5) * 0.14);
      } else {
        arr.push((Math.random() - 0.5) * 0.03);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);

          // Center baseline
          ctx.strokeStyle = isDark
            ? 'rgba(255,255,255,0.12)'
            : 'rgba(15,23,42,0.12)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(0, h / 2);
          ctx.lineTo(w, h / 2);
          ctx.stroke();

          // Sparkline trace
          const hasSpike = arr.some((v) => Math.abs(v) > 0.35);
          ctx.strokeStyle = hasSpike ? '#EF4444' : '#38BDF8';
          ctx.lineWidth = 2;
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          ctx.beginPath();

          arr.forEach((val, idx) => {
            const x = (idx / (SAMPLE_COUNT - 1)) * w;
            const y = h / 2 - val * (h * 0.42);
            if (idx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          });
          ctx.stroke();
        }
      }

      timerId = window.setTimeout(draw, 55);
    };

    draw();
    return () => window.clearTimeout(timerId);
  }, [isDriving, isDark]);

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={onSimulateJolt}
        className={`group flex items-center gap-2 rounded-2xl px-3 py-2 text-xs font-semibold transition active:scale-95 ${
          isDark
            ? 'hud-glass-dark text-white hover:bg-white/10'
            : 'hud-glass-light text-slate-900 hover:bg-slate-900/5'
        }`}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-red-500/20 text-red-400">
          <Activity className="w-3.5 h-3.5" />
        </span>
        <div className="flex flex-col items-start leading-tight">
          <span>Simulate Jolt</span>
          <span
            className={`text-[10px] font-medium ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}
          >
            a_z sensor
          </span>
        </div>
      </button>

      {isDriving && (
        <div
          className={`rounded-xl px-2.5 py-1.5 ${
            isDark ? 'hud-glass-dark' : 'hud-glass-light'
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <span
              className={`text-[9px] font-bold uppercase tracking-wider ${
                isDark ? 'text-slate-400' : 'text-slate-500'
              }`}
            >
              Z-Axis Live
            </span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
          </div>
          <canvas
            ref={canvasRef}
            width={108}
            height={28}
            className="block w-[108px] h-[28px]"
          />
        </div>
      )}
    </div>
  );
}
