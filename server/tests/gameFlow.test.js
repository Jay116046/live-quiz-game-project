import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/services/store.js';
import { GameEngine } from '../src/services/gameEngine.js';
import { createAppServer } from '../src/app.js';

const SAMPLE_QUIZ = {
  title: 'Test Show',
  description: 'Deterministic integration test quiz',
  category: 'Test',
  isDefault: false,
  questions: [
    {
      prompt: '2 + 2 = ?',
      options: ['3', '4', '5', '6'],
      correctIndex: 1,
      durationSec: 10,
    },
    {
      prompt: 'Capital of France?',
      options: ['Rome', 'Madrid', 'Paris', 'Berlin'],
      correctIndex: 2,
      durationSec: 10,
    },
  ],
};

test('GameEngine enforces 10s deadline, blocks double answers, and preserves score on reconnect', async () => {
  let fakeNow = 1_000_000;
  const store = createStore();
  const quiz = await store.createQuiz(SAMPLE_QUIZ);
  const engine = new GameEngine({ store, nowFn: () => fakeNow });

  try {
    const created = await engine.createGame({ quizId: quiz._id });
    const { roomCode, hostToken } = created;

    // Two players join
    const joinAlice = await engine.joinAsPlayer({
      roomCode,
      nickname: 'Alice',
      playerToken: 'tok-alice',
    });
    const joinBob = await engine.joinAsPlayer({
      roomCode,
      nickname: 'Bob',
      playerToken: 'tok-bob',
    });
    assert.equal(joinAlice.ok, true);
    assert.equal(joinBob.ok, true);

    // Duplicate nickname rejected
    const dupNick = await engine.joinAsPlayer({
      roomCode,
      nickname: 'alice',
      playerToken: 'tok-other',
    });
    assert.equal(dupNick.ok, false);
    assert.equal(dupNick.code, 'NICKNAME_TAKEN');

    // Host starts Question 0 at fakeNow = 1_000_000 (expires at 1_010_000)
    const startRes = await engine.startNextQuestion({ roomCode, hostToken });
    assert.equal(startRes.ok, true);
    assert.equal('correctIndex' in startRes.payload.question, false);

    // Alice answers fast (+2s -> 900 pts)
    fakeNow = 1_002_000;
    const aliceAns = await engine.submitAnswer({
      roomCode,
      playerId: joinAlice.player._id,
      questionIndex: 0,
      selectedIndex: 1,
    });
    assert.equal(aliceAns.accepted, true);

    // Alice tries to answer twice -> rejected as ALREADY_ANSWERED
    const aliceDup = await engine.submitAnswer({
      roomCode,
      playerId: joinAlice.player._id,
      questionIndex: 0,
      selectedIndex: 2,
    });
    assert.equal(aliceDup.accepted, false);
    assert.equal(aliceDup.code, 'ALREADY_ANSWERED');

    // Alice drops off for a few seconds and reconnects mid-question
    await engine.markPlayerDisconnected({
      roomCode,
      playerId: joinAlice.player._id,
    });
    fakeNow = 1_005_000;
    const rejoinAlice = await engine.joinAsPlayer({
      roomCode,
      nickname: 'Alice',
      playerToken: 'tok-alice',
    });
    assert.equal(rejoinAlice.ok, true);
    assert.equal(rejoinAlice.rejoined, true);
    assert.equal(rejoinAlice.sync.player.score, 900);
    assert.equal(rejoinAlice.sync.myAnswer.selectedIndex, 1);

    // Bob tries to answer AFTER 10 seconds (fakeNow = 1_010_001) -> rejected
    fakeNow = 1_010_001;
    const bobLate = await engine.submitAnswer({
      roomCode,
      playerId: joinBob.player._id,
      questionIndex: 0,
      selectedIndex: 1,
    });
    assert.equal(bobLate.accepted, false);
    assert.equal(bobLate.code, 'TIME_EXPIRED');

    // Reveal Question 0
    const reveal = await engine.revealQuestion(roomCode);
    assert.equal(reveal.correctIndex, 1);
    assert.equal(reveal.leaderboard[0].nickname, 'Alice');
    assert.equal(reveal.leaderboard[0].score, 900);
    assert.equal(reveal.leaderboard[1].nickname, 'Bob');
    assert.equal(reveal.leaderboard[1].score, 0);

    // Start Question 1 and let Bob answer faster than Alice
    fakeNow = 1_020_000;
    await engine.startNextQuestion({ roomCode, hostToken });
    fakeNow = 1_021_000; // +1s -> 950 pts
    const bobQ2 = await engine.submitAnswer({
      roomCode,
      playerId: joinBob.player._id,
      questionIndex: 1,
      selectedIndex: 2,
    });
    assert.equal(bobQ2.accepted, true);

    fakeNow = 1_025_000; // +5s -> 750 pts
    const aliceQ2 = await engine.submitAnswer({
      roomCode,
      playerId: joinAlice.player._id,
      questionIndex: 1,
      selectedIndex: 2,
    });
    assert.equal(aliceQ2.accepted, true);

    const reveal2 = await engine.revealQuestion(roomCode);
    assert.equal(reveal2.isLastQuestion, true);
    assert.equal(reveal2.leaderboard[0].nickname, 'Alice');
    assert.equal(reveal2.leaderboard[0].score, 1650);
    assert.equal(reveal2.leaderboard[1].nickname, 'Bob');
    assert.equal(reveal2.leaderboard[1].score, 950);

    // Finalize game
    const finish = await engine.endGame({ roomCode, hostToken });
    assert.equal(finish.ok, true);
    assert.equal(finish.payload.leaderboard.length, 2);
  } finally {
    engine.cleanup();
  }
});

