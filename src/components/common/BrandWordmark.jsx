export default function BrandWordmark({
  subtitle = null,
  tone = 'light',
  responsive = false,
}) {
  const isDark = tone === 'dark';
  return (
    <span className="inline-flex flex-col leading-none select-none">
      <span
        className={`font-semibold uppercase whitespace-nowrap ${
          responsive
            ? 'text-[12px] min-[390px]:text-sm sm:text-lg tracking-[0.16em] min-[390px]:tracking-[0.2em] sm:tracking-[0.26em]'
            : 'text-base sm:text-lg tracking-[0.26em]'
        } ${isDark ? 'text-chrome-bright' : 'text-ink'}`}
      >
        STREET.THEORYY
      </span>
      {subtitle ? (
        <span className="mt-1 text-[10px] tracking-[0.22em] uppercase text-[#D4AF37]">
          {subtitle}
        </span>
      ) : null}
    </span>
  );
}
