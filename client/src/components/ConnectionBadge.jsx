import { Wifi, WifiOff, RefreshCw } from 'lucide-react';

export function ConnectionBadge({ state }) {
  if (state === 'connected') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
        <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
        <Wifi className="h-3.5 w-3.5" />
        Live
      </span>
    );
  }

  if (state === 'reconnecting') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300">
        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
        Reconnecting…
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-1 text-xs font-medium text-rose-300">
      <WifiOff className="h-3.5 w-3.5" />
      Offline
    </span>
  );
}
