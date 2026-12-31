import {
  readJsonBody,
  resolveSegmentByName,
} from './_lib/wishes.js';

/**
 * Optional server-side logging endpoint for submissions & replies.
 * Never returns the matched tier before midnight to prevent name probing!
 */
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method !== 'POST') {
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }

  const body = await readJsonBody(req);
  const action = body?.action;
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const lang = body?.lang === 'en' ? 'EN' : 'FR';
  const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 2000) : '';

  const supaUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supaKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!supaUrl || !supaKey) {
    return res.status(200).json({ ok: true, persisted: false });
  }

  const headers = {
    apikey: supaKey,
    Authorization: `Bearer ${supaKey}`,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };

  try {
    if (action === 'reply' && message) {
      const response = await fetch(`${supaUrl}/rest/v1/replies`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sender_name: name || (lang === 'FR' ? 'Anonyme' : 'Anonymous'),
          message,
          language: lang,
          is_read: false,
        }),
      });
      return res.status(200).json({
        ok: true,
        persisted: response.ok,
      });
    }

    if (name && (action === 'visit' || action === 'reminder' || action === 'reveal')) {
      const { normalized, tier } = resolveSegmentByName(name);
      const response = await fetch(`${supaUrl}/rest/v1/submissions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          typed_name: name,
          normalized_name: normalized || 'guest',
          matched_tier: tier,
          language: lang,
          reminder_enabled: action === 'reminder',
          revealed_at: action === 'reveal' ? new Date().toISOString() : null,
        }),
      });
      return res.status(200).json({
        ok: true,
        persisted: response.ok,
      });
    }

    return res.status(200).json({ ok: true, persisted: false });
  } catch {
    return res.status(200).json({ ok: true, persisted: false });
  }
}
