import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Copy,
  Check,
  Play,
  SkipForward,
  Flag,
  Users,
  Radio,
  ArrowLeft,
  Eye,
  EyeOff,
  Trophy,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext.jsx';
import { useServerClock } from '../hooks/useServerClock.js';
import { ConnectionBadge } from '../components/ConnectionBadge.jsx';
import { CountdownBar } from '../components/CountdownBar.jsx';
import { OptionGrid } from '../components/OptionGrid.jsx';
import { Leaderboard } from '../components/Leaderboard.jsx';
import { getStoredAdminToken } from '../lib/api.js';

export function HostDashboard() {
  const { roomCode: rawCode } = useParams();
  const roomCode = (rawCode || '').toUpperCase();
  const navigate = useNavigate();
  const { socket, connectionState, reconnectTick, emitWithAck } = useSocket();

  const hostToken = localStorage.getItem(`quiz_host_${roomCode}`);
  const adminToken = getStoredAdminToken();

  const [gameState, setGameState] = useState(null);
  const [error, setError] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showCorrectToHost, setShowCorrectToHost] = useState(false);

  useEffect(() => {
    if (!adminToken) {
      navigate('/admin', { replace: true });
    }
  }, [adminToken, navigate]);

  const syncHost = useCallback(async () => {
    if (!socket || !hostToken || !roomCode || !adminToken) {
      setError('Admin authentication is required to host a show.');
      return;
    }
    try {
      const res = await emitWithAck('host:join', { roomCode, hostToken, adminToken });
      if (!res?.ok) {
        setError(res?.message || 'Unable to authenticate host session.');
        return;
      }
      setError('');
      setGameState(res.sync);
    } catch (err) {
      setError(err.message);
    }
  }, [socket, hostToken, roomCode, adminToken, emitWithAck]);

  useEffect(() => {
    if (connectionState === 'connected') {
      syncHost();
    }
  }, [connectionState, reconnectTick, syncHost]);

  useEffect(() => {
    if (!socket) return undefined;

    const onLobbyUpdate = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              playerCount: payload.playerCount,
              connectedCount: payload.connectedCount,
              leaderboard: payload.players.map((p) => ({
                ...p,
                correctCount:
                  prev.leaderboard?.find((x) => x.playerId === p.playerId)
                    ?.correctCount ?? 0,
                streak:
                  prev.leaderboard?.find((x) => x.playerId === p.playerId)
                    ?.streak ?? 0,
                totalResponseMs:
                  prev.leaderboard?.find((x) => x.playerId === p.playerId)
                    ?.totalResponseMs ?? 0,
              })),
            }
          : prev
      );
    };

    const onQuestionStart = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              status: 'QUESTION_ACTIVE',
              currentQuestionIndex: payload.questionIndex,
              questionStartedAt: payload.questionStartedAt,
              questionExpiresAt: payload.questionExpiresAt,
              serverNow: payload.serverNow,
              question: payload.question,
              answeredCount: 0,
              revealData: null,
            }
          : prev
      );
    };

    const onAnswerProgress = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              answeredCount: payload.answeredCount,
              connectedCount: payload.connectedCount,
              playerCount: payload.playerCount,
            }
          : prev
      );
    };

    const onReveal = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              status: 'QUESTION_REVEAL',
              serverNow: payload.serverNow,
              revealData: payload,
              leaderboard: payload.leaderboard,
              playerCount: payload.totalPlayers,
            }
          : prev
      );
    };

    const onFinished = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              status: 'FINISHED',
              leaderboard: payload.leaderboard,
            }
          : prev
      );
    };

    socket.on('host:lobby_update', onLobbyUpdate);
    socket.on('question:start', onQuestionStart);
    socket.on('host:answer_progress', onAnswerProgress);
    socket.on('question:reveal', onReveal);
    socket.on('game:finished', onFinished);

    return () => {
      socket.off('host:lobby_update', onLobbyUpdate);
      socket.off('question:start', onQuestionStart);
      socket.off('host:answer_progress', onAnswerProgress);
      socket.off('question:reveal', onReveal);
      socket.off('game:finished', onFinished);
    };
  }, [socket]);

  const clock = useServerClock({
    isActive: gameState?.status === 'QUESTION_ACTIVE',
    questionStartedAt: gameState?.questionStartedAt,
    questionExpiresAt: gameState?.questionExpiresAt,
    serverNow: gameState?.serverNow,
  });

  async function handleStartNextQuestion() {
    setActionBusy(true);
    setError('');
    try {
      const res = await emitWithAck('host:start_question', {
        roomCode,
        hostToken,
      });
      if (!res?.ok) {
        setError(res?.message || 'Could not advance question.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleEndGame() {
    setActionBusy(true);
    try {
      const res = await emitWithAck('host:end_game', { roomCode, hostToken });
      if (!res?.ok) {
        setError(res?.message || 'Could not end game.');
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setActionBusy(false);
    }
  }

  async function handleCopyInvite() {
    const url = `${window.location.origin}/play/${roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback if clipboard permissions are restricted
      setCopied(false);
    }
  }

  if (!hostToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 p-4">
        <div className="max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 text-center">
          <h2 className="text-lg font-bold text-white">Host Session Missing</h2>
          <p className="mt-2 text-sm text-slate-400">
            No host token was found in this browser for room{' '}
            <span className="font-mono font-bold text-white">{roomCode}</span>.
          </p>
          <Link
            to="/"
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  const status = gameState?.status || 'LOBBY';
  const currentIdx = gameState?.currentQuestionIndex ?? -1;
  const totalQ = gameState?.totalQuestions ?? 0;
  const isLastQuestion = currentIdx >= totalQ - 1;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-violet-950/40 via-slate-950 to-slate-950">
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
              <div className="flex items-center gap-2">
                <Radio className="h-4 w-4 text-violet-400" />
                <span className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                  Host Studio
                </span>
              </div>
              <h1 className="text-sm sm:text-base font-bold text-white">
                {gameState?.quizTitle || `Room ${roomCode}`}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-3 py-1.5">
              <span className="text-xs text-slate-400">Code</span>
              <span className="font-mono text-sm font-extrabold tracking-widest text-white">
                {roomCode}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  Copied Link
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Join Link
                </>
              )}
            </button>
            <ConnectionBadge state={connectionState} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-5 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left: Stage & Controls */}
          <div className="space-y-5 lg:col-span-7">
            {/* Telemetry Strip */}
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                <p className="text-xs text-slate-400">Connected</p>
                <p className="mt-1 flex items-center gap-1.5 text-2xl font-bold text-white">
                  <Users className="h-5 w-5 text-sky-400" />
                  {gameState?.connectedCount ?? 0}
                  <span className="text-xs font-normal text-slate-500">
                    / {gameState?.playerCount ?? 0}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                <p className="text-xs text-slate-400">Progress</p>
                <p className="mt-1 text-2xl font-bold text-white">
                  {currentIdx >= 0 ? `Q${currentIdx + 1}` : 'Lobby'}
                  <span className="text-sm font-normal text-slate-400">
                    {totalQ > 0 ? ` / ${totalQ}` : ''}
                  </span>
                </p>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
                <p className="text-xs text-slate-400">Status</p>
                <p className="mt-1.5 inline-block rounded-lg bg-violet-500/15 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-violet-300">
                  {status.replace('_', ' ')}
                </p>
              </div>
            </div>

            {/* Stage Card */}
            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 shadow-xl">
              {status === 'LOBBY' && (
                <div className="py-6 text-center space-y-4">
                  <div className="mx-auto inline-flex flex-col items-center rounded-2xl border border-violet-500/30 bg-violet-500/10 px-6 py-4">
                    <span className="text-xs font-semibold uppercase tracking-widest text-violet-300">
                      Players Join With Code
                    </span>
                    <span className="mt-1 font-mono text-4xl font-black tracking-[0.25em] text-white">
                      {roomCode}
                    </span>
                  </div>
                  <p className="text-sm text-slate-300">
                    Share the room code or copy the invite link. Once players are
                    in the lobby, send Question 1 to start the 10-second clock!
                  </p>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={handleStartNextQuestion}
                    className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-violet-500/25 hover:brightness-110 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    Send Question 1
                  </button>
                </div>
              )}

              {(status === 'QUESTION_ACTIVE' || status === 'QUESTION_REVEAL') &&
                gameState?.question && (
                  <div className="space-y-5">
                    {status === 'QUESTION_ACTIVE' && (
                      <CountdownBar
                        remainingMs={clock.remainingMs}
                        remainingSec={clock.remainingSec}
                        progressPct={clock.progressPct}
                      />
                    )}

                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                          Question {currentIdx + 1} of {totalQ}
                        </span>
                        <h2 className="mt-1 text-lg sm:text-xl font-bold text-white">
                          {gameState.question.prompt}
                        </h2>
                      </div>
                      {status === 'QUESTION_ACTIVE' && (
                        <button
                          type="button"
                          onClick={() => setShowCorrectToHost((v) => !v)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
                        >
                          {showCorrectToHost ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Hide Key
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Show Key
                            </>
                          )}
                        </button>
                      )}
                    </div>

                    <OptionGrid
                      options={gameState.question.options}
                      correctIndex={
                        status === 'QUESTION_REVEAL'
                          ? gameState.revealData?.correctIndex
                          : showCorrectToHost
                            ? gameState.question.correctIndex
                            : null
                      }
                      optionCounts={gameState.revealData?.optionCounts}
                      totalResponses={gameState.revealData?.totalResponses || 0}
                      mode={
                        status === 'QUESTION_REVEAL' ? 'reveal' : 'host-preview'
                      }
                    />

                    {status === 'QUESTION_ACTIVE' && (
                      <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 px-4 py-3 text-sm">
                        <span className="text-slate-300">Live Submissions</span>
                        <span className="font-bold text-emerald-300 tabular-nums">
                          {gameState.answeredCount ?? 0} /{' '}
                          {gameState.connectedCount ?? 0} answered
                        </span>
                      </div>
                    )}

                    {status === 'QUESTION_REVEAL' && (
                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                        <div className="text-xs text-slate-400">
                          {gameState.revealData?.correctResponses ?? 0} of{' '}
                          {gameState.revealData?.totalResponses ?? 0} answers
                          were correct
                        </div>
                        <div className="flex items-center gap-2.5">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={handleEndGame}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Flag className="h-3.5 w-3.5" />
                            Finish Show
                          </button>
                          {!isLastQuestion ? (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={handleStartNextQuestion}
                              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-violet-500/20 hover:brightness-110 disabled:opacity-50"
                            >
                              Send Question {currentIdx + 2}
                              <SkipForward className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={actionBusy}
                              onClick={handleEndGame}
                              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-emerald-500"
                            >
                              <Trophy className="h-4 w-4" />
                              Show Final Podium
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

              {status === 'FINISHED' && (
                <div className="py-6 text-center space-y-4">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                    <Trophy className="h-8 w-8" />
                  </div>
                  <h2 className="text-2xl font-extrabold text-white">
                    Show Complete!
                  </h2>
                  <p className="text-sm text-slate-300">
                    {gameState?.leaderboard?.[0]
                      ? `Winner: ${gameState.leaderboard[0].nickname} with ${gameState.leaderboard[0].score.toLocaleString()} pts!`
                      : 'Thanks for hosting!'}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-500"
                  >
                    Host Another Quiz
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Live Leaderboard */}
          <div className="lg:col-span-5">
            <Leaderboard
              entries={gameState?.leaderboard || []}
              title={status === 'FINISHED' ? 'Final Standings' : 'Live Standings'}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
