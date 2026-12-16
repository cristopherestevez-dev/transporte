import { isIP } from 'node:net';

// Per-process defense. The reverse proxy must replace untrusted forwarding headers.
export function createLoginThrottle({ limit = 30, windowMs = 15 * 60_000, maxEntries = 10000 } = {}) {
  const attempts = new Map();
  return (headers = {}, now = Date.now()) => {
    const forwarded = headers['x-forwarded-for'];
    const address = typeof forwarded === 'string' ? forwarded.split(',').at(-1).trim() : '';
    const key = isIP(address) ? address : 'unknown';
    for (const [ip, attempt] of attempts) if (attempt.expires <= now) attempts.delete(ip);
    if (!attempts.has(key) && attempts.size >= maxEntries) return false;
    const attempt = attempts.get(key) || { count: 0, expires: now + windowMs };
    attempt.count++;
    attempts.set(key, attempt);
    return attempt.count <= limit;
  };
}

export const allowLoginAttempt = createLoginThrottle();
