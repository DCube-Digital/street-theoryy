import { useAuth } from '../../context/AuthContext';

export default function AdminHeader({
  title,
  subtitle = '',
  mobileOpen = false,
  onOpenSidebar,
  actions = null,
}) {
  const { userProfile, firebaseUser } = useAuth();

  return (
    <header className="sticky top-0 z-30 border-b border-[#272730] bg-[#111115]/92 backdrop-blur-xl">
      <div className="px-3 sm:px-6 lg:px-8 py-3 sm:py-4">
        {/* Top Bar Row: Mobile 3-zone grid (Left Hamburger, Centered Brand + Page Title); Desktop flex row */}
        <div className="grid grid-cols-[1fr_auto_1fr] lg:flex items-center lg:justify-between gap-2 sm:gap-4 min-h-11">
          {/* Mobile Left Hamburger */}
          <div className="flex items-center justify-self-start lg:hidden">
            <button
              type="button"
              onClick={onOpenSidebar}
              aria-expanded={mobileOpen}
              aria-controls="admin-mobile-sidebar"
              aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <span className="flex flex-col items-center justify-center gap-[5px] w-5 h-5" aria-hidden="true">
                <span
                  className={`block h-[1.5px] w-5 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-bar ${
                    mobileOpen ? 'translate-y-[6.5px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-3.5 self-start rounded-full bg-[#D4AF37] transition-all duration-200 ease-out motion-safe-bar ${
                    mobileOpen ? 'scale-x-0 opacity-0' : ''
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-5 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-bar ${
                    mobileOpen ? '-translate-y-[6.5px] -rotate-45' : ''
                  }`}
                />
              </span>
            </button>
          </div>

          {/* Center on Mobile / Left on Desktop */}
          <div className="text-center lg:text-left justify-self-center lg:justify-self-start min-w-0">
            <p className="lg:hidden text-[10px] font-semibold tracking-[0.22em] uppercase text-[#D4AF37] truncate">
              STREET.THEORYY
            </p>
            {subtitle ? (
              <p className="hidden lg:block text-[10px] tracking-[0.22em] uppercase text-[#D4AF37]">
                {subtitle}
              </p>
            ) : null}
            <h1 className="text-sm sm:text-xl lg:text-2xl font-medium lg:font-light tracking-[0.12em] lg:tracking-[0.08em] uppercase text-white truncate">
              {title}
            </h1>
          </div>

          {/* Right Slot */}
          <div className="flex items-center justify-self-end gap-2 sm:gap-3">
            {actions ? <div className="hidden sm:flex flex-wrap items-center gap-2">{actions}</div> : null}

            {/* Mobile compact avatar chip when no desktop profile block */}
            <div className="sm:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#272730] bg-[#18181F] text-xs font-semibold text-[#D4AF37]">
              {(userProfile?.name || firebaseUser?.email || 'A').charAt(0).toUpperCase()}
            </div>

            <div className="hidden sm:block text-right border-l border-[#272730] pl-3">
              <p className="text-xs font-medium text-white truncate max-w-44">
                {userProfile?.name || 'Administrator'}
              </p>
              <p className="text-[11px] text-neutral-400 truncate max-w-44">
                {userProfile?.email || firebaseUser?.email}
              </p>
            </div>
          </div>
        </div>

        {/* Dedicated full-width action row on small mobile screens so actions never crowd centered title */}
        {actions ? (
          <div className="sm:hidden mt-3 pt-2.5 border-t border-[#272730] flex flex-wrap items-center justify-end gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
