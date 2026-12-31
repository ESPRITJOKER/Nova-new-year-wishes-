import { useEffect, useRef, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { UI_COPY } from '../data/wishes.js';
import { verifyCreatorPin } from '../lib/api.js';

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
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { clearTimeout(id); window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await verifyCreatorPin(pin.trim());
      if (res?.ok) {
        onSuccess(pin.trim());
        onClose();
      } else {
        setError(t.pinError);
      }
    } catch {
      setError(t.pinError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4" aria-modal="true" role="dialog">
      <button type="button" aria-label={t.cancel} onClick={onClose} className="absolute inset-0 bg-[#03050A]/70 backdrop-blur-sm" />
      <div className="relative w-full max-w-sm glass-card rounded-3xl p-6 sm:p-7 border-[#D4AF37]/40 shadow-2xl animate-fade-up">
        <button type="button" onClick={onClose} aria-label={t.cancel} className="absolute top-3 right-3 w-10 h-10 rounded-full flex items-center justify-center text-[#94A3B8] hover:text-[#F5F0E6] hover:bg-white/5 transition cursor-pointer">
          <X className="w-4 h-4" />
        </button>
        <div className="flex items-center gap-3 mb-4 pr-8">
          <span className="w-10 h-10 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center text-[#F3E5AB]">
            <ShieldCheck className="w-5 h-5" />
          </span>
          <div>
            <h3 className="font-serif text-2xl font-semibold text-[#F5F0E6] leading-tight">{t.pinTitle}</h3>
          </div>
        </div>
        <p className="text-sm text-[#94A3B8] leading-relaxed mb-5">{t.pinDesc}</p>
        <form onSubmit={handleSubmit} className="space-y-3">
          <input ref={inputRef} type="password" inputMode="numeric" value={pin} onChange={(e) => setPin(e.target.value)} placeholder={t.pinPlaceholder} className="w-full min-h-[46px] rounded-2xl bg-[#050811]/90 border border-[#D4AF37]/30 px-4 text-sm text-[#F5F0E6] placeholder:text-[#94A3B8]/60 focus:border-[#F3E5AB]/70 focus:outline-none" />
          {error && <p className="text-xs text-red-300">{error}</p>}
          <div className="flex gap-2.5 pt-1">
            <button type="button" onClick={onClose} className="flex-1 min-h-[44px] rounded-2xl border border-white/10 bg-white/[0.03] text-sm text-[#94A3B8] hover:text-[#F5F0E6] transition cursor-pointer">{t.cancel}</button>
            <button type="submit" disabled={loading} className="flex-1 min-h-[44px] rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] text-sm font-semibold hover:brightness-110 transition cursor-pointer disabled:opacity-70">{loading ? '…' : t.pinSubmit}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
