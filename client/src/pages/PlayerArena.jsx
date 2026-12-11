import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  Zap,
  Trophy,
  Flame,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { useSocket } from '../context/SocketContext.jsx';
import { useServerClock } from '../hooks/useServerClock.js';
import { ConnectionBadge } from '../components/ConnectionBadge.jsx';
import { CountdownBar } from '../components/CountdownBar.jsx';
import { OptionGrid } from '../components/OptionGrid.jsx';
import { Leaderboard } from '../components/Leaderboard.jsx';

export function PlayerArena() {
  const { roomCode: rawCode } = useParams();
  const roomCode = (rawCode || '').toUpperCase();
  const location = useLocation();
  const { socket, connectionState, reconnectTick, emitWithAck } = useSocket();

  const storageKey = `quiz_player_${roomCode}`;
  const readStoredSession = () => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const [storedSession, setStoredSession] = useState(readStoredSession);
  const [nicknameInput, setNicknameInput] = useState(
    location.state?.initialNickname || ''
  );
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [gameState, setGameState] = useState(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [submittingAnswer, setSubmittingAnswer] = useState(false);
  const [feedbackBanner, setFeedbackBanner] = useState(null);
  const [rejoinedNotice, setRejoinedNotice] = useState(false);
  const triedInitialJoinRef = useRef(false);

  const performJoin = useCallback(
    async ({ nickname, playerToken }) => {
      if (!socket || !roomCode) return;
      setJoining(true);
      setJoinError('');
      try {
        const res = await emitWithAck('player:join', {
          roomCode,
          nickname,
          playerToken,
        });

        if (!res?.ok) {
          if (res?.code === 'ROOM_NOT_FOUND') {
            localStorage.removeItem(storageKey);
            setStoredSession(null);
          }
          setJoinError(res?.message || 'Could not join game room.');
          return;
        }

        const sessionObj = {
          playerToken: res.sync.player.playerToken,
          nickname: res.sync.player.nickname,
        };
        localStorage.setItem(storageKey, JSON.stringify(sessionObj));
        setStoredSession(sessionObj);
        setGameState(res.sync);

        if (res.sync.myAnswer) {
          setSelectedIndex(res.sync.myAnswer.selectedIndex);
        } else {
          setSelectedIndex(null);
        }

        if (res.rejoined) {
          setRejoinedNotice(true);
          setTimeout(() => setRejoinedNotice(false), 3500);
        }
      } catch (err) {
        setJoinError(err.message);
      } finally {
        setJoining(false);
      }
    },
    [socket, roomCode, storageKey, emitWithAck]
  );

  // Auto-join if we already have a stored token or initialNickname passed from HomePage
  useEffect(() => {
    if (connectionState !== 'connected') return;
    if (storedSession?.playerToken) {
      performJoin({
        nickname: storedSession.nickname,
        playerToken: storedSession.playerToken,
      });
    } else if (
      location.state?.initialNickname &&
      !gameState &&
      !triedInitialJoinRef.current
    ) {
      triedInitialJoinRef.current = true;
      performJoin({ nickname: location.state.initialNickname });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionState, reconnectTick]);

  useEffect(() => {
    if (!socket) return undefined;

    const onLobbyUpdate = (payload) => {
      setGameState((prev) =>
        prev
          ? {
              ...prev,
              totalPlayers: payload.playerCount,
              connectedCount: payload.connectedCount,
            }
          : prev
      );
    };

    const onQuestionStart = (payload) => {
      setSelectedIndex(null);
      setFeedbackBanner(null);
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
              myAnswer: null,
              revealData: null,
            }
          : prev
      );
    };

    const onQuestionReveal = (payload) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const pid = prev.player?.playerId;
        const myResult = pid ? payload.playerResults?.[pid] || null : null;
        const myStats = pid ? payload.playerStates?.[pid] || null : null;

        return {
          ...prev,
          status: 'QUESTION_REVEAL',
          serverNow: payload.serverNow,
          revealData: payload,
          leaderboard: payload.leaderboard,
          totalPlayers: payload.totalPlayers,
          player: myStats
            ? {
                ...prev.player,
                score: myStats.score,
                rank: myStats.rank,
                streak: myStats.streak,
                correctCount: myStats.correctCount,
              }
            : prev.player,
          myAnswer: myResult
            ? {
                questionIndex: payload.questionIndex,
                ...myResult,
              }
            : prev.myAnswer,
        };
      });
    };

    const onGameFinished = (payload) => {
      setGameState((prev) => {
        if (!prev) return prev;
        const me = payload.leaderboard.find(
          (e) => e.playerId === prev.player?.playerId
        );
        return {
          ...prev,
          status: 'FINISHED',
          leaderboard: payload.leaderboard,
          totalPlayers: payload.leaderboard.length,
          player: me
            ? {
                ...prev.player,
                score: me.score,
                rank: me.rank,
                correctCount: me.correctCount,
                streak: me.streak,
              }
            : prev.player,
        };
      });
    };

    socket.on('lobby:update', onLobbyUpdate);
    socket.on('question:start', onQuestionStart);
    socket.on('question:reveal', onQuestionReveal);
    socket.on('game:finished', onGameFinished);

    return () => {
      socket.off('lobby:update', onLobbyUpdate);
      socket.off('question:start', onQuestionStart);
      socket.off('question:reveal', onQuestionReveal);
      socket.off('game:finished', onGameFinished);
    };
  }, [socket]);

  const clock = useServerClock({
    isActive: gameState?.status === 'QUESTION_ACTIVE',
    questionStartedAt: gameState?.questionStartedAt,
    questionExpiresAt: gameState?.questionExpiresAt,
    serverNow: gameState?.serverNow,
  });

  async function handleSelectOption(idx) {
    if (
      submittingAnswer ||
      selectedIndex !== null ||
      clock.isExpired ||
      gameState?.status !== 'QUESTION_ACTIVE'
    ) {
      return;
    }

    setSelectedIndex(idx);
    setSubmittingAnswer(true);
    setFeedbackBanner(null);

    try {
      const res = await emitWithAck('player:submit_answer', {
        questionIndex: gameState.currentQuestionIndex,
        selectedIndex: idx,
      });

      if (res?.accepted) {
        setFeedbackBanner({
          type: 'locked',
          text: `Answer locked in (${(res.elapsedMs / 1000).toFixed(2)}s)! Waiting for reveal…`,
        });
      } else if (res?.code === 'ALREADY_ANSWERED') {
        setFeedbackBanner({
          type: 'locked',
          text: 'Your answer is already locked in for this question.',
        });
      } else {
        setSelectedIndex(null);
        setFeedbackBanner({
          type: 'error',
          text: res?.message || 'Submission could not be accepted.',
        });
      }
    } catch (err) {
      setSelectedIndex(null);
      setFeedbackBanner({
        type: 'error',
        text: err.message,
      });
    } finally {
      setSubmittingAnswer(false);
    }
  }

  // Gate: Need nickname if user opened /play/:roomCode directly
  if (!gameState) {
    return (
      <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-sky-950/40 via-slate-950 to-slate-950 px-4 py-8">
        <div className="mx-auto max-w-md">
          <div className="mb-6 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-300 hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Home
            </Link>
            <ConnectionBadge state={connectionState} />
          </div>

          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 shadow-xl">
            <div className="mb-4 flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-500/20 text-sky-400">
                <Zap className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                  Room {roomCode}
                </p>
                <h1 className="text-xl font-bold text-white">Enter the Arena</h1>
              </div>
            </div>

            {joinError && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-sm text-rose-300">
                {joinError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                performJoin({ nickname: nicknameInput });
              }}
              className="space-y-4"
            >
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-300">
                  Nickname
                </label>
                <input
                  required
                  minLength={2}
                  maxLength={24}
                  value={nicknameInput}
                  onChange={(e) => setNicknameInput(e.target.value)}
                  placeholder="Your display name"
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-sm text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={joining || connectionState !== 'connected'}
                className="w-full rounded-xl bg-gradient-to-r from-sky-500 to-indigo-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-sky-500/20 hover:brightness-110 disabled:opacity-50"
              >
                {joining ? 'Joining Room…' : 'Join Live Quiz'}
              </button>
            </form>
          </div>
        </div>
      </div>
    );
  }

  const { status, player, question, revealData, myAnswer } = gameState;
  const currentIdx = gameState.currentQuestionIndex;
  const totalQ = gameState.totalQuestions;

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-indigo-950/40 via-slate-950 to-slate-950 pb-10">
      {/* Compact Sticky Player HUD */}
      <header className="sticky top-0 z-20 border-b border-slate-800/80 bg-slate-950/85 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded-lg bg-slate-800 px-2 py-0.5 font-mono text-xs font-bold text-slate-200">
                {roomCode}
              </span>
              <span className="truncate text-sm font-bold text-white">
                {player?.nickname}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-3 text-xs text-slate-400">
              <span className="font-semibold text-emerald-300 tabular-nums">
                {(player?.score ?? 0).toLocaleString()} pts
              </span>
              {player?.rank && (
                <span>
                  Rank <strong className="text-white">#{player.rank}</strong>
                </span>
              )}
              {(player?.streak ?? 0) >= 2 && (
                <span className="inline-flex items-center gap-0.5 text-amber-300 font-semibold">
                  <Flame className="h-3.5 w-3.5" />
                  {player.streak} streak
                </span>
              )}
            </div>
          </div>

          <ConnectionBadge state={connectionState} />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {rejoinedNotice && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-200">
            <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
            Reconnected seamlessly — your score ({(player?.score ?? 0).toLocaleString()} pts) and progress were restored!
          </div>
        )}

        {connectionState !== 'connected' && (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
            Patchy connection detected — automatically reconnecting without losing your score…
          </div>
        )}

        {/* LOBBY STATE */}
        {status === 'LOBBY' && (
          <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-6 sm:p-8 text-center space-y-4">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/20 text-violet-300">
              <Clock className="h-7 w-7 animate-pulse" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-white">
                You&apos;re in the Arena!
              </h1>
              <p className="mt-1 text-sm text-slate-300">
                {gameState.quizTitle} • {totalQ} questions
              </p>
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-semibold text-slate-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
              Waiting for the host to launch Question 1 ({gameState.totalPlayers || 1}{' '}
              in lobby)
            </div>
          </div>
        )}

        {/* ACTIVE QUESTION */}
        {status === 'QUESTION_ACTIVE' && question && (
          <div className="space-y-4 rounded-3xl border border-slate-800 bg-slate-900/80 p-5 sm:p-6 shadow-xl">
            <CountdownBar
              remainingMs={clock.remainingMs}
              remainingSec={clock.remainingSec}
              progressPct={clock.progressPct}
            />

            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                Question {currentIdx + 1} of {totalQ}
              </span>
              <h2 className="mt-1.5 text-lg sm:text-2xl font-bold leading-snug text-white">
                {question.prompt}
              </h2>
            </div>

            <OptionGrid
              options={question.options}
              selectedIndex={selectedIndex}
              disabled={selectedIndex !== null || clock.isExpired || submittingAnswer}
              mode="active"
              onSelect={handleSelectOption}
            />

            {clock.isExpired && selectedIndex === null && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-center text-sm font-medium text-amber-200">
                Time&apos;s up! Revealing results…
              </div>
            )}

            {feedbackBanner && (
              <div
                className={`rounded-xl border px-4 py-3 text-center text-sm font-medium ${
                  feedbackBanner.type === 'error'
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                    : 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                }`}
              >
                {feedbackBanner.text}
              </div>
            )}
          </div>
        )}

        {/* QUESTION REVEAL */}
        {status === 'QUESTION_REVEAL' && question && revealData && (
          <div className="space-y-5">
            {/* Result Banner */}
            <div
              className={`rounded-3xl border p-5 ${
                myAnswer?.isCorrect
                  ? 'border-emerald-500/40 bg-emerald-500/15'
                  : 'border-rose-500/30 bg-rose-500/10'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {myAnswer?.isCorrect ? (
                    <CheckCircle2 className="h-8 w-8 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-8 w-8 shrink-0 text-rose-400" />
                  )}
                  <div>
                    <h3 className="text-lg font-extrabold text-white">
                      {myAnswer?.isCorrect
                        ? `Correct! +${myAnswer.pointsAwarded} pts`
                        : myAnswer
                          ? 'Not quite — 0 pts'
                          : "Time ran out — 0 pts"}
                    </h3>
                    <p className="text-xs text-slate-300">
                      {myAnswer
                        ? `Answered in ${(myAnswer.elapsedMs / 1000).toFixed(2)}s • `
                        : ''}
                      Total Score: {player.score.toLocaleString()} pts
                      {player.rank ? ` • Rank #${player.rank}` : ''}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-800 bg-slate-900/80 p-5 space-y-4">
              <h2 className="text-base sm:text-lg font-bold text-white">
                {question.prompt}
              </h2>
              <OptionGrid
                options={question.options}
                selectedIndex={myAnswer?.selectedIndex ?? selectedIndex}
                correctIndex={revealData.correctIndex}
                optionCounts={revealData.optionCounts}
                totalResponses={revealData.totalResponses}
                mode="reveal"
              />
              <p className="text-center text-xs text-slate-400">
                {revealData.isLastQuestion
                  ? 'Final standings coming up…'
                  : 'Get ready — waiting for host to send the next question…'}
              </p>
            </div>

            <Leaderboard
              entries={gameState.leaderboard || []}
              currentPlayerId={player?.playerId}
            />
          </div>
        )}

        {/* GAME FINISHED */}
        {status === 'FINISHED' && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-amber-400/30 bg-gradient-to-b from-amber-500/15 to-slate-900/90 p-6 sm:p-8 text-center space-y-3">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/20 text-amber-300">
                <Trophy className="h-8 w-8" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white">
                Final Podium
              </h1>
              <p className="text-sm text-slate-200">
                You finished{' '}
                <strong className="text-amber-300">
                  #{player?.rank || '-'}
                </strong>{' '}
                with{' '}
                <strong className="text-emerald-300">
                  {(player?.score ?? 0).toLocaleString()} points
                </strong>{' '}
                ({player?.correctCount ?? 0}/{totalQ} correct).
              </p>
              <Link
                to="/"
                onClick={() => localStorage.removeItem(storageKey)}
                className="mt-2 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-violet-500"
              >
                Play Another Show
              </Link>
            </div>

            <Leaderboard
              entries={gameState.leaderboard || []}
              currentPlayerId={player?.playerId}
              title="Final Leaderboard"
            />
          </div>
        )}
      </main>
    </div>
  );
}
