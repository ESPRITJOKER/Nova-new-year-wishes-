import {
  PREVIEW_COOKIE_NAME,
  PREVIEW_TTL_MS,
  hasCreatorPreviewAccess,
  readJsonBody,
  signPreviewToken,
  verifyCreatorPin,
} from './_lib/wishes.js';

function setPreviewCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const maxAge = Math.floor(PREVIEW_TTL_MS / 1000);
  const attrs = [
    `${PREVIEW_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearPreviewCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${PREVIEW_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
  );
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method === 'GET') {
    return res.status(200).json({
      ok: true,
      creatorPreview: hasCreatorPreviewAccess(req),
      pinConfigured: Boolean(process.env.CREATOR_PIN),
    });
  }

  if (req.method === 'DELETE') {
    clearPreviewCookie(res);
    return res.status(200).json({ ok: true, creatorPreview: false });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  if (!process.env.CREATOR_PIN) {
    return res.status(503).json({
      ok: false,
      error: 'CREATOR_PIN is not configured on the server.',
    });
  }

  const body = await readJsonBody(req);
  if (!verifyCreatorPin(body?.pin)) {
    return res.status(401).json({ ok: false, error: 'Invalid creator PIN.' });
  }

  const token = signPreviewToken();
  setPreviewCookie(res, token);
  return res.status(200).json({
    ok: true,
    creatorPreview: true,
    token,
  });
}
