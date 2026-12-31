import { useEffect, useId, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  Download,
  Eye,
  LogOut,
  MoreHorizontal,
  RotateCcw,
  Search,
} from 'lucide-react';
import { SEGMENT_KEYS, SEGMENT_META, UI_COPY } from '../data/wishes.js';
import { computeMetrics } from '../lib/admin-data.js';
import ActivityFeed from './ActivityFeed.jsx';

/**
 * Smooth count-up animation for KPI metrics (respects prefers-reduced-motion)
 */
function AnimatedNumber({ value }) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    if (reduced) {
      setDisplay(value);
      return;
    }

    const start = performance.now();
    const from = 0;
    const duration = 850;
    let raf = 0;

    const step = (ts) => {
      const progress = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (value - from) * eased));
      if (progress < 1) raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <span className="tabular-nums">{display}</span>;
}

/**
 * Signature curved luminous sweep inside each KPI card (matching mockup)
 */
function KpiCardGlow({ variant = 'gold' }) {
  const uid = useId().replace(/:/g, '');
  const id = `kpi-glow-${variant}-${uid}`;
  const isEmerald = variant === 'emerald';
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-85"
      viewBox="0 0 280 124"
      preserveAspectRatio="none"
      fill="none"
    >
      <defs>
        <radialGradient id={`${id}-bg`} cx="82%" cy="62%" r="58%">
          <stop
            offset="0%"
            stopColor={isEmerald ? '#10B981' : '#D4AF37'}
            stopOpacity="0.22"
          />
          <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-line`} x1="120" y1="108" x2="270" y2="42" gradientUnits="userSpaceOnUse">
          <stop stopColor={isEmerald ? '#10B981' : '#D4AF37'} stopOpacity="0" />
          <stop offset="0.5" stopColor={isEmerald ? '#34D399' : '#F3E5AB'} stopOpacity="0.95" />
          <stop offset="1" stopColor={isEmerald ? '#A7F3D0' : '#FFFFFF'} stopOpacity="0.2" />
        </linearGradient>
      </defs>
      <rect width="280" height="124" fill={`url(#${id}-bg)`} />
      <path
        d="M118 110 C 178 92, 224 66, 276 46"
        stroke={`url(#${id}-line)`}
        strokeWidth="1.6"
      />
      <circle
        cx="212"
        cy="72"
        r="2.4"
        fill={isEmerald ? '#A7F3D0' : '#FFFBEB'}
        opacity="0.9"
      />
    </svg>
  );
}

/**
 * Interactive SVG Donut chart paired beside the horizontal bars
 */
function SegmentDonut({ items, total, hoveredKey, onHover, lang }) {
  const size = 168;
  const stroke = 20;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;

  let offsetAcc = 0;
  const slices = items.map((item) => {
    const pct = total > 0 ? item.count / total : 0;
    const dash = pct * circumference;
    const currentOffset = offsetAcc;
    offsetAcc += dash;
    return {
      ...item,
      dash,
      offset: currentOffset,
      pct: Math.round(pct * 100),
    };
  });

  const activeItem = hoveredKey ? slices.find((s) => s.key === hoveredKey) : null;

  return (
    <div className="relative flex flex-col items-center justify-center shrink-0">
      <div className="relative w-[168px] h-[168px]">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 drop-shadow-[0_0_24px_rgba(212,175,55,0.16)]"
          role="img"
          aria-label={lang === 'fr' ? 'Graphique en anneau des segments' : 'Segment donut chart'}
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.14)"
            strokeWidth={stroke}
          />
          {slices.map((s) => {
            const isActive = !hoveredKey || hoveredKey === s.key;
            return (
              <circle
                key={s.key}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={s.color}
                strokeWidth={hoveredKey === s.key ? stroke + 4 : stroke}
                strokeDasharray={`${Math.max(0, s.dash - 1.5)} ${circumference}`}
                strokeDashoffset={-s.offset}
                opacity={isActive ? 1 : 0.35}
                className="transition-all duration-300 cursor-pointer"
                onMouseEnter={() => onHover(s.key)}
                onMouseLeave={() => onHover(null)}
              />
            );
          })}
        </svg>

        {/* Center KPI summary */}
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
          <span className="font-sans text-2xl font-semibold text-[#F5F0E6] tabular-nums leading-none">
            {activeItem ? `${activeItem.pct}%` : total}
          </span>
          <span className="mt-1 text-[11px] text-[#94A3B8] truncate max-w-[92px]">
            {activeItem ? activeItem.label : lang === 'fr' ? 'Visiteurs' : 'Visitors'}
          </span>
        </div>
      </div>
    </div>
  );
}

