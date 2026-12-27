import BrandWordmark from './BrandWordmark';

export default function LoadingScreen({ message = 'Loading STREET.THEORYY...', tone = 'light' }) {
  const isDark = tone === 'dark';
  return (
    <main
      className={`min-h-dvh flex flex-col items-center justify-center px-6 ${
        isDark ? 'admin-theme bg-obsidian text-chrome' : 'bg-canvas text-ink'
      }`}
    >
      <div className="flex flex-col items-center gap-6 text-center max-w-sm">
        <BrandWordmark tone={tone} />
        <div
          className={`w-40 h-px overflow-hidden relative ${isDark ? 'bg-hairline' : 'bg-line'}`}
          aria-hidden="true"
        >
          <div className={`h-full w-1/2 animate-pulse ${isDark ? 'bg-chrome-bright' : 'bg-ink'}`} />
        </div>
        <div role="status" aria-live="polite" className="space-y-2">
          <progress className="visually-hidden" aria-label={message} />
          <p
            className={`text-xs tracking-[0.2em] uppercase ${
              isDark ? 'text-chrome-muted' : 'text-ink-muted'
            }`}
          >
            {message}
          </p>
        </div>
      </div>
    </main>
  );
}
