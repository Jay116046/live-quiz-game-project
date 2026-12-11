import { Clock } from 'lucide-react';

export function CountdownBar({ remainingMs, remainingSec, progressPct }) {
  const isUrgent = remainingMs <= 2500;
  const isWarning = remainingMs > 2500 && remainingMs <= 5000;

  const barColor = isUrgent
    ? 'bg-rose-500'
    : isWarning
      ? 'bg-amber-400'
      : 'bg-gradient-to-r from-violet-500 to-emerald-400';

  const textColor = isUrgent
    ? 'text-rose-400'
    : isWarning
      ? 'text-amber-300'
      : 'text-emerald-300';

  return (
    <div className="w-full space-y-2">
      <div className="flex items-center justify-between text-sm font-semibold">
        <span className="inline-flex items-center gap-1.5 text-slate-300">
          <Clock className="h-4 w-4 text-violet-400" />
          Time Remaining
        </span>
        <span
          className={`tabular-nums text-base font-bold ${textColor} ${
            isUrgent && remainingMs > 0 ? 'animate-pulse-fast' : ''
          }`}
        >
          {remainingSec}s
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-slate-800/90 ring-1 ring-white/10">
        <div
          className={`h-full rounded-full transition-[width] duration-75 ease-linear ${barColor}`}
          style={{ width: `${progressPct}%` }}
        />
      </div>
    </div>
  );
}
