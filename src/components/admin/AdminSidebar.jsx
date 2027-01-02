import { useEffect, useRef } from 'react';
import { NavLink } from 'react-router-dom';
import {
  Box,
  ChevronRight,
  FolderTree,
  LayoutDashboard,
  LogOut,
  PackageCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';

const SIDEBAR_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Products', icon: Box },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/orders', label: 'Orders', icon: PackageCheck },
  { to: '/admin/customers', label: 'Customers', icon: Users },
  { to: '/admin/profile', label: 'Admin Profile', icon: UserCog },
];

export default function AdminSidebar({
  mobileOpen = false,
  onCloseMobile = () => {},
  onLogout,
  signingOut = false,
}) {
  const closeButtonRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onCloseMobile();
      }
    };

    document.addEventListener('keydown', handleEscape);
    const timer = setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 60);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleEscape);
      clearTimeout(timer);
    };
  }, [mobileOpen, onCloseMobile]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia('(min-width: 1024px)');
    const handleChange = (event) => {
      if (event.matches && mobileOpen) {
        onCloseMobile();
      }
    };
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, [mobileOpen, onCloseMobile]);

  const linkClass = ({ isActive }) =>
    `flex items-center justify-between gap-3 min-h-11 px-4 rounded-xl lg:rounded-none text-xs tracking-[0.16em] uppercase transition-colors border lg:border-0 lg:border-l-2 ${
      isActive
        ? 'border-[#D4AF37]/50 lg:border-[#D4AF37] bg-[#D4AF37]/12 text-[#D4AF37] font-semibold'
        : 'border-transparent text-neutral-300 hover:bg-[#18181F] hover:text-white'
    }`;

  const renderSidebarBody = (isMobileDrawer) => (
    <div className="flex h-full flex-col justify-between bg-[#111115] text-white">
      <div className="overflow-y-auto overscroll-contain">
        <div className="flex items-center justify-between border-b border-[#272730] px-5 py-4 sm:py-5">
          <div className="space-y-1">
            <span className="block text-sm font-semibold tracking-[0.24em] uppercase text-white">
              STREET.THEORYY
            </span>
            <span className="block text-[10px] tracking-[0.22em] uppercase text-[#D4AF37]">
              Admin Console
            </span>
          </div>

          {isMobileDrawer ? (
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="lg:hidden inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <nav
          aria-label={isMobileDrawer ? 'Mobile Admin Navigation' : 'Admin Navigation'}
          className="p-3 space-y-1"
        >
          {SIDEBAR_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.to}
                style={
                  isMobileDrawer
                    ? { transitionDelay: mobileOpen ? `${Math.min(idx, 5) * 35}ms` : '0ms' }
                    : undefined
                }
                className={
                  isMobileDrawer
                    ? `transition-[opacity,transform] duration-300 ease-out motion-safe-stagger ${
                        mobileOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-3'
                      }`
                    : ''
                }
              >
                <NavLink
                  to={item.to}
                  end={item.end}
                  onClick={isMobileDrawer ? onCloseMobile : undefined}
                  className={linkClass}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </span>
                  {isMobileDrawer ? (
                    <ChevronRight className="h-3.5 w-3.5 opacity-60 lg:hidden" aria-hidden="true" />
                  ) : null}
                </NavLink>
              </div>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-[#272730] p-3">
        <button
          type="button"
          onClick={onLogout}
          disabled={signingOut}
          className="w-full flex items-center gap-3 min-h-11 px-4 rounded-xl lg:rounded-none text-left text-xs tracking-[0.16em] uppercase text-neutral-300 hover:bg-[#18181F] hover:text-[#D4AF37] disabled:opacity-50 cursor-pointer transition-colors"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:shrink-0 border-r border-[#272730] bg-[#111115]">
        <div className="sticky top-0 h-dvh">{renderSidebarBody(false)}</div>
      </aside>

      {/* Smooth Left-Slide Mobile Drawer */}
      <div
        id="admin-mobile-sidebar"
        role="dialog"
        aria-modal="true"
        aria-label="Admin navigation"
        aria-hidden={!mobileOpen}
        inert={!mobileOpen ? true : undefined}
        className={`fixed inset-0 z-50 lg:hidden transition-[visibility] duration-350 ${
          mobileOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
      >
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className={`fixed inset-0 bg-black/75 backdrop-blur-xs transition-opacity duration-300 ease-out motion-safe-backdrop ${
            mobileOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <aside
          className={`relative z-10 h-dvh w-[min(19rem,84dvw)] bg-[#111115] border-r border-[#272730] shadow-[20px_0_60px_rgba(0,0,0,0.85)] transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-drawer ${
            mobileOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          {renderSidebarBody(true)}
        </aside>
      </div>
    </>
  );
}
