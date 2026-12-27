export default function BrandWordmark({ subtitle = null, tone = 'light' }) {
  const isDark = tone === 'dark';
  return (
    <span className="inline-flex flex-col leading-none select-none">
      <span
        className={`text-base sm:text-lg font-semibold tracking-[0.26em] uppercase ${
          isDark ? 'text-chrome-bright' : 'text-ink'
        }`}
      >
        STREET.THEORYY
      </span>
      {subtitle ? (
        <span
          className={`mt-1 text-[10px] tracking-[0.22em] uppercase ${
            isDark ? 'text-chrome-muted' : 'text-ink-muted'
          }`}
        >
          {subtitle}
        </span>
      ) : null}
    </span>
  );
}
