import { useEffect, useRef, useState } from 'react';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import { UI_COPY } from '../data/wishes.js';
import { verifyPreviewPin } from '../lib/api.js';

export default function PinModal({ open, lang, onClose, onSuccess }) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const inputRef = useRef(null);
  const t = UI_COPY[lang];

  useEffect(() => {
    if (!open) return;
    setPin('');
    setError('');
    setLoading(false);
    const id = setTimeout(() => inputRef.current?.focus(), 60);
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(id);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pin.trim() || loading) return;
    setLoading(true);
    setError('');

    const result = await verifyPreviewPin(pin.trim());
    setLoading(false);

    if (result.ok) {
      onSuccess();
      onClose();
      return;
    }

    if (result.status === 503) {
      setError(t.pinUnconfigured);
    } else if (result.status === 401) {
      setError(t.pinError);
    } else {
      setError(result.error || t.pinError);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pin-modal-title"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="glass-card w-full max-w-sm rounded-3xl p-6 space-y-4 animate-letter-rise"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[#F3E5AB]">
            <span className="w-9 h-9 rounded-xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center">
              <ShieldCheck className="w-4.5 h-4.5" />
            </span>
            <h2 id="pin-modal-title" className="font-serif text-xl font-semibold">
              {t.pinTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.cancel}
            className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#94A3B8] hover:text-[#F5F0E6] hover:bg-white/5 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#94A3B8] leading-relaxed">{t.pinDesc}</p>

        <div>
          <input
            ref={inputRef}
            type="password"
            inputMode="numeric"
            maxLength={12}
            autoComplete="one-time-code"
            value={pin}
            onChange={(e) => {
              setPin(e.target.value);
              if (error) setError('');
            }}
            placeholder={t.pinPlaceholder}
            className="w-full min-h-[46px] rounded-2xl bg-[#050811] border border-[#D4AF37]/30 px-4 text-sm text-[#F5F0E6] tracking-[0.25em] placeholder:tracking-normal placeholder:text-[#94A3B8]/60 focus:border-[#F3E5AB] focus:outline-none"
          />
          {error && (
            <p className="mt-2 text-xs text-rose-400" role="alert">
              {error}
            </p>
          )}
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-2xl border border-white/10 text-sm text-[#94A3B8] hover:text-[#F5F0E6] hover:bg-white/5 transition cursor-pointer"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            disabled={loading || !pin.trim()}
            className="flex-1 min-h-[44px] rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{t.pinSubmit}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
