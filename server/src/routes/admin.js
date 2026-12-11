import { Router } from 'express';
import mongoose from 'mongoose';
import { extractBearerToken, signAdminToken, verifyAdminToken, verifyPassword } from '../services/auth.js';
import { isDbConnected, isMemoryMode } from '../config/db.js';

export function createRequireAdmin({ store }) {
  return async function requireAdmin(req, res, next) {
    try {
      const token = extractBearerToken(req);
      const decoded = verifyAdminToken(token);
      if (!decoded || decoded.role !== 'admin') {
        return res.status(401).json({ error: 'Admin authentication required.' });
      }

      const admin = await store.getAdminById(decoded.sub);
      if (!admin) {
        return res.status(401).json({ error: 'Admin account not found.' });
      }

      req.admin = {
        _id: admin._id,
        username: admin.username,
        email: admin.email,
        displayName: admin.displayName,
        role: admin.role,
        lastLoginAt: admin.lastLoginAt,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export function createAdminRouter({ store, requireAdmin }) {
  const router = Router();

  router.post('/login', async (req, res, next) => {
    try {
      const { identifier, password } = req.body || {};
      if (!identifier || !password) {
        return res
          .status(400)
          .json({ error: 'Admin email/username and password are required.' });
      }

      const admin = await store.findAdminByIdentifier(identifier);
      if (!admin || !verifyPassword(password, admin.salt, admin.passwordHash)) {
        return res.status(401).json({ error: 'Invalid admin credentials.' });
      }

      const updated = await store.updateAdminLastLogin(admin._id);
      const token = signAdminToken(admin);

      return res.json({
        token,
        admin: {
          id: admin._id,
          username: admin.username,
          email: admin.email,
          displayName: admin.displayName,
          role: admin.role,
          lastLoginAt: updated?.lastLoginAt || admin.lastLoginAt,
        },
      });
    } catch (err) {
      return next(err);
    }
  });

  router.get('/me', requireAdmin, (req, res) => {
    res.json({
      admin: req.admin,
      database: {
        mode: isDbConnected()
          ? 'mongodb'
          : isMemoryMode()
            ? 'in-memory-fallback'
            : 'disconnected',
        name: isDbConnected() ? mongoose.connection.name : 'memory',
      },
    });
  });

  router.get('/overview', requireAdmin, async (req, res, next) => {
    try {
      const overview = await store.getAdminFullOverview();
      res.json({
        admin: req.admin,
        database: {
          mode: isDbConnected()
            ? 'mongodb'
            : isMemoryMode()
              ? 'in-memory-fallback'
              : 'disconnected',
          name: isDbConnected() ? mongoose.connection.name : 'memory',
          host: isDbConnected() ? mongoose.connection.host : 'localhost',
        },
        ...overview,
      });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
