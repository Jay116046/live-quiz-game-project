import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { createAppServer } from './app.js';

const PORT = Number(process.env.PORT) || 5000;

async function start() {
  // Default ALLOW_IN_MEMORY_FALLBACK to true in local dev only if explicitly set or unset?
  // Let's honor .env strictly, and provide a clear startup message if MongoDB isn't running.
  await connectDatabase({
    uri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/live_quiz_game',
    allowFallback: process.env.ALLOW_IN_MEMORY_FALLBACK !== 'false',
  });

  const { httpServer, engine } = await createAppServer({
    clientOrigin: process.env.CLIENT_ORIGIN || '*',
  });

  httpServer.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[Server] Port ${PORT} is already in use. Stop the existing server or set a different PORT in server/.env.`
      );
      engine.cleanup();
      process.exit(1);
    }
    console.error('[Server] HTTP server error:', err);
    engine.cleanup();
    process.exit(1);
  });

  httpServer.listen(PORT, () => {
    console.log(`[Server] Live Quiz backend listening on http://localhost:${PORT}`);
  });

  async function shutdown() {
    console.log('\n[Server] Shutting down gracefully...');
    engine.cleanup();
    httpServer.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error(`[Server] Startup failed: ${err.message}`);
  process.exit(1);
});
