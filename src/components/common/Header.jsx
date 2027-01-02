import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Heart,
  LogOut,
  Package,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { subscribeToActiveCategories } from '../../services/productService';
import { CORE_CATEGORIES } from '../../utils/catalog';
import BrandWordmark from './BrandWordmark';

const STATIC_NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/shop', label: 'Shop', end: true },
];

export default function Header({ overlay = false }) {
  const { isAuthenticated, userProfile, logout } = useAuth();
  const { totalQuantity } = useCart();
  const [activeCategories, setActiveCategories] = useState(
    CORE_CATEGORIES.map((c) => ({ categorySlug: c.slug, categoryName: c.name })),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const searchInputRef = useRef(null);
  const accountMenuRef = useRef(null);
  const hamburgerButtonRef = useRef(null);
  const mobileCloseButtonRef = useRef(null);
  const wasMobileOpenRef = useRef(false);
  const navigate = useNavigate();

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 12);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeToActiveCategories(
      (catList) => {
        if (!active) return;
        setActiveCategories(catList);
      },
      () => {},
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const primaryNavItems = useMemo(() => {
    const categoryLinks = activeCategories.slice(0, 6).map((cat) => {
      const slug = cat.categorySlug || cat.slug;
      return {
        to: `/category/${slug}`,
        label: cat.categoryName || cat.name || slug,
      };
    });
    return [...STATIC_NAV_ITEMS, ...categoryLinks];
  }, [activeCategories]);

  useEffect(() => {
    if (searchOpen) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [searchOpen]);

  useEffect(() => {
    if (mobileMenuOpen) {
      wasMobileOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const handleEscape = (event) => {
        if (event.key === 'Escape') {
          setMobileMenuOpen(false);
        }
      };

      document.addEventListener('keydown', handleEscape);
      const timer = setTimeout(() => {
        mobileCloseButtonRef.current?.focus();
      }, 60);

      return () => {
        document.body.style.overflow = previousOverflow;
        document.removeEventListener('keydown', handleEscape);
        clearTimeout(timer);
      };
    }

    if (wasMobileOpenRef.current) {
      wasMobileOpenRef.current = false;
      hamburgerButtonRef.current?.focus();
    }
    return undefined;
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const media = window.matchMedia('(min-width: 1024px)');
    const handleViewportChange = (event) => {
      if (event.matches) {
        setMobileMenuOpen(false);
      }
    };
    media.addEventListener('change', handleViewportChange);
    return () => media.removeEventListener('change', handleViewportChange);
  }, []);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    const handleOutsideClick = (event) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [accountMenuOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
      setMobileMenuOpen(false);
      setAccountMenuOpen(false);
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    const trimmed = searchQuery.trim();
    setSearchOpen(false);
    setMobileMenuOpen(false);
    if (trimmed) {
      navigate(`/shop?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/shop');
    }
  };

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center min-h-11 px-2.5 text-xs tracking-[0.16em] uppercase whitespace-nowrap transition-colors ${
      isActive
        ? 'text-[#D4AF37] font-semibold underline underline-offset-8 decoration-2 decoration-[#D4AF37]'
        : 'text-neutral-200 hover:text-[#D4AF37]'
    }`;

  const mobileNavLinkClass = ({ isActive }) =>
    `flex items-center justify-between min-h-11 px-3.5 py-2.5 rounded-xl border text-xs tracking-[0.16em] uppercase transition-colors ${
      isActive
        ? 'border-[#D4AF37]/55 bg-[#D4AF37]/16 text-[#F0D278] font-semibold'
        : 'border-transparent text-neutral-100 hover:bg-white/[0.08] hover:text-white'
    }`;

  return (
    <>
      <header
        className={`fixed top-0 inset-x-0 z-40 transition-all duration-300 st-nav-glass ${
          scrolled ? 'st-nav-glass--scrolled' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => {
            const target = document.getElementById('storefront');
            target?.focus();
          }}
          className="visually-hidden focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-[#D4AF37] focus:text-[#070709] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:tracking-[0.15em] focus:uppercase cursor-pointer"
        >
          Skip to storefront
        </button>

        {/* Mobile: 3-zone grid (Left Hamburger, Centered Brand, Right Search + Cart); Desktop: flex row */}
        <div className="mx-auto grid grid-cols-[1fr_auto_1fr] lg:flex max-w-7xl items-center lg:justify-between gap-2 sm:gap-3 px-3 sm:px-6 min-h-16">
          {/* Left Slot (Mobile Hamburger) */}
          <div className="flex items-center justify-self-start lg:hidden">
            <button
              ref={hamburgerButtonRef}
              type="button"
              className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:border-[#D4AF37]/70 hover:text-[#D4AF37] transition-colors cursor-pointer"
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-primary-nav"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <span className="flex flex-col items-center justify-center gap-[5px] w-5 h-5" aria-hidden="true">
                <span
                  className={`block h-[1.5px] w-5 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-bar ${
                    mobileMenuOpen ? 'translate-y-[6.5px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-3.5 self-start rounded-full bg-[#D4AF37] transition-all duration-200 ease-out motion-safe-bar ${
                    mobileMenuOpen ? 'scale-x-0 opacity-0' : ''
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-5 rounded-full bg-current transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-bar ${
                    mobileMenuOpen ? '-translate-y-[6.5px] -rotate-45' : ''
                  }`}
                />
              </span>
            </button>
          </div>

          {/* Center Slot on Mobile / Left Slot on Desktop: Brand Wordmark */}
          <Link
            to="/"
            onClick={closeMobileMenu}
            className="inline-flex items-center justify-center min-h-11 py-2 shrink-0 justify-self-center lg:justify-self-start"
          >
            <BrandWordmark tone="light" responsive />
          </Link>

          {/* Desktop Primary Navigation */}
          <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
            {primaryNavItems.map((item) => (
              <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Slot: Search + Cart (Mobile & Desktop) + Account (Desktop) */}
          <div className="flex items-center justify-self-end gap-0.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setSearchOpen((prev) => !prev)}
              aria-expanded={searchOpen}
              aria-controls="header-search-bar"
              aria-label="Search products"
              className={`inline-flex items-center justify-center gap-1.5 min-h-11 min-w-10 px-1.5 sm:px-2.5 rounded-xl text-xs tracking-[0.16em] uppercase transition-colors cursor-pointer ${
                searchOpen
                  ? 'text-[#D4AF37] bg-white/[0.08]'
                  : 'text-white hover:text-[#D4AF37]'
              }`}
            >
              <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="hidden xl:inline">Search</span>
            </button>

            <Link
              to="/cart"
              aria-label={`Shopping cart with ${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'}`}
              className="inline-flex items-center justify-center gap-1 sm:gap-1.5 min-h-11 min-w-10 px-1.5 sm:px-2.5 rounded-xl text-xs tracking-[0.16em] uppercase text-white hover:text-[#D4AF37] transition-colors"
            >
              <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
              <span className="hidden md:inline">Cart</span>
              <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full bg-[#D4AF37] text-[#070709] text-[11px] font-bold tabular-nums">
                {totalQuantity}
              </span>
            </Link>

            {/* Desktop Account Controls */}
            <div className="hidden lg:flex items-center gap-2 pl-1">
              {isAuthenticated ? (
                <div ref={accountMenuRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountMenuOpen((prev) => !prev)}
                    aria-expanded={accountMenuOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-2 min-h-10 border border-[#383846] bg-[#18181F]/80 px-3 text-xs tracking-[0.12em] uppercase text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                    <span className="max-w-28 truncate">
                      {userProfile?.name?.split(' ')[0] || 'Account'}
                    </span>
                  </button>

                  {accountMenuOpen ? (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-56 border border-[#D4AF37]/40 bg-[#111115]/95 backdrop-blur-xl shadow-2xl py-1 z-50"
                    >
                      <div className="px-4 py-2.5 border-b border-line">
                        <p className="text-xs font-semibold text-white truncate">
                          {userProfile?.name || 'Member'}
                        </p>
                        <p className="text-[11px] text-ink-muted truncate">{userProfile?.email}</p>
                      </div>
                      <Link
                        to="/profile"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-white hover:bg-[#18181F] hover:text-[#D4AF37] transition-colors"
                      >
                        <User className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Profile</span>
                      </Link>
                      <Link
                        to="/my-orders"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-white hover:bg-[#18181F] hover:text-[#D4AF37] transition-colors"
                      >
                        <Package className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>My Orders</span>
                      </Link>
                      <Link
                        to="/wishlist"
                        role="menuitem"
                        onClick={() => setAccountMenuOpen(false)}
                        className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-white hover:bg-[#18181F] hover:text-[#D4AF37] transition-colors"
                      >
                        <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Wishlist</span>
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleLogout}
                        disabled={signingOut}
                        className="w-full flex items-center gap-2.5 px-4 py-2.5 border-t border-line text-left text-xs tracking-[0.12em] uppercase text-neutral-300 hover:bg-[#18181F] hover:text-[#D4AF37] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : (
                <Link
                  to="/login"
                  className="inline-flex items-center min-h-10 bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors"
                >
                  Login
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Smooth Expandable Search Bar */}
        <div
          id="header-search-bar"
          inert={!searchOpen ? true : undefined}
          className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out motion-safe-drawer ${
            searchOpen
              ? 'grid-rows-[1fr] opacity-100 border-t border-white/12 st-nav-glass-panel'
              : 'grid-rows-[0fr] opacity-0 pointer-events-none'
          }`}
        >
          <div className="overflow-hidden">
            <form
              onSubmit={handleSearchSubmit}
              className="mx-auto flex max-w-7xl items-center gap-2 px-3 sm:px-6 py-3"
            >
              <Search className="h-4 w-4 text-[#D4AF37] shrink-0 hidden sm:block" aria-hidden="true" />
              <label htmlFor="header-search-input" className="visually-hidden">
                Search products by name
              </label>
              <input
                ref={searchInputRef}
                id="header-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setSearchOpen(false);
                }}
                placeholder="Search T-Shirts, Shirts, Bottomwear..."
                className="flex-1 min-w-0 min-h-11 rounded-xl bg-white/[0.06] border border-white/15 px-3.5 text-sm text-white placeholder:text-neutral-300 focus:border-[#D4AF37]"
              />
              <button
                type="submit"
                className="min-h-11 rounded-xl bg-[#D4AF37] text-[#070709] px-4 sm:px-5 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors cursor-pointer shrink-0"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="inline-flex items-center justify-center min-h-11 min-w-11 rounded-xl border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:border-white/50 transition-colors cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* Smooth Left-Slide Mobile Drawer (Rendered outside <header> to avoid backdrop-filter fixed containment) */}
      <div
        id="mobile-primary-nav"
        role="dialog"
        aria-modal="true"
        aria-label="Mobile navigation"
        aria-hidden={!mobileMenuOpen}
        inert={!mobileMenuOpen ? true : undefined}
        className={`fixed inset-0 z-50 lg:hidden transition-[visibility] duration-350 ${
          mobileMenuOpen ? 'visible pointer-events-auto' : 'invisible pointer-events-none'
        }`}
      >
        {/* Backdrop */}
        <div
          aria-hidden="true"
          onClick={closeMobileMenu}
          className={`fixed inset-0 bg-black/45 transition-opacity duration-300 ease-out motion-safe-backdrop ${
            mobileMenuOpen ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Sliding Drawer Panel */}
        <div
          className={`relative z-10 flex h-dvh w-[min(21rem,86dvw)] flex-col st-nav-glass-drawer transition-transform duration-350 ease-[cubic-bezier(0.22,1,0.36,1)] motion-safe-drawer ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="flex items-center justify-between border-b border-white/12 px-5 py-4 min-h-16">
            <Link to="/" onClick={closeMobileMenu} className="inline-flex items-center min-h-11">
              <BrandWordmark tone="light" subtitle="Menswear" />
            </Link>

            <button
              ref={mobileCloseButtonRef}
              type="button"
              onClick={closeMobileMenu}
              aria-label="Close navigation drawer"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-white hover:bg-white/[0.12] hover:border-[#D4AF37]/70 hover:text-[#D4AF37] transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-4 py-5 space-y-6">
            <nav aria-label="Mobile Collections" className="space-y-1">
              <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#D4AF37]">
                Collections
              </p>
              {primaryNavItems.map((item, idx) => (
                <div
                  key={item.to}
                  style={{ transitionDelay: mobileMenuOpen ? `${Math.min(idx, 6) * 35}ms` : '0ms' }}
                  className={`transition-[opacity,transform] duration-300 ease-out motion-safe-stagger ${
                    mobileMenuOpen ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-3'
                  }`}
                >
                  <NavLink
                    to={item.to}
                    end={item.end}
                    className={mobileNavLinkClass}
                    onClick={closeMobileMenu}
                  >
                    <span>{item.label}</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </NavLink>
                </div>
              ))}
            </nav>

            <nav aria-label="Mobile Account" className="space-y-1 border-t border-white/12 pt-4">
              <p className="px-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8E8E9A]">
                Customer Portal
              </p>
              <NavLink
                to="/cart"
                className={mobileNavLinkClass}
                onClick={closeMobileMenu}
              >
                <span>Shopping Cart ({totalQuantity})</span>
                <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
              </NavLink>
              {isAuthenticated ? (
                <>
                  <NavLink
                    to="/my-orders"
                    className={mobileNavLinkClass}
                    onClick={closeMobileMenu}
                  >
                    <span>My Orders</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </NavLink>
                  <NavLink
                    to="/wishlist"
                    className={mobileNavLinkClass}
                    onClick={closeMobileMenu}
                  >
                    <span>Wishlist</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </NavLink>
                  <NavLink
                    to="/profile"
                    className={mobileNavLinkClass}
                    onClick={closeMobileMenu}
                  >
                    <span>Profile</span>
                    <ChevronRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </NavLink>
                </>
              ) : null}
            </nav>
          </div>

          <div className="border-t border-white/12 p-4">
            {isAuthenticated ? (
              <div className="space-y-3">
                <div className="px-1">
                  <p className="text-xs font-semibold text-white truncate">
                    {userProfile?.name || 'Member'}
                  </p>
                  <p className="text-[11px] text-[#8E8E9A] truncate">{userProfile?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={signingOut}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-11 rounded-xl border border-white/15 bg-white/[0.06] px-4 text-xs tracking-[0.16em] uppercase text-white hover:bg-white/[0.12] hover:border-[#D4AF37]/70 hover:text-[#D4AF37] transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                onClick={closeMobileMenu}
                className="w-full inline-flex items-center justify-center min-h-11 rounded-xl bg-[#D4AF37] text-[#070709] px-4 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors"
              >
                Customer Login
              </Link>
            )}
          </div>
        </div>
      </div>

      {!overlay ? <div className="h-16 shrink-0" aria-hidden="true" /> : null}
    </>
  );
}
