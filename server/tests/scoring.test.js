import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateScore,
  validateSubmissionWindow,
  sortLeaderboard,
} from '../src/services/scoring.js';

test('calculateScore awards 500-1000 points for correct answers based on speed', () => {
  assert.equal(
    calculateScore({ isCorrect: true, elapsedMs: 0, durationMs: 10000 }),
    1000
  );
  assert.equal(
    calculateScore({ isCorrect: true, elapsedMs: 5000, durationMs: 10000 }),
    750
  );
  assert.equal(
    calculateScore({ isCorrect: true, elapsedMs: 10000, durationMs: 10000 }),
    500
  );
  // Clamps out-of-range elapsedMs cleanly
  assert.equal(
    calculateScore({ isCorrect: true, elapsedMs: -250, durationMs: 10000 }),
    1000
  );
  assert.equal(
    calculateScore({ isCorrect: false, elapsedMs: 100, durationMs: 10000 }),
    0
  );
});

test('validateSubmissionWindow rejects late, inactive, and wrong-question answers', () => {
  const activeWindow = {
    status: 'QUESTION_ACTIVE',
    currentQuestionIndex: 1,
    questionStartedAt: 10000,
    questionExpiresAt: 20000,
  };

  assert.deepEqual(
    validateSubmissionWindow({
      ...activeWindow,
      questionIndex: 1,
      submittedAt: 12500,
    }),
    { valid: true, elapsedMs: 2500 }
  );

  const late = validateSubmissionWindow({
    ...activeWindow,
    questionIndex: 1,
    submittedAt: 20001,
  });
  assert.equal(late.valid, false);
  assert.equal(late.code, 'TIME_EXPIRED');

  const wrongQuestion = validateSubmissionWindow({
    ...activeWindow,
    questionIndex: 0,
    submittedAt: 12000,
  });
  assert.equal(wrongQuestion.valid, false);
  assert.equal(wrongQuestion.code, 'WRONG_QUESTION');

  const revealed = validateSubmissionWindow({
    ...activeWindow,
    status: 'QUESTION_REVEAL',
    questionIndex: 1,
    submittedAt: 12000,
  });
  assert.equal(revealed.valid, false);
  assert.equal(revealed.code, 'QUESTION_NOT_ACTIVE');
});

test('sortLeaderboard ranks by score desc and breaks ties by fastest totalResponseMs', () => {
  const ranked = sortLeaderboard([
    {
      _id: 'p1',
      nickname: 'SlowAce',
      score: 1500,
      correctCount: 2,
      streak: 2,
      totalResponseMs: 9200,
      isConnected: true,
    },
    {
      _id: 'p2',
      nickname: 'FastAce',
      score: 1500,
      correctCount: 2,
      streak: 2,
      totalResponseMs: 3100,
      isConnected: true,
    },
    {
      _id: 'p3',
      nickname: 'Leader',
      score: 1850,
      correctCount: 2,
      streak: 2,
      totalResponseMs: 2400,
      isConnected: false,
    },
  ]);

  assert.deepEqual(
    ranked.map((r) => [r.rank, r.nickname]),
    [
      [1, 'Leader'],
      [2, 'FastAce'],
      [3, 'SlowAce'],
    ]
  );
});
