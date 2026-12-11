import { CheckCircle2, XCircle, Lock } from 'lucide-react';

const OPTION_STYLES = [
  {
    letter: 'A',
    idle: 'border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 hover:border-sky-400/60',
    badge: 'bg-sky-500 text-slate-950',
  },
  {
    letter: 'B',
    idle: 'border-violet-500/30 bg-violet-500/10 hover:bg-violet-500/20 hover:border-violet-400/60',
    badge: 'bg-violet-500 text-white',
  },
  {
    letter: 'C',
    idle: 'border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 hover:border-amber-400/60',
    badge: 'bg-amber-400 text-slate-950',
  },
  {
    letter: 'D',
    idle: 'border-pink-500/30 bg-pink-500/10 hover:bg-pink-500/20 hover:border-pink-400/60',
    badge: 'bg-pink-500 text-white',
  },
];

export function OptionGrid({
  options = [],
  selectedIndex = null,
  correctIndex = null,
  optionCounts = null,
  totalResponses = 0,
  disabled = false,
  mode = 'active', // 'active' | 'reveal' | 'host-preview'
  onSelect,
}) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      {options.map((text, idx) => {
        const theme = OPTION_STYLES[idx % OPTION_STYLES.length];
        const isSelected = selectedIndex === idx;
        const isCorrect = correctIndex === idx;
        const count = Array.isArray(optionCounts) ? optionCounts[idx] || 0 : 0;
        const pct =
          totalResponses > 0 ? Math.round((count / totalResponses) * 100) : 0;

        let cardClass = theme.idle;
        if (mode === 'reveal') {
          if (isCorrect) {
            cardClass =
              'border-emerald-400 bg-emerald-500/20 ring-2 ring-emerald-400/40';
          } else if (isSelected && !isCorrect) {
            cardClass = 'border-rose-500 bg-rose-500/20 ring-2 ring-rose-500/40';
          } else {
            cardClass = 'border-slate-800 bg-slate-900/50 opacity-65';
          }
        } else if (mode === 'host-preview' && isCorrect) {
          cardClass = 'border-emerald-500/50 bg-emerald-500/15';
        } else if (isSelected) {
          cardClass =
            'border-violet-400 bg-violet-500/25 ring-2 ring-violet-400/50';
        } else if (disabled) {
          cardClass = 'border-slate-800 bg-slate-900/50 opacity-60 cursor-not-allowed';
        }

        return (
          <button
            key={`${idx}-${text}`}
            type="button"
            disabled={disabled || mode !== 'active'}
            onClick={() => onSelect?.(idx)}
            className={`group relative overflow-hidden rounded-2xl border p-4 text-left transition-all active:scale-[0.99] ${cardClass}`}
          >
            {mode === 'reveal' && Array.isArray(optionCounts) && (
              <div
                className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-500 ${
                  isCorrect ? 'bg-emerald-500/15' : 'bg-white/5'
                }`}
                style={{ width: `${pct}%` }}
              />
            )}

            <div className="relative flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-sm font-extrabold shadow-sm ${theme.badge}`}
                >
                  {theme.letter}
                </span>
                <span className="text-sm sm:text-base font-medium text-white break-words">
                  {text}
                </span>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {mode === 'reveal' && Array.isArray(optionCounts) && (
                  <span className="tabular-nums text-xs font-semibold text-slate-300">
                    {count} ({pct}%)
                  </span>
                )}
                {mode === 'active' && isSelected && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-violet-500/30 px-2 py-0.5 text-xs font-semibold text-violet-200">
                    <Lock className="h-3 w-3" />
                    Locked
                  </span>
                )}
                {mode === 'reveal' && isCorrect && (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                )}
                {mode === 'reveal' && isSelected && !isCorrect && (
                  <XCircle className="h-5 w-5 text-rose-400" />
                )}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
