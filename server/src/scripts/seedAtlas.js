import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createStore } from '../services/store.js';
import {
  DEFAULT_ADMIN,
  DEFAULT_QUIZZES,
  DEMO_SHOW_PLAYERS,
} from '../services/seed.js';
import { Admin } from '../models/Admin.js';
import { Quiz } from '../models/Quiz.js';
import { GameSession } from '../models/GameSession.js';
import { Player } from '../models/Player.js';
import { Answer } from '../models/Answer.js';

async function seedAtlas() {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error(
      'MONGODB_URI is not set. Create server/.env with your MongoDB Atlas connection string.'
    );
  }

  await connectDatabase({ uri, allowFallback: false });

  try {
    await Promise.all([
      Admin.syncIndexes(),
      Quiz.syncIndexes(),
      GameSession.syncIndexes(),
      Player.syncIndexes(),
      Answer.syncIndexes(),
    ]);

    const store = createStore();
    const adminRes = await store.ensureDefaultAdmin(DEFAULT_ADMIN);
    console.log(
      adminRes.created
        ? `[Seed] Created MongoDB admin user: ${adminRes.admin.email} (username: ${adminRes.admin.username})`
        : `[Seed] MongoDB admin already exists: ${adminRes.admin.email}`
    );

    const quizResult = await store.seedDummyQuizzes(DEFAULT_QUIZZES);
    console.log(
      `[Seed] Quizzes ready: ${quizResult.insertedCount} newly inserted (${quizResult.totalCount} total).`
    );

    const existingSessions = await GameSession.countDocuments();
    if (existingSessions === 0) {
      const quizzes = await store.listQuizzes();
      const firstQuiz = quizzes[0];
      if (firstQuiz) {
        const now = Date.now();
        const session = await store.createGameSession({
          roomCode: 'DEMO9P',
          quizId: firstQuiz._id,
          quizTitle: firstQuiz.title,
          hostToken: randomUUID(),
          status: 'FINISHED',
          currentQuestionIndex: firstQuiz.questions.length - 1,
          questionStartedAt: now - 60_000,
          questionExpiresAt: now - 50_000,
          finishedAt: new Date(now - 45_000),
        });

        for (const p of DEMO_SHOW_PLAYERS) {
          const playerDoc = await Player.create({
            gameId: session._id,
            playerToken: randomUUID(),
            nickname: p.nickname,
            nicknameLower: p.nickname.toLowerCase(),
            score: p.score,
            correctCount: p.correctCount,
            streak: p.streak,
            totalResponseMs: p.totalResponseMs,
            isConnected: false,
            lastSeenAt: new Date(now - 45_000),
          });

          await Answer.create({
            gameId: session._id,
            questionIndex: 0,
            playerId: String(playerDoc._id),
            selectedIndex: firstQuiz.questions[0].correctIndex,
            isCorrect: true,
            pointsAwarded: 920,
            elapsedMs: 1600,
            submittedAt: now - 58_400,
          });
        }

        console.log(
          `[Seed] Created sample completed 9 PM show (roomCode: DEMO9P) with ${DEMO_SHOW_PLAYERS.length} players.`
        );
      }
    } else {
      console.log(
        `[Seed] Skipped sample session (${existingSessions} game session(s) already exist).`
      );
    }

    const [adminsCount, quizzesCount, sessionsCount, playersCount, answersCount] =
      await Promise.all([
        Admin.countDocuments(),
        Quiz.countDocuments(),
        GameSession.countDocuments(),
        Player.countDocuments(),
        Answer.countDocuments(),
      ]);

    console.log('[Seed] MongoDB collection totals:', {
      admins: adminsCount,
      quizzes: quizzesCount,
      gamesessions: sessionsCount,
      players: playersCount,
      answers: answersCount,
    });
  } finally {
    await disconnectDatabase();
  }
}

seedAtlas().catch((err) => {
  console.error(`[Seed] Failed: ${err.message}`);
  process.exit(1);
});
