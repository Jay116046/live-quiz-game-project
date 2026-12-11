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
  Lock,
  LogOut,
  ShieldCheck,
  LayoutGrid,
  Activity,
  Server,
  MessageCircle,
} from 'lucide-react';
import { api, getStoredAdminToken } from '../lib/api.js';
import { QuizBuilderModal } from '../components/QuizBuilderModal.jsx';

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutGrid },
  { id: 'quizzes', label: 'Quizzes', icon: BookOpen },
  { id: 'sessions', label: 'Sessions & Players', icon: Activity },
  { id: 'system', label: 'Database & Admin', icon: Server },
];

export function AdminDashboard() {
  const navigate = useNavigate();

  // Auth state
  const [token, setToken] = useState(getStoredAdminToken);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [authLoading, setAuthLoading] = useState(Boolean(getStoredAdminToken()));
  const [authError, setAuthError] = useState('');

  // Dashboard data state
  const [activeTab, setActiveTab] = useState('overview');
  const [adminUser, setAdminUser] = useState(null);
  const [dbInfo, setDbInfo] = useState(null);
  const [counts, setCounts] = useState({
    quizzes: 0,
    totalQuestions: 0,
    sessions: 0,
    activeSessions: 0,
    finishedSessions: 0,
    players: 0,
    answers: 0,
  });
  const [quizzes, setQuizzes] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Quiz & session UI state
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [expandedQuizId, setExpandedQuizId] = useState(null);
  const [expandedSessionId, setExpandedSessionId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingQuiz, setEditingQuiz] = useState(null);
  const [seeding, setSeeding] = useState(false);

  const loadOverview = useCallback(async () => {
    setError('');
    setAuthLoading(true);
    try {
      const data = await api.adminOverview();
      setAdminUser(data.admin);
      setDbInfo(data.database);
      setCounts(data.counts);
      setQuizzes(data.quizzes || []);
      setSessions(data.sessions || []);
    } catch (err) {
      if (err.status === 401) {
        setToken('');
        setAdminUser(null);
      } else {
        setError(err.message);
      }
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token) {
      loadOverview();
    } else {
      setAuthLoading(false);
    }
  }, [token, loadOverview]);

  function flashNotice(msg) {
    setNotice(msg);
    setTimeout(() => setNotice(''), 3500);
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await api.adminLogin({ identifier, password });
      setToken(res.token);
      setAdminUser(res.admin);
      setPassword('');
    } catch (err) {
      setAuthError(err.message);
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    api.adminLogout();
    setToken('');
    setAdminUser(null);
    setQuizzes([]);
    setSessions([]);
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

  async function handleSeedDummy() {
    setSeeding(true);
    setError('');
    try {
      const res = await api.seedQuizzes();
      await loadOverview();
      flashNotice(
        res.insertedCount > 0
          ? `Added ${res.insertedCount} dummy quiz(zes) to MongoDB.`
          : 'All default dummy quizzes are already in MongoDB.'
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
      setConfirmDeleteId(null);
      await loadOverview();
      flashNotice('Quiz deleted.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDuplicateQuiz(quiz) {
    setError('');
    try {
      await api.createQuiz({
        title: `${quiz.title} (Copy)`,
        description: quiz.description,
        category: quiz.category || 'Custom',
        questions: quiz.questions,
      });
      await loadOverview();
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
      await loadOverview();
      flashNotice(`Deleted session ${roomCode}.`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSavedQuiz(saved, { isEdit }) {
    await loadOverview();
    flashNotice(
      isEdit ? `Updated "${saved.title}".` : `Created "${saved.title}".`
    );
  }

  // LOGIN GATE — Only MongoDB admin user can access dashboard
  if (!token || (!adminUser && !authLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/50 via-slate-950 to-slate-950 px-4 py-10">
        <div className="w-full max-w-md space-y-6">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/85 p-6 sm:p-8 shadow-2xl backdrop-blur">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
                <Lock className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-white">Admin Sign In</h1>
                <p className="text-xs text-slate-400">
                  Restricted to the MongoDB Admin account
                </p>
              </div>
            </div>

            {authError && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {authError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Admin Email or Username
                </label>
                <input
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="admin@pulsequiz.live"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Password
                </label>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-violet-500 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-500/25 transition hover:brightness-110 disabled:opacity-50"
              >
                {authLoading ? 'Verifying…' : 'Sign In to Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/35 via-slate-950 to-slate-950">
      {/* Clean Top Bar (No DB/Seed pills in header) */}
      <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="rounded-xl border border-slate-800 bg-slate-900 p-2 text-slate-300 hover:text-white"
              title="Back to Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-violet-400" />
                <span className="text-sm sm:text-base font-bold text-white">
                  PulseQuiz Admin
                </span>
              </div>
              <p className="hidden text-xs text-slate-400 sm:block">
                Signed in as {adminUser?.email}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setEditingQuiz(null);
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-3.5 py-2 text-xs font-bold text-white shadow-lg shadow-violet-500/20 hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              New Quiz
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      {/* Responsive Web Layout: Sidebar on Desktop + Tab Bar on Mobile */}
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 lg:flex-row">
        {/* Navigation */}
        <aside className="lg:w-60 lg:shrink-0">
          <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:sticky lg:top-20 lg:flex-col lg:gap-1 lg:pb-0">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm font-semibold transition ${
                    active
                      ? 'bg-violet-600/20 text-violet-200 ring-1 ring-violet-500/40'
                      : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 flex-1 space-y-6">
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

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* All KPI Stats */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Quizzes</span>
                    <BookOpen className="h-4 w-4 text-violet-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {counts.quizzes}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Questions</span>
                    <HelpCircle className="h-4 w-4 text-sky-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {counts.totalQuestions}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Live / Shows</span>
                    <Radio className="h-4 w-4 text-emerald-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {counts.activeSessions}
                    <span className="text-sm font-normal text-slate-400">
                      {' '}
                      / {counts.sessions}
                    </span>
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Players</span>
                    <Users className="h-4 w-4 text-amber-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {counts.players}
                  </p>
                </div>
                <div className="col-span-2 sm:col-span-1 rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Answers</span>
                    <MessageCircle className="h-4 w-4 text-pink-400" />
                  </div>
                  <p className="mt-2 text-2xl font-bold text-white">
                    {counts.answers}
                  </p>
                </div>
              </div>

              {/* System & Admin Account Info inside Dashboard */}
              <div className="grid gap-4 md:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                      <Database className="h-4 w-4 text-emerald-400" />
                      Database Status
                    </h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        dbInfo?.mode === 'mongodb'
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-300'
                      }`}
                    >
                      {dbInfo?.mode === 'mongodb'
                        ? 'MongoDB Connected'
                        : 'In-Memory Fallback'}
                    </span>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <dt className="text-slate-400">Database Name</dt>
                      <dd className="mt-0.5 font-mono font-semibold text-white">
                        {dbInfo?.name || '—'}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <dt className="text-slate-400">Host</dt>
                      <dd className="mt-0.5 truncate font-mono font-semibold text-white">
                        {dbInfo?.host || '—'}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedDummy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    {seeding ? 'Seeding…' : 'Seed Default Dummy Quizzes'}
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-3">
                  <h2 className="flex items-center gap-2 text-sm font-bold text-white">
                    <ShieldCheck className="h-4 w-4 text-violet-400" />
                    Admin Account
                  </h2>
                  <dl className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <dt className="text-slate-400">Username</dt>
                      <dd className="mt-0.5 font-semibold text-white">
                        {adminUser?.username}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-2.5">
                      <dt className="text-slate-400">Role</dt>
                      <dd className="mt-0.5 uppercase font-semibold text-violet-300">
                        {adminUser?.role}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-xl bg-slate-950/70 p-2.5">
                      <dt className="text-slate-400">Email & Last Login</dt>
                      <dd className="mt-0.5 font-medium text-white">
                        {adminUser?.email} •{' '}
                        <span className="text-slate-400">
                          {adminUser?.lastLoginAt
                            ? new Date(adminUser.lastLoginAt).toLocaleString()
                            : 'Just now'}
                        </span>
                      </dd>
                    </div>
                  </dl>
                </div>
              </div>

              {/* Quick Preview of Quizzes & Sessions */}
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">
                      Available Quiz Decks
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('quizzes')}
                      className="text-xs font-semibold text-violet-300 hover:text-violet-200"
                    >
                      Manage All →
                    </button>
                  </div>
                  <div className="space-y-2">
                    {quizzes.slice(0, 4).map((q) => (
                      <div
                        key={q._id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-white">
                            {q.title}
                          </p>
                          <p className="text-xs text-slate-400">
                            {q.category} • {q.questionCount ?? q.questions?.length} Qs
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLaunchRoom(q._id)}
                          className="shrink-0 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                        >
                          Host
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">
                      Recent Game Shows
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab('sessions')}
                      className="text-xs font-semibold text-violet-300 hover:text-violet-200"
                    >
                      View Details →
                    </button>
                  </div>
                  {sessions.length === 0 ? (
                    <p className="py-6 text-center text-xs text-slate-400">
                      No shows hosted yet.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {sessions.slice(0, 4).map((s) => (
                        <div
                          key={s._id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2.5"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-white">
                              <span className="font-mono text-violet-300">
                                {s.roomCode}
                              </span>{' '}
                              — {s.quizTitle}
                            </p>
                            <p className="text-xs text-slate-400">
                              {s.playerCount} players •{' '}
                              {s.topPlayer
                                ? `Leader: ${s.topPlayer.nickname} (${s.topPlayer.score})`
                                : s.status}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                            {s.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* QUIZZES TAB */}
          {activeTab === 'quizzes' && (
            <div className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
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
              </div>

              {filteredQuizzes.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
                  No quizzes match your filter. Click <strong>New Quiz</strong>{' '}
                  to create one.
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredQuizzes.map((quiz) => {
                    const isExpanded = expandedQuizId === quiz._id;
                    const isConfirming = confirmDeleteId === quiz._id;
                    const qCount =
                      quiz.questionCount ?? quiz.questions?.length ?? 0;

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
            </div>
          )}

          {/* SESSIONS & PLAYERS TAB */}
          {activeTab === 'sessions' && (
            <div className="space-y-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                All Game Sessions & Player Standings ({sessions.length})
              </h2>

              {sessions.length === 0 ? (
                <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-8 text-center text-sm text-slate-400">
                  No game sessions found in database yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => {
                    const expanded = expandedSessionId === s._id;
                    return (
                      <div
                        key={s._id}
                        className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-lg bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-bold text-violet-300">
                                {s.roomCode}
                              </span>
                              <span className="text-sm font-bold text-white">
                                {s.quizTitle}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                  s.status === 'FINISHED'
                                    ? 'bg-slate-800 text-slate-300'
                                    : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                {s.status}
                              </span>
                            </div>
                            <p className="text-xs text-slate-400">
                              {s.playerCount} players ({s.connectedCount} online) •{' '}
                              {s.answerCount} answers •{' '}
                              {new Date(s.createdAt).toLocaleString()}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedSessionId(expanded ? null : s._id)
                              }
                              className="inline-flex items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                            >
                              {expanded ? 'Hide Players' : 'View Players'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteSession(s.roomCode)}
                              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-2 text-rose-300 hover:bg-rose-500/20"
                              title="Delete session"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>

                        {expanded && (
                          <div className="mt-4 overflow-x-auto border-t border-slate-800 pt-3">
                            {s.players.length === 0 ? (
                              <p className="text-xs text-slate-400">
                                No players joined this room.
                              </p>
                            ) : (
                              <table className="w-full text-left text-xs">
                                <thead className="text-slate-400 uppercase">
                                  <tr>
                                    <th className="py-2 pr-3">#</th>
                                    <th className="py-2 pr-3">Player</th>
                                    <th className="py-2 pr-3">Score</th>
                                    <th className="py-2 pr-3">Correct</th>
                                    <th className="py-2 pr-3">Total Time</th>
                                    <th className="py-2">Status</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-800/70">
                                  {s.players.map((p, idx) => (
                                    <tr key={p.playerId}>
                                      <td className="py-2 pr-3 font-bold text-slate-300">
                                        #{idx + 1}
                                      </td>
                                      <td className="py-2 pr-3 font-semibold text-white">
                                        {p.nickname}
                                      </td>
                                      <td className="py-2 pr-3 font-bold text-emerald-300">
                                        {p.score.toLocaleString()}
                                      </td>
                                      <td className="py-2 pr-3 text-slate-300">
                                        {p.correctCount}
                                      </td>
                                      <td className="py-2 pr-3 text-slate-300">
                                        {(p.totalResponseMs / 1000).toFixed(2)}s
                                      </td>
                                      <td className="py-2">
                                        <span
                                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                            p.isConnected
                                              ? 'bg-emerald-500/15 text-emerald-300'
                                              : 'bg-slate-800 text-slate-400'
                                          }`}
                                        >
                                          {p.isConnected ? 'Online' : 'Offline'}
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* DATABASE & ADMIN TAB */}
          {activeTab === 'system' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5 space-y-4">
                <h2 className="text-base font-bold text-white">
                  MongoDB Collections & Environment Info
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">Connection Engine</span>
                    <p className="mt-1 font-bold text-emerald-300">
                      {dbInfo?.mode}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">Database Name</span>
                    <p className="mt-1 font-mono font-bold text-white">
                      {dbInfo?.name}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">MongoDB Host</span>
                    <p className="mt-1 truncate font-mono font-bold text-white">
                      {dbInfo?.host}
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">quizzes collection</span>
                    <p className="mt-1 font-bold text-white">
                      {counts.quizzes} documents ({counts.totalQuestions}{' '}
                      questions)
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">
                      gamesessions collection
                    </span>
                    <p className="mt-1 font-bold text-white">
                      {counts.sessions} total ({counts.activeSessions} active,{' '}
                      {counts.finishedSessions} finished)
                    </p>
                  </div>
                  <div className="rounded-xl bg-slate-950/70 p-3.5">
                    <span className="text-slate-400">
                      players & answers collections
                    </span>
                    <p className="mt-1 font-bold text-white">
                      {counts.players} players • {counts.answers} answers
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    disabled={seeding}
                    onClick={handleSeedDummy}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                    {seeding ? 'Seeding…' : 'Seed Default Dummy Quizzes'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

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
