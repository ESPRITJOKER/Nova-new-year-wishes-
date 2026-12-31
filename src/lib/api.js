export async function fetchWish({ name, lang, tier, pin }) {
  const params = new URLSearchParams();
  if (name) params.set('name', name);
  if (lang) params.set('lang', lang);
  if (tier) params.set('tier', tier);
  if (pin) params.set('pin', pin);
  const res = await fetch(`/api/wishes?${params.toString()}`, { headers: { 'Accept': 'application/json' } });
  if (!res.ok) throw new Error('Wish request failed');
  return res.json();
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
