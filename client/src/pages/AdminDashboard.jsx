import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Database,
  Plus,
  Search,
  Pencil,
  Trash2,
  Copy,
  Play,
  ChevronDown,
  ChevronUp,
  Sparkles,
  CheckCircle2,
  Users,
  BookOpen,
  Radio,
  HelpCircle,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { QuizBuilderModal } from '../components/QuizBuilderModal.jsx';

export function AdminDashboard() {
  const navigate = useNavigate();

  const [quizzes, setQuizzes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionStats, setSessionStats] = useState({
    totalSessions: 0,
    activeSessions: 0,
    totalPlayers: 0,
  });
  const [dbMode, setDbMode] = useState('checking');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [expandedQuizId, setExpandedQuizId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [seeding, setSeeding] = useState(false);

  const loadAll = useCallback(async () => {
    setError('');
    try {
      const [healthRes, quizRes, gamesRes] = await Promise.all([
        api.health(),
        api.listQuizzes(),
        api.listGames(),
      ]);
      setDbMode(healthRes.database || 'unknown');
      setQuizzes(quizRes.quizzes || []);
      setSessions(gamesRes.sessions || []);
      setSessionStats(
        gamesRes.stats || {
          totalSessions: 0,
          activeSessions: 0,
          totalPlayers: 0,
        }
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function flashNotice(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  }

  const categories = useMemo(() => {
    const set = new Set(['All']);
    for (const q of quizzes) {
      set.add(q.category || 'General');
    }
    return Array.from(set);
  }, [quizzes]);

  const filteredQuizzes = useMemo(() => {
    const term = search.trim().toLowerCase();
    return quizzes.filter((q) => {
      const catMatch =
        selectedCategory === 'All' ||
        (q.category || 'General') === selectedCategory;
      const textMatch =
        !term ||
        q.title.toLowerCase().includes(term) ||
        (q.description || '').toLowerCase().includes(term);
      return catMatch && textMatch;
    });
  }, [quizzes, search, selectedCategory]);

  const totalQuestions = useMemo(
    () =>
      quizzes.reduce(
        (sum, q) => sum + (q.questionCount ?? q.questions?.length ?? 0),
        0
      ),
    [quizzes]
  );

  async function handleSeedDummy() {
    setSeeding(true);
    setError('');
    try {
      const res = await api.seedQuizzes();
      setQuizzes(res.quizzes || []);
      flashNotice(
        res.insertedCount > 0
          ? `Added ${res.insertedCount} dummy quiz(zes) to database.`
          : 'All dummy quizzes are already present in database.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setSeeding(false);
    }
  }

  async function handleDeleteQuiz(id) {
    setError('');
    try {
      await api.deleteQuiz(id);
      setQuizzes((prev) => prev.filter((q) => q._id !== id));
      setConfirmDeleteId(null);
      flashNotice('Quiz deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDuplicateQuiz(quiz) {
    setError('');
    try {
      const { quiz: created } = await api.createQuiz({
        title: `${quiz.title} (Copy)`,
        description: quiz.description,
        category: quiz.category || 'Custom',
        questions: quiz.questions,
      });
      setQuizzes((prev) => [
        { ...created, questionCount: created.questions?.length || 0 },
        ...prev,
      ]);
      flashNotice(`Duplicated "${quiz.title}".`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleLaunchRoom(quizId) {
    setError('');
    try {
      const created = await api.createGame(quizId);
      localStorage.setItem(`quiz_host_${created.roomCode}`, created.hostToken);
      navigate(`/host/${created.roomCode}`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteSession(roomCode) {
    setError('');
    try {
      await api.deleteGame(roomCode);
      setSessions((prev) => prev.filter((s) => s.roomCode !== roomCode));
      flashNotice(`Removed session ${roomCode}.`);
    } catch (err) {
      setError(err.message);
    }
  }

  function handleSavedQuiz(saved, { isEdit }) {
    const normalized = {
      ...saved,
      questionCount: saved.questions?.length || 0,
    };
    if (isEdit) {
      setQuizzes((prev) =>
        prev.map((q) => (q._id === normalized._id ? normalized : q))
      );
      flashNotice(`Updated "${normalized.title}".`);
    } else {
      setQuizzes((prev) => [normalized, ...prev]);
      flashNotice(`Created "${normalized.title}".`);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/40 via-slate-950 to-slate-950 pb-12">
      {/* Header */}
      <header className="border-b border-slate-800 bg-slate-950/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white"
              title="Back to Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white">
                Quiz Admin Dashboard
              </h1>
              <p className="text-xs text-slate-400">
                Create, edit, preview, seed, and launch MongoDB quiz decks
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                dbMode === 'mongodb'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              {dbMode === 'mongodb'
                ? 'MongoDB Connected'
                : dbMode === 'in-memory-fallback'
                  ? 'In-Memory Fallback'
                  : 'Checking DB…'}
            </span>

            <button
              type="button"
              disabled={seeding}
              onClick={handleSeedDummy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-400" />
              {seeding ? 'Seeding…' : 'Seed Dummy Quizzes'}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingQuiz(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-500/20 hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              New Quiz
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
        {error && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            {notice}
          </div>
        )}

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Quizzes</span>
              <BookOpen className="h-4 w-4 text-violet-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{quizzes.length}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Questions</span>
              <HelpCircle className="h-4 w-4 text-sky-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">{totalQuestions}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Shows Hosted</span>
              <Radio className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {sessionStats.totalSessions}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>Total Players</span>
              <Users className="h-4 w-4 text-amber-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {sessionStats.totalPlayers}
            </p>
          </div>
        </section>

        {/* Search + Category Filter */}
        <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search quizzes…"
              className="w-full rounded-xl border border-slate-800 bg-slate-900 py-2 pl-9 pr-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                  selectedCategory === cat
                    ? 'bg-violet-600 text-white'
                    : 'border border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </section>

        {/* Quizzes List */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Manage Quizzes ({filteredQuizzes.length})
          </h2>

          {loading ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
              Loading quizzes from database…
            </div>
          ) : filteredQuizzes.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
              No quizzes match your filter. Click <strong>New Quiz</strong> or{' '}
              <strong>Seed Dummy Quizzes</strong> to add some.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredQuizzes.map((quiz) => {
                const isExpanded = expandedQuizId === quiz._id;
                const isConfirming = confirmDeleteId === quiz._id;
                const qCount = quiz.questionCount ?? quiz.questions?.length ?? 0;

                return (
                  <div
                    key={quiz._id}
                    className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4 sm:p-5"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-white">
                            {quiz.title}
                          </h3>
                          <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-violet-300">
                            {quiz.category || 'General'}
                          </span>
                          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
                            {qCount} {qCount === 1 ? 'Question' : 'Questions'}
                          </span>
                        </div>
                        {quiz.description && (
                          <p className="text-xs sm:text-sm text-slate-400">
                            {quiz.description}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleLaunchRoom(quiz._id)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          <Play className="h-3.5 w-3.5 fill-current" />
                          Host Live
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingQuiz(quiz);
                            setModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuiz(quiz)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          title="Duplicate quiz"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Clone
                        </button>

                        {isConfirming ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteQuiz(quiz._id)}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(quiz._id)}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedQuizId(isExpanded ? null : quiz._id)
                          }
                          className="rounded-xl border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:text-white"
                          title="Preview questions"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="mt-4 space-y-2.5 border-t border-slate-800 pt-4">
                        {(quiz.questions || []).map((q, idx) => (
                          <div
                            key={idx}
                            className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3"
                          >
                            <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                              <span className="font-bold text-violet-300">
                                Q{idx + 1}
                              </span>
                              <span>{q.durationSec || 10}s timer</span>
                            </div>
                            <p className="mt-1 text-sm font-medium text-white">
                              {q.prompt}
                            </p>
                            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
                              {q.options.map((opt, optIdx) => (
                                <div
                                  key={optIdx}
                                  className={`rounded-lg border px-2.5 py-1 text-xs ${
                                    optIdx === q.correctIndex
                                      ? 'border-emerald-500/40 bg-emerald-500/15 font-semibold text-emerald-200'
                                      : 'border-slate-800 bg-slate-900/60 text-slate-400'
                                  }`}
                                >
                                  {String.fromCharCode(65 + optIdx)}. {opt}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Shows / Sessions */}
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
            Recent Live Sessions ({sessions.length})
          </h2>

          {sessions.length === 0 ? (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 text-center text-sm text-slate-400">
              No game sessions recorded yet. Launch a quiz to create one!
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/75">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-800 bg-slate-950/60 text-xs uppercase text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Room</th>
                      <th className="px-4 py-3">Quiz</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Players</th>
                      <th className="px-4 py-3">Top Scorer</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {sessions.map((s) => (
                      <tr key={s._id} className="hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-mono font-bold text-white">
                          {s.roomCode}
                        </td>
                        <td className="px-4 py-3 text-slate-200">{s.quizTitle}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              s.status === 'FINISHED'
                                ? 'bg-slate-800 text-slate-300'
                                : 'bg-emerald-500/15 text-emerald-300'
                            }`}
                          >
                            {s.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {s.playerCount}
                        </td>
                        <td className="px-4 py-3 text-slate-300">
                          {s.topPlayer
                            ? `${s.topPlayer.nickname} (${s.topPlayer.score.toLocaleString()})`
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSession(s.roomCode)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                            title="Delete session record"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </main>

      <QuizBuilderModal
        isOpen={modalOpen}
        initialQuiz={editingQuiz}
        onClose={() => {
          setModalOpen(false);
          setEditingQuiz(null);
        }}
        onSaved={handleSavedQuiz}
      />
    </div>
  );
}
