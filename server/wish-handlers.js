import { createHash, timingSafeEqual } from 'node:crypto';
import {
  MIDNIGHT_2027_WAT_MS,
  SEGMENT_KEYS,
  SEGMENT_META,
  resolveSegmentByName,
  resolveWish,
} from './wishes-data.js';

function safeEqual(a, b) {
  const ha = createHash('sha256').update(String(a ?? '')).digest();
  const hb = createHash('sha256').update(String(b ?? '')).digest();
  return timingSafeEqual(ha, hb);
}

export function isCreatorPinValid(pin, expectedPin = process.env.CREATOR_PIN || '') {
  const expected = String(expectedPin || '').trim();
  const given = String(pin || '').trim();
  if (!expected || !given) return false;
  return safeEqual(given, expected);
}

function cleanName(raw) {
  return String(raw || '').slice(0, 80);
}

/**
 * Pure handler for GET /api/wishes?name=&lang=&tier=&pin=
 * - Returns tier metadata so clients can store matched_tier on submission.
 * - Returns wish text ONLY after midnight WAT or with a valid creator PIN.
 * - Ignores client `tier` override unless a valid creator PIN is supplied.
 */
export function handleWishesQuery(query = {}, options = {}) {
  const expectedPin = options.expectedPin !== undefined ? options.expectedPin : (process.env.CREATOR_PIN || '');
  const now = typeof options.now === 'number' ? options.now : Date.now();
  const name = cleanName(query.name);
  const lang = query.lang === 'en' ? 'en' : 'fr';
  const pin = typeof query.pin === 'string' ? query.pin : '';
  const requestedTier = typeof query.tier === 'string' ? query.tier : '';

  const creatorOk = pin ? isCreatorPinValid(pin, expectedPin) : false;
  const unlocked = now >= MIDNIGHT_2027_WAT_MS || creatorOk;
  const allowTierOverride = creatorOk && SEGMENT_KEYS.includes(requestedTier) ? requestedTier : null;

  const baseResolved = resolveSegmentByName(name);
  const tier = allowTierOverride || baseResolved.tier || 'default';
  const normalized = allowTierOverride
    ? baseResolved.normalized
    : baseResolved.normalized;

  const payload = {
    ok: true,
    unlocked,
    tier: SEGMENT_META[tier] ? tier : 'default',
    normalized,
    serverNow: now,
    midnightMs: MIDNIGHT_2027_WAT_MS,
    wish: null,
  };

  if (unlocked) {
    const full = resolveWish(name, lang, allowTierOverride);
    payload.wish = {
      tier: full.tier,
      badge: full.badge,
      subtitle: full.subtitle,
      paragraphs: full.paragraphs,
    };
  }

  return { status: 200, body: payload };
}

/**
 * Pure handler for POST /api/verify-pin
 * Always returns HTTP 200 with { ok: boolean } to avoid differential probing.
 */
export function handleVerifyPin(body = {}, options = {}) {
  const expectedPin = options.expectedPin !== undefined ? options.expectedPin : (process.env.CREATOR_PIN || '');
  const pin = body && typeof body === 'object' ? body.pin : '';
  return { status: 200, body: { ok: isCreatorPinValid(pin, expectedPin) } };
}
