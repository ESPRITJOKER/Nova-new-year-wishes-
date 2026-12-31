import { SEGMENT_KEYS, normalizeName } from '../data/wishes.js';

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0] || ''}${parts[1][0] || ''}`.toUpperCase();
  }
  return (parts[0] || '?').slice(0, 2).toUpperCase();
}

function ts(value) {
  if (!value) return 0;
  const n = new Date(value).getTime();
  return Number.isFinite(n) ? n : 0;
}

/**
 * Pure transformation of Supabase rows into dashboard structures.
 * Groups by normalized visitor name, unions submissions and replies, and
 * builds a chronological activity feed from real timestamps only.
 */
export function buildAdminData(submissions = [], replies = []) {
  const groups = new Map();

  const ensureGroup = (key, displayName) => {
    if (!groups.has(key)) {
      groups.set(key, {
        id: `grp-${encodeURIComponent(key)}`,
        name: displayName || 'Anonyme',
        normalized: key,
        tier: 'default',
        lang: 'fr',
        status: 'locked',
        reminder: false,
        replied: false,
        replyText: '',
        replyRead: true,
        replyId: null,
        replyCount: 0,
        repliesList: [],
        lastSubmissionAt: 0,
        revealedAt: 0,
        lastReplyAt: 0,
        updatedAt: 0,
      });
    }
    return groups.get(key);
  };

  // Process submissions oldest -> newest so latest metadata wins
  const sortedSubs = [...submissions].sort((a, b) => ts(a.created_at) - ts(b.created_at));
  for (const s of sortedSubs) {
    const norm = s.normalized_name || normalizeName(s.typed_name) || `sub-${s.id}`;
    const created = ts(s.created_at);
    const revealed = ts(s.revealed_at);
    const g = ensureGroup(norm, s.typed_name);
    g.name = s.typed_name || g.name;
    if (SEGMENT_KEYS.includes(s.matched_tier)) g.tier = s.matched_tier;
    if (s.language) g.lang = String(s.language).toLowerCase();
    g.lastSubmissionAt = Math.max(g.lastSubmissionAt, created);
    if (s.reminder_enabled) g.reminder = true;
    if (revealed > 0) {
      g.status = 'revealed';
      g.revealedAt = Math.max(g.revealedAt, revealed);
    }
  }

  // Sort replies oldest -> newest so latest reply is reflected on the entry
  const sortedReplies = [...replies].sort((a, b) => ts(a.created_at) - ts(b.created_at));
  const activities = [];
  const matchedSubmissionIds = new Set();
  const matchedReplyIds = new Set();

  // Activity events from submissions (creation + reveal)
  for (const s of sortedSubs) {
    const created = ts(s.created_at);
    const initials = getInitials(s.typed_name);
    activities.push({
      id: `act-sub-${s.id}`,
      actor: s.typed_name || 'Anonyme',
      initials,
      tone: 'gold',
      kind: s.reminder_enabled ? 'reminder' : 'countdown',
      text: s.reminder_enabled
        ? { fr: 'A activé un rappel pour ta lettre', en: 'Set a reminder for your letter' }
        : { fr: 'A trouvé son enveloppe · En attente de minuit', en: 'Found their envelope · Awaiting midnight' },
      createdAt: created,
    });
    if (s.revealed_at) {
      activities.push({
        id: `act-rev-${s.id}`,
        actor: s.typed_name || 'Anonyme',
        initials,
        tone: 'gold',
        kind: 'reveal',
        text: { fr: 'A ouvert la lettre de Nova', en: 'Opened Nova’s letter' },
        createdAt: ts(s.revealed_at),
      });
    }
  }

  const submissionById = new Map(sortedSubs.map((s) => [s.id, s]));

  for (const r of sortedReplies) {
    const rawName = (r.sender_name || '').trim();
    const linkedSub = r.submission_id ? submissionById.get(r.submission_id) : null;
    const normName = rawName ? normalizeName(rawName) || rawName.toLowerCase() : '';
    const key = (linkedSub && (linkedSub.normalized_name || normalizeName(linkedSub.typed_name))) || normName || `anon-reply-${r.id}`;
    const g = ensureGroup(key, rawName || linkedSub?.typed_name || 'Anonyme');
    const created = ts(r.created_at);
    const isRead = Boolean(r.is_read);
    g.replied = true;
    g.replyText = r.message || '';
    g.replyId = r.id;
    g.replyCount += 1;
    g.repliesList.push({
      id: r.id,
      message: r.message || '',
      isRead,
      createdAt: created,
      language: String(r.language || 'FR').toLowerCase(),
    });
    // Group is "unread" if ANY of their messages is still unread
    g.replyRead = g.repliesList.every((item) => item.isRead);
    g.lastReplyAt = Math.max(g.lastReplyAt, created);
    if (r.submission_id) matchedSubmissionIds.add(r.submission_id);

    activities.push({
      id: `act-rep-${r.id}`,
      actor: rawName || 'Anonyme',
      initials: getInitials(rawName),
      tone: 'emerald',
      kind: 'reply',
      text: { fr: 'T’a envoyé un mot en retour', en: 'Replied to you' },
      createdAt: created,
    });
  }

  // Merge reply-only groups whose sender_name matches an existing submission group
  const entries = Array.from(groups.values())
    .map((g) => {
      const initials = getInitials(g.name);
      return {
        ...g,
        initials,
        repliesList: [...g.repliesList].sort((a, b) => b.createdAt - a.createdAt),
        updatedAt: Math.max(g.lastSubmissionAt, g.revealedAt, g.lastReplyAt),
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);

  activities.sort((a, b) => b.createdAt - a.createdAt);

  return { entries, activities: activities.slice(0, 30) };
}

export function computeMetrics(entries = []) {
  const segmentCounts = {};
  for (const key of SEGMENT_KEYS) segmentCounts[key] = 0;

  let totalReminders = 0;
  let totalReveals = 0;
  let totalReplies = 0;
  let unreadReplies = 0;

  for (const entry of entries) {
    const tier = SEGMENT_KEYS.includes(entry.tier) ? entry.tier : 'default';
    segmentCounts[tier] += 1;
    if (entry.reminder) totalReminders += 1;
    if (entry.status === 'revealed') totalReveals += 1;
    if (entry.replied) {
      totalReplies += entry.replyCount || 1;
      unreadReplies += (entry.repliesList || []).filter((item) => !item.isRead).length;
    }
  }

  return {
    totalVisitors: entries.length,
    totalReminders,
    totalReveals,
    totalReplies,
    unreadReplies,
    segmentCounts,
  };
}
