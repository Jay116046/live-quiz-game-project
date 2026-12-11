import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { io } from 'socket.io-client';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [connectionState, setConnectionState] = useState('connecting');
  const [reconnectTick, setReconnectTick] = useState(0);

  useEffect(() => {
    let active = true;
    let s = null;

    // Defer socket creation by one tick so React 18 StrictMode's immediate
    // mount->unmount->remount cycle does not abort an in-flight WS upgrade
    // and trigger Vite "ws proxy socket error: ECONNRESET".
    const connectTimer = setTimeout(() => {
      if (!active) return;

      const serverUrl = import.meta.env.VITE_SOCKET_URL || undefined;
      s = io(serverUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 500,
        reconnectionDelayMax: 4000,
        randomizationFactor: 0.4,
        timeout: 10000,
      });

      s.on('connect', () => {
        if (!active) return;
        setConnectionState('connected');
        setReconnectTick((n) => n + 1);
      });

      s.on('disconnect', () => {
        if (!active) return;
        setConnectionState('reconnecting');
      });

      s.io.on('reconnect_attempt', () => {
        if (!active) return;
        setConnectionState('reconnecting');
      });

      s.io.on('reconnect_error', () => {
        if (!active) return;
        setConnectionState('reconnecting');
      });

      s.on('connect_error', () => {
        if (!active) return;
        setConnectionState('reconnecting');
      });

      setSocket(s);
    }, 0);

    return () => {
      active = false;
      clearTimeout(connectTimer);
      if (s) {
        s.disconnect();
      }
    };
  }, []);

  const emitWithAck = useCallback(
    (event, payload) =>
      new Promise((resolve, reject) => {
        if (!socket) {
          reject(new Error('Socket is not initialized.'));
          return;
        }
        socket.timeout(6000).emit(event, payload, (err, response) => {
          if (err) {
            reject(new Error('Network timeout — please check your connection.'));
            return;
          }
          resolve(response);
        });
      }),
    [socket]
  );

  const value = useMemo(
    () => ({
      socket,
      connectionState,
      reconnectTick,
      emitWithAck,
    }),
    [socket, connectionState, reconnectTick, emitWithAck]
  );

  return (
    <SocketContext.Provider value={value}>{children}</SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return ctx;
}
