import { createClient } from '@supabase/supabase-js';
import { SEGMENT_KEYS, normalizeName } from '../data/wishes.js';

const url = import.meta.env?.VITE_SUPABASE_URL || '';
const anonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY || '';

export const SUPABASE_CONFIG = {
  url,
  anonKey,
  enabled: Boolean(url && anonKey),
};

export const supabase = SUPABASE_CONFIG.enabled
  ? createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

function getInitials(name) {
  const parts = String(name || '')
    .replace(/[^a-zA-ZÀ-ÿ\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'V7';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

function safeTier(tier) {
  return SEGMENT_KEYS.includes(tier) ? tier : 'default';
}

export async function fetchAdminData() {
  if (!supabase) return null;

  const [submissionsResult, repliesResult] = await Promise.all([
    supabase
      .from('submissions')
      .select('*')
      .order('created_at', { ascending: false }),
    supabase
      .from('replies')
      .select('*')
      .order('created_at', { ascending: false }),
  ]);

  if (submissionsResult.error) throw submissionsResult.error;
  if (repliesResult.error) throw repliesResult.error;

  const submissions = submissionsResult.data || [];
  const replies = repliesResult.data || [];
  const entriesByName = new Map();

  for (const submission of submissions) {
    const normalized =
      submission.normalized_name || normalizeName(submission.typed_name);
    const updatedAt = new Date(
      submission.revealed_at || submission.created_at
    ).getTime();
    const existing = entriesByName.get(normalized);
    if (existing) {
      existing.reminder ||= Boolean(submission.reminder_enabled);
      if (submission.revealed_at) existing.status = 'revealed';
      existing.updatedAt = Math.max(existing.updatedAt, updatedAt);
      continue;
    }

    entriesByName.set(normalized, {
      id: submission.id,
      name: submission.typed_name,
      normalized,
      tier: safeTier(submission.matched_tier),
      lang: String(submission.language || 'FR').toLowerCase(),
      status: submission.revealed_at ? 'revealed' : 'locked',
      reminder: Boolean(submission.reminder_enabled),
      replied: false,
      replyText: '',
      replyRead: true,
      initials: getInitials(submission.typed_name),
      updatedAt,
    });
  }

  let liveUnreadReplies = 0;
  for (const reply of replies) {
    const matchingSubmission =
      reply.submission_id
        ? submissions.find((submission) => submission.id === reply.submission_id)
        : null;
    const normalized = matchingSubmission
      ? matchingSubmission.normalized_name || normalizeName(matchingSubmission.typed_name)
      : normalizeName(reply.sender_name);
    const updatedAt = new Date(reply.created_at).getTime();
    const existing = entriesByName.get(normalized);
    const entry = existing || {
      id: `reply-${reply.id}`,
      name: reply.sender_name,
      normalized,
      tier: 'default',
      lang: String(reply.language || 'FR').toLowerCase(),
      status: 'revealed',
      reminder: false,
      replied: false,
      replyText: '',
      replyRead: true,
      initials: getInitials(reply.sender_name),
      updatedAt,
    };

    if (!reply.is_read) liveUnreadReplies += 1;
    if (!entry.replied || updatedAt > entry.replyUpdatedAt) {
      entry.replied = true;
      entry.replyText = reply.message;
      entry.replyRead = Boolean(reply.is_read);
      entry.replyId = reply.id;
      entry.replyUpdatedAt = updatedAt;
    }
    entry.updatedAt = Math.max(entry.updatedAt, updatedAt);
    entriesByName.set(normalized, entry);
  }

  const entries = Array.from(entriesByName.values()).sort(
    (a, b) => b.updatedAt - a.updatedAt
  );

  const activities = [
    ...submissions.map((submission) => ({
      id: `submission-${submission.id}`,
      actor: submission.typed_name,
      initials: getInitials(submission.typed_name),
      tone: submission.revealed_at ? 'cyan' : 'gold',
      kind: submission.revealed_at ? 'reveal' : 'countdown',
      text: {
        fr: submission.revealed_at ? 'Vœu 2027 révélé' : 'Enveloppe préparée',
        en: submission.revealed_at ? '2027 wish revealed' : 'Envelope prepared',
      },
      createdAt: new Date(submission.revealed_at || submission.created_at).getTime(),
    })),
    ...replies.map((reply) => ({
      id: `reply-${reply.id}`,
      actor: reply.sender_name,
      initials: getInitials(reply.sender_name),
      tone: 'emerald',
      kind: 'reply',
      text: { fr: 'A envoyé un vœu en retour', en: 'Sent a wish back' },
      createdAt: new Date(reply.created_at).getTime(),
    })),
  ].sort((a, b) => b.createdAt - a.createdAt).slice(0, 18);

  return {
    entries,
    activities,
    liveReplyCount: replies.length,
    liveUnreadReplies,
  };
}

export async function setReplyRead(replyId, isRead) {
  if (!supabase || !replyId) return false;
  const { error } = await supabase
    .from('replies')
    .update({ is_read: isRead })
    .eq('id', replyId);
  if (error) throw error;
  return true;
}

export function subscribeAdminData(onChange) {
  if (!supabase) return null;
  const channel = supabase
    .channel('nova-admin-live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'submissions' },
      onChange
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'replies' },
      onChange
    )
    .subscribe();
  return channel;
}
