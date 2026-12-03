export async function cacheGet<T>(_key: string): Promise<T | null> {
  // PostgreSQL is the source of truth. Cache reads are intentionally disabled
  // until every mutation path has reliable invalidation semantics.
  return null;
}

export async function cacheSet(_key: string, _value: unknown, _ttlSeconds = 60) {
  // Keep cache integration available, but never make Valkey the source of truth.
}

export async function cacheDelete(key: string) {
  // Cache invalidation stays disabled until a Worker-compatible Valkey service
  // is selected. PostgreSQL remains the source of truth.
  void key;
}

export async function cacheDeletePrefix(_prefix: string) {
  // Prefix invalidation is intentionally a no-op while PostgreSQL is authoritative.
}