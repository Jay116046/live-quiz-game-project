import { Router } from 'express';

export function createGameRouter({ engine, store, requireAdmin }) {
  const router = Router();

  router.get('/', requireAdmin, async (_req, res, next) => {
    try {
      const overview = await store.listGameSessionsWithStats(25);
      return res.json(overview);
    } catch (err) {
      return next(err);
    }
  });

  router.post('/', requireAdmin, async (req, res, next) => {
    try {
      const { quizId } = req.body || {};
      if (!quizId) {
        return res.status(400).json({ error: 'quizId is required.' });
      }
      const created = await engine.createGame({ quizId });
      return res.status(201).json(created);
    } catch (err) {
      return next(err);
    }
  });

  router.get('/:roomCode', async (req, res, next) => {
    try {
      const info = await engine.getPublicGameInfo(req.params.roomCode);
      if (!info) {
        return res.status(404).json({ error: 'Game room not found.' });
      }
      return res.json(info);
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:roomCode', requireAdmin, async (req, res, next) => {
    try {
      const deleted = await engine.deleteRoom(req.params.roomCode);
      if (!deleted) {
        return res.status(404).json({ error: 'Game room not found.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