test('Express API serves quizzes, creates games, and returns room metadata', async () => {
  const { httpServer, engine } = await createAppServer();
  await new Promise((resolve) => httpServer.listen(0, resolve));
  const { port } = httpServer.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.ok, true);

    const quizzesRes = await fetch(`${baseUrl}/api/quizzes`);
    assert.equal(quizzesRes.status, 200);
    const { quizzes } = await quizzesRes.json();
    assert.ok(quizzes.length >= 2);

    const unauthorizedCreateRes = await fetch(`${baseUrl}/api/games`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ quizId: quizzes[0]._id }),
    });
    assert.equal(unauthorizedCreateRes.status, 401);

    const adminCreateLoginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'admin',
        password: 'Admin@123',
      }),
    });
    assert.equal(adminCreateLoginRes.status, 200);
    const { token: createToken } = await adminCreateLoginRes.json();

    const createRes = await fetch(`${baseUrl}/api/games`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${createToken}`,
      },
      body: JSON.stringify({ quizId: quizzes[0]._id }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.roomCode);
    assert.ok(created.hostToken);

    const roomRes = await fetch(`${baseUrl}/api/games/${created.roomCode}`);
    assert.equal(roomRes.status, 200);
    const roomInfo = await roomRes.json();
    assert.equal(roomInfo.roomCode, created.roomCode);
    assert.equal(roomInfo.status, 'LOBBY');

    // Protected admin endpoints reject unauthenticated callers
    const unauthOverview = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(unauthOverview.status, 401);

    const unauthCreateQuiz = await fetch(`${baseUrl}/api/quizzes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Blocked', questions: [] }),
    });
    assert.equal(unauthCreateQuiz.status, 401);

    // Wrong password rejected
    const badLogin = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'admin', password: 'WrongPassword' }),
    });
    assert.equal(badLogin.status, 401);

    // Valid MongoDB/store admin login succeeds
    const loginRes = await fetch(`${baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'admin@pulsequiz.live',
        password: process.env.ADMIN_PASSWORD || 'Admin@123',
      }),
    });
    assert.equal(loginRes.status, 200);
    const { token, admin } = await loginRes.json();
    assert.ok(token);
    assert.equal(admin.role, 'admin');

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };

    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, {
      headers: authHeaders,
    });
    assert.equal(overviewRes.status, 200);
    const overview = await overviewRes.json();
    assert.ok(overview.counts.quizzes >= 4);
    assert.ok(overview.sessions.some((s) => s.roomCode === created.roomCode));

    // Admin quiz CRUD: create -> update -> seed -> delete
    const createQuizRes = await fetch(`${baseUrl}/api/quizzes`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Admin Test Quiz',
        category: 'Admin',
        questions: [
          {
            prompt: '1 + 1?',
            options: ['1', '2'],
            correctIndex: 1,
            durationSec: 10,
          },
        ],
      }),
    });
    assert.equal(createQuizRes.status, 201);
    const { quiz: newQuiz } = await createQuizRes.json();

    const updateQuizRes = await fetch(`${baseUrl}/api/quizzes/${newQuiz._id}`, {
      method: 'PUT',
      headers: authHeaders,
      body: JSON.stringify({
        title: 'Admin Test Quiz Updated',
        category: 'Admin',
        questions: newQuiz.questions,
      }),
    });
    assert.equal(updateQuizRes.status, 200);
    const { quiz: updatedQuiz } = await updateQuizRes.json();
    assert.equal(updatedQuiz.title, 'Admin Test Quiz Updated');

    const seedRes = await fetch(`${baseUrl}/api/quizzes/seed`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(seedRes.status, 200);
    const seedData = await seedRes.json();
    assert.equal(seedData.insertedCount, 0);

    const gamesListRes = await fetch(`${baseUrl}/api/games`, {
      headers: authHeaders,
    });
    assert.equal(gamesListRes.status, 200);
    const gamesList = await gamesListRes.json();
    assert.ok(gamesList.sessions.some((s) => s.roomCode === created.roomCode));

    const delGameRes = await fetch(`${baseUrl}/api/games/${created.roomCode}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delGameRes.status, 200);

    const delQuizRes = await fetch(`${baseUrl}/api/quizzes/${newQuiz._id}`, {
      method: 'DELETE',
      headers: authHeaders,
    });
    assert.equal(delQuizRes.status, 200);
  } finally {
    engine.cleanup();
    await new Promise((resolve) => httpServer.close(resolve));
  }
});
