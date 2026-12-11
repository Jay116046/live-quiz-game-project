import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Zap,
  Users,
  ArrowRight,
  Clock,
  ShieldCheck,
  Wifi,
  LayoutDashboard,
} from 'lucide-react';
import { api } from '../lib/api.js';
import { ConnectionBadge } from '../components/ConnectionBadge.jsx';
import { useSocket } from '../context/SocketContext.jsx';

export function HomePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { connectionState } = useSocket();

  const [roomCode, setRoomCode] = useState(
    (searchParams.get('code') || '').toUpperCase()
  );
  const [nickname, setNickname] = useState('');
  const [joinError, setJoinError] = useState('');
  const [joining, setJoining] = useState(false);

  async function handleJoinRoom(e) {
    e.preventDefault();
    setJoinError('');
    const code = roomCode.trim().toUpperCase();
    const cleanName = nickname.trim();

    if (code.length < 4) {
      setJoinError('Enter a valid room code.');
      return;
    }
    if (cleanName.length < 2) {
      setJoinError('Nickname must be at least 2 characters.');
      return;
    }

    setJoining(true);
    try {
      await api.getGameInfo(code);
      navigate(`/play/${code}`, { state: { initialNickname: cleanName } });
    } catch (err) {
      setJoinError(err.message);
    } finally {
      setJoining(false);
    }
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/50 via-slate-950 to-slate-950">
      <header className="border-b border-slate-800/80 bg-slate-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 shadow-lg shadow-violet-500/20">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-white">
                PulseQuiz Live
              </span>
              <span className="ml-2 hidden rounded-full bg-violet-500/15 px-2 py-0.5 text-[11px] font-semibold text-violet-300 sm:inline-block">
                9 PM Arena
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/admin"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-violet-500/50 hover:text-white"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-violet-400" />
              Admin
            </Link>
            <ConnectionBadge state={connectionState} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-10 max-w-2xl">
          <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
            Every player. Same second.{' '}
            <span className="bg-gradient-to-r from-violet-400 to-emerald-300 bg-clip-text text-transparent">
              10 seconds on the clock.
            </span>
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300">
            Jump into a live quiz show shared by an admin host. Speed-weighted
            scoring, server-enforced deadlines, and instant score recovery if
            your network drops.
          </p>

          <div className="mt-5 flex flex-wrap gap-3 text-xs font-medium text-slate-300">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5">
              <Clock className="h-3.5 w-3.5 text-violet-400" />
              Server-synced 10s timer
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              One answer per player
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900/80 px-3 py-1.5">
              <Wifi className="h-3.5 w-3.5 text-sky-400" />
              Seamless mid-game reconnect
            </span>
          </div>
        </div>

        <div className="mx-auto max-w-xl">
          {/* Player Join Card */}
          <section className="rounded-3xl border border-slate-800 bg-slate-900/75 p-6 shadow-xl backdrop-blur">
            <div className="mb-5 flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
                <Users className="h-6 w-6" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-white">Join a Live Quiz</h2>
                <p className="text-xs text-slate-400">
                  Enter the room code shared by your host
                </p>
              </div>
            </div>

            {joinError && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {joinError}
              </div>
            )}

            <form onSubmit={handleJoinRoom} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Room Code
                </label>
                <input
                  required
                  maxLength={8}
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7M9Q2"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-lg font-bold tracking-[0.2em] uppercase text-white placeholder-slate-600 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Your Nickname
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={24}
                  value={nickname}
                  onChange={(e) => setNickname(e.target.value)}
                  placeholder="Pick a display name"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={joining}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110 disabled:opacity-50"
              >
                {joining ? 'Checking Room…' : 'Enter Arena'}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </section>

        </div>
      </main>
    </div>
  );
}
