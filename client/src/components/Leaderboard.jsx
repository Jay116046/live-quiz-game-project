import { Trophy, Flame, WifiOff } from 'lucide-react';

export function Leaderboard({
  entries = [],
  currentPlayerId = null,
  title = 'Live Leaderboard',
  compact = false,
}) {
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5 backdrop-blur">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-amber-400" />
          <h3 className="text-base font-semibold text-white">{title}</h3>
        </div>
        <span className="text-xs font-medium text-slate-400">
          {entries.length} {entries.length === 1 ? 'player' : 'players'}
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">
          Waiting for players to join the arena…
        </p>
      ) : (
        <ul className="space-y-2">
          {entries.map((entry) => {
            const isMe = currentPlayerId && entry.playerId === currentPlayerId;
            const medalClass =
              entry.rank === 1
                ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                : entry.rank === 2
                  ? 'bg-slate-300/20 text-slate-200 border-slate-300/30'
                  : entry.rank === 3
                    ? 'bg-orange-500/20 text-orange-300 border-orange-400/30'
                    : 'bg-slate-800 text-slate-400 border-slate-700';

            return (
              <li
                key={entry.playerId}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 transition ${
                  isMe
                    ? 'border-violet-500/60 bg-violet-500/15'
                    : 'border-slate-800/90 bg-slate-950/50'
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-bold ${medalClass}`}
                  >
                    #{entry.rank}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-white">
                        {entry.nickname}
                      </span>
                      {isMe && (
                        <span className="rounded bg-violet-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-200">
                          You
                        </span>
                      )}
                      {!entry.isConnected && (
                        <span
                          title="Temporarily disconnected — score preserved"
                          className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400"
                        >
                          <WifiOff className="h-2.5 w-2.5" />
                        </span>
                      )}
                    </div>
                    {!compact && (
                      <div className="flex items-center gap-2 text-[11px] text-slate-400">
                        <span>{entry.correctCount} correct</span>
                        <span>•</span>
                        <span>{(entry.totalResponseMs / 1000).toFixed(1)}s total</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2.5">
                  {entry.streak >= 2 && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                      <Flame className="h-3.5 w-3.5" />
                      {entry.streak}
                    </span>
                  )}
                  <span className="tabular-nums text-sm font-bold text-emerald-300">
                    {entry.score.toLocaleString()}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
