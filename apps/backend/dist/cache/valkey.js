"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cacheGet = cacheGet;
exports.cacheSet = cacheSet;
exports.cacheDelete = cacheDelete;
exports.cacheDeletePrefix = cacheDeletePrefix;
async function cacheGet(_key) {
    // PostgreSQL is the source of truth. Cache reads are intentionally disabled
    // until every mutation path has reliable invalidation semantics.
    return null;
}
async function cacheSet(_key, _value, _ttlSeconds = 60) {
    // Keep cache integration available, but never make Valkey the source of truth.
}
async function cacheDelete(key) {
    // Cache invalidation stays disabled until a Worker-compatible Valkey service
    // is selected. PostgreSQL remains the source of truth.
    void key;
}
async function cacheDeletePrefix(_prefix) {
    // Prefix invalidation is intentionally a no-op while PostgreSQL is authoritative.
}
