import { handleWishesQuery } from '../server/wish-handlers.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const result = handleWishesQuery({
    name: url.searchParams.get('name') || '',
    lang: url.searchParams.get('lang') || 'fr',
    tier: url.searchParams.get('tier') || '',
    pin: url.searchParams.get('pin') || '',
  });
  res.setHeader('Cache-Control', 'no-store');
  return res.status(result.status).json(result.body);
}
