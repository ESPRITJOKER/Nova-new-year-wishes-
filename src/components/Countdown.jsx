import { useMemo } from 'react';
import { Bell, Calendar, CheckCircle2, Clock } from 'lucide-react';
import { MIDNIGHT_2027_WAT_MS, UI_COPY } from '../data/wishes.js';

export function useCountdownParts(nowMs) {
  return useMemo(() => {
    const diff = Math.max(0, MIDNIGHT_2027_WAT_MS - nowMs);
    const totalHours = Math.floor(diff / 3600000);
    return {
      diff,
      reached: diff <= 0,
      days: String(Math.floor(diff / 86400000)).padStart(2, '0'),
      hours: String(Math.floor((diff / 3600000) % 24)).padStart(2, '0'),
      totalHours: String(totalHours).padStart(2, '0'),
      minutes: String(Math.floor((diff / 60000) % 60)).padStart(2, '0'),
      seconds: String(Math.floor((diff / 1000) % 60)).padStart(2, '0'),
    };
  }, [nowMs]);
}

/**
 * Compact header countdown badge matching mockup:
 * `09:53:42 — Déblocage Minuit WAT`
 */
export function CountdownPill({ nowMs, lang }) {
  const parts = useCountdownParts(nowMs);
  const t = UI_COPY[lang];

  return (
    <div
      className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/30 bg-[#0F1626]/80 backdrop-blur-md px-3.5 py-1.5 text-xs sm:text-sm shadow-[inset_0_1px_0_rgba(243,229,171,0.12)]"
      aria-live="off"
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          parts.reached
            ? 'bg-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.85)]'
            : 'bg-[#F3E5AB] animate-gentle-pulse shadow-[0_0_10px_rgba(243,229,171,0.75)]'
        }`}
      />
      <span className="font-semibold tabular-nums tracking-wider text-[#F3E5AB]">
        {parts.reached
          ? '00:00:00'
          : `${parts.totalHours}:${parts.minutes}:${parts.seconds}`}
      </span>
      <span className="text-[#94A3B8] hidden sm:inline">—</span>
      <span className="text-[#F5F0E6]/85 hidden sm:inline truncate">
        {parts.reached ? t.midnightReached : t.midnightUnlock}
      </span>
    </div>
  );
}

/**
 * Full immersive Midnight Countdown card for the public landing screen
 */
export default function Countdown({
  nowMs,
  lang,
  reminderArmed,
  onSetReminder,
  showReminder = true,
}) {
  const parts = useCountdownParts(nowMs);
  const t = UI_COPY[lang];

  const cells = [
    { key: 'days', value: parts.days, label: t.days },
    { key: 'hours', value: parts.hours, label: t.hours },
    { key: 'minutes', value: parts.minutes, label: t.mins },
    { key: 'seconds', value: parts.seconds, label: t.secs },
  ];

  return (
    <div className="glass-card glass-card-hover gold-shimmer rounded-3xl p-5 sm:p-8 text-center animate-fade-up stagger-2">
      {/* Decorative internal golden arc matching mockup */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute -top-6 -right-8 w-52 h-32 opacity-40"
        viewBox="0 0 220 120"
        fill="none"
      >
        <path
          d="M10 105 C 75 88, 130 58, 210 14"
          stroke="url(#cdGoldArc)"
          strokeWidth="1.5"
        />
        <defs>
          <linearGradient id="cdGoldArc" x1="0" y1="120" x2="220" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D4AF37" stopOpacity="0" />
            <stop offset="0.65" stopColor="#F3E5AB" stopOpacity="0.65" />
            <stop offset="1" stopColor="#F3E5AB" stopOpacity="0.1" />
          </linearGradient>
        </defs>
      </svg>

      <div className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-[#F3E5AB]/90 mb-2">
        <Clock className="w-3.5 h-3.5 text-[#D4AF37]" />
        <span>Africa/Douala · WAT (UTC+1)</span>
      </div>

      <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#F5F0E6] mb-1.5">
        {parts.reached ? t.midnightReached : t.lockedTitle}
      </h2>
      <p className="text-sm text-[#94A3B8] max-w-md mx-auto mb-6 leading-relaxed">
        {t.lockedBody}
      </p>

      {/* 4-cell tabular numeric countdown */}
      <div
        className="grid grid-cols-4 gap-2.5 sm:gap-4 max-w-lg mx-auto mb-7"
        role="timer"
        aria-label={t.midnightUnlock}
      >
        {cells.map((cell) => (
          <div
            key={cell.key}
            className={`relative rounded-2xl border px-2 py-4 sm:py-5 bg-[#060A13]/85 shadow-[inset_0_1px_0_rgba(243,229,171,0.12)] ${
              cell.key === 'seconds'
                ? 'border-[#D4AF37]/45 animate-gentle-pulse'
                : 'border-[#D4AF37]/20'
            }`}
          >
            <div
              key={`${cell.key}-${cell.value}`}
              className="font-sans text-2xl sm:text-4xl font-semibold tabular-nums text-gold-gradient animate-tick-flip leading-none"
            >
              {cell.value}
            </div>
            <div className="mt-2 text-[10px] sm:text-[11px] uppercase tracking-[0.18em] text-[#94A3B8]">
              {cell.label}
            </div>
          </div>
        ))}
      </div>

      {showReminder && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <button
            type="button"
            onClick={onSetReminder}
            className={`min-h-[46px] px-5 py-2.5 rounded-2xl inline-flex items-center justify-center gap-2.5 text-sm font-medium transition-all duration-200 cursor-pointer ${
              reminderArmed
                ? 'bg-emerald-500/15 border border-emerald-400/45 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-[#D4AF37]/15 border border-[#D4AF37]/45 text-[#F3E5AB] hover:bg-[#D4AF37]/25 hover:border-[#F3E5AB]/70'
            }`}
          >
            {reminderArmed ? (
              <>
                <CheckCircle2 className="w-4 h-4" />
                <span>{t.reminderActive}</span>
              </>
            ) : (
              <>
                <Bell className="w-4 h-4" />
                <Calendar className="w-4 h-4" />
                <span>{t.reminderBtn}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
