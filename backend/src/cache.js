'use strict';

// Small per-instance cache. It stores the promise, so identical requests that arrive
// together share one database query. A failed lookup is not kept.
function createCache({ maxEntries = 1000, now = Date.now } = {}) {
  const entries = new Map();
  return function cached(key, ttlMs, load) {
    const hit = entries.get(key);
    if (hit && hit.expires > now()) {
      entries.delete(key);
      entries.set(key, hit); // most recently used goes last
      return hit.value;
    }
    const value = load();
    entries.set(key, { value, expires: now() + ttlMs });
    if (entries.size > maxEntries) entries.delete(entries.keys().next().value);
    value.catch(() => entries.delete(key));
    return value;
  };
}

module.exports = { createCache };
