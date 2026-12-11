export const MIN_CORRECT_POINTS = 500;
export const MAX_CORRECT_POINTS = 1000;
export const DEFAULT_QUESTION_DURATION_SEC = 10;

/**
 * Pure speed-weighted scoring calculation.
 * Correct answers earn between 500 and 1000 points depending on response speed.
 */
export function calculateScore({ isCorrect, elapsedMs, durationMs }) {
  if (!isCorrect) {
    return 0;
  }

  const safeDuration = Math.max(1, Number(durationMs) || DEFAULT_QUESTION_DURATION_SEC * 1000);
  const clampedElapsed = Math.min(safeDuration, Math.max(0, Number(elapsedMs) || 0));
  const speedRatio = 1 - clampedElapsed / safeDuration;

  return Math.round(
    MIN_CORRECT_POINTS + (MAX_CORRECT_POINTS - MIN_CORRECT_POINTS) * speedRatio
  );
}

/**
 * Validates whether an answer submission falls inside the authoritative server window.
 */
export function validateSubmissionWindow({
  status,
  currentQuestionIndex,
  questionIndex,
  questionStartedAt,
  questionExpiresAt,
  submittedAt,
}) {
  if (status !== 'QUESTION_ACTIVE') {
    return {
      valid: false,
      code: 'QUESTION_NOT_ACTIVE',
      message: 'No active question is accepting answers right now.',
    };
  }

  if (Number(questionIndex) !== Number(currentQuestionIndex)) {
    return {
      valid: false,
      code: 'WRONG_QUESTION',
      message: 'Submission does not match the current active question.',
    };
  }

  if (
    typeof questionStartedAt !== 'number' ||
    typeof questionExpiresAt !== 'number' ||
    submittedAt > questionExpiresAt
  ) {
    return {
      valid: false,
      code: 'TIME_EXPIRED',
      message: 'Time is up! Answers cannot be submitted after the deadline.',
    };
  }

  const elapsedMs = Math.max(0, submittedAt - questionStartedAt);
  return { valid: true, elapsedMs };
}

/**
 * Sorts players by score (desc), then total response time (asc) as tie-breaker,
 * then nickname (asc) for deterministic ordering.
 */
export function sortLeaderboard(players) {
  return [...players]
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.totalResponseMs !== b.totalResponseMs) {
        return a.totalResponseMs - b.totalResponseMs;
      }
      return a.nickname.localeCompare(b.nickname);
    })
    .map((p, index) => ({
      rank: index + 1,
      playerId: String(p._id || p.id),
      nickname: p.nickname,
      score: p.score,
      correctCount: p.correctCount,
      streak: p.streak,
      totalResponseMs: p.totalResponseMs,
      isConnected: Boolean(p.isConnected),
    }));
}
