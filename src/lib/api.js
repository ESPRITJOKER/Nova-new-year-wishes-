const SESSION_TOKEN_KEY = 'voeux_2027_preview_token';

function getStoredToken() {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredPreviewToken(token) {
  try {
    if (token) sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    else sessionStorage.removeItem(SESSION_TOKEN_KEY);
  } catch {
    // Ignore storage restriction
  }
}

function authHeaders() {
  const token = getStoredToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchHealth() {
  try {
    const res = await fetch('/api/health', {
      credentials: 'include',
      headers: authHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function verifyPreviewPin(pin) {
  try {
    const res = await fetch('/api/preview', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.ok) {
      if (data.token) setStoredPreviewToken(data.token);
      return { ok: true, creatorPreview: true };
    }
    return {
      ok: false,
      status: res.status,
      error: data?.error || 'Invalid creator PIN.',
    };
  } catch {
    return {
      ok: false,
      status: 0,
      error: 'Server API unavailable.',
    };
  }
}

export async function clearPreviewSession() {
  setStoredPreviewToken('');
  try {
    await fetch('/api/preview', {
      method: 'DELETE',
      credentials: 'include',
    });
  } catch {
    // ignore
  }
}

export async function fetchWish({ name, lang, forcedTier = null }) {
  try {
    const res = await fetch('/api/wish', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...authHeaders(),
      },
      body: JSON.stringify({ name, lang, forcedTier }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 423) {
      return { ok: false, locked: true, nowMs: data?.nowMs, midnightMs: data?.midnightMs };
    }
    if (!res.ok || !data?.wish) {
      return { ok: false, locked: false, error: data?.error || 'Request failed.' };
    }
    return { ok: true, locked: false, wish: data.wish, creatorPreview: Boolean(data.creatorPreview) };
  } catch {
    return { ok: false, locked: false, error: 'Network error.' };
  }
}

export async function registerEvent(payload) {
  try {
    await fetch('/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // Fire-and-forget telemetry
  }
}
