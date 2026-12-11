import { Router } from 'express';
import { DEFAULT_QUIZZES } from '../services/seed.js';

function validateQuizPayload(body) {
  const { title, description, category, questions } = body || {};
  if (!title || typeof title !== 'string' || title.trim().length < 3) {
    return { error: 'Quiz title must be at least 3 characters.' };
  }
  if (!Array.isArray(questions) || questions.length === 0) {
    return { error: 'Quiz must include at least 1 question.' };
  }

  const normalizedQuestions = [];
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const prompt = String(q?.prompt || '').trim();
    const options = Array.isArray(q?.options)
      ? q.options.map((o) => String(o || '').trim()).filter(Boolean)
      : [];
    const correctIndex = Number(q?.correctIndex);
    const durationSec = Math.min(60, Math.max(5, Number(q?.durationSec) || 10));

    if (!prompt) {
      return { error: `Question ${i + 1} needs a prompt.` };
    }
    if (options.length < 2 || options.length > 4) {
      return {
        error: `Question ${i + 1} must have 2 to 4 non-empty options.`,
      };
    }
    if (
      !Number.isInteger(correctIndex) ||
      correctIndex < 0 ||
      correctIndex >= options.length
    ) {
      return {
        error: `Question ${i + 1} has an invalid correct answer index.`,
      };
    }

    normalizedQuestions.push({ prompt, options, correctIndex, durationSec });
  }

  return {
    data: {
      title: title.trim(),
      description: String(description || '').trim(),
      category: String(category || 'Custom').trim(),
      questions: normalizedQuestions,
    },
  };
}

export function createQuizRouter({ store, requireAdmin }) {
  const router = Router();

  router.get('/', async (_req, res, next) => {
    try {
      const quizzes = await store.listQuizzes();
      const summaries = quizzes.map((q) => ({
        _id: q._id,
        title: q.title,
        description: q.description,
        category: q.category,
        isDefault: Boolean(q.isDefault),
        questionCount: q.questions?.length || 0,
        questions: q.questions,
        createdAt: q.createdAt,
        updatedAt: q.updatedAt,
      }));
      res.json({ quizzes: summaries });
    } catch (err) {
      next(err);
    }
  });

  router.post('/seed', requireAdmin, async (_req, res, next) => {
    try {
      const result = await store.seedDummyQuizzes(DEFAULT_QUIZZES);
      const quizzes = await store.listQuizzes();
      res.json({ ...result, quizzes });
    } catch (err) {
      next(err);
    }
  });

  router.post('/', requireAdmin, async (req, res, next) => {
    try {
      const parsed = validateQuizPayload(req.body);
      if (parsed.error) {
        return res.status(400).json({ error: parsed.error });
      }

      const created = await store.createQuiz({
        ...parsed.data,
        isDefault: false,
      });

      return res.status(201).json({ quiz: created });
    } catch (err) {
      return next(err);
    }
  });

  router.put('/:id', requireAdmin, async (req, res, next) => {
    try {
      const parsed = validateQuizPayload(req.body);
      if (parsed.error) {
        return res.status(400).json({ error: parsed.error });
      }

      const updated = await store.updateQuiz(req.params.id, parsed.data);
      if (!updated) {
        return res.status(404).json({ error: 'Quiz not found.' });
      }

      return res.json({ quiz: updated });
    } catch (err) {
      return next(err);
    }
  });

  router.delete('/:id', requireAdmin, async (req, res, next) => {
    try {
      const deleted = await store.deleteQuiz(req.params.id);
      if (!deleted) {
        return res.status(404).json({ error: 'Quiz not found.' });
      }
      return res.json({ deleted: true });
    } catch (err) {
      return next(err);
    }
  });

  return router;
}
