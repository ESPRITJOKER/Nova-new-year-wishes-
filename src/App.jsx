import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Lock, LogOut, Menu, Sparkles, Unlock, X } from 'lucide-react';
import { MIDNIGHT_2027_WAT_MS, SEGMENT_META, UI_COPY, normalizeName } from './data/wishes.js';
import { downloadMidnightICS } from './utils/ics.js';
import { fetchWish, getSyncedNowMs, onClockSync, syncServerClock } from './lib/api.js';
import { supabase, SUPABASE_ENABLED } from './lib/supabase.js';
import { buildAdminData } from './lib/admin-data.js';
import NuitDoreeCanvas from './components/NuitDoreeCanvas.jsx';
import LanguageToggle from './components/LanguageToggle.jsx';
import Countdown, { CountdownPill } from './components/Countdown.jsx';
import SegmentReveal from './components/SegmentReveal.jsx';
import AdminDashboard from './components/AdminDashboard.jsx';
import PinModal from './components/PinModal.jsx';

function getViewFromPath() {
  if (typeof window === 'undefined') return 'public';
  return window.location.pathname.startsWith('/admin') ? 'admin' : 'public';
}

function navigateView(nextView) {
  if (typeof window === 'undefined') return;
  const path = nextView === 'admin' ? '/admin' : `/${window.location.search || ''}`;
  if (`${window.location.pathname}${window.location.search}` !== path) window.history.pushState({}, '', path);
}

function toNormalized(raw) {
  const trimmed = String(raw || '').trim();
  const norm = normalizeName(trimmed) || trimmed.toLowerCase();
  return norm.slice(0, 120);
}

// --- Storage keys & safe WebView/private-mode helpers ---
const NAME_STORAGE_KEY = 'nova_wish_name';
const LANG_STORAGE_KEY = 'nova_wish_lang';
const REMINDER_STORAGE_KEY = 'nova_reminder_armed';
const DEDUPE_STORAGE_KEY = 'nova_last_submission';
const NOTIFY_FIRED_KEY = 'nova_notified_midnight_2027';
const DEDUPE_WINDOW_MS = 10 * 60 * 1000; // 10 min
const NOTIFY_CATCHUP_WINDOW_MS = 2 * 60 * 60 * 1000; // 2h after midnight

let memLastSubmission = { norm: '', at: 0 };

function safeGetStorage(kind, key) {
  try {
    if (typeof window === 'undefined') return null;
    const store = window[kind];
    return store ? store.getItem(key) : null;
  } catch {
    return null;
  }
}

function safeSetStorage(kind, key, value) {
  try {
    if (typeof window === 'undefined') return;
    const store = window[kind];
    if (!store) return;
    if (value === null || value === undefined) store.removeItem(key);
    else store.setItem(key, value);
  } catch {}
}

function getNameFromUrl() {
  if (typeof window === 'undefined') return '';
  try {
    return (new URLSearchParams(window.location.search).get('name') || '').trim().slice(0, 80);
  } catch {
    return '';
  }
}

function syncUrlName(name) {
  if (typeof window === 'undefined') return;
  if (window.location.pathname.startsWith('/admin')) return;
  try {
    const url = new URL(window.location.href);
    if (name) url.searchParams.set('name', name);
    else url.searchParams.delete('name');
    const next = `${url.pathname}${url.search}${url.hash}`;
    if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== next) {
      window.history.replaceState({}, '', next);
    }
  } catch {}
}

function buildLetterLink(name) {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin || '';
  const clean = String(name || '').trim();
  return clean ? `${origin}/?name=${encodeURIComponent(clean)}` : `${origin}/`;
}

function readInitialName() {
  const fromUrl = getNameFromUrl();
  if (fromUrl) return fromUrl;
  return (safeGetStorage('localStorage', NAME_STORAGE_KEY) || '').trim().slice(0, 80);
}

function readInitialLang() {
  const saved = safeGetStorage('localStorage', LANG_STORAGE_KEY);
  return saved === 'en' || saved === 'fr' ? saved : 'fr';
}

function readInitialReminderArmed() {
  return safeGetStorage('localStorage', REMINDER_STORAGE_KEY) === '1';
}

function hasNotificationFired() {
  return safeGetStorage('localStorage', NOTIFY_FIRED_KEY) === '1';
}

