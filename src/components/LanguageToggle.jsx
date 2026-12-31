/**
 * Smooth sliding FR / EN pill toggle with micro-interaction & >= 44px touch ergonomics
 */
export default function LanguageToggle({ lang, onChange, compact = false }) {
  return (
    <div
      role="group"
      aria-label={lang === 'fr' ? 'Choisir la langue' : 'Choose language'}
      className={`relative inline-grid grid-cols-2 items-center rounded-full border border-[#D4AF37]/30 bg-[#0D1322]/85 backdrop-blur-md p-1 ${
        compact ? 'h-10' : 'h-11'
      }`}
    >
      {/* Animated sliding active pill */}
      <span
        aria-hidden="true"
        className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-full bg-gradient-to-r from-[#D4AF37] to-[#F3E5AB] shadow-[0_0_16px_rgba(212,175,55,0.35)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          lang === 'en' ? 'translate-x-full left-1' : 'translate-x-0 left-1'
        }`}
      />
      {[
        { code: 'fr', label: 'FR' },
        { code: 'en', label: 'EN' },
      ].map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => onChange(opt.code)}
            aria-pressed={active}
            className={`relative z-10 min-w-[44px] px-3 h-full rounded-full text-xs font-semibold tracking-wider transition-colors duration-200 cursor-pointer flex items-center justify-center ${
              active ? 'text-[#070B14]' : 'text-[#94A3B8] hover:text-[#F5F0E6]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