function formatTableDate(ts, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'fr' ? 'fr-FR' : 'en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return '—';
  }
}

export default function AdminDashboard({
  entries = [],
  activities = [],
  lang,
  nowMs,
  isMidnightReached,
  creatorPreview,
  onToggleRead,
  onToggleEntryRead,
  onRefresh,
  refreshing = false,
  onSignOut,
  onPreviewVisitor,
}) {
  const t = UI_COPY[lang];
  const [sectionTab, setSectionTab] = useState('inbox');
  const [search, setSearch] = useState('');
  const [tierFilter, setTierFilter] = useState('all');
  const [langFilter, setLangFilter] = useState('all');
  const [hoveredSeg, setHoveredSeg] = useState(null);

  const metrics = useMemo(() => computeMetrics(entries), [entries]);

  const segmentSeries = useMemo(() => {
    return SEGMENT_KEYS.map((key) => ({
      key,
      label: SEGMENT_META[key].label[lang],
      count: metrics.segmentCounts[key] || 0,
      color: SEGMENT_META[key].color,
      barClass: SEGMENT_META[key].barClass,
    })).sort((a, b) => b.count - a.count);
  }, [metrics.segmentCounts, lang]);

  const maxSegmentCount = Math.max(1, ...segmentSeries.map((s) => s.count));
  const totalSegmentCount = segmentSeries.reduce((acc, s) => acc + s.count, 0);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((entry) => {
        if (tierFilter !== 'all' && entry.tier !== tierFilter) return false;
        if (langFilter !== 'all' && entry.lang !== langFilter) return false;
        if (!q) return true;
        const segLabel = SEGMENT_META[entry.tier]?.label[lang]?.toLowerCase() || '';
        return (
          entry.name.toLowerCase().includes(q) ||
          segLabel.includes(q) ||
          (entry.replyText || '').toLowerCase().includes(q)
        );
      });
  }, [entries, search, tierFilter, langFilter, lang]);

  const allReplies = useMemo(() => {
    const list = [];
    for (const e of entries) {
      for (const r of (e.repliesList || [])) {
        list.push({ ...r, senderName: e.name, tier: e.tier, initials: e.initials, lang: r.language || e.lang });
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }, [entries]);

  const filteredReplies = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allReplies.filter((r) => {
      if (tierFilter !== 'all' && r.tier !== tierFilter) return false;
      if (langFilter !== 'all' && (r.language || '').toLowerCase() !== langFilter) return false;
      if (!q) return true;
      const segLabel = SEGMENT_META[r.tier]?.label[lang]?.toLowerCase() || '';
      return (
        (r.senderName || '').toLowerCase().includes(q) ||
        (r.message || '').toLowerCase().includes(q) ||
        segLabel.includes(q)
      );
    });
  }, [allReplies, search, tierFilter, langFilter, lang]);

  const handleExportCsv = () => {
    if (sectionTab === 'inbox') {
      const header = ['Sender', 'Segment', 'Language', 'Message', 'Read', 'SentAt'];
      const safeCell = (val) => {
        let str = String(val ?? '');
        if (/^[=+\-@]/.test(str)) str = "'" + str;
        return str.replace(/"/g, '""');
      };
      const rows = filteredReplies.map((r) => [
        `"${safeCell(r.senderName)}"`,
        safeCell(r.tier),
        safeCell(String(r.language || '').toUpperCase()),
        `"${safeCell(r.message || '')}"`,
        r.isRead ? 'yes' : 'no',
        new Date(r.createdAt).toISOString(),
      ]);
      const csv = [header.join(','), ...rows.map((row) => row.join(','))].join('\n');
      const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `messages-pour-nova-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    const header = ['Name', 'Segment', 'Language', 'Status', 'Reminder', 'Replied', 'LastReplyMessage', 'UpdatedAt'];
    const safeCell = (val) => {
      let str = String(val ?? "");
      if (/^[=+\-@]/.test(str)) str = "'" + str;
      return str.replace(/"/g, '""');
    };
    const rows = filteredEntries.map((e) => [
      `"${safeCell(e.name)}"`,
      safeCell(e.tier),
      safeCell(String(e.lang || '').toUpperCase()),
      safeCell(e.status),
      e.reminder ? 'yes' : 'no',
      e.replied ? 'yes' : 'no',
      `"${safeCell(e.replyText || '')}"`,
      new Date(e.updatedAt).toISOString(),
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `voeux-2027-export-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const kpis = [
    {
      id: 'visitors',
      label: t.kpiVisitors,
      value: metrics.totalVisitors,
      suffix: null,
      variant: 'gold',
    },
    {
      id: 'reminders',
      label: t.kpiReminders,
      value: metrics.totalReminders,
      suffix: null,
      variant: 'emerald',
    },
    {
      id: 'reveals',
      label: t.kpiReveals,
      value: metrics.totalReveals,
      suffix: isMidnightReached || creatorPreview ? t.unlockedSuffix : t.lockedSuffix,
      variant: 'gold',
    },
    {
      id: 'replies',
      label: t.kpiReplies,
      value: metrics.totalReplies,
      suffix:
        metrics.unreadReplies > 0
          ? `${metrics.unreadReplies} ${t.unreadLabel}`
          : null,
      variant: 'emerald',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* 4 KPI Cards Grid: 1 col mobile -> 2 cols tablet -> 4 cols desktop */}
      <section
        className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
        aria-label="KPI"
      >
        {kpis.map((kpi, idx) => (
          <div
            key={kpi.id}
            className={`glass-card gold-shimmer rounded-2xl p-5 sm:p-6 overflow-hidden animate-fade-up ${
              kpi.variant === 'emerald' ? 'glass-card-emerald' : 'glass-card-hover'
            }`}
            style={{ animationDelay: `${0.06 * idx}s` }}
          >
            <KpiCardGlow variant={kpi.variant} />
            <div className="relative z-10">
              <p className="text-sm text-[#F5F0E6]/80 font-medium mb-2.5">
                {kpi.label}
              </p>
              <div className="flex items-baseline gap-2.5 flex-wrap">
                <span className="font-sans text-4xl font-semibold text-[#F5F0E6] tracking-tight leading-none">
                  <AnimatedNumber value={kpi.value} />
                </span>
                {kpi.suffix && (
                  <span
                    className={`text-sm font-medium ${
                      kpi.id === 'replies'
                        ? 'text-emerald-300'
                        : isMidnightReached || creatorPreview
                        ? 'text-emerald-300'
                        : 'text-[#94A3B8]'
                    }`}
                  >
                    {kpi.suffix}
                  </span>
                )}
              </div>
            </div>
          </div>
        ))}
      </section>

      {/* Main Analytics Row: Horizontal Bar + Donut (Left) | Real-Time Activity Feed (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="glass-card glass-card-hover rounded-3xl p-5 sm:p-6 lg:col-span-7 animate-fade-up stagger-3">
          <div className="flex items-center justify-between gap-3 mb-5">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#F5F0E6]">
              {t.segmentCardTitle}
            </h2>
            <MoreHorizontal className="w-5 h-5 text-[#94A3B8]" aria-hidden="true" />
          </div>

          <div className="flex flex-col md:flex-row items-center gap-6 md:gap-8">
            {/* Horizontal Bar Chart */}
            <div className="w-full flex-1 space-y-3">
              {segmentSeries.map((seg, idx) => {
                const widthPct = Math.max(6, (seg.count / maxSegmentCount) * 100);
                const dimmed = hoveredSeg && hoveredSeg !== seg.key;
                return (
                  <div
                    key={seg.key}
                    onMouseEnter={() => setHoveredSeg(seg.key)}
                    onMouseLeave={() => setHoveredSeg(null)}
                    className={`group grid grid-cols-[120px_1fr_36px] sm:grid-cols-[136px_1fr_36px] items-center gap-3 transition-opacity duration-200 cursor-pointer ${
                      dimmed ? 'opacity-40' : 'opacity-100'
                    }`}
                  >
                    <span className="text-xs sm:text-sm text-[#F5F0E6]/85 text-right truncate">
                      {seg.label}
                    </span>
                    <div className="h-3.5 rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${seg.barClass} animate-bar-grow`}
                        style={{
                          width: `${widthPct}%`,
                          animationDelay: `${0.06 * idx}s`,
                        }}
                      />
                    </div>
                    <span className="text-xs font-semibold tabular-nums text-[#94A3B8] group-hover:text-[#F3E5AB] text-right transition-colors">
                      {seg.count}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Side-by-side Donut Chart */}
            <SegmentDonut
              items={segmentSeries}
              total={totalSegmentCount}
              hoveredKey={hoveredSeg}
              onHover={setHoveredSeg}
              lang={lang}
            />
          </div>
        </section>

        <div className="lg:col-span-5">
          <ActivityFeed activities={activities} lang={lang} nowMs={nowMs} />
        </div>
      </div>

      {/* Access & Replies Tracker Table (Stacked Cards on Mobile, Table on Desktop) */}
      <section className="glass-card rounded-3xl overflow-hidden animate-fade-up stagger-5">
        {/* Toolbar */}
        <div className="p-5 sm:p-6 border-b border-[#D4AF37]/15 flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'inbox'}
              onClick={() => setSectionTab('inbox')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-2 ${sectionTab === 'inbox' ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent' : 'border-[#D4AF37]/25 bg-white/[0.03] text-[#F5F0E6]/85 hover:border-[#F3E5AB]/50'}`}
            >
              <span>{t.inboxTabLabel}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sectionTab === 'inbox' ? 'bg-black/15 text-[#070B14]' : metrics.unreadReplies > 0 ? 'bg-emerald-500/25 text-emerald-200' : 'bg-white/10 text-[#94A3B8]'}`}>
                {metrics.unreadReplies > 0 ? `${metrics.unreadReplies} ${t.unreadLabel}` : allReplies.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={sectionTab === 'people'}
              onClick={() => setSectionTab('people')}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer inline-flex items-center gap-2 ${sectionTab === 'people' ? 'bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] text-[#070B14] border-transparent' : 'border-[#D4AF37]/25 bg-white/[0.03] text-[#F5F0E6]/85 hover:border-[#F3E5AB]/50'}`}
            >
              <span>{t.peopleTabLabel}</span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${sectionTab === 'people' ? 'bg-black/15 text-[#070B14]' : 'bg-white/10 text-[#94A3B8]'}`}>{entries.length}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#F5F0E6]">
              {sectionTab === 'inbox' ? t.inboxTabLabel : t.tableTitle}
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F3E5AB] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#D4AF37]/20 transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{t.exportCsv}</span>
              </button>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={refreshing}
                  title={t.refresh}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F5F0E6] text-xs inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                  <span className="hidden sm:inline">{refreshing ? t.loading : t.refresh}</span>
                </button>
              )}
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  title={t.logout}
                  className="min-h-[40px] px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-[#94A3B8] hover:text-[#F5F0E6] text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.logout}</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2.5">
            <label className="relative flex items-center">
              <Search className="w-4 h-4 text-[#94A3B8] absolute left-3.5 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full min-h-[44px] rounded-xl bg-[#060A13]/85 border border-[#D4AF37]/20 pl-10 pr-4 text-sm text-[#F5F0E6] placeholder:text-[#94A3B8]/65 focus:border-[#F3E5AB]/60 focus:outline-none"
              />
            </label>

            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              aria-label={t.colSegment}
              className="min-h-[44px] rounded-xl bg-[#060A13]/85 border border-[#D4AF37]/20 px-3.5 text-sm text-[#F5F0E6] focus:border-[#F3E5AB]/60 focus:outline-none cursor-pointer"
            >
              <option value="all">{t.allSegments}</option>
              {SEGMENT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {SEGMENT_META[key].label[lang]}
                </option>
              ))}
            </select>

            <select
              value={langFilter}
              onChange={(e) => setLangFilter(e.target.value)}
              aria-label={t.colLang}
              className="min-h-[44px] rounded-xl bg-[#060A13]/85 border border-[#D4AF37]/20 px-3.5 text-sm text-[#F5F0E6] focus:border-[#F3E5AB]/60 focus:outline-none cursor-pointer"
            >
              <option value="all">{t.allLanguages}</option>
              <option value="fr">FR</option>
              <option value="en">EN</option>
            </select>
          </div>
        </div>

        {sectionTab === 'people' ? (
          <>
        {/* Empty State */}
        {filteredEntries.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#94A3B8]">
            {t.emptyTable}
          </div>
        ) : (
          <>
            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-[#94A3B8]">
                    <th className="py-3.5 pl-6 pr-3 font-medium">{t.colUser}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colSegment}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colLang}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colDate}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colStatus}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colReminder}</th>
                    <th className="py-3.5 px-3 font-medium">{t.colReply}</th>
                    <th className="py-3.5 pl-3 pr-6 text-right font-medium">{t.colActions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-sm">
                  {filteredEntries.map((entry) => {
                    const segMeta = SEGMENT_META[entry.tier] || SEGMENT_META.default;
                    return (
                      <tr
                        key={entry.id}
                        className="hover:bg-white/[0.025] transition-colors group"
                      >
                        <td className="py-3.5 pl-6 pr-3">
                          <div className="flex items-center gap-3">
                            <span className="w-9 h-9 rounded-full bg-gradient-to-br from-[#D4AF37]/25 to-[#0B1220] border border-[#D4AF37]/35 flex items-center justify-center text-xs font-semibold text-[#F3E5AB] shrink-0">
                              {entry.initials}
                            </span>
                            <div className="min-w-0">
                              <div className="font-medium text-[#F5F0E6] truncate">
                                {entry.name}
                              </div>
                              {entry.replyText && (
                                <p className="text-xs text-[#94A3B8] truncate max-w-[220px]">
                                  “{entry.replyText}”
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex px-2.5 py-1 rounded-full border text-xs font-medium whitespace-nowrap ${segMeta.badgeClass}`}
                          >
                            {segMeta.short[lang]}
                          </span>
                        </td>

                        <td className="py-3.5 px-3 text-xs font-semibold uppercase text-[#94A3B8]">
                          {entry.lang}
                        </td>

                        <td className="py-3.5 px-3 text-xs text-[#94A3B8] tabular-nums whitespace-nowrap">
                          {formatTableDate(entry.updatedAt, lang)}
                        </td>

                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
                              entry.status === 'revealed'
                                ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35'
                                : 'bg-[#7A5E2B]/25 text-[#F3E5AB] border-[#D4AF37]/35'
                            }`}
                          >
                            {entry.status === 'revealed' ? t.statusRevealed : t.statusLocked}
                          </span>
                        </td>

                        <td className="py-3.5 px-3">
                          <span
                            className={`inline-flex px-3 py-1 rounded-full text-xs font-medium border whitespace-nowrap ${
                              entry.reminder
                                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                                : 'bg-white/[0.04] text-[#94A3B8] border-white/10'
                            }`}
                          >
                            {entry.reminder ? t.reminderOn : t.reminderOff}
                          </span>
                        </td>

                        <td className="py-3.5 px-3">
                          {entry.replied ? (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 whitespace-nowrap">
                              {!entry.replyRead && (
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                              )}
                              {entry.replyCount > 1 ? `${entry.replyCount} ${lang === 'fr' ? 'mots' : 'notes'}` : t.repliedBadge}
                            </span>
                          ) : (
                            <span className="text-[#94A3B8]">{t.noReplyBadge}</span>
                          )}
                        </td>

                        <td className="py-3.5 pl-3 pr-6 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {entry.replied && (
                              <button
                                type="button"
                                onClick={() => (onToggleEntryRead ? onToggleEntryRead(entry) : onToggleRead(entry.replyId, !entry.replyRead))}
                                title={entry.replyRead ? t.markUnread : t.markRead}
                                aria-label={entry.replyRead ? t.markUnread : t.markRead}
                                className="min-w-[36px] min-h-[36px] rounded-lg border border-white/10 bg-white/[0.03] hover:border-emerald-400/40 text-[#94A3B8] hover:text-emerald-300 flex items-center justify-center transition cursor-pointer"
                              >
                                {entry.replyRead ? (
                                  <CheckCheck className="w-4 h-4" />
                                ) : (
                                  <Check className="w-4 h-4" />
                                )}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onPreviewVisitor(entry.name, entry.tier)}
                              title={t.previewWish}
                              aria-label={t.previewWish}
                              className="min-w-[36px] min-h-[36px] rounded-lg border border-white/10 bg-white/[0.03] hover:border-[#D4AF37]/50 text-[#94A3B8] hover:text-[#F3E5AB] flex items-center justify-center transition cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile-First Stacked Cards (< md) */}
            <div className="md:hidden divide-y divide-white/[0.08]">
              {filteredEntries.map((entry) => {
                const segMeta = SEGMENT_META[entry.tier] || SEGMENT_META.default;
                return (
                  <article key={entry.id} className="p-4 space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-full bg-gradient-to-br from-[#D4AF37]/25 to-[#0B1220] border border-[#D4AF37]/35 flex items-center justify-center text-xs font-semibold text-[#F3E5AB] shrink-0">
                          {entry.initials}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-medium text-sm text-[#F5F0E6] truncate">
                            {entry.name}
                          </h3>
                          <p className="text-[11px] text-[#94A3B8] tabular-nums">
                            {entry.lang.toUpperCase()} · {formatTableDate(entry.updatedAt, lang)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full border text-[11px] font-medium shrink-0 ${segMeta.badgeClass}`}
                      >
                        {segMeta.short[lang]}
                      </span>
                    </div>

                    {entry.replyText && (
                      <p className="text-xs text-[#F5F0E6]/85 bg-white/[0.03] border border-white/[0.07] rounded-xl px-3 py-2">
                        “{entry.replyText}”
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                          entry.status === 'revealed'
                            ? 'bg-cyan-500/15 text-cyan-200 border-cyan-400/35'
                            : 'bg-[#7A5E2B]/25 text-[#F3E5AB] border-[#D4AF37]/35'
                        }`}
                      >
                        {entry.status === 'revealed' ? t.statusRevealed : t.statusLocked}
                      </span>
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                          entry.reminder
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                            : 'bg-white/[0.04] text-[#94A3B8] border-white/10'
                        }`}
                      >
                        {entry.reminder ? t.reminderOn : t.reminderOff}
                      </span>
                      {entry.replied && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/20 text-emerald-300 border border-emerald-400/40">
                          {!entry.replyRead && (
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                          )}
                          {entry.replyCount > 1 ? `${entry.replyCount} ${lang === 'fr' ? 'mots' : 'notes'}` : t.repliedBadge}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onPreviewVisitor(entry.name, entry.tier)}
                        className="flex-1 min-h-[44px] rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 text-[#F3E5AB] text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>{t.previewWish}</span>
                      </button>
                      {entry.replied && (
                        <button
                          type="button"
                          onClick={() => (onToggleEntryRead ? onToggleEntryRead(entry) : onToggleRead(entry.replyId, !entry.replyRead))}
                          className="min-h-[44px] px-4 rounded-xl border border-white/10 bg-white/[0.03] text-[#94A3B8] text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCheck className="w-3.5 h-3.5" />
                          <span>{entry.replyRead ? t.markUnread : t.markRead}</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
          </>
        ) : (
          <div className="p-4 sm:p-5 space-y-3">
            {filteredReplies.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#94A3B8]">{t.inboxEmpty}</p>
            ) : (
              filteredReplies.map((r) => {
                const segMeta = SEGMENT_META[r.tier] || SEGMENT_META.default;
                return (
                  <article
                    key={r.id}
                    className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition ${r.isRead ? 'border-white/[0.08] bg-white/[0.02]' : 'border-emerald-400/30 bg-emerald-500/[0.05]'}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-500/25 to-[#0B1220] border border-emerald-400/35 flex items-center justify-center text-xs font-semibold text-emerald-200 shrink-0">
                          {r.initials}
                        </span>
                        <div className="min-w-0">
                          <h3 className="font-medium text-sm sm:text-base text-[#F5F0E6]">{r.senderName}</h3>
                          <p className="text-[11px] text-[#94A3B8] tabular-nums">
                            {(r.language || 'fr').toUpperCase()} · {formatTableDate(r.createdAt, lang)}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex px-2.5 py-1 rounded-full border text-[11px] font-medium ${segMeta.badgeClass}`}>
                          {segMeta.short[lang]}
                        </span>
                        <button
                          type="button"
                          onClick={() => onToggleRead(r.id, !r.isRead)}
                          className="min-h-[36px] px-3 rounded-xl border border-white/10 bg-white/[0.04] hover:border-emerald-400/40 text-[#94A3B8] hover:text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
                        >
                          {r.isRead ? <CheckCheck className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                          <span>{r.isRead ? t.markUnread : t.markRead}</span>
                        </button>
                      </div>
                    </div>
                    <p className="font-serif text-base sm:text-lg leading-relaxed text-[#F5F0E6] whitespace-pre-wrap break-words bg-[#060A13]/60 border border-[#D4AF37]/12 rounded-xl p-4">
                      {r.message}
                    </p>
                  </article>
                );
              })
            )}
          </div>
        )}
      </section>
    </div>
  );
}
