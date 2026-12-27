import { Link } from 'react-router-dom';
import BrandWordmark from './BrandWordmark';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-canvas text-ink">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
        <div className="space-y-3">
          <BrandWordmark subtitle="Men's Apparel" tone="light" />
          <p className="text-xs text-ink-muted leading-relaxed max-w-xs">
            Minimalist black-and-white contemporary menswear. Browse drops, build your cart, and
            complete orders seamlessly via WhatsApp.
          </p>
        </div>

        <div className="space-y-3">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink">Categories</h2>
          <ul className="space-y-2 text-xs text-ink-muted">
            <li>
              <Link to="/shop" className="hover:text-ink transition-colors">
                All Products
              </Link>
            </li>
            <li>
              <Link to="/category/t-shirts" className="hover:text-ink transition-colors">
                T-Shirts
              </Link>
            </li>
            <li>
              <Link to="/category/shirts" className="hover:text-ink transition-colors">
                Shirts
              </Link>
            </li>
            <li>
              <Link to="/category/bottomwear" className="hover:text-ink transition-colors">
                Bottomwear
              </Link>
            </li>
            <li>
              <Link to="/category/accessories" className="hover:text-ink transition-colors">
                Accessories
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink">Account</h2>
          <ul className="space-y-2 text-xs text-ink-muted">
            <li>
              <Link to="/cart" className="hover:text-ink transition-colors">
                Shopping Cart
              </Link>
            </li>
            <li>
              <Link to="/wishlist" className="hover:text-ink transition-colors">
                Wishlist
              </Link>
            </li>
            <li>
              <Link to="/my-orders" className="hover:text-ink transition-colors">
                My Orders
              </Link>
            </li>
            <li>
              <Link to="/profile" className="hover:text-ink transition-colors">
                Profile
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink">
            Ordering &amp; Portal
          </h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Orders are stored directly in your account and confirmed personally with our team over
            WhatsApp.
          </p>
          <div className="pt-1 flex items-center gap-4 text-xs">
            <Link to="/login" className="underline underline-offset-4 hover:text-ink-muted">
              Customer Login
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] tracking-[0.14em] uppercase text-ink-muted">
          <span>STREET.THEORYY</span>
          <span>Minimalist Men&apos;s Streetwear</span>
        </div>
      </div>
    </footer>
  );
}
