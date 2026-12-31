/**
 * Server API helpers + shared server-synchronized clock.
 * The server (`serverNow`) is authoritative for the midnight lock; client timers
 * and countdowns run on `getSyncedNowMs()` so a phone with a fast/slow clock cannot
 * unlock early or stay stuck behind midnight.
 */
let clockOffsetMs = 0;
let hasClockOffset = false;
let lastClockSyncAt = 0;
let inFlightClockSync = null;
const clockListeners = new Set();

function recordServerNow(serverNow, startedAtMs) {
  if (typeof serverNow !== 'number' || !Number.isFinite(serverNow)) return;
  const endMs = Date.now();
  const startMs = Number.isFinite(startedAtMs) ? startedAtMs : endMs;
  const midpoint = (startMs + endMs) / 2;
  const nextOffset = serverNow - midpoint;
  // Sanity bound: reject absurd offsets (> 24h) that would indicate a broken payload
  if (Math.abs(nextOffset) > 24 * 60 * 60 * 1000) return;

  const changed = !hasClockOffset || Math.abs(nextOffset - clockOffsetMs) >= 200;
  clockOffsetMs = nextOffset;
  hasClockOffset = true;
  lastClockSyncAt = endMs;

  if (changed) {
    clockListeners.forEach((fn) => {
      try { fn(clockOffsetMs); } catch {}
    });
  }
}

export function getSyncedNowMs() {
  return Date.now() + clockOffsetMs;
}

export function getClockOffsetMs() {
  return clockOffsetMs;
}

export function onClockSync(listener) {
  clockListeners.add(listener);
  return () => clockListeners.delete(listener);
}

/**
 * Fetches /api/wishes (no-store) to learn serverNow and adjust clockOffsetMs using
 * the round-trip midpoint. Shares concurrent calls and throttles non-forced calls
 * to once per 30s. Resolves to the parsed payload on success, or null.
 */
export async function syncServerClock(force = false) {
  if (inFlightClockSync) return inFlightClockSync;
  if (!force && hasClockOffset && Date.now() - lastClockSyncAt < 30000) return null;

  inFlightClockSync = (async () => {
    const startedAt = Date.now();
    try {
      const res = await fetch(`/api/wishes?sync=1&_=${startedAt}`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const data = await res.json();
      if (data && typeof data.serverNow === 'number') recordServerNow(data.serverNow, startedAt);
      return data;
    } catch {
      return null;
    } finally {
      inFlightClockSync = null;
    }
  })();

  return inFlightClockSync;
}

export async function fetchWish({ name, lang, tier, pin }) {
  const params = new URLSearchParams();
  if (name) params.set('name', name);
  if (lang) params.set('lang', lang);
  if (tier) params.set('tier', tier);
  if (pin) params.set('pin', pin);
  const startedAt = Date.now();
  const res = await fetch(`/api/wishes?${params.toString()}`, {
    cache: 'no-store',
    headers: { 'Accept': 'application/json' },
  });
  if (!res.ok) throw new Error('Wish request failed');
  const data = await res.json();
  if (data && typeof data.serverNow === 'number') recordServerNow(data.serverNow, startedAt);
  return data;
}

export async function verifyCreatorPin(pin) {
  const res = await fetch('/api/verify-pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ pin }),
  });
  if (!res.ok) return { ok: false };
  return res.json();
}
