import { randomUUID } from 'node:crypto';
import {
  calculateScore,
  validateSubmissionWindow,
  sortLeaderboard,
  DEFAULT_QUESTION_DURATION_SEC,
} from './scoring.js';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}

function sanitizeQuestionForPlayer(question, questionIndex, totalQuestions) {
  if (!question) return null;
  return {
    questionIndex,
    totalQuestions,
    prompt: question.prompt,
    options: question.options,
    durationSec: question.durationSec || DEFAULT_QUESTION_DURATION_SEC,
  };
}

export class GameEngine {
  constructor({ store, io = null, nowFn = () => Date.now() }) {
    this.store = store;
    this.io = io;
    this.now = nowFn;
    // Active room cache: roomCode -> { session, quiz, timer, answeredPlayerIds, revealing }
    this.rooms = new Map();
  }

  setIo(io) {
    this.io = io;
  }

  emitToRoom(roomCode, event, payload) {
    if (this.io) {
      this.io.to(`room:${roomCode}`).emit(event, payload);
    }
  }

  emitToHost(roomCode, event, payload) {
    if (this.io) {
      this.io.to(`host:${roomCode}`).emit(event, payload);
    }
  }

  async createGame({ quizId }) {
    const quiz = await this.store.getQuizById(quizId);
    if (!quiz) {
      const err = new Error('Quiz not found.');
      err.statusCode = 404;
      throw err;
    }

    let roomCode = generateRoomCode();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const existing = await this.store.getGameByRoomCode(roomCode);
      if (!existing) break;
      roomCode = generateRoomCode();
    }

    const hostToken = randomUUID();
    const session = await this.store.createGameSession({
      roomCode,
      quizId: quiz._id,
      quizTitle: quiz.title,
      hostToken,
      status: 'LOBBY',
      currentQuestionIndex: -1,
    });

    this.rooms.set(roomCode, {
      session,
      quiz,
      timer: null,
      answeredPlayerIds: new Set(),
      revealing: false,
    });

