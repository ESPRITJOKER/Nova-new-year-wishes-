import { SEGMENT_KEYS, normalizeName } from './wishes.js';

const STORAGE_KEY = 'voeux_2027_nuit_doree_store_v1';

/**
 * Curated demo baseline matching the Nuit Dorée admin mockup:
 * 148 unique visitors, 64 reminders, 0 reveals, 19 replies (3 unread).
 * Live visitor interactions increment local state immediately; when Supabase
 * is connected in /admin, real PostgreSQL rows are loaded instead.
 */
function buildInitialState() {
  const now = Date.now();
  const min = 60 * 1000;

  return {
    baselineCounts: {
      love: 42,
      best_friend: 28,
      mentor: 19,
      bro: 12,
      growth: 11,
      flirt: 16,
      absence: 9,
      default: 11,
    },
    baselineReminders: 59,
    baselineReplies: 15,
    baselineReveals: 0,

    entries: [
      {
        id: 'seed-gloria',
        name: 'Gloria / Zey',
        normalized: 'gloria zey',
        tier: 'love',
        lang: 'fr',
        status: 'locked',
        reminder: true,
        replied: true,
        replyText: 'Hâte de lire ton message à minuit mon cœur ✨❤️',
        replyRead: false,
        initials: 'GZ',
        updatedAt: now - 3 * min,
      },
      {
        id: 'seed-andy',
        name: 'Andy (Mentor)',
        normalized: 'andy',
        tier: 'mentor',
        lang: 'fr',
        status: 'locked',
        reminder: true,
        replied: true,
        replyText: 'Belle initiative. Que 2027 soit une année d’excellence.',
        replyRead: false,
        initials: 'AM',
        updatedAt: now - 9 * min,
      },
      {
        id: 'seed-lorna',
        name: 'Lorna (Chine)',
        normalized: 'lorna',
        tier: 'growth',
        lang: 'fr',
        status: 'locked',
        reminder: true,
        replied: false,
        replyText: '',
        replyRead: true,
        initials: 'LR',
        updatedAt: now - 14 * min,
      },
      {
        id: 'seed-franky',
        name: 'Franky',
        normalized: 'franky',
        tier: 'bro',
        lang: 'en',
        status: 'locked',
        reminder: false,
        replied: true,
        replyText: 'Locked in for midnight bro! Let’s run 2027 🔥',
        replyRead: false,
        initials: 'FR',
        updatedAt: now - 21 * min,
      },
      {
        id: 'seed-abibie',
        name: 'Abibie',
        normalized: 'abibie',
        tier: 'best_friend',
        lang: 'fr',
        status: 'locked',
        reminder: true,
        replied: false,
        replyText: '',
        replyRead: true,
        initials: 'AB',
        updatedAt: now - 34 * min,
      },
      {
        id: 'seed-catherine',
        name: 'Catherine',
        normalized: 'catherine',
        tier: 'absence',
        lang: 'fr',
        status: 'locked',
        reminder: false,
        replied: true,
        replyText: 'Merci d’avoir pensé à moi, ça touche beaucoup 🤍',
        replyRead: true,
        initials: 'CA',
        updatedAt: now - 48 * min,
      },
      {
        id: 'seed-mia',
        name: 'Mia',
        normalized: 'mia',
        tier: 'flirt',
        lang: 'en',
        status: 'locked',
        reminder: true,
        replied: false,
        replyText: '',
        replyRead: true,
        initials: 'MI',
        updatedAt: now - 63 * min,
      },
      {
        id: 'seed-guest',
        name: 'Karine M.',
        normalized: 'karine m',
        tier: 'default',
        lang: 'fr',
        status: 'locked',
        reminder: false,
        replied: false,
        replyText: '',
        replyRead: true,
        initials: 'KM',
        updatedAt: now - 92 * min,
      },
    ],

    activities: [
      {
        id: 'act-1',
        actor: 'Gloria / Zey',
        initials: 'GZ',
        tone: 'gold',
        kind: 'countdown',
        text: { fr: 'Compte à rebours actif', en: 'Countdown active' },
        createdAt: now - 2 * min,
      },
      {
        id: 'act-2',
        actor: 'Andy (Mentor)',
        initials: 'AM',
        tone: 'emerald',
        kind: 'reminder',
        text: { fr: 'Rappel .ics créé', en: '.ics reminder created' },
        createdAt: now - 7 * min,
      },
      {
        id: 'act-3',
        actor: 'Lorna (Chine)',
        initials: 'LR',
        tone: 'emerald',
        kind: 'lang',
        text: { fr: 'Langue FR choisie', en: 'FR language selected' },
        createdAt: now - 14 * min,
      },
      {
        id: 'act-4',
        actor: 'Franky',
        initials: 'FR',
        tone: 'muted',
        kind: 'waiting',
        text: { fr: 'En attente de minuit', en: 'Waiting for midnight' },
        createdAt: now - 21 * min,
      },
    ],
  };
}

