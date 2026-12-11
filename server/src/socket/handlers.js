import { verifyAdminToken } from '../services/auth.js';

export function registerSocketHandlers(io, engine, { store }) {
  io.on('connection', (socket) => {
    socket.on('host:join', async (payload, ack) => {
      try {
        const { roomCode, hostToken, adminToken } = payload || {};
        const decoded = verifyAdminToken(adminToken);
        if (!decoded || decoded.role !== 'admin') {
          if (typeof ack === 'function') {
            ack({ ok: false, code: 'UNAUTHORIZED_HOST', message: 'Admin authentication required.' });
          }
          return;
        }
        const admin = await store.getAdminById(decoded.sub);
        if (!admin) {
          if (typeof ack === 'function') {
            ack({ ok: false, code: 'UNAUTHORIZED_HOST', message: 'Admin account not found.' });
          }
          return;
        }

        const code = String(roomCode || '').trim().toUpperCase();
        const result = await engine.joinAsHost({ roomCode: code, hostToken });
        if (!result.ok) {
          if (typeof ack === 'function') ack(result);
          return;
        }

        socket.data.role = 'host';
        socket.data.roomCode = code;
        socket.data.hostToken = hostToken;
        socket.join(`host:${code}`);
        socket.join(`room:${code}`);

        if (typeof ack === 'function') ack({ ok: true, sync: result.sync });
      } catch (err) {
        console.error('[Socket] host:join error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SERVER_ERROR', message: 'Failed to join as host.' });
        }
      }
    });

    socket.on('host:start_question', async (payload, ack) => {
      try {
        if (socket.data.role !== 'host') {
          if (typeof ack === 'function') {
            ack({ ok: false, code: 'UNAUTHORIZED_HOST', message: 'Admin host access required.' });
          }
          return;
        }
        const roomCode = String(
          payload?.roomCode || socket.data.roomCode || ''
        )
          .trim()
          .toUpperCase();
        const hostToken = payload?.hostToken || socket.data.hostToken;
        const result = await engine.startNextQuestion({ roomCode, hostToken });
        if (typeof ack === 'function') ack(result);
      } catch (err) {
        console.error('[Socket] host:start_question error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SERVER_ERROR', message: 'Could not start question.' });
        }
      }
    });

    socket.on('host:end_game', async (payload, ack) => {
      try {
        if (socket.data.role !== 'host') {
          if (typeof ack === 'function') {
            ack({ ok: false, code: 'UNAUTHORIZED_HOST', message: 'Admin host access required.' });
          }
          return;
        }
        const roomCode = String(
          payload?.roomCode || socket.data.roomCode || ''
        )
          .trim()
          .toUpperCase();
        const hostToken = payload?.hostToken || socket.data.hostToken;
        const result = await engine.endGame({ roomCode, hostToken });
        if (typeof ack === 'function') ack(result);
      } catch (err) {
        console.error('[Socket] host:end_game error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SERVER_ERROR', message: 'Could not end game.' });
        }
      }
    });

    socket.on('player:join', async (payload, ack) => {
      try {
        const { roomCode, nickname, playerToken } = payload || {};
        const code = String(roomCode || '').trim().toUpperCase();
        const result = await engine.joinAsPlayer({
          roomCode: code,
          nickname,
          playerToken,
        });

        if (!result.ok) {
          if (typeof ack === 'function') ack(result);
          return;
        }

        socket.data.role = 'player';
        socket.data.roomCode = code;
        socket.data.playerId = String(result.player._id);
        socket.join(`room:${code}`);

        if (typeof ack === 'function') {
          ack({
            ok: true,
            rejoined: result.rejoined,
            sync: result.sync,
          });
        }
      } catch (err) {
        console.error('[Socket] player:join error:', err);
        if (typeof ack === 'function') {
          ack({ ok: false, code: 'SERVER_ERROR', message: 'Failed to join game room.' });
        }
      }
    });

    socket.on('player:submit_answer', async (payload, ack) => {
      try {
        const roomCode = socket.data.roomCode;
        const playerId = socket.data.playerId;
        if (!roomCode || !playerId) {
          if (typeof ack === 'function') {
            ack({
              accepted: false,
              code: 'NOT_JOINED',
              message: 'Please join the room first.',
            });
          }
          return;
        }

        const result = await engine.submitAnswer({
          roomCode,
          playerId,
          questionIndex: payload?.questionIndex,
          selectedIndex: payload?.selectedIndex,
        });

        if (typeof ack === 'function') ack(result);
      } catch (err) {
        console.error('[Socket] player:submit_answer error:', err);
        if (typeof ack === 'function') {
          ack({
            accepted: false,
            code: 'SERVER_ERROR',
            message: 'Could not record your answer.',
          });
        }
      }
    });

    socket.on('disconnect', async () => {
      try {
        if (socket.data.role === 'player' && socket.data.playerId) {
          await engine.markPlayerDisconnected({
            roomCode: socket.data.roomCode,
            playerId: socket.data.playerId,
          });
        }
      } catch (err) {
        console.error('[Socket] disconnect cleanup error:', err);
      }
    });
  });
}
