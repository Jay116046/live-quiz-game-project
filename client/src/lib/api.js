const API_BASE = import.meta.env.VITE_API_URL || '';

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  listQuizzes: () => request('/api/quizzes'),
  createQuiz: (quiz) =>
    request('/api/quizzes', {
      method: 'POST',
      body: JSON.stringify(quiz),
    }),
  updateQuiz: (id, quiz) =>
    request(`/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(quiz),
    }),
  deleteQuiz: (id) =>
    request(`/api/quizzes/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  seedQuizzes: () =>
    request('/api/quizzes/seed', {
      method: 'POST',
    }),
  listGames: () => request('/api/games'),
  createGame: (quizId) =>
    request('/api/games', {
      method: 'POST',
      body: JSON.stringify({ quizId }),
    }),
  getGameInfo: (roomCode) =>
    request(`/api/games/${encodeURIComponent(roomCode.trim().toUpperCase())}`),
  deleteGame: (roomCode) =>
    request(`/api/games/${encodeURIComponent(roomCode.trim().toUpperCase())}`, {
      method: 'DELETE',
    }),
};