function getInitials(name) {
  const parts = (name || '')
    .replace(/[^a-zA-ZÀ-ÿ\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'V7';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return buildInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.entries)) return buildInitialState();
    return parsed;
  } catch {
    return buildInitialState();
  }
}

export function saveStore(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors
  }
}

export function resetStore() {
  const fresh = buildInitialState();
  saveStore(fresh);
  return fresh;
}

export function computeMetrics(state) {
  const segmentCounts = {};
  for (const key of SEGMENT_KEYS) {
    segmentCounts[key] = state.baselineCounts[key] || 0;
  }

  let liveAddedVisitors = 0;
  let totalRemindersSeedPlusLive = 0;
  let totalRevealsLive = 0;
  let totalRepliesSeedPlusLive = 0;
  let unreadReplies = 0;

  for (const entry of state.entries) {
    const isSeed = entry.id.startsWith('seed-');
    if (!isSeed) {
      liveAddedVisitors += 1;
      segmentCounts[entry.tier] = (segmentCounts[entry.tier] || 0) + 1;
    }
    if (entry.reminder) totalRemindersSeedPlusLive += 1;
    if (entry.status === 'revealed') totalRevealsLive += 1;
    if (entry.replied) {
      totalRepliesSeedPlusLive += 1;
      if (!entry.replyRead) unreadReplies += 1;
    }
  }

  const totalVisitors =
    Object.values(state.baselineCounts).reduce((acc, n) => acc + n, 0) + liveAddedVisitors;

  return {
    totalVisitors,
    totalReminders: state.baselineReminders + totalRemindersSeedPlusLive,
    totalReveals: state.baselineReveals + totalRevealsLive,
    totalReplies:
      state.baselineReplies +
      (typeof state.liveReplyCount === 'number'
        ? state.liveReplyCount
        : totalRepliesSeedPlusLive),
    unreadReplies:
      typeof state.liveUnreadReplies === 'number'
        ? state.liveUnreadReplies
        : unreadReplies,
    segmentCounts,
  };
}

export function recordVisit(state, name, lang) {
  const cleanName = (name || '').trim();
  if (!cleanName) return state;

  const normalized = normalizeName(cleanName);
  const now = Date.now();
  const existingIdx = state.entries.findIndex((e) => e.normalized === normalized);

  const nextEntries =
    existingIdx >= 0
      ? state.entries.map((entry, idx) =>
          idx === existingIdx ? { ...entry, lang, updatedAt: now } : entry
        )
      : [
          {
            id: `vis-${now}`,
            name: cleanName,
            normalized,
            tier: 'default',
            lang,
            status: 'locked',
            reminder: false,
            replied: false,
            replyText: '',
            replyRead: true,
            initials: getInitials(cleanName),
            updatedAt: now,
          },
          ...state.entries,
        ];

  const nextActivities = [
    {
      id: `act-${now}`,
      actor: cleanName,
      initials: getInitials(cleanName),
      tone: 'gold',
      kind: 'countdown',
      text: {
        fr: 'Enveloppe préparée · Compte à rebours actif',
        en: 'Envelope prepared · Countdown active',
      },
      createdAt: now,
    },
    ...state.activities,
  ].slice(0, 18);

  const next = { ...state, entries: nextEntries, activities: nextActivities };
  saveStore(next);
  return next;
}