function shouldRecordSubmission(norm) {
  const now = Date.now();
  if (memLastSubmission.norm === norm && now - memLastSubmission.at < DEDUPE_WINDOW_MS) return false;
  const raw = safeGetStorage('localStorage', DEDUPE_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.norm === norm && now - Number(parsed.at || 0) < DEDUPE_WINDOW_MS) return false;
    } catch {}
  }
  const stamp = { norm, at: now };
  memLastSubmission = stamp;
  safeSetStorage('localStorage', DEDUPE_STORAGE_KEY, JSON.stringify(stamp));
  return true;
}

function clearDedupeStamp(norm) {
  if (memLastSubmission.norm === norm) memLastSubmission = { norm: '', at: 0 };
  const raw = safeGetStorage('localStorage', DEDUPE_STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.norm === norm) safeSetStorage('localStorage', DEDUPE_STORAGE_KEY, null);
    } catch {}
  }
}

async function resolveVisitorTier(name, lang, pin = '') {
  let tier = 'default';
  let norm = toNormalized(name);
  try {
    const res = await fetchWish({ name, lang, pin });
    if (res?.tier && SEGMENT_META[res.tier]) tier = res.tier;
    if (res?.normalized && res.normalized.trim()) norm = res.normalized.slice(0, 120);
  } catch {
    // Fallback to default tier if API unreachable; wish fetch itself is required to open.
  }
  return { tier, norm };
}

