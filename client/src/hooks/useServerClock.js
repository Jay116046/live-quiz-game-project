import { useEffect, useState } from 'react';

/**
 * Computes remaining milliseconds using server-synchronized timestamps so
 * client device clock skew does not distort the 10-second countdown.
 */
export function useServerClock({
  isActive,
  questionStartedAt,
  questionExpiresAt,
  serverNow,
}) {
  const [remainingMs, setRemainingMs] = useState(0);

  useEffect(() => {
    if (!isActive || !questionExpiresAt || !questionStartedAt) {
      setRemainingMs(0);
      return undefined;
    }

    const offsetMs = typeof serverNow === 'number' ? serverNow - Date.now() : 0;

    const update = () => {
      const estimatedServerNow = Date.now() + offsetMs;
      const left = Math.max(0, questionExpiresAt - estimatedServerNow);
      setRemainingMs(left);
    };

    update();
    const intervalId = setInterval(update, 50);
    return () => clearInterval(intervalId);
  }, [isActive, questionStartedAt, questionExpiresAt, serverNow]);

  const totalMs =
    questionExpiresAt && questionStartedAt
      ? Math.max(1, questionExpiresAt - questionStartedAt)
      : 10000;

  const progressPct = Math.min(100, Math.max(0, (remainingMs / totalMs) * 100));

  return {
    remainingMs,
    remainingSec: (remainingMs / 1000).toFixed(1),
    progressPct,
    isExpired: isActive && remainingMs <= 0,
  };
}
