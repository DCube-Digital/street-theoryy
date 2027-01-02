import { Link } from 'react-router-dom';
import BrandWordmark from './BrandWordmark';

export default function Footer() {
  return (
    <footer className="border-t border-line bg-[#0B0B0E] text-ink">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-9 sm:py-12 grid grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
        <div className="col-span-2 lg:col-span-1 space-y-3">
          <BrandWordmark subtitle="Men's Apparel" tone="light" />
          <p className="text-xs text-ink-muted leading-relaxed max-w-xs">
            Architectural luxury streetwear for men. Browse drops, build your cart, and complete
            orders seamlessly via WhatsApp.
          </p>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-[#D4AF37]">Categories</h2>
          <ul className="space-y-1 text-xs text-ink-muted">
            <li>
              <Link to="/shop" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                All Products
              </Link>
            </li>
            <li>
              <Link to="/category/t-shirts" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                T-Shirts
              </Link>
            </li>
            <li>
              <Link to="/category/shirts" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Shirts
              </Link>
            </li>
            <li>
              <Link to="/category/bottomwear" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Bottomwear
              </Link>
            </li>
            <li>
              <Link to="/category/accessories" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Accessories
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2.5">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-[#D4AF37]">Account</h2>
          <ul className="space-y-1 text-xs text-ink-muted">
            <li>
              <Link to="/cart" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Shopping Cart
              </Link>
            </li>
            <li>
              <Link to="/wishlist" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Wishlist
              </Link>
            </li>
            <li>
              <Link to="/my-orders" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                My Orders
              </Link>
            </li>
            <li>
              <Link to="/profile" className="inline-flex items-center min-h-9 hover:text-[#D4AF37] transition-colors">
                Profile
              </Link>
            </li>
          </ul>
        </div>

        <div className="col-span-2 lg:col-span-1 space-y-3 border-t border-line pt-5 lg:border-t-0 lg:pt-0">
          <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-[#D4AF37]">
            Ordering &amp; Portal
          </h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Orders are stored directly in your account and confirmed personally with our team over
            WhatsApp.
          </p>
          <div className="pt-1 flex items-center gap-4 text-xs">
            <Link to="/login" className="inline-flex items-center min-h-10 text-[#D4AF37] underline underline-offset-4 hover:text-[#E6C35A] transition-colors">
              Customer Login
            </Link>
          </div>
        </div>
      </div>

      <div className="border-t border-line bg-surface">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] tracking-[0.14em] uppercase text-ink-muted text-center sm:text-left">
          <span className="text-white">STREET.THEORYY</span>
          <span>Contemporary Men&apos;s Streetwear</span>
        </div>
      </div>
    </footer>
  );
}
