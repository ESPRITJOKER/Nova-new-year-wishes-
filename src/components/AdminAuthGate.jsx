import { useState } from 'react';
import { Loader2, Lock } from 'lucide-react';
import { UI_COPY } from '../data/wishes.js';
import { supabase } from '../lib/supabase.js';

/**
 * Supabase Auth Email/Password login screen protecting /admin when Supabase is configured.
 * Zero hardcoded password in the public bundle.
 */
export default function AdminAuthGate({ lang, onSignedIn }) {
  const t = UI_COPY[lang];
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!supabase || loading) return;
    setLoading(true);
    setError('');

    const { data, error: authErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    setLoading(false);
    if (authErr || !data?.session) {
      setError(t.adminAuthError);
      return;
    }

    onSignedIn?.(data.session);
  };

  return (
    <div className="max-w-md mx-auto py-8 animate-fade-up">
      <form onSubmit={handleSubmit} className="glass-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3 text-[#F3E5AB]">
          <span className="w-11 h-11 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </span>
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#F5F0E6]">
              {t.adminLoginTitle}
            </h2>
          </div>
        </div>

        <p className="text-sm text-[#94A3B8] leading-relaxed">{t.adminLoginDesc}</p>

        <div className="space-y-3">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#F5F0E6]/80">{t.adminEmail}</span>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl bg-[#050811] border border-[#D4AF37]/25 px-4 text-sm text-[#F5F0E6] focus:border-[#F3E5AB] focus:outline-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-[#F5F0E6]/80">{t.adminPassword}</span>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full min-h-[46px] rounded-2xl bg-[#050811] border border-[#D4AF37]/25 px-4 text-sm text-[#F5F0E6] focus:border-[#F3E5AB] focus:outline-none"
            />
          </label>
        </div>

        {error && (
          <p className="text-xs text-rose-400" role="alert">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:brightness-110 disabled:opacity-60 transition cursor-pointer"
        >
          {loading && <Loader2 className="w-4 h-4 animate-spin" />}
          <span>{t.adminSignIn}</span>
        </button>
      </form>
    </div>
  );
}