    return {
      roomCode: session.roomCode,
      gameId: session._id,
      hostToken,
      quizTitle: quiz.title,
      totalQuestions: quiz.questions.length,
    };
  }

  async getOrLoadRoom(roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    if (!code) return null;

    if (this.rooms.has(code)) {
      return this.rooms.get(code);
    }

    const session = await this.store.getGameByRoomCode(code);
    if (!session) return null;

    const quiz = await this.store.getQuizById(session.quizId);
    if (!quiz) return null;

    const answeredPlayerIds = new Set();
    if (session.currentQuestionIndex >= 0) {
      const answers = await this.store.listAnswersForQuestion(
        session._id,
        session.currentQuestionIndex
      );
      for (const a of answers) {
        answeredPlayerIds.add(String(a.playerId));
      }
    }

    const room = {
      session,
      quiz,
      timer: null,
      answeredPlayerIds,
      revealing: false,
    };
    this.rooms.set(code, room);

    // If the server restarted mid-question, re-arm the reveal timer
    if (session.status === 'QUESTION_ACTIVE' && session.questionExpiresAt) {
      const remainingMs = session.questionExpiresAt - this.now();
      if (remainingMs <= 0) {
        await this.revealQuestion(code);
      } else {
        this.scheduleReveal(code, remainingMs);
      }
    }

    return room;
  }

  async getPublicGameInfo(roomCode) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) return null;
    const players = await this.store.listPlayers(room.session._id);
    return {
      roomCode: room.session.roomCode,
      quizTitle: room.quiz.title,
      description: room.quiz.description,
      totalQuestions: room.quiz.questions.length,
      status: room.session.status,
      playerCount: players.length,
      connectedCount: players.filter((p) => p.isConnected).length,
    };
  }

  async buildLeaderboard(gameId) {
    const players = await this.store.listPlayers(gameId);
    return sortLeaderboard(players);
  }

  async buildHostSyncPayload(room) {
    const { session, quiz, answeredPlayerIds } = room;
    const leaderboard = await this.buildLeaderboard(session._id);
    const currentQ =
      session.currentQuestionIndex >= 0
        ? quiz.questions[session.currentQuestionIndex]
        : null;

    let revealData = null;
    if (session.status === 'QUESTION_REVEAL' && currentQ) {
      revealData = await this.computeRevealStats(
        session._id,
        session.currentQuestionIndex,
        currentQ
      );
    }

    return {
      serverNow: this.now(),
      roomCode: session.roomCode,
      quizTitle: quiz.title,
      totalQuestions: quiz.questions.length,
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      questionStartedAt: session.questionStartedAt,
      questionExpiresAt: session.questionExpiresAt,
      question: currentQ
        ? {
            ...sanitizeQuestionForPlayer(
              currentQ,
              session.currentQuestionIndex,
              quiz.questions.length
            ),
            correctIndex: currentQ.correctIndex,
          }
        : null,
      answeredCount: answeredPlayerIds.size,
      connectedCount: leaderboard.filter((p) => p.isConnected).length,
      playerCount: leaderboard.length,
      leaderboard,
      revealData,
    };
  }

  async joinAsHost({ roomCode, hostToken }) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Game room not found.' };
    }
    if (!hostToken || room.session.hostToken !== hostToken) {
      return { ok: false, code: 'UNAUTHORIZED_HOST', message: 'Invalid host credentials.' };
    }

    const sync = await this.buildHostSyncPayload(room);
    return { ok: true, sync };
  }

  async joinAsPlayer({ roomCode, nickname, playerToken }) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Game room not found.' };
    }

    const gameId = room.session._id;
    let player = playerToken
      ? await this.store.getPlayerByToken(gameId, playerToken)
      : null;
    let rejoined = false;

    if (player) {
      rejoined = true;
      player = await this.store.updatePlayer(player._id, {
        isConnected: true,
        lastSeenAt: new Date(),
      });
    } else {
      const cleanName = String(nickname || '').trim();
      if (!cleanName || cleanName.length < 2 || cleanName.length > 24) {
        return {
          ok: false,
          code: 'INVALID_NICKNAME',
          message: 'Nickname must be between 2 and 24 characters.',
        };
      }

      const duplicateName = await this.store.getPlayerByNickname(gameId, cleanName);
      if (duplicateName) {
        return {
          ok: false,
          code: 'NICKNAME_TAKEN',
          message: 'That nickname is already in this room. Pick another one!',
        };
      }

      const newToken = playerToken || randomUUID();
      player = await this.store.createPlayer({
        gameId,
        playerToken: newToken,
        nickname: cleanName,
      });
    }

    const sync = await this.buildPlayerSyncPayload(room, player);
    await this.broadcastLobbyUpdate(room);

    return {
      ok: true,
      rejoined,
      player,
      sync,
    };
  }

  async buildPlayerSyncPayload(room, player) {
    const { session, quiz } = room;
    const leaderboard = await this.buildLeaderboard(session._id);
    const playerEntry = leaderboard.find(
      (entry) => entry.playerId === String(player._id)
    );

    const currentQ =
      session.currentQuestionIndex >= 0
        ? quiz.questions[session.currentQuestionIndex]
        : null;

    let myAnswer = null;
    if (session.currentQuestionIndex >= 0) {
      myAnswer = await this.store.getPlayerAnswerForQuestion(
        session._id,
        session.currentQuestionIndex,
        player._id
      );
    }

    let revealData = null;
    if (session.status === 'QUESTION_REVEAL' && currentQ) {
      revealData = await this.computeRevealStats(
        session._id,
        session.currentQuestionIndex,
        currentQ
      );
    }

    return {
      serverNow: this.now(),
      roomCode: session.roomCode,
      quizTitle: quiz.title,
      totalQuestions: quiz.questions.length,
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      questionStartedAt: session.questionStartedAt,
      questionExpiresAt: session.questionExpiresAt,
      question: currentQ
        ? sanitizeQuestionForPlayer(
            currentQ,
            session.currentQuestionIndex,
            quiz.questions.length
          )
        : null,
      player: {
        playerId: String(player._id),
        playerToken: player.playerToken,
        nickname: player.nickname,
        score: player.score,
        correctCount: player.correctCount,
        streak: player.streak,
        rank: playerEntry ? playerEntry.rank : null,
      },
      myAnswer: myAnswer
        ? {
            questionIndex: myAnswer.questionIndex,
            selectedIndex: myAnswer.selectedIndex,
            isCorrect:
              session.status === 'QUESTION_REVEAL' || session.status === 'FINISHED'
                ? myAnswer.isCorrect
                : undefined,
            pointsAwarded:
              session.status === 'QUESTION_REVEAL' || session.status === 'FINISHED'
                ? myAnswer.pointsAwarded
                : undefined,
            elapsedMs: myAnswer.elapsedMs,
          }
        : null,
      revealData,
      leaderboard: leaderboard.slice(0, 25),
      totalPlayers: leaderboard.length,
    };
  }

  async markPlayerDisconnected({ roomCode, playerId }) {
    if (!roomCode || !playerId) return;
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) return;

    await this.store.updatePlayer(playerId, {
      isConnected: false,
      lastSeenAt: new Date(),
    });
    await this.broadcastLobbyUpdate(room);
  }

  async broadcastLobbyUpdate(room) {
    const leaderboard = await this.buildLeaderboard(room.session._id);
    const payload = {
      playerCount: leaderboard.length,
      connectedCount: leaderboard.filter((p) => p.isConnected).length,
      players: leaderboard.map((p) => ({
        playerId: p.playerId,
        nickname: p.nickname,
        score: p.score,
        rank: p.rank,
        isConnected: p.isConnected,
      })),
    };
    this.emitToRoom(room.session.roomCode, 'lobby:update', payload);
    this.emitToHost(room.session.roomCode, 'host:lobby_update', payload);
  }

  scheduleReveal(roomCode, delayMs) {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }
    room.timer = setTimeout(() => {
      this.revealQuestion(roomCode).catch((err) => {
        console.error(`[GameEngine] Reveal error for room ${roomCode}:`, err);
      });
    }, Math.max(0, delayMs));
  }

  async startNextQuestion({ roomCode, hostToken }) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Game room not found.' };
    }
    if (!hostToken || room.session.hostToken !== hostToken) {
      return { ok: false, code: 'UNAUTHORIZED_HOST', message: 'Invalid host credentials.' };
    }
    if (room.session.status === 'QUESTION_ACTIVE') {
      return {
        ok: false,
        code: 'QUESTION_ALREADY_ACTIVE',
        message: 'Wait for the current question timer to finish.',
      };
    }
    if (room.session.status === 'FINISHED') {
      return { ok: false, code: 'GAME_FINISHED', message: 'This quiz has already finished.' };
    }

    const nextIndex = room.session.currentQuestionIndex + 1;
    if (nextIndex >= room.quiz.questions.length) {
      return this.endGame({ roomCode, hostToken });
    }

    const question = room.quiz.questions[nextIndex];
    const durationSec = question.durationSec || DEFAULT_QUESTION_DURATION_SEC;
    const startedAt = this.now();
    const expiresAt = startedAt + durationSec * 1000;

    room.answeredPlayerIds = new Set();
    room.revealing = false;
    room.session = await this.store.updateGameSession(room.session._id, {
      status: 'QUESTION_ACTIVE',
      currentQuestionIndex: nextIndex,
      questionStartedAt: startedAt,
      questionExpiresAt: expiresAt,
    });

    const sanitized = sanitizeQuestionForPlayer(
      question,
      nextIndex,
      room.quiz.questions.length
    );

    const payload = {
      serverNow: startedAt,
      questionIndex: nextIndex,
      totalQuestions: room.quiz.questions.length,
      questionStartedAt: startedAt,
      questionExpiresAt: expiresAt,
      question: sanitized,
    };

    this.scheduleReveal(room.session.roomCode, durationSec * 1000);
    this.emitToRoom(room.session.roomCode, 'question:start', payload);
    this.emitToHost(room.session.roomCode, 'question:start', {
      ...payload,
      question: { ...sanitized, correctIndex: question.correctIndex },
    });

    return { ok: true, payload };
  }

  async submitAnswer({ roomCode, playerId, questionIndex, selectedIndex }) {
    const submittedAt = this.now();
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) {
      return { accepted: false, code: 'ROOM_NOT_FOUND', message: 'Game room not found.' };
    }

    const { session, quiz } = room;
    const windowCheck = validateSubmissionWindow({
      status: session.status,
      currentQuestionIndex: session.currentQuestionIndex,
      questionIndex,
      questionStartedAt: session.questionStartedAt,
      questionExpiresAt: session.questionExpiresAt,
      submittedAt,
    });

    if (!windowCheck.valid) {
      return {
        accepted: false,
        code: windowCheck.code,
        message: windowCheck.message,
      };
    }

    const question = quiz.questions[session.currentQuestionIndex];
    const choice = Number(selectedIndex);
    if (!Number.isInteger(choice) || choice < 0 || choice >= question.options.length) {
      return {
        accepted: false,
        code: 'INVALID_OPTION',
        message: 'Invalid answer option selected.',
      };
    }

    const pid = String(playerId);
    if (room.answeredPlayerIds.has(pid)) {
      return {
        accepted: false,
        duplicate: true,
        code: 'ALREADY_ANSWERED',
        message: 'Your answer for this question is already locked in.',
      };
    }

    const durationMs =
      (question.durationSec || DEFAULT_QUESTION_DURATION_SEC) * 1000;
    const isCorrect = choice === question.correctIndex;
    const pointsAwarded = calculateScore({
      isCorrect,
      elapsedMs: windowCheck.elapsedMs,
      durationMs,
    });

    const writeResult = await this.store.createAnswerOnce({
      gameId: session._id,
      questionIndex: session.currentQuestionIndex,
      playerId: pid,
      selectedIndex: choice,
      isCorrect,
      pointsAwarded,
      elapsedMs: windowCheck.elapsedMs,
      submittedAt,
    });

    if (writeResult.duplicate) {
      room.answeredPlayerIds.add(pid);
      return {
        accepted: false,
        duplicate: true,
        code: 'ALREADY_ANSWERED',
        message: 'Your answer for this question is already locked in.',
      };
    }

    room.answeredPlayerIds.add(pid);
    await this.store.incrementPlayerStats(pid, {
      pointsAwarded,
      isCorrect,
      elapsedMs: windowCheck.elapsedMs,
    });

    const players = await this.store.listPlayers(session._id);
    this.emitToHost(session.roomCode, 'host:answer_progress', {
      questionIndex: session.currentQuestionIndex,
      answeredCount: room.answeredPlayerIds.size,
      connectedCount: players.filter((p) => p.isConnected).length,
      playerCount: players.length,
    });

    return {
      accepted: true,
      questionIndex: session.currentQuestionIndex,
      selectedIndex: choice,
      elapsedMs: windowCheck.elapsedMs,
    };
  }

  async computeRevealStats(gameId, questionIndex, question) {
    const answers = await this.store.listAnswersForQuestion(gameId, questionIndex);
    const optionCounts = new Array(question.options.length).fill(0);
    let correctResponses = 0;

    const playerResults = {};
    for (const ans of answers) {
      if (ans.selectedIndex >= 0 && ans.selectedIndex < optionCounts.length) {
        optionCounts[ans.selectedIndex] += 1;
      }
      if (ans.isCorrect) correctResponses += 1;
      playerResults[String(ans.playerId)] = {
        selectedIndex: ans.selectedIndex,
        isCorrect: ans.isCorrect,
        pointsAwarded: ans.pointsAwarded,
        elapsedMs: ans.elapsedMs,
      };
    }

    return {
      correctIndex: question.correctIndex,
      optionCounts,
      totalResponses: answers.length,
      correctResponses,
      playerResults,
    };
  }

  async revealQuestion(roomCode) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) return null;
    if (room.revealing || room.session.status !== 'QUESTION_ACTIVE') {
      return null;
    }

    room.revealing = true;
    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    try {
      const qIndex = room.session.currentQuestionIndex;
      const question = room.quiz.questions[qIndex];

      // Reset streak for connected/existing players who did not answer this question
      const allPlayers = await this.store.listPlayers(room.session._id);
      await Promise.all(
        allPlayers
          .filter((p) => !room.answeredPlayerIds.has(String(p._id)) && p.streak > 0)
          .map((p) => this.store.updatePlayer(p._id, { streak: 0 }))
      );

      room.session = await this.store.updateGameSession(room.session._id, {
        status: 'QUESTION_REVEAL',
      });

      const revealStats = await this.computeRevealStats(
        room.session._id,
        qIndex,
        question
      );
      const leaderboard = await this.buildLeaderboard(room.session._id);
      const isLastQuestion = qIndex >= room.quiz.questions.length - 1;
      const playerStates = {};
      for (const entry of leaderboard) {
        playerStates[entry.playerId] = {
          rank: entry.rank,
          score: entry.score,
          streak: entry.streak,
          correctCount: entry.correctCount,
        };
      }

      const payload = {
        serverNow: this.now(),
        questionIndex: qIndex,
        totalQuestions: room.quiz.questions.length,
        isLastQuestion,
        correctIndex: revealStats.correctIndex,
        optionCounts: revealStats.optionCounts,
        totalResponses: revealStats.totalResponses,
        correctResponses: revealStats.correctResponses,
        playerResults: revealStats.playerResults,
        playerStates,
        leaderboard: leaderboard.slice(0, 50),
        totalPlayers: leaderboard.length,
      };

      this.emitToRoom(room.session.roomCode, 'question:reveal', payload);
      this.emitToHost(room.session.roomCode, 'question:reveal', {
        ...payload,
        leaderboard,
      });

      return payload;
    } finally {
      room.revealing = false;
    }
  }

  async endGame({ roomCode, hostToken }) {
    const room = await this.getOrLoadRoom(roomCode);
    if (!room) {
      return { ok: false, code: 'ROOM_NOT_FOUND', message: 'Game room not found.' };
    }
    if (!hostToken || room.session.hostToken !== hostToken) {
      return { ok: false, code: 'UNAUTHORIZED_HOST', message: 'Invalid host credentials.' };
    }

    if (room.timer) {
      clearTimeout(room.timer);
      room.timer = null;
    }

    room.session = await this.store.updateGameSession(room.session._id, {
      status: 'FINISHED',
      finishedAt: new Date(),
    });

    const leaderboard = await this.buildLeaderboard(room.session._id);
    const payload = {
      serverNow: this.now(),
      roomCode: room.session.roomCode,
      quizTitle: room.quiz.title,
      totalQuestions: room.quiz.questions.length,
      leaderboard,
    };

    this.emitToRoom(room.session.roomCode, 'game:finished', payload);
    this.emitToHost(room.session.roomCode, 'game:finished', payload);

    return { ok: true, payload };
  }

  async deleteRoom(roomCode) {
    const code = String(roomCode || '').trim().toUpperCase();
    const cached = this.rooms.get(code);
    if (cached?.timer) {
      clearTimeout(cached.timer);
      cached.timer = null;
    }
    this.rooms.delete(code);
    return this.store.deleteGameSessionByRoomCode(code);
  }

  cleanup() {
    for (const room of this.rooms.values()) {
      if (room.timer) {
        clearTimeout(room.timer);
        room.timer = null;
      }
    }
    this.rooms.clear();
  }
}
