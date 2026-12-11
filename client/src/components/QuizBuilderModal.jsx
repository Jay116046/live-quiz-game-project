import { useEffect, useState } from 'react';
import { X, Plus, Trash2 } from 'lucide-react';
import { api } from '../lib/api.js';

const EMPTY_QUESTION = () => ({
  prompt: '',
  options: ['', '', '', ''],
  correctIndex: 0,
  durationSec: 10,
});

export function QuizBuilderModal({
  isOpen,
  initialQuiz = null,
  onClose,
  onCreated,
  onSaved,
}) {
  const isEditing = Boolean(initialQuiz?._id);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Custom');
  const [questions, setQuestions] = useState([EMPTY_QUESTION()]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setError('');
    if (initialQuiz) {
      setTitle(initialQuiz.title || '');
      setDescription(initialQuiz.description || '');
      setCategory(initialQuiz.category || 'Custom');
      setQuestions(
        Array.isArray(initialQuiz.questions) && initialQuiz.questions.length > 0
          ? initialQuiz.questions.map((q) => ({
              prompt: q.prompt || '',
              options: [0, 1, 2, 3].map((i) => q.options?.[i] ?? ''),
              correctIndex: q.correctIndex ?? 0,
              durationSec: q.durationSec ?? 10,
            }))
          : [EMPTY_QUESTION()]
      );
    } else {
      setTitle('');
      setDescription('');
      setCategory('Custom');
      setQuestions([EMPTY_QUESTION()]);
    }
  }, [isOpen, initialQuiz]);

  if (!isOpen) return null;

  function updateQuestion(index, patch) {
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    );
  }

  function updateOption(qIndex, optIndex, value) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOpts = [...q.options];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      })
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const payload = {
        title,
        description,
        category,
        questions: questions.map((q) => ({
          ...q,
          options: q.options.map((o) => o.trim()).filter(Boolean),
        })),
      };

      const res = isEditing
        ? await api.updateQuiz(initialQuiz._id, payload)
        : await api.createQuiz(payload);

      onSaved?.(res.quiz, { isEdit: isEditing });
      if (!isEditing) {
        onCreated?.(res.quiz);
      }
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900 p-5 sm:p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEditing ? 'Edit Quiz' : 'Create Custom Quiz'}
            </h2>
            <p className="text-xs text-slate-400">
              Changes persist directly to MongoDB.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                Quiz Title
              </label>
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Friday 9 PM Showdown"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                Category
              </label>
              <input
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Engineering"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-300">
              Short Description
            </label>
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional tagline shown to hosts"
              className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="space-y-4">
            {questions.map((q, qIdx) => (
              <div
                key={qIdx}
                className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wide text-violet-300">
                    Question {qIdx + 1}
                  </span>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-xs text-slate-400">
                      Timer (s)
                      <input
                        type="number"
                        min={5}
                        max={60}
                        value={q.durationSec}
                        onChange={(e) =>
                          updateQuestion(qIdx, {
                            durationSec: Number(e.target.value) || 10,
                          })
                        }
                        className="w-16 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white"
                      />
                    </label>
                    {questions.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setQuestions((prev) => prev.filter((_, i) => i !== qIdx))
                        }
                        className="rounded-lg p-1 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <input
                  required
                  value={q.prompt}
                  onChange={(e) => updateQuestion(qIdx, { prompt: e.target.value })}
                  placeholder="Enter your question prompt…"
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  {q.options.map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name={`correct-${qIdx}`}
                        checked={q.correctIndex === optIdx}
                        onChange={() =>
                          updateQuestion(qIdx, { correctIndex: optIdx })
                        }
                        title="Mark as correct answer"
                        className="h-4 w-4 accent-emerald-400"
                      />
                      <input
                        required={optIdx < 2}
                        value={opt}
                        onChange={(e) =>
                          updateOption(qIdx, optIdx, e.target.value)
                        }
                        placeholder={`Option ${String.fromCharCode(65 + optIdx)}${
                          optIdx >= 2 ? ' (optional)' : ''
                        }`}
                        className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-slate-500">
                  Select the radio button next to the correct answer.
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setQuestions((prev) => [...prev, EMPTY_QUESTION()])}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <Plus className="h-4 w-4" />
              Add Question
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="rounded-xl bg-violet-600 px-5 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"
              >
                {submitting
                  ? 'Saving…'
                  : isEditing
                    ? 'Save Changes'
                    : 'Create Quiz'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
