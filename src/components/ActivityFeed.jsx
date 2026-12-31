import { Bell, CalendarClock, Clock, MessageSquareHeart, MoreHorizontal, Sparkles } from 'lucide-react';
import { UI_COPY } from '../data/wishes.js';

function formatRelative(ts, lang, nowMs) {
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1000));
  if (diffSec < 60) return lang === 'fr' ? 'à l’instant' : 'just now';
  const min = Math.floor(diffSec / 60);
  if (min < 60) return lang === 'fr' ? `il y a ${min} min` : `${min}m ago`;
  const hrs = Math.floor(min / 60);
  return lang === 'fr' ? `il y a ${hrs} h` : `${hrs}h ago`;
}

function ActivityAvatar({ item }) {
  const baseClass =
    'w-9 h-9 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold border';

  if (item.kind === 'countdown') {
    return (
      <span className={`${baseClass} bg-[#D4AF37]/15 border-[#D4AF37]/40 text-[#F3E5AB]`}>
        <CalendarClock className="w-4 h-4" />
      </span>
    );
  }
  if (item.kind === 'reminder') {
    return (
      <span className={`${baseClass} bg-emerald-500/15 border-emerald-400/40 text-emerald-300`}>
        <Bell className="w-4 h-4" />
      </span>
    );
  }
  if (item.kind === 'reveal') {
    return (
      <span className={`${baseClass} bg-cyan-500/15 border-cyan-400/40 text-cyan-300`}>
        <Sparkles className="w-4 h-4" />
      </span>
    );
  }
  if (item.kind === 'reply') {
    return (
      <span className={`${baseClass} bg-emerald-500/15 border-emerald-400/40 text-emerald-300`}>
        <MessageSquareHeart className="w-4 h-4" />
      </span>
    );
  }
  if (item.kind === 'waiting') {
    return (
      <span className={`${baseClass} bg-slate-600/20 border-slate-500/35 text-[#94A3B8]`}>
        <Clock className="w-4 h-4" />
      </span>
    );
  }

  // Initials badge (e.g. LR) matching mockup
  return (
    <span
      className={`${baseClass} ${
        item.tone === 'emerald'
          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
          : 'bg-[#D4AF37]/15 border-[#D4AF37]/35 text-[#F3E5AB]'
      }`}
    >
      {item.initials}
    </span>
  );
}

export default function ActivityFeed({ activities = [], lang, nowMs }) {
  const t = UI_COPY[lang];

  return (
    <section
      className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6 flex flex-col h-full animate-fade-up stagger-4"
      aria-label={t.activityCardTitle}
    >
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#F5F0E6] truncate">
            {t.activityCardTitle}
          </h2>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-semibold uppercase tracking-wider text-emerald-300 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            {t.liveBadge}
          </span>
        </div>
        <MoreHorizontal className="w-5 h-5 text-[#94A3B8] shrink-0" aria-hidden="true" />
      </div>

      <ul className="space-y-3 overflow-y-auto max-h-[300px] pr-1">
        {activities.length === 0 && (
          <li className="py-10 text-center text-sm text-[#94A3B8]">{t.noActivityYet}</li>
        )}
        {activities.slice(0, 7).map((item, idx) => (
          <li
            key={item.id}
            className="flex items-center gap-3 rounded-2xl px-2.5 py-2 hover:bg-white/[0.03] transition-colors animate-fade-up"
            style={{ animationDelay: `${0.04 * idx}s` }}
          >
            <ActivityAvatar item={item} />
            <div className="min-w-0 flex-1">
              <p className="text-sm text-[#F5F0E6] leading-snug truncate">
                <span className="font-medium text-[#F5F0E6]">{item.actor}</span>
                <span className="text-[#94A3B8] mx-1.5">—</span>
                <span className="text-[#F5F0E6]/85">{item.text[lang] || item.text.fr}</span>
              </p>
              <span className="text-[11px] text-[#94A3B8]">
                {formatRelative(item.createdAt, lang, nowMs)}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
