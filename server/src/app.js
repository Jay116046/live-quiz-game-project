import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { createStore } from './services/store.js';
import { GameEngine } from './services/gameEngine.js';
import { DEFAULT_ADMIN, DEFAULT_QUIZZES } from './services/seed.js';
import { createQuizRouter } from './routes/quizzes.js';
import { createGameRouter } from './routes/games.js';
import { createAdminRouter, createRequireAdmin } from './routes/admin.js';
import { registerSocketHandlers } from './socket/handlers.js';
import { isDbConnected, isMemoryMode } from './config/db.js';

export async function createAppServer({
  clientOrigin = process.env.CLIENT_ORIGIN || '*',
  nowFn = () => Date.now(),
} = {}) {
  const app = express();
  const httpServer = http.createServer(app);

  const allowedOrigins =
    clientOrigin === '*'
      ? []
      : clientOrigin.split(',').map((s) => s.trim()).filter(Boolean);

  const corsOptions = {
    origin(origin, callback) {
      if (!origin || clientOrigin === '*') {
        return callback(null, true);
      }
      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      // Allow any localhost/127.0.0.1 Vite port (e.g. 5174 fallback) in local dev
      if (
        process.env.NODE_ENV !== 'production' &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  };

  app.use(cors(corsOptions));
  app.use(express.json({ limit: '1mb' }));

  const io = new SocketIOServer(httpServer, {
    cors: corsOptions,
    pingInterval: 10000,
    pingTimeout: 15000,
  });

  const store = createStore();
  await store.ensureDefaultQuizzes(DEFAULT_QUIZZES);
  await store.ensureDefaultAdmin(DEFAULT_ADMIN);

  const requireAdmin = createRequireAdmin({ store });
  const engine = new GameEngine({ store, io, nowFn });
  registerSocketHandlers(io, engine, { store });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverNow: nowFn(),
      database: isDbConnected()
        ? 'mongodb'
        : isMemoryMode()
          ? 'in-memory-fallback'
          : 'disconnected',
    });
  });

  app.use('/api/admin', createAdminRouter({ store, requireAdmin }));
  app.use('/api/quizzes', createQuizRouter({ store, requireAdmin }));
  app.use('/api/games', createGameRouter({ engine, store, requireAdmin }));

  app.use((err, _req, res, _next) => {
    const status =
      err.statusCode ||
      (err.name === 'ValidationError' || err.name === 'CastError' ? 400 : 500);
    console.error('[API Error]', err);
    res.status(status).json({ error: err.message || 'Internal server error' });
  });

  return { app, httpServer, io, store, engine };
}