function fireMidnightBrowserNotification(langCode) {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  if (hasNotificationFired()) return false;
  const title = langCode === 'fr' ? '🥂 La lettre de Nova est ouverte !' : '🥂 Nova’s letter is open!';
  const body = langCode === 'fr'
    ? 'Il est minuit — viens lire le mot que Nova t’a écrit.'
    : 'It’s midnight — come read the note Nova wrote for you.';
  try {
    new Notification(title, { body, tag: 'nova-midnight-2027' });
    safeSetStorage('localStorage', NOTIFY_FIRED_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export default function App() {
  const [lang, setLang] = useState(readInitialLang);
  const [view, setView] = useState(getViewFromPath);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const [nowMs, setNowMs] = useState(() => getSyncedNowMs());
  const [creatorPreview, setCreatorPreview] = useState(false);
  const [creatorPin, setCreatorPin] = useState('');
  const [showPinModal, setShowPinModal] = useState(false);
  const [pendingAction, setPendingAction] = useState(null); // 'preview' | 'previewTarget' | null

  const [initialName] = useState(readInitialName);
  const [nameInput, setNameInput] = useState(initialName);
  const [activeName, setActiveName] = useState(initialName);
  const [activeTier, setActiveTier] = useState('default');
  const [forcedTier, setForcedTier] = useState(null);
  const [reminderArmed, setReminderArmed] = useState(readInitialReminderArmed);

  const [burstKey, setBurstKey] = useState(0);
  const [toast, setToast] = useState(null);

  // Real Supabase-backed admin data (no localStorage, no demo seeds)
  const [entries, setEntries] = useState([]);
  const [activities, setActivities] = useState([]);
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminError, setAdminError] = useState('');

  // Supabase Auth
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(!SUPABASE_ENABLED);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const lockClicksRef = useRef({ count: 0, timer: null });
  const reminderTimerRef = useRef(null);
  const refreshTimerRef = useRef(null);
  const pendingPreviewTargetRef = useRef(null);
  const prevMidnightRef = useRef(nowMs >= MIDNIGHT_2027_WAT_MS);
  const nameInputRef = useRef(nameInput);
  const activeNameRef = useRef(activeName);
  const langRef = useRef(lang);
  const viewRef = useRef(view);
  const creatorPinRef = useRef(creatorPin);
  const creatorPreviewRef = useRef(creatorPreview);
  const reminderArmedRef = useRef(reminderArmed);
  const nameRequestSeqRef = useRef(0);
  const applyVisitorNameRef = useRef(null);

  // Keep latest-value refs fresh for timers, wake handlers and effects
  nameInputRef.current = nameInput;
  activeNameRef.current = activeName;
  langRef.current = lang;
  viewRef.current = view;
  creatorPinRef.current = creatorPin;
  creatorPreviewRef.current = creatorPreview;
  reminderArmedRef.current = reminderArmed;

  const t = UI_COPY[lang];
  const isMidnightReached = nowMs >= MIDNIGHT_2027_WAT_MS;
  const isUnlocked = isMidnightReached || creatorPreview;

  const handleLangChange = useCallback((next) => {
    const l = next === 'en' ? 'en' : 'fr';
    setLang(l);
    langRef.current = l;
    safeSetStorage('localStorage', LANG_STORAGE_KEY, l);
  }, []);

  const handleTriggerBurst = useCallback(() => setBurstKey((k) => k + 1), []);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  // Re-arm browser notification timer (no permission prompt) and fire catch-up if needed
  const rearmReminderTimer = useCallback(() => {
    clearTimeout(reminderTimerRef.current);
    reminderTimerRef.current = null;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;
    if (!reminderArmedRef.current) return;

    const tick = () => {
      const nowSynced = getSyncedNowMs();
      const msLeft = MIDNIGHT_2027_WAT_MS - nowSynced;
      if (msLeft > 0) {
        reminderTimerRef.current = setTimeout(tick, Math.min(msLeft, 2147483647));
        return;
      }
      if (nowSynced - MIDNIGHT_2027_WAT_MS <= NOTIFY_CATCHUP_WINDOW_MS) {
        fireMidnightBrowserNotification(langRef.current);
      }
    };
    tick();
  }, []);

  // Synced clock loop + server clock sync + wake/visibility listeners
  useEffect(() => {
    setNowMs(getSyncedNowMs());
    syncServerClock(true).then(() => setNowMs(getSyncedNowMs()));
    rearmReminderTimer();

    const id = setInterval(() => setNowMs(getSyncedNowMs()), 1000);
    const fiveMinId = setInterval(() => { syncServerClock(true); }, 5 * 60 * 1000);
    const unsubClock = onClockSync(() => setNowMs(getSyncedNowMs()));

    const onWake = () => {
      setNowMs(getSyncedNowMs());
      rearmReminderTimer();
      syncServerClock(false).then(() => setNowMs(getSyncedNowMs()));
    };
    const onVisibility = () => {
      if (!document.visibilityState || document.visibilityState === 'visible') onWake();
    };

    window.addEventListener('focus', onWake);
    window.addEventListener('pageshow', onWake);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(id);
      clearInterval(fiveMinId);
      clearTimeout(reminderTimerRef.current);
      clearTimeout(lockClicksRef.current.timer);
      clearTimeout(refreshTimerRef.current);
      unsubClock();
      window.removeEventListener('focus', onWake);
      window.removeEventListener('pageshow', onWake);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [rearmReminderTimer]);

  useEffect(() => {
    const onPop = () => {
      setView(getViewFromPath());
      setDrawerOpen(false);
      const urlName = getNameFromUrl();
      if (urlName) applyVisitorNameRef.current?.(urlName, { recordSubmission: false, showToast: false, updateUrl: false });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Midnight transition: fireworks + auto-promote any typed-but-unsubmitted name
  useEffect(() => {
    if (isMidnightReached && !prevMidnightRef.current) {
      setBurstKey((k) => k + 1);
      if (!activeNameRef.current) {
        const typed = nameInputRef.current.trim();
        if (typed) applyVisitorNameRef.current?.(typed, { recordSubmission: true, showToast: true });
      }
    }
    prevMidnightRef.current = isMidnightReached;
  }, [isMidnightReached]);

  // Supabase Auth session lifecycle
  useEffect(() => {
    if (!SUPABASE_ENABLED || !supabase) { setAuthReady(true); return undefined; }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session || null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      setSession(newSession || null);
      setAuthReady(true);
    });
    return () => { mounted = false; sub?.subscription?.unsubscribe?.(); };
  }, []);

  const showToast = useCallback((message, tone = 'emerald') => setToast({ id: Date.now(), message, tone }), []);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(id);
  }, [toast]);

  const refreshAdminData = useCallback(async (showSpinner = false) => {
    if (!SUPABASE_ENABLED || !supabase) return;
    if (showSpinner) setAdminLoading(true);
    try {
      const [subsRes, repsRes] = await Promise.all([
        supabase.from('submissions').select('*').order('created_at', { ascending: false }).limit(1000),
        supabase.from('replies').select('*').order('created_at', { ascending: false }).limit(1000),
      ]);
      if (subsRes.error || repsRes.error) {
        setAdminError(t.loginError);
        return;
      }
      const data = buildAdminData(subsRes.data || [], repsRes.data || []);
      setEntries(data.entries);
      setActivities(data.activities);
      setAdminError('');
    } catch {
      setAdminError(t.replyError);
    } finally {
      if (showSpinner) setAdminLoading(false);
    }
  }, [t.loginError, t.replyError]);

  // Load admin data + Realtime subscriptions on protected /admin route
  useEffect(() => {
    if (view !== 'admin' || !session || !SUPABASE_ENABLED || !supabase) return undefined;
    refreshAdminData(true);

    const scheduleRefresh = () => {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = setTimeout(() => refreshAdminData(false), 250);
    };

    const channel = supabase
      .channel('admin-live-dashboard')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions' }, scheduleRefresh)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'replies' }, scheduleRefresh)
      .subscribe();

    return () => {
      clearTimeout(refreshTimerRef.current);
      supabase.removeChannel(channel);
    };
  }, [session, view, refreshAdminData]);

  const persistVisitorSubmission = useCallback(async (cleaned, tier, norm, { reminderEnabled = false } = {}) => {
    if (!supabase || !cleaned || !norm) return;
    const langCode = langRef.current === 'fr' ? 'FR' : 'EN';
    const canInsert = shouldRecordSubmission(norm); // dedupe BEFORE any await/network insert
    try {
      if (canInsert) {
        const { error } = await supabase.from('submissions').insert({
          typed_name: cleaned,
          normalized_name: norm,
          matched_tier: tier || 'default',
          language: langCode,
          reminder_enabled: Boolean(reminderEnabled),
        });
        if (error) {
          console.warn('Submission insert warning:', error.message);
          clearDedupeStamp(norm);
        }
      } else if (reminderEnabled) {
        await supabase.rpc('mark_submission_reminder', { p_normalized_name: norm });
      }
    } catch (err) {
      console.warn('Submission persistence warning:', err);
      if (canInsert) clearDedupeStamp(norm);
    }
  }, []);

  // Shared helper for manual submit, initial URL/storage restore, popstate and midnight auto-promotion
  const applyVisitorName = useCallback(async (raw, {
    recordSubmission: doRecord = true,
    showToast: doToast = true,
    updateUrl = true,
    persist = true,
  } = {}) => {
    const cleaned = String(raw || '').trim().slice(0, 80);
    if (!cleaned) return;
    const seq = ++nameRequestSeqRef.current;
    setActiveName(cleaned);
    activeNameRef.current = cleaned;
    setNameInput(cleaned);
    nameInputRef.current = cleaned;
    setForcedTier(null);

    if (persist) safeSetStorage('localStorage', NAME_STORAGE_KEY, cleaned);
    if (updateUrl && viewRef.current === 'public') syncUrlName(cleaned);

    const langSnapshot = langRef.current;
    const pin = creatorPreviewRef.current ? creatorPinRef.current : '';
    const { tier, norm } = await resolveVisitorTier(cleaned, langSnapshot, pin);

    if (seq === nameRequestSeqRef.current) setActiveTier(tier);
    if (doRecord) {
      await persistVisitorSubmission(cleaned, tier, norm, { reminderEnabled: reminderArmedRef.current });
    }
    if (doToast && seq === nameRequestSeqRef.current) {
      showToast(langSnapshot === 'fr' ? `La lettre de Nova t’attend, ${cleaned}` : `Nova’s letter is waiting for you, ${cleaned}`, 'gold');
    }
  }, [persistVisitorSubmission, showToast]);

  applyVisitorNameRef.current = applyVisitorName;

  // On mount: restore initial name tier (+ record submission if opened via explicit ?name= link)
  useEffect(() => {
    if (!initialName) return;
    const fromUrl = Boolean(getNameFromUrl());
    applyVisitorNameRef.current?.(initialName, {
      recordSubmission: fromUrl,
      showToast: false,
      updateUrl: !fromUrl,
      persist: true,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSetReminder = useCallback(async () => {
    const rawName = (activeNameRef.current || nameInputRef.current || '').trim().slice(0, 80);
    const letterUrl = buildLetterLink(rawName);
    downloadMidnightICS(langRef.current, rawName, letterUrl);
    setReminderArmed(true);
    reminderArmedRef.current = true;
    safeSetStorage('localStorage', REMINDER_STORAGE_KEY, '1');

    if (rawName) {
      const cleaned = rawName;
      resolveVisitorTier(cleaned, langRef.current, creatorPreviewRef.current ? creatorPinRef.current : '')
        .then(({ tier, norm }) => {
          if (!activeNameRef.current && toNormalized(nameInputRef.current) === norm) setActiveTier(tier);
          return persistVisitorSubmission(cleaned, tier, norm, { reminderEnabled: true });
        })
        .catch((err) => console.warn('Reminder persistence warning:', err));
    }

    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const msLeft = MIDNIGHT_2027_WAT_MS - getSyncedNowMs();
        let perm = Notification.permission;
        if (perm !== 'granted' && msLeft > 0) {
          perm = await Notification.requestPermission();
        }
        if (perm === 'granted') rearmReminderTimer();
      } catch {}
    }

    showToast(t.reminderToast, 'emerald');
  }, [persistVisitorSubmission, rearmReminderTimer, showToast, t.reminderToast]);

  const handleNameSubmit = async (e) => {
    e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 80);
    if (!cleaned) return;
    applyVisitorName(cleaned, { recordSubmission: true, showToast: true, updateUrl: true, persist: true });
  };

  const handleLockBadgeClick = () => {
    lockClicksRef.current.count += 1;
    clearTimeout(lockClicksRef.current.timer);
    lockClicksRef.current.timer = setTimeout(() => { lockClicksRef.current.count = 0; }, 900);
    if (lockClicksRef.current.count >= 3) {
      lockClicksRef.current.count = 0;
      if (creatorPreview) {
        setCreatorPreview(false);
        setForcedTier(null);
        setCreatorPin('');
      } else {
        setPendingAction('preview');
        setShowPinModal(true);
      }
    }
  };

  const handleToggleCreatorPreview = () => {
    if (creatorPreview) {
      setCreatorPreview(false);
      setForcedTier(null);
      setCreatorPin('');
      showToast(lang === 'fr' ? 'Aperçu créateur désactivé.' : 'Creator preview disabled.', 'gold');
      return;
    }
    setPendingAction('preview');
    setShowPinModal(true);
  };

  const applyVisitorPreview = (name, tier) => {
    setActiveName(name);
    activeNameRef.current = name;
    setNameInput(name);
    nameInputRef.current = name;
    setForcedTier(tier || 'default');
    setActiveTier(tier || 'default');
    setView('public');
    navigateView('public');
    if (name) syncUrlName(name);
    setBurstKey((k) => k + 1);
  };

  const handlePinSuccess = (pin) => {
    setCreatorPin(pin);
    setCreatorPreview(true);
    setBurstKey((k) => k + 1);
    if (pendingAction === 'previewTarget' && pendingPreviewTargetRef.current) {
      const target = pendingPreviewTargetRef.current;
      applyVisitorPreview(target.name, target.tier);
    }
    pendingPreviewTargetRef.current = null;
    setPendingAction(null);
    showToast(lang === 'fr' ? 'Mode Aperçu Créateur activé.' : 'Creator Preview Mode enabled.', 'emerald');
  };

  const handleReveal = useCallback((tier) => {
    const revealedTier = tier || activeTier;
    setActiveTier(revealedTier);
    if (supabase && activeName) {
      const norm = toNormalized(activeName);
      supabase.rpc('mark_submission_revealed', { p_normalized_name: norm }).then(({ error }) => {
        if (error) console.warn('Reveal RPC warning:', error.message);
      });
    }
  }, [activeName, activeTier]);

  const handleSubmitReply = useCallback(async (message, _tier) => {
    if (!supabase) {
      showToast(t.replyError, 'gold');
      return { ok: false };
    }
    const senderName = (activeName || (lang === 'fr' ? 'Anonyme' : 'Anonymous')).slice(0, 80);
    const norm = activeName ? toNormalized(activeName) : null;
    const langCode = lang === 'fr' ? 'FR' : 'EN';
    const cleanMsg = String(message || '').trim().slice(0, 1000);
    if (!cleanMsg) return { ok: false };

    try {
      const rpcRes = await supabase.rpc('submit_visitor_reply', {
        p_sender_name: senderName,
        p_message: cleanMsg,
        p_language: langCode,
        p_normalized_name: norm,
      });
      if (!rpcRes.error) {
        showToast(t.replySuccess, 'emerald');
        return { ok: true };
      }
      // Fallback to direct INSERT-only grant on public.replies
      const directRes = await supabase.from('replies').insert({
        submission_id: null,
        sender_name: senderName,
        message: cleanMsg,
        language: langCode,
        is_read: false,
      });
      if (!directRes.error) {
        showToast(t.replySuccess, 'emerald');
        return { ok: true };
      }
      console.warn('Reply insert failed:', directRes.error.message);
    } catch (err) {
      console.warn('Reply insert error:', err);
    }
    showToast(t.replyError, 'gold');
    return { ok: false };
  }, [activeName, lang, showToast, t.replySuccess, t.replyError]);

  const handlePreviewVisitorFromAdmin = (name, tier) => {
    if (creatorPreview || getSyncedNowMs() >= MIDNIGHT_2027_WAT_MS) {
      applyVisitorPreview(name, tier);
      return;
    }
    // Never bypass midnight lock pre-midnight without PIN verification
    pendingPreviewTargetRef.current = { name, tier };
    setPendingAction('previewTarget');
    setShowPinModal(true);
  };

  const handleToggleRead = useCallback(async (replyId, nextRead) => {
    if (!supabase || !replyId) return;
    const { error } = await supabase.from('replies').update({ is_read: Boolean(nextRead) }).eq('id', replyId);
    if (!error) await refreshAdminData(false);
  }, [refreshAdminData]);

  const handleToggleEntryRead = useCallback(async (entry) => {
    if (!supabase || !entry) return;
    const ids = (entry.repliesList || []).map((r) => r.id);
    if (ids.length === 0) return;
    const nextRead = !entry.replyRead;
    const { error } = await supabase.from('replies').update({ is_read: nextRead }).in('id', ids);
    if (!error) await refreshAdminData(false);
  }, [refreshAdminData]);

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!supabase || loginLoading) return;
    setLoginLoading(true);
    setLoginError('');
    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail.trim(),
      password: loginPassword,
    });
    if (error) setLoginError(t.loginError);
    setLoginLoading(false);
  };

  const handleLogout = async () => {
    if (supabase) await supabase.auth.signOut();
    setSession(null);
    setEntries([]);
    setActivities([]);
  };

  return (
    <div className="min-h-screen relative overflow-x-hidden flex flex-col">
      <NuitDoreeCanvas burstKey={burstKey} celebrated={isUnlocked} />

      <header className="sticky top-0 z-30 border-b border-[#D4AF37]/15 bg-[#070B14]/78 backdrop-blur-xl">
        <div className="max-w-[1380px] mx-auto px-3.5 sm:px-6 h-16 sm:h-[72px] flex items-center justify-between gap-2.5 sm:gap-4">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button type="button" onClick={() => setDrawerOpen((v) => !v)} aria-expanded={drawerOpen} aria-label="Menu" className="min-w-[44px] min-h-[44px] -ml-1.5 rounded-xl flex items-center justify-center text-[#F5F0E6]/85 hover:text-[#F3E5AB] hover:bg-white/5 transition cursor-pointer shrink-0">
              {drawerOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <h1 className="font-serif text-base sm:text-xl lg:text-2xl font-semibold tracking-tight text-gold-gradient truncate">
              {view === 'admin' ? t.adminTitle : `${t.brand} · 2027`}
            </h1>
          </div>
          <div className="hidden md:flex shrink-0"><CountdownPill nowMs={nowMs} lang={lang} /></div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageToggle lang={lang} onChange={handleLangChange} compact />
            {creatorPreview && (
              <button type="button" role="switch" aria-checked={creatorPreview} onClick={handleToggleCreatorPreview} className="inline-flex items-center gap-2 h-10 px-3.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer">
                <Unlock className="w-3.5 h-3.5" />
                <span className="text-xs font-medium whitespace-nowrap">{t.previewShort}</span>
              </button>
            )}
          </div>
        </div>

        <div className="md:hidden px-3.5 pb-2.5 flex items-center justify-between gap-2">
          <CountdownPill nowMs={nowMs} lang={lang} />
          {view === 'admin' && (
            <button type="button" onClick={() => { setView('public'); navigateView('public'); }} className="min-h-[36px] px-3 rounded-full border border-[#D4AF37]/30 bg-[#0D1322]/85 text-[11px] font-medium text-[#F3E5AB] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
              <Sparkles className="w-3.5 h-3.5" /><span>{t.publicNav}</span>
            </button>
          )}
        </div>

        {drawerOpen && (
          <nav aria-label="Navigation" className="border-t border-[#D4AF37]/15 bg-[#070B14]/95 backdrop-blur-xl animate-fade-up">
            <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center gap-2">
              {view === 'admin' && (
                <button type="button" onClick={() => { setView('public'); navigateView('public'); setDrawerOpen(false); }} className="min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border transition cursor-pointer bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent">
                  <Sparkles className="w-4 h-4" /><span>{t.publicNav}</span>
                </button>
              )}
              {SUPABASE_ENABLED && session && (
                <button type="button" onClick={handleLogout} className="min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border border-white/15 bg-white/[0.03] text-[#94A3B8] hover:text-[#F5F0E6] transition cursor-pointer">
                  <LogOut className="w-4 h-4" /><span>{t.logout}</span>
                </button>
              )}
              {creatorPreview && (
                <button type="button" onClick={() => { handleToggleCreatorPreview(); setDrawerOpen(false); }} className="min-h-[44px] px-4 py-2 rounded-2xl text-sm font-medium inline-flex items-center gap-2 border transition cursor-pointer border-emerald-400/50 bg-emerald-500/15 text-emerald-300">
                  <Unlock className="w-4 h-4" /><span>{t.previewMode}</span>
                </button>
              )}
            </div>
          </nav>
        )}
      </header>

      <main className="relative z-10 flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-7 sm:py-10">
        {view === 'admin' ? (
          !SUPABASE_ENABLED ? (
            <div className="max-w-md mx-auto glass-card rounded-3xl p-6 sm:p-8 text-center space-y-3">
              <Lock className="w-8 h-8 text-[#F3E5AB] mx-auto" />
              <p className="text-sm text-[#F5F0E6]">{t.supabaseMissing}</p>
            </div>
          ) : !authReady ? (
            <div className="max-w-md mx-auto glass-card rounded-3xl p-8 text-center text-sm text-[#94A3B8]">{t.loading}</div>
          ) : !session ? (
            <div className="max-w-md mx-auto glass-card rounded-3xl p-6 sm:p-8 space-y-4 animate-fade-up">
              <div className="text-center space-y-2">
                <span className="w-11 h-11 mx-auto rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/35 flex items-center justify-center text-[#F3E5AB]">
                  <Lock className="w-5 h-5" />
                </span>
                <h2 className="font-serif text-2xl text-[#F5F0E6]">{t.loginTitle}</h2>
                <p className="text-sm text-[#94A3B8]">{t.loginDesc}</p>
              </div>
              <form onSubmit={handleLogin} className="space-y-3">
                <label className="block">
                  <span className="sr-only">{t.loginEmail}</span>
                  <input type="email" autoComplete="username" required value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder={t.loginEmail} aria-label={t.loginEmail} className="w-full min-h-[46px] rounded-2xl bg-[#050811]/90 border border-[#D4AF37]/20 px-4 text-sm text-[#F5F0E6] placeholder:text-[#94A3B8]/60 focus:border-[#F3E5AB]/70 focus:outline-none" />
                </label>
                <label className="block">
                  <span className="sr-only">{t.loginPassword}</span>
                  <input type="password" autoComplete="current-password" required value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder={t.loginPassword} aria-label={t.loginPassword} className="w-full min-h-[46px] rounded-2xl bg-[#050811]/90 border border-[#D4AF37]/20 px-4 text-sm text-[#F5F0E6] placeholder:text-[#94A3B8]/60 focus:border-[#F3E5AB]/70 focus:outline-none" />
                </label>
                {loginError && <p className="text-xs text-red-300" role="alert">{loginError}</p>}
                <button type="submit" disabled={loginLoading} className="w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm cursor-pointer disabled:opacity-70">{loginLoading ? t.loading : t.loginBtn}</button>
              </form>
            </div>
          ) : (
            <div className="space-y-4">
              {adminError && <p className="text-xs text-red-300 text-center">{adminError}</p>}
              <AdminDashboard
                entries={entries}
                activities={activities}
                lang={lang}
                nowMs={nowMs}
                isMidnightReached={isMidnightReached}
                creatorPreview={creatorPreview}
                onToggleRead={handleToggleRead}
                onToggleEntryRead={handleToggleEntryRead}
                onRefresh={() => refreshAdminData(true)}
                refreshing={adminLoading}
                onSignOut={handleLogout}
                onPreviewVisitor={handlePreviewVisitorFromAdmin}
              />
            </div>
          )
        ) : (
          <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8">
            <div className="flex items-center justify-center animate-fade-up">
              <button type="button" onClick={handleLockBadgeClick} title="Midnight" className={`min-h-[40px] inline-flex items-center gap-2 px-4 py-1.5 rounded-full border text-xs font-medium transition cursor-pointer ${isUnlocked ? 'border-emerald-400/40 bg-emerald-500/10 text-emerald-300' : 'border-[#D4AF37]/30 bg-[#0D1322]/75 text-[#F3E5AB] hover:border-[#F3E5AB]/60'}`}>
                {isUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                <span>{creatorPreview ? t.previewShort : isMidnightReached ? '2027 · WAT' : lang === 'fr' ? 'Scellé jusqu’à 00:00 WAT' : 'Sealed until 00:00 WAT'}</span>
              </button>
            </div>

            <header className="text-center space-y-4 animate-fade-up stagger-1">
              <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#D4AF37]/35 bg-[#D4AF37]/10 text-[#F3E5AB] text-[11px] font-semibold uppercase tracking-[0.22em]">
                <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" /><span>{t.heroBadge}</span>
              </div>
              <h2 className="font-serif text-4xl sm:text-5xl md:text-6xl font-semibold tracking-tight text-gold-gradient leading-[1.08]">{t.heroTitle}</h2>
              <p className="font-serif italic text-base sm:text-lg text-[#F5F0E6]/85 max-w-lg mx-auto leading-relaxed">{t.heroSubtitle}</p>
            </header>

            <form onSubmit={handleNameSubmit} className="glass-card rounded-2xl p-2 sm:p-2.5 flex flex-col sm:flex-row gap-2.5 animate-fade-up stagger-2">
              <input type="text" maxLength={80} value={nameInput} onChange={(e) => setNameInput(e.target.value)} placeholder={t.namePlaceholder} aria-label={t.namePlaceholder} className="flex-1 min-h-[46px] bg-transparent px-4 text-sm sm:text-base text-[#F5F0E6] placeholder:text-[#94A3B8]/70 focus:outline-none" />
              <button type="submit" className="min-h-[46px] px-6 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] font-semibold text-sm hover:brightness-110 transition cursor-pointer shrink-0 shadow-[0_6px_22px_-6px_rgba(212,175,55,0.45)]">{t.nameCta}</button>
            </form>

            {activeName && (
              <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#94A3B8] -mt-3">
                <span>{t.nameRegistered} <strong className="text-[#F3E5AB] font-semibold">{activeName}</strong></span>
                {creatorPreview && (
                  <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-medium ${(SEGMENT_META[forcedTier || activeTier] || SEGMENT_META.default).badgeClass}`}>
                    {(SEGMENT_META[forcedTier || activeTier] || SEGMENT_META.default).label[lang]}
                  </span>
                )}
              </div>
            )}

            {!isUnlocked ? (
              <Countdown nowMs={nowMs} lang={lang} reminderArmed={reminderArmed} onSetReminder={handleSetReminder} />
            ) : (
              <SegmentReveal
                key={activeName || 'anonymous'}
                lang={lang}
                visitorName={activeName}
                forcedTier={forcedTier}
                onSelectForcedTier={(tier) => { setForcedTier(tier); setActiveTier(tier); }}
                creatorPreview={creatorPreview}
                creatorPin={creatorPin}
                onReveal={handleReveal}
                onTriggerBurst={handleTriggerBurst}
                onSubmitReply={handleSubmitReply}
                reminderArmed={reminderArmed}
                onSetReminder={handleSetReminder}
              />
            )}
          </div>
        )}
      </main>

      <footer className="relative z-10 border-t border-white/[0.06] py-5 px-4 text-center text-xs text-[#94A3B8]">
        <p>{t.signatureNote}</p>
      </footer>

      <PinModal open={showPinModal} lang={lang} onClose={() => { setShowPinModal(false); setPendingAction(null); pendingPreviewTargetRef.current = null; }} onSuccess={handlePinSuccess} />

      {toast && (
        <div role="status" aria-live="polite" className={`fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl border backdrop-blur-xl shadow-2xl inline-flex items-center gap-2.5 text-sm font-medium max-w-[calc(100vw-2rem)] animate-toast-in ${toast.tone === 'emerald' ? 'bg-[#091A16]/90 border-emerald-400/45 text-emerald-200' : 'bg-[#17130A]/90 border-[#D4AF37]/45 text-[#F3E5AB]'}`}>
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="truncate">{toast.message}</span>
        </div>
      )}
    </div>
  );
}
