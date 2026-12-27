import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Heart,
  LogOut,
  Menu,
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

export default function Header() {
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

  const searchInputRef = useRef(null);
  const accountMenuRef = useRef(null);
  const navigate = useNavigate();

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
        ? 'text-ink font-semibold underline underline-offset-8 decoration-2'
        : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/95 backdrop-blur-sm">
      <button
        type="button"
        onClick={() => {
          const target = document.getElementById('storefront');
          target?.focus();
        }}
        className="visually-hidden focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:bg-ink focus:text-canvas focus:px-4 focus:py-2 focus:text-xs focus:tracking-[0.15em] focus:uppercase cursor-pointer"
      >
        Skip to storefront
      </button>

      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 min-h-16">
        <Link to="/" className="inline-flex items-center min-h-11 py-2 shrink-0">
          <BrandWordmark tone="light" />
        </Link>

        {/* Desktop Primary Navigation */}
        <nav aria-label="Primary" className="hidden lg:flex items-center gap-1">
          {primaryNavItems.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={navLinkClass}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Right Actions: Search, Cart, Account */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSearchOpen((prev) => !prev)}
            aria-expanded={searchOpen}
            aria-controls="header-search-bar"
            aria-label="Search products"
            className="inline-flex items-center gap-1.5 min-h-11 px-2.5 text-xs tracking-[0.16em] uppercase text-ink hover:bg-surface transition-colors cursor-pointer"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
            <span className="hidden xl:inline">Search</span>
          </button>

          <Link
            to="/cart"
            aria-label={`Shopping cart with ${totalQuantity} ${totalQuantity === 1 ? 'item' : 'items'}`}
            className="inline-flex items-center gap-1.5 min-h-11 px-2.5 text-xs tracking-[0.16em] uppercase text-ink hover:bg-surface transition-colors"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Cart</span>
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 bg-ink text-canvas text-[11px] font-medium">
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
                  className="inline-flex items-center gap-2 min-h-10 border border-line px-3 text-xs tracking-[0.12em] uppercase text-ink hover:border-ink transition-colors cursor-pointer"
                >
                  <User className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-28 truncate">
                    {userProfile?.name?.split(' ')[0] || 'Account'}
                  </span>
                </button>

                {accountMenuOpen ? (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-56 border border-ink bg-canvas shadow-lg py-1 z-50"
                  >
                    <div className="px-4 py-2.5 border-b border-line">
                      <p className="text-xs font-semibold text-ink truncate">
                        {userProfile?.name || 'Member'}
                      </p>
                      <p className="text-[11px] text-ink-muted truncate">{userProfile?.email}</p>
                    </div>
                    <Link
                      to="/profile"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-ink hover:bg-surface"
                    >
                      <User className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Profile</span>
                    </Link>
                    <Link
                      to="/my-orders"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-ink hover:bg-surface"
                    >
                      <Package className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>My Orders</span>
                    </Link>
                    <Link
                      to="/wishlist"
                      role="menuitem"
                      onClick={() => setAccountMenuOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2.5 text-xs tracking-[0.12em] uppercase text-ink hover:bg-surface"
                    >
                      <Heart className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Wishlist</span>
                    </Link>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={handleLogout}
                      disabled={signingOut}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 border-t border-line text-left text-xs tracking-[0.12em] uppercase text-ink hover:bg-surface disabled:opacity-50 cursor-pointer"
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
                className="inline-flex items-center min-h-10 bg-ink text-canvas px-4 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800 transition-colors"
              >
                Login
              </Link>
            )}
          </div>

          {/* Mobile Menu Toggle */}
          <button
            type="button"
            className="lg:hidden inline-flex items-center justify-center min-h-11 min-w-11 border border-line text-ink hover:border-ink cursor-pointer"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-primary-nav"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMobileMenuOpen((open) => !open)}
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen ? (
        <div id="header-search-bar" className="border-t border-line bg-surface">
          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto flex max-w-7xl items-center gap-2 px-4 sm:px-6 py-3"
          >
            <Search className="h-4 w-4 text-ink-muted shrink-0" aria-hidden="true" />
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
              placeholder="Search T-Shirts, Shirts, Bottomwear, Accessories..."
              className="flex-1 min-h-10 bg-canvas border border-line px-3 text-sm text-ink placeholder:text-ink-muted focus:border-ink"
            />
            <button
              type="submit"
              className="min-h-10 bg-ink text-canvas px-5 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800 cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="inline-flex items-center justify-center min-h-10 min-w-10 border border-line bg-canvas text-ink hover:border-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : null}

      {/* Mobile Drawer Navigation */}
      {mobileMenuOpen ? (
        <div
          id="mobile-primary-nav"
          className="lg:hidden border-t border-line bg-canvas px-4 py-4 space-y-4"
        >
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2">
            <label htmlFor="mobile-search-input" className="visually-hidden">
              Search products
            </label>
            <input
              id="mobile-search-input"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="flex-1 min-h-11 bg-surface border border-line px-3 text-sm text-ink placeholder:text-ink-muted"
            />
            <button
              type="submit"
              className="min-h-11 bg-ink text-canvas px-4 text-xs tracking-[0.16em] uppercase cursor-pointer"
            >
              Go
            </button>
          </form>

          <nav aria-label="Mobile" className="grid grid-cols-2 gap-1">
            {primaryNavItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={navLinkClass}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.label}
              </NavLink>
            ))}
            <NavLink
              to="/cart"
              className={navLinkClass}
              onClick={() => setMobileMenuOpen(false)}
            >
              Cart ({totalQuantity})
            </NavLink>
            {isAuthenticated ? (
              <>
                <NavLink
                  to="/my-orders"
                  className={navLinkClass}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  My Orders
                </NavLink>
                <NavLink
                  to="/wishlist"
                  className={navLinkClass}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Wishlist
                </NavLink>
                <NavLink
                  to="/profile"
                  className={navLinkClass}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  Profile
                </NavLink>
              </>
            ) : null}
          </nav>

          <div className="pt-3 border-t border-line flex flex-col gap-2">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={handleLogout}
                disabled={signingOut}
                className="inline-flex items-center justify-center gap-2 min-h-11 border border-ink px-4 text-xs tracking-[0.16em] uppercase text-ink hover:bg-surface cursor-pointer"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>{signingOut ? 'Signing Out...' : 'Logout'}</span>
              </button>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="inline-flex items-center justify-center min-h-11 bg-ink text-canvas px-4 text-xs font-medium tracking-[0.16em] uppercase"
              >
                Customer Login
              </Link>
            )}
          </div>
        </div>
      ) : null}
    </header>
  );
}
