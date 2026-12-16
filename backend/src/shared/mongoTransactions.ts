// MongoDB driver 7 may wrap code 20 with a retryable-writes message.
// Only the original, explicit standalone error permits a non-transactional fallback.
export function isStandaloneTransactionError(error: unknown): boolean {
    const pending: unknown[] = [error];
    const seen = new Set<unknown>();
    while (pending.length && seen.size < 8) {
        const current = pending.shift();
        if (!current || typeof current !== 'object' || seen.has(current)) continue;
        seen.add(current);
        const value = current as { code?: number; message?: string; originalError?: unknown; cause?: unknown };
        if (value.code === 20 && /Transaction numbers are only allowed on a replica set member or mongos/i.test(value.message || '')) return true;
        pending.push(value.originalError, value.cause);
    }
    return false;
}
