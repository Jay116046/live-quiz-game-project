const API_BASE = import.meta.env.VITE_API_URL || '';
const ADMIN_TOKEN_KEY = 'quiz_admin_token';

export function getStoredAdminToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY) || '';
}

export function setStoredAdminToken(token) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

async function request(path, options = {}, { auth = false } = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (auth) {
    const token = getStoredAdminToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && auth) {
      setStoredAdminToken('');
    }
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  health: () => request('/api/health'),
  listQuizzes: () => request('/api/quizzes'),

  // Admin auth & protected endpoints
  adminLogin: async ({ identifier, password }) => {
    const data = await request('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setStoredAdminToken(data.token);
    return data;
  },
  adminLogout: () => {
    setStoredAdminToken('');
  },
  adminOverview: () => request('/api/admin/overview', {}, { auth: true }),

  createQuiz: (quiz) =>
    request(
      '/api/quizzes',
      {
        method: 'POST',
        body: JSON.stringify(quiz),
      },
      { auth: true }
    ),
  updateQuiz: (id, quiz) =>
    request(
      `/api/quizzes/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify(quiz),
      },
      { auth: true }
    ),
  deleteQuiz: (id) =>
    request(
      `/api/quizzes/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
      { auth: true }
    ),
  seedQuizzes: () =>
    request('/api/quizzes/seed', { method: 'POST' }, { auth: true }),

  createGame: (quizId) =>
    request(
      '/api/games',
      {
        method: 'POST',
        body: JSON.stringify({ quizId }),
      },
      { auth: true }
    ),
  getGameInfo: (roomCode) =>
    request(`/api/games/${encodeURIComponent(roomCode.trim().toUpperCase())}`),
  deleteGame: (roomCode) =>
    request(
      `/api/games/${encodeURIComponent(roomCode.trim().toUpperCase())}`,
      { method: 'DELETE' },
      { auth: true }
    ),
};