export function recordReminder(state, name, lang) {
  const cleanName = (name || '').trim() || (lang === 'fr' ? 'Invité(e)' : 'Guest');
  const normalized = normalizeName(cleanName) || 'guest';
  const now = Date.now();
  const existingIdx = state.entries.findIndex((e) => e.normalized === normalized);

  const nextEntries =
    existingIdx >= 0
      ? state.entries.map((entry, idx) =>
          idx === existingIdx ? { ...entry, reminder: true, lang, updatedAt: now } : entry
        )
      : [
          {
            id: `vis-${now}`,
            name: cleanName,
            normalized,
            tier: 'default',
            lang,
            status: 'locked',
            reminder: true,
            replied: false,
            replyText: '',
            replyRead: true,
            initials: getInitials(cleanName),
            updatedAt: now,
          },
          ...state.entries,
        ];

  const nextActivities = [
    {
      id: `act-${now}`,
      actor: cleanName,
      initials: getInitials(cleanName),
      tone: 'emerald',
      kind: 'reminder',
      text: { fr: 'Rappel .ics créé', en: '.ics reminder created' },
      createdAt: now,
    },
    ...state.activities,
  ].slice(0, 18);

  const next = { ...state, entries: nextEntries, activities: nextActivities };
  saveStore(next);
  return next;
}

export function recordReveal(state, name, lang, tier = 'default') {
  const cleanName = (name || '').trim() || (lang === 'fr' ? 'Invité(e)' : 'Guest');
  const safeTier = SEGMENT_KEYS.includes(tier) ? tier : 'default';
  const normalized = normalizeName(cleanName) || safeTier;
  const now = Date.now();
  const existingIdx = state.entries.findIndex((e) => e.normalized === normalized);

  const nextEntries =
    existingIdx >= 0
      ? state.entries.map((entry, idx) =>
          idx === existingIdx
            ? { ...entry, status: 'revealed', tier: safeTier, lang, updatedAt: now }
            : entry
        )
      : [
          {
            id: `vis-${now}`,
            name: cleanName,
            normalized,
            tier: safeTier,
            lang,
            status: 'revealed',
            reminder: false,
            replied: false,
            replyText: '',
            replyRead: true,
            initials: getInitials(cleanName),
            updatedAt: now,
          },
          ...state.entries,
        ];

  const nextActivities = [
    {
      id: `act-${now}`,
      actor: cleanName,
      initials: getInitials(cleanName),
      tone: 'cyan',
      kind: 'reveal',
      text: { fr: 'Vœu 2027 révélé', en: '2027 wish revealed' },
      createdAt: now,
    },
    ...state.activities,
  ].slice(0, 18);

  const next = { ...state, entries: nextEntries, activities: nextActivities };
  saveStore(next);
  return next;
}

export function recordReply(state, name, message, lang, tier = 'default') {
  const cleanName = (name || '').trim() || (lang === 'fr' ? 'Anonyme' : 'Anonymous');
  const cleanMsg = (message || '').trim();
  if (!cleanMsg) return state;

  const safeTier = SEGMENT_KEYS.includes(tier) ? tier : 'default';
  const normalized = normalizeName(cleanName) || `anon-${Date.now()}`;
  const now = Date.now();
  const existingIdx = state.entries.findIndex((e) => e.normalized === normalized);

  const nextEntries =
    existingIdx >= 0
      ? state.entries.map((entry, idx) =>
          idx === existingIdx
            ? {
                ...entry,
                replied: true,
                replyText: cleanMsg,
                replyRead: false,
                status: 'revealed',
                tier: safeTier,
                lang,
                updatedAt: now,
              }
            : entry
        )
      : [
          {
            id: `vis-${now}`,
            name: cleanName,
            normalized,
            tier: safeTier,
            lang,
            status: 'revealed',
            reminder: false,
            replied: true,
            replyText: cleanMsg,
            replyRead: false,
            initials: getInitials(cleanName),
            updatedAt: now,
          },
          ...state.entries,
        ];

  const nextActivities = [
    {
      id: `act-${now}`,
      actor: cleanName,
      initials: getInitials(cleanName),
      tone: 'emerald',
      kind: 'reply',
      text: { fr: 'A envoyé un vœu en retour', en: 'Sent a wish back' },
      createdAt: now,
    },
    ...state.activities,
  ].slice(0, 18);

  const next = { ...state, entries: nextEntries, activities: nextActivities };
  saveStore(next);
  return next;
}

export function toggleReplyRead(state, entryId) {
  const nextEntries = state.entries.map((entry) =>
    entry.id === entryId ? { ...entry, replyRead: !entry.replyRead } : entry
  );
  const next = { ...state, entries: nextEntries };
  saveStore(next);
  return next;
}
