import {
  MIDNIGHT_2027_WAT_MS,
  hasCreatorPreviewAccess,
  readJsonBody,
  resolveServerWish,
} from './_lib/wishes.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const nowMs = Date.now();
  const isMidnightReached = nowMs >= MIDNIGHT_2027_WAT_MS;
  const creatorPreview = hasCreatorPreviewAccess(req);

  // Strict server-side pre-midnight secrecy: zero wish text or tier returned!
  if (!isMidnightReached && !creatorPreview) {
    return res.status(423).json({
      ok: false,
      locked: true,
      nowMs,
      midnightMs: MIDNIGHT_2027_WAT_MS,
    });
  }

  const body = await readJsonBody(req);
  const name = typeof body?.name === 'string' ? body.name.slice(0, 120) : '';
  const lang = body?.lang === 'en' ? 'en' : 'fr';
  const forcedTier =
    creatorPreview && typeof body?.forcedTier === 'string' ? body.forcedTier : null;

  const wish = resolveServerWish(name, lang, forcedTier);

  return res.status(200).json({
    ok: true,
    locked: false,
    creatorPreview,
    nowMs,
    midnightMs: MIDNIGHT_2027_WAT_MS,
    wish,
  });
}
