import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { isDbConnected } from '../config/db.js';
import { Quiz } from '../models/Quiz.js';
import { GameSession } from '../models/GameSession.js';
import { Player } from '../models/Player.js';
import { Answer } from '../models/Answer.js';
import { Admin } from '../models/Admin.js';
import { hashPassword } from './auth.js';

/**
 * Dual-mode store: uses Mongoose/MongoDB whenever connected, and transparently
 * uses an equivalent in-memory store when running in fallback/test mode.
 */
export function createStore() {
  const mem = {
    admins: new Map(),
    quizzes: new Map(),
    gamesById: new Map(),
    gamesByCode: new Map(),
    playersById: new Map(),
    answersByKey: new Map(),
  };

  const useMongo = () => isDbConnected();

  function clone(doc) {
    if (!doc) return null;
    const obj = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    if (obj._id) obj._id = String(obj._id);
    return obj;
  }

  return {
    resetMemory() {
      mem.admins.clear();
      mem.quizzes.clear();
      mem.gamesById.clear();
      mem.gamesByCode.clear();
      mem.playersById.clear();
      mem.answersByKey.clear();
    },

    async ensureDefaultAdmin({ username, email, displayName, password }) {
      const cleanUsername = String(username).trim().toLowerCase();
      const cleanEmail = String(email).trim().toLowerCase();
      const { salt, passwordHash } = hashPassword(password);

      if (useMongo()) {
        const count = await Admin.countDocuments();
        if (count === 0) {
          const doc = await Admin.create({
            username: cleanUsername,
            email: cleanEmail,
            displayName,
            role: 'admin',
            salt,
            passwordHash,
          });
          console.log(`[Auth] Seeded default MongoDB admin: ${cleanEmail}`);
          return { created: true, admin: clone(doc) };
        }
        const existing = await Admin.findOne().lean();
        return { created: false, admin: clone(existing) };
      }

      if (mem.admins.size === 0) {
        const id = randomUUID();
        const record = {
          _id: id,
          username: cleanUsername,
          email: cleanEmail,
          displayName,
          role: 'admin',
          salt,
          passwordHash,
          lastLoginAt: null,
          createdAt: new Date(),
        };
        mem.admins.set(id, record);
        return { created: true, admin: clone(record) };
      }
      return { created: false, admin: clone(Array.from(mem.admins.values())[0]) };
    },

    async findAdminByIdentifier(identifier) {
      const key = String(identifier || '').trim().toLowerCase();
      if (!key) return null;
      if (useMongo()) {
        const doc = await Admin.findOne({
          $or: [{ email: key }, { username: key }],
        }).lean();
        return clone(doc);
      }
      for (const a of mem.admins.values()) {
        if (a.email === key || a.username === key) return clone(a);
      }
      return null;
    },

    async getAdminById(adminId) {
      if (!adminId) return null;
      if (useMongo()) {
        if (!mongoose.isValidObjectId(adminId)) return null;
        const doc = await Admin.findById(adminId).lean();
        return clone(doc);
      }
      return clone(mem.admins.get(String(adminId)));
    },

    async updateAdminLastLogin(adminId) {
      if (useMongo()) {
        const doc = await Admin.findByIdAndUpdate(
          adminId,
          { $set: { lastLoginAt: new Date() } },
          { new: true }
        ).lean();
        return clone(doc);
      }
      const existing = mem.admins.get(String(adminId));
      if (!existing) return null;
      existing.lastLoginAt = new Date();
      return clone(existing);
    },

    async ensureDefaultQuizzes(seedQuizzes) {
      if (useMongo()) {
        const count = await Quiz.countDocuments();
        if (count === 0) {
          await Quiz.insertMany(seedQuizzes);
        }
        return;
      }

      if (mem.quizzes.size === 0) {
        for (const q of seedQuizzes) {
          const id = randomUUID();
          mem.quizzes.set(id, {
            _id: id,
            ...q,
            createdAt: new Date(),
            updatedAt: new Date(),
          });
        }
      }
    },

    async listQuizzes() {
      if (useMongo()) {
        const docs = await Quiz.find().sort({ isDefault: -1, createdAt: -1 }).lean();
        return docs.map(clone);
      }
      return Array.from(mem.quizzes.values()).sort(
        (a, b) => Number(b.isDefault) - Number(a.isDefault)
      );
    },

    async getQuizById(quizId) {
      if (useMongo()) {
        if (!mongoose.isValidObjectId(quizId)) return null;
        const doc = await Quiz.findById(quizId).lean();
        return clone(doc);
      }
      return clone(mem.quizzes.get(String(quizId)));
    },

    async createQuiz(data) {
      if (useMongo()) {
        const doc = await Quiz.create(data);
        return clone(doc);
      }
      const id = randomUUID();
      const record = {
        _id: id,
        title: data.title,
        description: data.description || '',
        category: data.category || 'Custom',
        isDefault: Boolean(data.isDefault),
        questions: data.questions,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mem.quizzes.set(id, record);
      return clone(record);
    },

    async updateQuiz(quizId, data) {
      if (useMongo()) {
        if (!mongoose.isValidObjectId(quizId)) return null;
        const doc = await Quiz.findByIdAndUpdate(
          quizId,
          {
            $set: {
              title: data.title,
              description: data.description || '',
              category: data.category || 'Custom',
              questions: data.questions,
            },
          },
          { new: true, runValidators: true }
        ).lean();
        return clone(doc);
      }
      const existing = mem.quizzes.get(String(quizId));
      if (!existing) return null;
      Object.assign(existing, {
        title: data.title,
        description: data.description || '',
        category: data.category || 'Custom',
        questions: data.questions,
        updatedAt: new Date(),
      });
      return clone(existing);
    },

    async deleteQuiz(quizId) {
      if (useMongo()) {
        if (!mongoose.isValidObjectId(quizId)) return false;
        const deleted = await Quiz.findByIdAndDelete(quizId).lean();
        return Boolean(deleted);
      }
      return mem.quizzes.delete(String(quizId));
    },

    async seedDummyQuizzes(seedQuizzes) {
      if (useMongo()) {
        const existing = await Quiz.find({}, { title: 1 }).lean();
        const existingTitles = new Set(existing.map((q) => q.title));
        const toInsert = seedQuizzes.filter((q) => !existingTitles.has(q.title));
        if (toInsert.length > 0) {
          await Quiz.insertMany(toInsert);
        }
        return { insertedCount: toInsert.length, totalCount: existing.length + toInsert.length };
      }
      const existingTitles = new Set(
        Array.from(mem.quizzes.values()).map((q) => q.title)
      );
      let insertedCount = 0;
      for (const q of seedQuizzes) {
        if (existingTitles.has(q.title)) continue;
        const id = randomUUID();
        mem.quizzes.set(id, {
          _id: id,
          ...q,
          createdAt: new Date(),
          updatedAt: new Date(),
        });
        insertedCount += 1;
      }
      return { insertedCount, totalCount: mem.quizzes.size };
    },

    async createGameSession(data) {
      if (useMongo()) {
        const doc = await GameSession.create(data);
        return clone(doc);
      }
      const id = randomUUID();
      const record = {
        _id: id,
        roomCode: data.roomCode.toUpperCase(),
        quizId: String(data.quizId),
        quizTitle: data.quizTitle,
        hostToken: data.hostToken,
        status: data.status || 'LOBBY',
        currentQuestionIndex: data.currentQuestionIndex ?? -1,
        questionStartedAt: data.questionStartedAt ?? null,
        questionExpiresAt: data.questionExpiresAt ?? null,
        finishedAt: data.finishedAt ?? null,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mem.gamesById.set(id, record);
      mem.gamesByCode.set(record.roomCode, record);
      return clone(record);
    },

    async getGameByRoomCode(roomCode) {
      const code = String(roomCode || '').trim().toUpperCase();
      if (!code) return null;
      if (useMongo()) {
        const doc = await GameSession.findOne({ roomCode: code }).lean();
        return clone(doc);
      }
      return clone(mem.gamesByCode.get(code));
    },

    async updateGameSession(gameId, patch) {
      if (useMongo()) {
        const doc = await GameSession.findByIdAndUpdate(
          gameId,
          { $set: patch },
          { new: true }
        ).lean();
        return clone(doc);
      }
      const existing = mem.gamesById.get(String(gameId));
      if (!existing) return null;
      Object.assign(existing, patch, { updatedAt: new Date() });
      return clone(existing);
    },

    async getPlayerByToken(gameId, playerToken) {
      if (!playerToken) return null;
      if (useMongo()) {
        const doc = await Player.findOne({ gameId: String(gameId), playerToken }).lean();
        return clone(doc);
      }
      for (const p of mem.playersById.values()) {
        if (p.gameId === String(gameId) && p.playerToken === playerToken) {
          return clone(p);
        }
      }
      return null;
    },

    async getPlayerByNickname(gameId, nickname) {
      const lower = String(nickname || '').trim().toLowerCase();
      if (!lower) return null;
      if (useMongo()) {
        const doc = await Player.findOne({
          gameId: String(gameId),
          nicknameLower: lower,
        }).lean();
        return clone(doc);
      }
      for (const p of mem.playersById.values()) {
        if (p.gameId === String(gameId) && p.nicknameLower === lower) {
          return clone(p);
        }
      }
      return null;
    },

    async createPlayer({ gameId, playerToken, nickname }) {
      const cleanName = String(nickname).trim();
      const lower = cleanName.toLowerCase();
      if (useMongo()) {
        const doc = await Player.create({
          gameId: String(gameId),
          playerToken,
          nickname: cleanName,
          nicknameLower: lower,
          isConnected: true,
          lastSeenAt: new Date(),
        });
        return clone(doc);
      }
      const id = randomUUID();
      const record = {
        _id: id,
        gameId: String(gameId),
        playerToken,
        nickname: cleanName,
        nicknameLower: lower,
        score: 0,
        correctCount: 0,
        streak: 0,
        totalResponseMs: 0,
        isConnected: true,
        lastSeenAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      mem.playersById.set(id, record);
      return clone(record);
    },

    async updatePlayer(playerId, patch) {
      if (useMongo()) {
        const doc = await Player.findByIdAndUpdate(
          playerId,
          { $set: patch },
          { new: true }
        ).lean();
        return clone(doc);
      }
      const existing = mem.playersById.get(String(playerId));
      if (!existing) return null;
      Object.assign(existing, patch, { updatedAt: new Date() });
      return clone(existing);
    },

    async incrementPlayerStats(playerId, { pointsAwarded, isCorrect, elapsedMs }) {
      if (useMongo()) {
        const current = await Player.findById(playerId).lean();
        if (!current) return null;
        const nextStreak = isCorrect ? (current.streak || 0) + 1 : 0;
        const doc = await Player.findByIdAndUpdate(
          playerId,
          {
            $inc: {
              score: pointsAwarded,
              correctCount: isCorrect ? 1 : 0,
              totalResponseMs: elapsedMs,
            },
            $set: {
              streak: nextStreak,
              lastSeenAt: new Date(),
            },
          },
          { new: true }
        ).lean();
        return clone(doc);
      }
      const existing = mem.playersById.get(String(playerId));
      if (!existing) return null;
      existing.score += pointsAwarded;
      if (isCorrect) {
        existing.correctCount += 1;
        existing.streak += 1;
      } else {
        existing.streak = 0;
      }
      existing.totalResponseMs += elapsedMs;
      existing.lastSeenAt = new Date();
      existing.updatedAt = new Date();
      return clone(existing);
    },

    async listPlayers(gameId) {
      if (useMongo()) {
        const docs = await Player.find({ gameId: String(gameId) }).lean();
        return docs.map(clone);
      }
      return Array.from(mem.playersById.values())
        .filter((p) => p.gameId === String(gameId))
        .map(clone);
    },

    async createAnswerOnce(answerData) {
      const payload = {
        ...answerData,
        gameId: String(answerData.gameId),
        playerId: String(answerData.playerId),
      };

      if (useMongo()) {
        try {
          const doc = await Answer.create(payload);
          return { created: true, duplicate: false, answer: clone(doc) };
        } catch (err) {
          if (err?.code === 11000) {
            return { created: false, duplicate: true, answer: null };
          }
          throw err;
        }
      }

      const key = `${payload.gameId}:${payload.questionIndex}:${payload.playerId}`;
      if (mem.answersByKey.has(key)) {
        return { created: false, duplicate: true, answer: null };
      }
      const record = {
        _id: randomUUID(),
        ...payload,
        createdAt: new Date(),
      };
      mem.answersByKey.set(key, record);
      return { created: true, duplicate: false, answer: clone(record) };
    },

    async getPlayerAnswerForQuestion(gameId, questionIndex, playerId) {
      if (useMongo()) {
        const doc = await Answer.findOne({
          gameId: String(gameId),
          questionIndex,
          playerId: String(playerId),
        }).lean();
        return clone(doc);
      }
      const key = `${String(gameId)}:${questionIndex}:${String(playerId)}`;
      return clone(mem.answersByKey.get(key));
    },

    async listAnswersForQuestion(gameId, questionIndex) {
      if (useMongo()) {
        const docs = await Answer.find({
          gameId: String(gameId),
          questionIndex,
        }).lean();
        return docs.map(clone);
      }
      const prefix = `${String(gameId)}:${questionIndex}:`;
      const results = [];
      for (const [k, v] of mem.answersByKey.entries()) {
        if (k.startsWith(prefix)) {
          results.push(clone(v));
        }
      }
      return results;
    },

    async listGameSessionsWithStats(limit = 20) {
      if (useMongo()) {
        const sessions = await GameSession.find()
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean();

        const gameIds = sessions.map((s) => String(s._id));
        const players = gameIds.length
          ? await Player.find({ gameId: { $in: gameIds } })
              .sort({ score: -1, totalResponseMs: 1 })
              .lean()
          : [];

        const playersByGame = new Map();
        for (const p of players) {
          const gid = String(p.gameId);
          if (!playersByGame.has(gid)) playersByGame.set(gid, []);
          playersByGame.get(gid).push(p);
        }

        const totalSessions = await GameSession.countDocuments();
        const activeSessions = await GameSession.countDocuments({
          status: { $ne: 'FINISHED' },
        });
        const totalPlayers = await Player.countDocuments();

        return {
          stats: { totalSessions, activeSessions, totalPlayers },
          sessions: sessions.map((s) => {
            const list = playersByGame.get(String(s._id)) || [];
            const top = list[0] || null;
            return {
              _id: String(s._id),
              roomCode: s.roomCode,
              quizId: s.quizId,
              quizTitle: s.quizTitle,
              status: s.status,
              currentQuestionIndex: s.currentQuestionIndex,
              playerCount: list.length,
              connectedCount: list.filter((p) => p.isConnected).length,
              topPlayer: top
                ? { nickname: top.nickname, score: top.score }
                : null,
              createdAt: s.createdAt,
              finishedAt: s.finishedAt,
            };
          }),
        };
      }

      const sessions = Array.from(mem.gamesById.values())
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, limit);

      return {
        stats: {
          totalSessions: mem.gamesById.size,
          activeSessions: Array.from(mem.gamesById.values()).filter(
            (g) => g.status !== 'FINISHED'
          ).length,
          totalPlayers: mem.playersById.size,
        },
        sessions: sessions.map((s) => {
          const list = Array.from(mem.playersById.values())
            .filter((p) => p.gameId === String(s._id))
            .sort((a, b) => b.score - a.score || a.totalResponseMs - b.totalResponseMs);
          const top = list[0] || null;
          return {
            _id: String(s._id),
            roomCode: s.roomCode,
            quizId: s.quizId,
            quizTitle: s.quizTitle,
            status: s.status,
            currentQuestionIndex: s.currentQuestionIndex,
            playerCount: list.length,
            connectedCount: list.filter((p) => p.isConnected).length,
            topPlayer: top ? { nickname: top.nickname, score: top.score } : null,
            createdAt: s.createdAt,
            finishedAt: s.finishedAt,
          };
        }),
      };
    },

    async deleteGameSessionByRoomCode(roomCode) {
      const code = String(roomCode || '').trim().toUpperCase();
      if (!code) return false;
      if (useMongo()) {
        const session = await GameSession.findOneAndDelete({ roomCode: code }).lean();
        if (!session) return false;
        const gid = String(session._id);
        await Promise.all([
          Player.deleteMany({ gameId: gid }),
          Answer.deleteMany({ gameId: gid }),
        ]);
        return true;
      }
      const session = mem.gamesByCode.get(code);
      if (!session) return false;
      const gid = String(session._id);
      mem.gamesByCode.delete(code);
      mem.gamesById.delete(gid);
      for (const [pid, p] of mem.playersById.entries()) {
        if (p.gameId === gid) mem.playersById.delete(pid);
      }
      for (const key of mem.answersByKey.keys()) {
        if (key.startsWith(`${gid}:`)) mem.answersByKey.delete(key);
      }
      return true;
    },

    async getAdminFullOverview() {
      const quizzes = await this.listQuizzes();
      const totalQuestions = quizzes.reduce(
        (sum, q) => sum + (q.questions?.length || 0),
        0
      );

      if (useMongo()) {
        const [
          sessions,
          totalSessions,
          activeSessions,
          finishedSessions,
          totalPlayers,
          totalAnswers,
        ] = await Promise.all([
          GameSession.find().sort({ createdAt: -1 }).limit(30).lean(),
          GameSession.countDocuments(),
          GameSession.countDocuments({ status: { $ne: 'FINISHED' } }),
          GameSession.countDocuments({ status: 'FINISHED' }),
          Player.countDocuments(),
          Answer.countDocuments(),
        ]);

        const gameIds = sessions.map((s) => String(s._id));
        const [players, answers] = gameIds.length
          ? await Promise.all([
              Player.find({ gameId: { $in: gameIds } })
                .sort({ score: -1, totalResponseMs: 1 })
                .lean(),
              Answer.find({ gameId: { $in: gameIds } }, { gameId: 1 }).lean(),
            ])
          : [[], []];

        const playersByGame = new Map();
        for (const p of players) {
          const gid = String(p.gameId);
          if (!playersByGame.has(gid)) playersByGame.set(gid, []);
          playersByGame.get(gid).push({
            playerId: String(p._id),
            nickname: p.nickname,
            score: p.score,
            correctCount: p.correctCount,
            streak: p.streak,
            totalResponseMs: p.totalResponseMs,
            isConnected: Boolean(p.isConnected),
          });
        }

        const answerCountByGame = new Map();
        for (const a of answers) {
          const gid = String(a.gameId);
          answerCountByGame.set(gid, (answerCountByGame.get(gid) || 0) + 1);
        }

        return {
          counts: {
            quizzes: quizzes.length,
            totalQuestions,
            sessions: totalSessions,
            activeSessions,
            finishedSessions,
            players: totalPlayers,
            answers: totalAnswers,
          },
          quizzes,
          sessions: sessions.map((s) => {
            const gid = String(s._id);
            const list = playersByGame.get(gid) || [];
            return {
              _id: gid,
              roomCode: s.roomCode,
              quizId: s.quizId,
              quizTitle: s.quizTitle,
              status: s.status,
              currentQuestionIndex: s.currentQuestionIndex,
              playerCount: list.length,
              connectedCount: list.filter((p) => p.isConnected).length,
              answerCount: answerCountByGame.get(gid) || 0,
              topPlayer: list[0]
                ? { nickname: list[0].nickname, score: list[0].score }
                : null,
              players: list,
              createdAt: s.createdAt,
              finishedAt: s.finishedAt,
            };
          }),
        };
      }

      const allSessions = Array.from(mem.gamesById.values()).sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );
      const activeSessions = allSessions.filter((s) => s.status !== 'FINISHED').length;

      return {
        counts: {
          quizzes: quizzes.length,
          totalQuestions,
          sessions: allSessions.length,
          activeSessions,
          finishedSessions: allSessions.length - activeSessions,
          players: mem.playersById.size,
          answers: mem.answersByKey.size,
        },
        quizzes,
        sessions: allSessions.slice(0, 30).map((s) => {
          const gid = String(s._id);
          const list = Array.from(mem.playersById.values())
            .filter((p) => p.gameId === gid)
            .sort((a, b) => b.score - a.score || a.totalResponseMs - b.totalResponseMs)
            .map((p) => ({
              playerId: String(p._id),
              nickname: p.nickname,
              score: p.score,
              correctCount: p.correctCount,
              streak: p.streak,
              totalResponseMs: p.totalResponseMs,
              isConnected: Boolean(p.isConnected),
            }));
          let answerCount = 0;
          for (const key of mem.answersByKey.keys()) {
            if (key.startsWith(`${gid}:`)) answerCount += 1;
          }
          return {
            _id: gid,
            roomCode: s.roomCode,
            quizId: s.quizId,
            quizTitle: s.quizTitle,
            status: s.status,
            currentQuestionIndex: s.currentQuestionIndex,
            playerCount: list.length,
            connectedCount: list.filter((p) => p.isConnected).length,
            answerCount,
            topPlayer: list[0]
              ? { nickname: list[0].nickname, score: list[0].score }
              : null,
            players: list,
            createdAt: s.createdAt,
            finishedAt: s.finishedAt,
          };
        }),
      };
    },
  };
}
