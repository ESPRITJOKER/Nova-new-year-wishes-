import {
  MIDNIGHT_2027_WAT_MS,
  hasCreatorPreviewAccess,
} from './_lib/wishes.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  const nowMs = Date.now();
  return res.status(200).json({
    ok: true,
    nowMs,
    midnightMs: MIDNIGHT_2027_WAT_MS,
    isMidnightReached: nowMs >= MIDNIGHT_2027_WAT_MS,
    creatorPreview: hasCreatorPreviewAccess(req),
    pinConfigured: Boolean(process.env.CREATOR_PIN),
  });
}
