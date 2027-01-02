export default function GoogleAuthButton({
  onClick,
  loading = false,
  disabled = false,
  monochrome = false,
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading || disabled}
      className={
        monochrome
          ? 'w-full inline-flex items-center justify-center gap-3 min-h-12 border border-neutral-300 bg-white px-6 py-3 text-xs font-medium tracking-[0.18em] uppercase text-black hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer'
          : 'w-full inline-flex items-center justify-center gap-3 min-h-12 border border-white/80 bg-white px-6 py-3 text-sm font-semibold tracking-[0.14em] uppercase text-[#070709] hover:bg-neutral-200 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer'
      }
    >
      {monochrome ? (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21.35 11.1H12v3.2h5.35c-.45 2.3-2.45 3.9-5.35 3.9a6.2 6.2 0 1 1 0-12.4c1.55 0 2.95.55 4.05 1.55l2.45-2.45A9.6 9.6 0 1 0 12 21.6c5.55 0 9.6-3.9 9.6-9.4 0-.65-.1-1.1-.25-1.1z"
          />
        </svg>
      ) : (
        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#EA4335"
            d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.3 14.6 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
          />
          <path
            fill="#4285F4"
            d="M21.2 12.2c0-.6-.1-1.2-.2-1.8H12v3.9h5.5c-.3 1.3-1.1 2.4-2.3 3.1l3.5 2.7c2-1.9 2.5-4.7 2.5-7.9z"
          />
          <path
            fill="#FBBC05"
            d="M6.4 14.2c-.3-.7-.4-1.4-.4-2.2s.2-1.5.4-2.2L2.9 7.1C2.3 8.6 2 10.2 2 12s.3 3.4.9 4.9l3.5-2.7z"
          />
          <path
            fill="#34A853"
            d="M12 21.6c2.6 0 4.8-.9 6.4-2.4l-3.5-2.7c-.9.6-2 .9-2.9.9-2.3 0-4.3-1.5-5-3.6l-3.5 2.7c1.6 3.1 4.8 5.1 8.5 5.1z"
          />
        </svg>
      )}
      <span>{loading ? 'Connecting to Google...' : 'Continue with Google'}</span>
    </button>
  );
}
