import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Sparkles,
  Unlock,
  X,
} from 'lucide-react';
import {
  MIDNIGHT_2027_WAT_MS,
  SEGMENT_META,
  UI_COPY,
} from './data/wishes.js';
import {
  loadStore,
  recordReminder,
  recordReply,
  recordReveal,
  recordVisit,
  resetStore,
  toggleReplyRead,
} from './data/store.js';
import { clearPreviewSession, fetchHealth, registerEvent } from './lib/api.js';
import {
  SUPABASE_CONFIG,
  fetchAdminData,
  setReplyRead,
  subscribeAdminData,
  supabase,
} from './lib/supabase.js';
import { downloadMidnightICS } from './utils/ics.js';
import NuitDoreeCanvas from './components/NuitDoreeCanvas.jsx';
import LanguageToggle from './components/LanguageToggle.jsx';
import Countdown, { CountdownPill } from './components/Countdown.jsx';
import SegmentReveal from './components/SegmentReveal.jsx';
const AdminDashboard = lazy(() => import('./components/AdminDashboard.jsx'));
import AdminAuthGate from './components/AdminAuthGate.jsx';
import PinModal from './components/PinModal.jsx';

export default function App() {
  const [lang, setLang] = useState('fr');
  const [view, setView] = useState(() =>
    window.location.pathname === '/admin' ? 'admin' : 'public'
  );
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Authoritative server clock offset prevents bypassing midnight lock via device clock
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [creatorPreview, setCreatorPreview] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingAction, setPendingAction] = useState(null);
  const [adminSession, setAdminSession] = useState(null);

  const [nameInput, setNameInput] = useState('');
  const [activeName, setActiveName] = useState('');
  const [forcedTier, setForcedTier] = useState(null);
  const [reminderArmed, setReminderArmed] = useState(false);

  const [burstKey, setBurstKey] = useState(0);
  const [toast, setToast] = useState(null);
  const [store, setStore] = useState(() => loadStore());

  const lockClicksRef = useRef({ count: 0, timer: null });
  const reminderTimerRef = useRef(null);
  const prevMidnightRef = useRef(false);

  const t = UI_COPY[lang];
  const isMidnightReached = nowMs >= MIDNIGHT_2027_WAT_MS;
  const isUnlocked = isMidnightReached || creatorPreview;

  // Keep URL synced with / and /admin for clean direct navigation
  const navigateTo = useCallback((nextView) => {
    setView(nextView);
    const targetPath = nextView === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  useEffect(() => {
    const onPop = () => {
      setView(window.location.pathname === '/admin' ? 'admin' : 'public');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Sync authoritative server time + existing preview session
  useEffect(() => {
    let active = true;
    fetchHealth().then((health) => {
      if (!active || !health) return;
      if (typeof health.nowMs === 'number') {
        setClockOffsetMs(health.nowMs - Date.now());
        setNowMs(health.nowMs);
      }
      if (health.creatorPreview) {
        setCreatorPreview(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // Supabase Auth session listener when configured
  useEffect(() => {
    if (!supabase) return undefined;
    supabase.auth.getSession().then(({ data }) => {
      setAdminSession(data?.session || null);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setAdminSession(session || null);
    });
    return () => sub?.subscription?.unsubscribe();
  }, []);

  useEffect(() => {
    if (!adminSession || !supabase) return undefined;

    let active = true;
    const refresh = async () => {
      try {
        const live = await fetchAdminData();
        if (active && live) {
          setStore((prev) => ({
            ...prev,
            baselineCounts: Object.fromEntries(
              Object.keys(prev.baselineCounts).map((key) => [key, 0])
            ),
            baselineReminders: 0,
            baselineReplies: 0,
            baselineReveals: 0,
            entries: live.entries,
            activities: live.activities,
            liveReplyCount: live.liveReplyCount,
            liveUnreadReplies: live.liveUnreadReplies,
          }));
        }
      } catch {
        if (active) {
          showToast(
            lang === 'fr'
              ? 'Impossible de charger les données Supabase.'
              : 'Unable to load Supabase data.',
            'gold'
          );
        }
      }
    };

    refresh();
    const channel = subscribeAdminData(() => {
      refresh();
    });
    return () => {
      active = false;
      if (channel) supabase.removeChannel(channel);
    };
  }, [adminSession, lang, showToast]);

  // Tick live clock using authoritative offset
  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now() + clockOffsetMs);
    }, 1000);
    return () => clearInterval(id);
  }, [clockOffsetMs]);

  useEffect(() => {
    if (isMidnightReached && !prevMidnightRef.current) {
      setBurstKey((k) => k + 1);
    }
    prevMidnightRef.current = isMidnightReached;
  }, [isMidnightReached]);

  useEffect(() => {
    const onStorage = () => setStore(loadStore());
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const showToast = useCallback((message, tone = 'emerald') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(id);
  }, [toast]);

  const handleSetReminder = useCallback(async () => {
    const who = activeName || nameInput;
    downloadMidnightICS(lang, who);
    setReminderArmed(true);
    setStore((prev) => recordReminder(prev, who, lang));
    registerEvent({ action: 'reminder', name: who, lang });

    const msLeft = MIDNIGHT_2027_WAT_MS - (Date.now() + clockOffsetMs);
    if ('Notification' in window && msLeft > 0) {
      try {
        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
        if (perm === 'granted') {
          clearTimeout(reminderTimerRef.current);
          reminderTimerRef.current = setTimeout(() => {
            new Notification(
              lang === 'fr' ? '🥂 Minuit 2027 !' : '🥂 Midnight 2027!',
              {
                body:
                  lang === 'fr'
                    ? 'Ton vœu personnalisé est désormais ouvert sur Vœux 2027.'
                    : 'Your personalized wish is now unlocked on Wishes 2027.',
              }
            );
          }, Math.min(msLeft, 2147483647));
        }
      } catch {
        // Ignore denied permission
      }
    }

    showToast(t.reminderToast, 'emerald');
  }, [activeName, nameInput, lang, clockOffsetMs, showToast, t.reminderToast]);

  const handleNameSubmit = (e) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) return;
    setActiveName(cleaned);
    setForcedTier(null);
    setStore((prev) => recordVisit(prev, cleaned, lang));
    registerEvent({ action: 'visit', name: cleaned, lang });
    showToast(
      lang === 'fr'
        ? `Enveloppe préparée pour ${cleaned}`
        : `Envelope prepared for ${cleaned}`,
      'gold'
    );
  };

  // Subtle 3-click lock badge trigger -> server-verified PIN modal
  const handleLockBadgeClick = () => {
    lockClicksRef.current.count += 1;
    clearTimeout(lockClicksRef.current.timer);
    lockClicksRef.current.timer = setTimeout(() => {
      lockClicksRef.current.count = 0;
    }, 900);

    if (lockClicksRef.current.count >= 3) {
      lockClicksRef.current.count = 0;
      if (creatorPreview) {
        clearPreviewSession();
        setCreatorPreview(false);
        setForcedTier(null);
      } else {
        setPendingAction('preview');
        setShowPinModal(true);
      }
    }
  };

  const handleToggleCreatorPreview = async () => {
    if (creatorPreview) {
      await clearPreviewSession();
      setCreatorPreview(false);
      setForcedTier(null);
      showToast(
        lang === 'fr' ? 'Aperçu créateur désactivé.' : 'Creator preview disabled.',
        'gold'
      );
      return;
    }
    setPendingAction('preview');
    setShowPinModal(true);
  };

  const handlePinSuccess = () => {
    setCreatorPreview(true);
    setBurstKey((k) => k + 1);
    if (pendingAction === 'admin') {
      navigateTo('admin');
    }
    setPendingAction(null);
    showToast(
      lang === 'fr' ? 'Mode Aperçu Créateur activé.' : 'Creator Preview Mode enabled.',
      'emerald'
    );
  };

  const handleReveal = useCallback(
    (tier) => {
      const who = activeName || SEGMENT_META[tier]?.sampleName;
      setStore((prev) => recordReveal(prev, who, lang, tier));
      registerEvent({ action: 'reveal', name: who, lang });
    },
    [activeName, lang]
  );

  const handleSubmitReply = useCallback(
    (message, tier) => {
      const who = activeName || SEGMENT_META[tier]?.sampleName;
      setStore((prev) => recordReply(prev, who, message, lang, tier));
      registerEvent({ action: 'reply', name: who, message, lang });
      showToast(t.replySuccess, 'emerald');
    },
    [activeName, lang, showToast, t.replySuccess]
  );

  const handlePreviewVisitorFromAdmin = (name, tier) => {
    if (!creatorPreview) {
      setPendingAction('preview');
      setShowPinModal(true);
      return;
    }
    setActiveName(name);
    setNameInput(name);
    setForcedTier(tier);
    navigateTo('public');
    setBurstKey((k) => k + 1);
  };

  const handleResetDemo = () => {
    setStore(resetStore());
    showToast(
      lang === 'fr' ? 'Données de démonstration réinitialisées.' : 'Demo data reset.',
      'gold'
    );
  };

  const handleToggleReplyRead = async (entryId) => {
    const entry = store.entries.find((item) => item.id === entryId);
    if (!entry) return;
    if (entry.replyId) {
      try {
        await setReplyRead(entry.replyId, !entry.replyRead);
      } catch {
        showToast(
          lang === 'fr'
            ? 'Impossible de mettre à jour la réponse.'
            : 'Could not update the reply.',
          'gold'
        );
        return;
      }
    }
    setStore((prev) => {
      const next = toggleReplyRead(prev, entryId);
      if (typeof prev.liveUnreadReplies !== 'number') return next;
      return {
        ...next,
        liveUnreadReplies: prev.liveUnreadReplies + (entry.replyRead ? 1 : -1),
      };
    });
  };

  const handleAdminSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setAdminSession(null);
  };

  const requiresAdminAuth = SUPABASE_CONFIG.enabled && !adminSession;

  return (
    <div className="min-h-screen relative overflow-x-hidden flex flex-col">
      <NuitDoreeCanvas burstKey={burstKey} celebrated={isUnlocked} />

      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/15 bg-[#070B14]/78 backdrop-blur-xl">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen((v) => !v)}
              aria-expanded={drawerOpen}
              aria-label="Menu"
              className="min-w-[44px] min-h-[44px] -ml-1.5 rounded-xl flex items-center justify-center text-[#F5F0E6]/85 hover:text-[#F3E5AB] hover:bg-white/5 transition cursor-pointer shrink-0"
            >
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <h1 className="font-sans text-sm sm:text-lg lg:text-xl font-medium tracking-tight text-[#F5F0E6] truncate">
              {view === 'admin' ? t.adminTitle : `${t.brand} — Nuit Dorée`}
            </h1>
          </div>

          <div className="hidden md:flex shrink-0">
            <CountdownPill nowMs={nowMs} lang={lang} />
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageToggle lang={lang} onChange={setLang} compact />

            {view === 'admin' && adminSession && (
              <button
                type="button"
                onClick={handleAdminSignOut}
                title={t.adminSignOut}
                aria-label={t.adminSignOut}
                className="min-w-[40px] min-h-[40px] rounded-full border border-white/15 bg-white/5 text-[#94A3B8] hover:text-[#F5F0E6] flex items-center justify-center transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              role="switch"
              aria-checked={creatorPreview}
              onClick={handleToggleCreatorPreview}
              className="hidden sm:inline-flex items-center gap-2.5 h-10 pl-3.5 pr-1.5 rounded-full border border-[#D4AF37]/30 bg-[#0D1322]/85 hover:border-[#F3E5AB]/55 transition cursor-pointer"
            >
              <span className="text-xs font-medium text-[#F5F0E6]/90 whitespace-nowrap">
                {t.previewMode}
              </span>
              <span
                className={`relative w-11 h-7 rounded-full p-0.5 transition-colors duration-300 ${
                  creatorPreview
                    ? 'bg-emerald-500/35 border border-emerald-400/50'
                    : 'bg-white/10 border border-white/15'
                }`}
              >
                <span
                  className={`block w-5.5 h-5.5 rounded-full transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                    creatorPreview
                      ? 'translate-x-4 bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.8)]'
                      : 'translate-x-0 bg-[#94A3B8]'
                  }`}
                />
              </span>
            </button>
          </div>
        </div>

        <div className="md:hidden px-3.5 pb-2.5 flex items-center justify-between gap-2">
          <CountdownPill nowMs={nowMs} lang={lang} />
          <button
            type="button"
            onClick={() => navigateTo(view === 'public' ? 'admin' : 'public')}
            className="min-h-[36px] px-3 rounded-full border border-[#D4AF37]/30 bg-[#0D1322]/85 text-[11px] font-medium text-[#F3E5AB] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            {view === 'public' ? (
              <>
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Admin</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t.publicNav}</span>
              </>
            )}
          </button>
        </div>

        {drawerOpen && (
          <nav
            aria-label="Navigation principale"
            className="border-t border-[#D4AF37]/15 bg-[#070B14]/95 backdrop-blur-xl animate-fade-up"
          >
            <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigateTo('public');
                    setDrawerOpen(false);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border transition cursor-pointer ${
                    view === 'public'
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent'
                      : 'border-[#D4AF37]/25 bg-white/[0.03] text-[#F5F0E6] hover:border-[#F3E5AB]/55'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{t.publicNav}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigateTo('admin');
                    setDrawerOpen(false);
                  }}
                  className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border transition cursor-pointer ${
                    view === 'admin'
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent'
                      : 'border-[#D4AF37]/25 bg-white/[0.03] text-[#F5F0E6] hover:border-[#F3E5AB]/55'
                  }`}
                >
                  <LayoutDashboard className="w-4 h-4" />
                  <span>{t.adminNav}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  handleToggleCreatorPreview();
                  setDrawerOpen(false);
                }}
                className={`min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border transition cursor-pointer ${
                  creatorPreview
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/15 bg-white/[0.03] text-[#94A3B8] hover:text-[#F5F0E6]'
                }`}
              >
                {creatorPreview ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>{t.previewMode}</span>
              </button>
            </div>
          </nav>
        )}
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-7 sm:py-10">
        {view === 'admin' ? (
          requiresAdminAuth ? (
            <AdminAuthGate lang={lang} onSignedIn={setAdminSession} />
          ) : (
            <Suspense
              fallback={
                <div className="py-16 text-center text-sm text-[#94A3B8]">Chargement...</div>
              }
            >
              <AdminDashboard
                store={store}
                lang={lang}
                nowMs={nowMs}
                isMidnightReached={isMidnightReached}
                creatorPreview={creatorPreview}
                onToggleRead={handleToggleReplyRead}
                onResetDemo={SUPABASE_CONFIG.enabled ? null : handleResetDemo}
                onPreviewVisitor={handlePreviewVisitorFromAdmin}
              />
            </Suspense>
          )
        ) : (
          <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 animate-fade-up">
              <button
                type="button"
                onClick={handleLockBadgeClick}
                title="Midnight Lock"
                className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-xs font-medium transition cursor-pointer ${
                  isUnlocked
                    ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-[#D4AF37]/30 bg-[#0D1322]/75 text-[#F3E5AB] hover:border-[#F3E5AB]/60'
                }`}
              >
                {isUnlocked ? (
                  <Unlock className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>
                  {creatorPreview
                    ? t.previewShort
                    : isMidnightReached
                    ? '2027 WAT'
                    : '00:00 WAT Lock'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className="min-h-[40px] hidden sm:inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[#D4AF37]/25 bg-[#0D1322]/75 text-xs font-medium text-[#94A3B8] hover:text-[#F3E5AB] hover:border-[#D4AF37]/50 transition cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>{t.adminNav}</span>
              </button>
            </div>

            <header className="text-center space-y-3 animate-fade-up stagger-1">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F3E5AB] text-[11px] font-semibold uppercase tracking-[0.22em]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{t.heroBadge}</span>
              </div>

              <h2 className="font-serif text-5xl sm:text-6xl md:text-7xl font-semibold tracking-tight text-gold-gradient leading-[1.05]">
                {t.heroTitle}
              </h2>

              <p className="text-sm sm:text-base text-[#94A3B8] max-w-lg mx-auto leading-relaxed">
                {t.heroSubtitle}
              </p>
            </header>

            <form
              onSubmit={handleNameSubmit}
              className="glass-card rounded-2xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2.5 animate-fade-up stagger-2"
            >
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={t.namePlaceholder}
                aria-label={t.namePlaceholder}
                className="flex-1 min-h-[46px] bg-transparent px-4 text-sm sm:text-base text-[#F5F0E6] placeholder:text-[#94A3B8]/70 focus:outline-none"
              />
              <button
                type="submit"
                className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm hover:brightness-110 transition cursor-pointer shrink-0 shadow-[0_6px_22px_-6px_rgba(212,175,55,0.45)]"
              >
                {t.nameCta}
              </button>
            </form>

            {activeName && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#94A3B8] -mt-3">
                <span>
                  {t.nameRegistered}{' '}
                  <strong className="text-[#F3E5AB] font-semibold">{activeName}</strong>
                </span>
                {creatorPreview && forcedTier && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${
                      SEGMENT_META[forcedTier].badgeClass
                    }`}
                  >
                    {SEGMENT_META[forcedTier].label[lang]}
                  </span>
                )}
              </div>
            )}

            {!isUnlocked ? (
              <Countdown
                nowMs={nowMs}
                lang={lang}
                reminderArmed={reminderArmed}
                onSetReminder={handleSetReminder}
              />
            ) : (
              <SegmentReveal
                lang={lang}
                visitorName={activeName}
                forcedTier={forcedTier}
                onSelectForcedTier={(tier) => setForcedTier(tier)}
                creatorPreview={creatorPreview}
                onReveal={handleReveal}
                onTriggerBurst={() => setBurstKey((k) => k + 1)}
                onSubmitReply={handleSubmitReply}
                reminderArmed={reminderArmed}
                onSetReminder={handleSetReminder}
                onServerLocked={() => setCreatorPreview(false)}
              />
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] py-5 px-4 text-center text-xs text-[#94A3B8]">
        <p>{t.signatureNote}</p>
      </footer>

      <PinModal
        open={showPinModal}
        lang={lang}
        onClose={() => {
          setShowPinModal(false);
          setPendingAction(null);
        }}
        onSuccess={handlePinSuccess}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl inline-flex items-center gap-2.5 text-sm font-medium max-w-[calc(100vw-2rem)] animate-toast-in ${
            toast.tone === 'emerald'
              ? 'bg-[#091A16]/90 border-emerald-400/45 text-emerald-200'
              : 'bg-[#17130A]/90 border-[#D4AF37]/45 text-[#F3E5AB]'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
