import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Check, Copy, Eye, Flame, Heart, Lock, MailOpen, MessageCircle, Send, Sparkles } from 'lucide-react';
import { CREATOR_WHATSAPP_NUMBER, SEGMENT_KEYS, SEGMENT_META, UI_COPY } from '../data/wishes.js';
import { fetchWish, syncServerClock } from '../lib/api.js';

export default function SegmentReveal({
  lang,
  visitorName,
  forcedTier,
  onSelectForcedTier,
  creatorPreview,
  creatorPin,
  onReveal,
  onTriggerBurst,
  onSubmitReply,
  reminderArmed,
  onSetReminder,
}) {
  const t = UI_COPY[lang];
  const [envelopePhase, setEnvelopePhase] = useState('sealed'); // sealed | opening | revealed
  const [copied, setCopied] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [replySent, setReplySent] = useState(false);
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState('');
  const [wish, setWish] = useState(null);
  const [loadingWish, setLoadingWish] = useState(false);
  const [loadError, setLoadError] = useState('');
  const openTimerRef = useRef(null);
  const replyTimerRef = useRef(null);
  const copiedTimerRef = useRef(null);
  const requestSeqRef = useRef(0);
  const wishLangRef = useRef(null);

  const displayName = (visitorName || '').trim();

  const latestRef = useRef({ lang, forcedTier, creatorPreview, creatorPin, visitorName, t });
  latestRef.current = { lang, forcedTier, creatorPreview, creatorPin, visitorName, t };

  useEffect(() => {
    return () => {
      clearTimeout(openTimerRef.current);
      clearTimeout(replyTimerRef.current);
      clearTimeout(copiedTimerRef.current);
    };
  }, []);

  // Reset envelope when visitor identity changes (invalidate in-flight requests/timers too)
  useEffect(() => {
    requestSeqRef.current += 1;
    wishLangRef.current = null;
    clearTimeout(openTimerRef.current);
    setEnvelopePhase('sealed');
    setWish(null);
    setReplyText('');
    setReplySent(false);
    setSending(false);
    setReplyError('');
    setLoadError('');
    setLoadingWish(false);
  }, [visitorName]);

  const loadWish = useCallback(async (tierOverride) => {
    const seq = ++requestSeqRef.current;
    const cur = latestRef.current;
    const effectiveTier = tierOverride !== undefined ? tierOverride : cur.forcedTier;
    setLoadingWish(true);
    setLoadError('');
    try {
      const data = await fetchWish({
        name: cur.visitorName || '',
        lang: cur.lang,
        tier: effectiveTier || '',
        pin: cur.creatorPreview ? cur.creatorPin : '',
      });
      if (seq !== requestSeqRef.current) return null; // stale response — never overwrite newer state

      if (data?.wish) {
        wishLangRef.current = cur.lang;
        setWish(data.wish);
        return data.wish;
      }

      // Locked by server clock (or missing payload): keep any existing wish, show status, re-sync clock
      if (data && data.unlocked === false) {
        setLoadError(cur.t.stillLocked);
        syncServerClock(true).catch(() => {});
      } else {
        setLoadError(cur.lang === 'fr' ? 'Impossible de charger le message. Réessayez.' : 'Could not load the message. Please try again.');
      }
      return null;
    } catch {
      if (seq !== requestSeqRef.current) return null;
      setLoadError(cur.lang === 'fr' ? 'Impossible de charger le message. Réessayez.' : 'Could not load the message. Please try again.');
      return null;
    } finally {
      if (seq === requestSeqRef.current) setLoadingWish(false);
    }
  }, []);

  // Refetch an already-revealed letter when:
  // - language changes (for EVERYONE, spec §3.2 — no fireworks on language switch)
  // - forced tier changes in Creator Preview (with fireworks burst)
  // - an in-flight open resolves with a different language than current
  const prevSyncRef = useRef({ lang, forcedTier, creatorPreview });
  useEffect(() => {
    const prev = prevSyncRef.current;
    const langChanged = prev.lang !== lang;
    const tierChanged = prev.forcedTier !== forcedTier;
    prevSyncRef.current = { lang, forcedTier, creatorPreview };

    if (envelopePhase !== 'revealed') return;
    const langMismatch = Boolean(wishLangRef.current && wishLangRef.current !== lang);
    if (langChanged || langMismatch) {
      loadWish(forcedTier);
    } else if (tierChanged && creatorPreview) {
      loadWish(forcedTier);
      onTriggerBurst?.();
    }
  }, [lang, forcedTier, envelopePhase, creatorPreview, loadWish, onTriggerBurst]);

  const handleOpenEnvelope = async () => {
    if (envelopePhase !== 'sealed' || loadingWish) return;
    setEnvelopePhase('opening');
    onTriggerBurst?.();
    const loaded = await loadWish(forcedTier);
    clearTimeout(openTimerRef.current);
    openTimerRef.current = setTimeout(() => {
      if (loaded) {
        setEnvelopePhase('revealed');
        onReveal?.(loaded.tier);
      } else {
        // Not unlocked or error: reseal
        setEnvelopePhase('sealed');
      }
    }, 520);
  };

  const fullWishText = useMemo(() => {
    if (!wish) return '';
    const header = displayName ? `${displayName},` : t.anonymousSalutation;
    const signature = `${t.signatureClosing}\n${t.signatureName}`;
    return [header, ...(wish.paragraphs || []), signature].filter(Boolean).join('\n\n');
  }, [displayName, wish, t.anonymousSalutation, t.signatureClosing, t.signatureName]);

  const handleCopy = async () => {
    if (!fullWishText) return;
    try {
      await navigator.clipboard.writeText(fullWishText);
      setCopied(true);
      clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleReplySubmit = async (e) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || sending) return;
    setSending(true);
    setReplyError('');
    try {
      const res = await onSubmitReply?.(trimmed.slice(0, 1000), wish?.tier || forcedTier || 'default');
      if (!res || res.ok === false) {
        setReplyError(t.replyError);
        return;
      }
      setReplyText('');
      setReplySent(true);
      clearTimeout(replyTimerRef.current);
      replyTimerRef.current = setTimeout(() => setReplySent(false), 4500);
    } catch {
      setReplyError(t.replyError);
    } finally {
      setSending(false);
    }
  };

  const handleWhatsAppShare = () => {
    const typed = replyText.trim();
    const fallback = lang === 'fr'
      ? 'Merci pour ton mot Nova ! Bonne année 2027 à toi aussi 🥂✨'
      : 'Thank you for your note Nova! Happy New Year 2027 to you too 🥂✨';
    const signOff = displayName ? `\n— ${displayName}` : '';
    const encoded = encodeURIComponent(`${typed || fallback}${signOff}`);
    const url = CREATOR_WHATSAPP_NUMBER
      ? `https://wa.me/${CREATOR_WHATSAPP_NUMBER}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const shownMeta = SEGMENT_META[wish?.tier || forcedTier || 'default'] || SEGMENT_META.default;

  return (
    <div className="space-y-6 animate-fade-up">
      {creatorPreview && (
        <div className="glass-card rounded-2xl p-4 sm:p-5 border-[#10B981]/30">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div className="inline-flex items-center gap-2 text-xs uppercase tracking-[0.18em] text-emerald-300 font-semibold">
              <Eye className="w-3.5 h-3.5" />
              <span>{t.creatorBarTitle}</span>
            </div>
            <span className="text-[11px] text-[#94A3B8]">{t.creatorBarNote}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SEGMENT_KEYS.map((key) => {
              const meta = SEGMENT_META[key];
              const active = (wish?.tier || forcedTier || 'default') === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={async () => {
                    onSelectForcedTier?.(key);
                    if (envelopePhase !== 'revealed') {
                      setEnvelopePhase('opening');
                      onTriggerBurst?.();
                      const loaded = await loadWish(key);
                      clearTimeout(openTimerRef.current);
                      openTimerRef.current = setTimeout(() => {
                        if (loaded) { setEnvelopePhase('revealed'); onReveal?.(key); }
                        else setEnvelopePhase('sealed');
                      }, 250);
                    }
                  }}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-full text-xs font-medium border transition cursor-pointer ${active ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent shadow-[0_0_16px_rgba(212,175,55,0.3)]' : 'bg-[#090F1D]/80 text-[#F5F0E6]/80 border-[#D4AF37]/20 hover:border-[#F3E5AB]/55 hover:text-[#F3E5AB]'}`}
                >
                  {meta.label[lang]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {envelopePhase !== 'revealed' ? (
        <div className="glass-card gold-shimmer rounded-3xl overflow-hidden text-center p-8 sm:p-12">
          <div className={`relative mx-auto max-w-sm ${envelopePhase === 'opening' ? 'animate-veil-open' : ''}`}>
            <button type="button" onClick={handleOpenEnvelope} disabled={loadingWish} className="group relative mx-auto mb-7 w-40 h-28 rounded-2xl border border-[#D4AF37]/45 bg-gradient-to-br from-[#161E31] via-[#0E1422] to-[#080C15] flex items-center justify-center animate-seal-float cursor-pointer focus-visible:ring-2 focus-visible:ring-[#F3E5AB] disabled:opacity-70" aria-label={t.openEnvelopeBtn}>
              <svg aria-hidden="true" className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 160 112" fill="none">
                <path d="M4 6 L80 62 L156 6" stroke="rgba(243,229,171,0.38)" strokeWidth="1.25" />
                <path d="M4 106 L58 58 M156 106 L102 58" stroke="rgba(212,175,55,0.2)" strokeWidth="1" />
              </svg>
              <span className="relative z-10 w-12 h-12 rounded-full bg-gradient-to-br from-[#F3E5AB] via-[#D4AF37] to-[#9E7B20] text-[#070B14] flex items-center justify-center shadow-[0_0_24px_rgba(212,175,55,0.55)] group-hover:scale-110 transition-transform duration-300">
                <MailOpen className="w-5 h-5" />
              </span>
            </button>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-gold-gradient mb-3">
              {t.envelopeTitle}
            </h2>
            {displayName && (
              <p className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full border border-[#D4AF37]/25 bg-[#D4AF37]/5 text-xs font-medium text-[#F3E5AB] mb-4">
                <span className="text-[#94A3B8]">{t.letterFor}</span>
                <span>{displayName}</span>
              </p>
            )}
            <p className="text-sm text-[#94A3B8] max-w-md mx-auto mb-7 leading-relaxed">{t.envelopeHint}</p>
            {loadError && <p className="text-xs text-red-300 mb-4">{loadError}</p>}
            <button type="button" onClick={handleOpenEnvelope} disabled={loadingWish} className="min-h-[48px] px-7 py-3 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm inline-flex items-center gap-2.5 shadow-[0_8px_28px_-6px_rgba(212,175,55,0.5)] hover:brightness-110 hover:-translate-y-0.5 transition-all cursor-pointer disabled:opacity-70">
              <Sparkles className="w-4 h-4" />
              <span>{loadingWish ? t.loading : t.openEnvelopeBtn}</span>
            </button>
          </div>
        </div>
      ) : (
        <article className="glass-card glass-card-hover gold-shimmer rounded-3xl p-6 sm:p-10 animate-letter-rise">
          <svg aria-hidden="true" className="pointer-events-none absolute top-0 right-0 w-64 h-40 opacity-35" viewBox="0 0 260 150" fill="none">
            <path d="M20 130 C 110 105, 175 65, 255 15" stroke="url(#wishGoldSweep)" strokeWidth="1.6" />
            <defs><linearGradient id="wishGoldSweep" x1="20" y1="130" x2="255" y2="15" gradientUnits="userSpaceOnUse"><stop stopColor="#D4AF37" stopOpacity="0" /><stop offset="0.65" stopColor="#F3E5AB" stopOpacity="0.8" /><stop offset="1" stopColor="#10B981" stopOpacity="0.3" /></linearGradient></defs>
          </svg>
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 mb-6 border-b border-[#D4AF37]/20">
            <span className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-semibold tracking-wider uppercase ${shownMeta.badgeClass}`}>
              <Heart className="w-3.5 h-3.5" />
              <span>{wish?.badge || shownMeta.label[lang]}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{t.revealedTag}</span>
            </span>
          </div>
          <p className="font-serif italic text-3xl sm:text-4xl text-gold-gradient mb-4">
            {displayName ? `${displayName},` : t.anonymousSalutation}
          </p>
          {wish?.subtitle && <p className="text-xs uppercase tracking-[0.2em] text-[#94A3B8] mb-5">{wish.subtitle}</p>}
          <div className="space-y-4 font-serif text-xl sm:text-[1.4rem] leading-relaxed text-[#F5F0E6]">
            {(wish?.paragraphs || []).map((paragraph, idx) => (
              <p key={idx} className="animate-fade-up" style={{ animationDelay: `${0.08 + idx * 0.12}s` }}>{paragraph}</p>
            ))}
          </div>
          <div className="mt-8 pt-6 border-t border-[#D4AF37]/15 flex items-end justify-between gap-4">
            <div>
              <p className="font-serif italic text-lg text-[#F5F0E6]/80">{t.signatureClosing}</p>
              <p className="font-serif text-3xl sm:text-4xl font-semibold text-gold-gradient leading-tight mt-1">{t.signatureName}</p>
            </div>
            <span className="font-serif italic text-sm text-[#D4AF37]/80">2027</span>
          </div>
          {loadError && <p className="mt-6 text-xs text-red-300" role="status">{loadError}</p>}
          <div className="mt-8 pt-6 border-t border-[#D4AF37]/15 flex flex-wrap items-center gap-3">
            <button type="button" onClick={handleCopy} className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm inline-flex items-center gap-2 hover:brightness-110 transition cursor-pointer">
              {copied ? (<><Check className="w-4 h-4" /><span>{t.copiedBtn}</span></>) : (<><Copy className="w-4 h-4" /><span>{t.copyBtn}</span></>)}
            </button>
            <button type="button" onClick={() => onTriggerBurst?.()} className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F3E5AB] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#D4AF37]/20 transition cursor-pointer">
              <Flame className="w-4 h-4" /><span>{t.fireworksBtn}</span>
            </button>
            <button type="button" onClick={onSetReminder} className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F5F0E6] hover:border-emerald-400/40 text-sm inline-flex items-center gap-2 transition cursor-pointer">
              <Bell className="w-4 h-4" /><span>{reminderArmed ? t.reminderActive : '.ics'}</span>
            </button>
            {creatorPreview && (
              <button type="button" onClick={() => { setEnvelopePhase('sealed'); setWish(null); }} className="min-h-[44px] px-4 py-2.5 rounded-2xl border border-white/10 text-[#94A3B8] hover:text-[#F3E5AB] text-xs inline-flex items-center gap-1.5 transition cursor-pointer ml-auto">
                <Lock className="w-3.5 h-3.5" /><span>Re-seal</span>
              </button>
            )}
          </div>
        </article>
      )}

      <form onSubmit={handleReplySubmit} className="glass-card rounded-3xl p-5 sm:p-7 space-y-4 animate-fade-up stagger-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 text-[#F3E5AB]">
            <MessageCircle className="w-4.5 h-4.5 text-[#D4AF37]" />
            <h3 className="font-serif text-xl font-semibold">{t.replyTitle}</h3>
          </div>
          {replySent && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-emerald-300 text-xs font-medium">
              <Check className="w-3.5 h-3.5" /><span>{t.replySuccess}</span>
            </span>
          )}
        </div>
        <p className="text-xs text-[#94A3B8]">{t.replyHint}</p>
        <textarea rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} placeholder={t.replyPlaceholder} aria-label={t.replyTitle} className="w-full rounded-2xl bg-[#050811]/90 border border-[#D4AF37]/20 p-4 text-sm text-[#F5F0E6] placeholder:text-[#94A3B8]/60 focus:border-[#F3E5AB]/70 focus:outline-none transition resize-y" />
        {replyError && <p className="text-xs text-red-300" role="alert">{replyError}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" disabled={!replyText.trim() || sending} className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#10B981] to-[#34D399] text-[#04110C] font-semibold text-sm inline-flex items-center gap-2 hover:brightness-110 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer">
            <Send className="w-4 h-4" /><span>{sending ? t.sending : t.replySend}</span>
          </button>
          <button type="button" onClick={handleWhatsAppShare} className="min-h-[44px] px-5 py-2.5 rounded-2xl border border-emerald-400/35 bg-emerald-500/10 text-emerald-300 text-sm font-medium inline-flex items-center gap-2 hover:bg-emerald-500/20 transition cursor-pointer">
            <MessageCircle className="w-4 h-4" /><span>{t.replyWhatsapp}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
