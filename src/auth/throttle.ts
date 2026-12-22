export const MAX_FAILED_LOGINS = 10;
export const THROTTLE_WINDOW_MS = 15 * 60 * 1000;

const SWEEP_THRESHOLD = 1000;

export interface LoginThrottle {
  /** Seconds to wait if this pair is throttled, otherwise null. */
  retryAfterSeconds(address: string, username: string): number | null;
  /** Counts an attempt. The caller calls reset() when the attempt succeeds. */
  recordAttempt(address: string, username: string): void;
  reset(address: string, username: string): void;
}

/**
 * In-memory failed-login counter per pair of client address and Username.
 * Keeps the timestamps of recent failures. Resets when the process restarts.
 * The Username must already be normalized by the caller.
 */
export function createLoginThrottle(now: () => number): LoginThrottle {
  const failures = new Map<string, number[]>();
  const keyOf = (address: string, username: string) => JSON.stringify([address, username]);

  const recent = (key: string): number[] => {
    const cutoff = now() - THROTTLE_WINDOW_MS;
    const kept = (failures.get(key) ?? []).filter((t) => t > cutoff);
    if (kept.length > 0) failures.set(key, kept);
    else failures.delete(key);
    return kept;
  };

  return {
    retryAfterSeconds(address, username) {
      const kept = recent(keyOf(address, username));
      if (kept.length < MAX_FAILED_LOGINS) return null;
      const freeAt = kept[kept.length - MAX_FAILED_LOGINS]! + THROTTLE_WINDOW_MS;
      return Math.max(1, Math.ceil((freeAt - now()) / 1000));
    },
    recordAttempt(address, username) {
      if (failures.size > SWEEP_THRESHOLD) {
        for (const key of [...failures.keys()]) recent(key);
      }
      const key = keyOf(address, username);
      const kept = recent(key);
      kept.push(now());
      failures.set(key, kept.slice(-MAX_FAILED_LOGINS));
    },
    reset(address, username) {
      failures.delete(keyOf(address, username));
    },
  };
}
