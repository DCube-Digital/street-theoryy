import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  MessageCircle,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import FirebaseConfigNotice from '../../components/common/FirebaseConfigNotice';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import HeroBannerVideo from '../../components/store/HeroBannerVideo';
import ProductCard from '../../components/store/ProductCard';
import { isFirebaseConfigured } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import {
  subscribeToActiveCategories,
  subscribeToActiveProducts,
} from '../../services/productService';
import { CORE_CATEGORIES } from '../../utils/catalog';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

export default function Home() {
  useDocumentTitle('Home');
  const { isAuthenticated } = useAuth();

  const [categories, setCategories] = useState(
    CORE_CATEGORIES.map((c) => ({ ...c, categorySlug: c.slug, categoryName: c.name })),
  );
  const [products, setProducts] = useState([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [dismissedAlert, setDismissedAlert] = useState(false);

  const location = useLocation();
  const accessDeniedMessage = !dismissedAlert ? location.state?.accessDenied : '';

  useEffect(() => {
    let active = true;
    let categoriesSettled = false;
    let productsSettled = false;

    const markSettled = () => {
      if (active && categoriesSettled && productsSettled) {
        setCatalogLoading(false);
      }
    };

    const unsubCategories = subscribeToActiveCategories(
      (catList) => {
        if (!active) return;
        setCategories(catList);
        categoriesSettled = true;
        markSettled();
      },
      () => {
        if (!active) return;
        categoriesSettled = true;
        markSettled();
      },
    );

    const unsubProducts = subscribeToActiveProducts(
      (prodList) => {
        if (!active) return;
        setProducts(prodList);
        setCatalogError('');
        productsSettled = true;
        markSettled();
      },
      (err) => {
        if (!active) return;
        setCatalogError(
          getReadableFirebaseError(err, 'Unable to load products right now. Please refresh in a moment.'),
        );
        productsSettled = true;
        markSettled();
      },
    );

    return () => {
      active = false;
      unsubCategories();
      unsubProducts();
    };
  }, []);

  const availableProducts = products.filter((item) => item.isAvailable);
  const featuredProducts = (availableProducts.length > 0 ? availableProducts : products).slice(0, 4);
  const newArrivals = products.slice(0, 8);

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header overlay />

      <main id="storefront" tabIndex={-1} className="flex-1 outline-none">
        {accessDeniedMessage || !isFirebaseConfigured ? (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-20 pb-2 space-y-4">
            {accessDeniedMessage ? (
              <div
                role="alert"
                className="flex items-start justify-between gap-4 border border-red-500/60 bg-red-950/40 p-4 text-sm text-red-100"
              >
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <p className="font-semibold uppercase tracking-[0.14em] text-xs">
                      Authorization Denied
                    </p>
                    <p>{accessDeniedMessage}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedAlert(true)}
                  aria-label="Dismiss authorization notice"
                  className="min-h-9 min-w-9 inline-flex items-center justify-center hover:bg-red-900/50 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ) : null}

            <FirebaseConfigNotice tone="light" />
          </div>
        ) : null}

        {/* Full-Screen Hero Banner */}
        <HeroBannerVideo>
          {() => (
            <div className="max-w-2xl space-y-5 sm:space-y-6 text-center lg:text-left mx-auto lg:mx-0">
              <p className="text-xs font-semibold tracking-[0.26em] uppercase text-[#7C5E0B]">
                Contemporary Men&apos;s Streetwear · Season Drop 01
              </p>
              <h1 className="text-3xl sm:text-5xl lg:text-6xl xl:text-7xl font-light tracking-[0.06em] uppercase leading-[1.08] sm:leading-[1.06] text-[#070709]">
                Engineered In Monochrome.
              </h1>
              <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#3A3A44] mx-auto lg:mx-0">
                Minimalist architectural silhouettes tailored for everyday movement. Explore
                heavyweight T-Shirts, structured Shirts, tailored Bottomwear, and monochrome
                Accessories.
              </p>

              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <Link
                  to="/shop"
                  className="inline-flex items-center gap-2 min-h-12 bg-[#D4AF37] border border-[#9E7B16]/40 text-[#070709] px-7 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] transition-colors"
                >
                  <span>Shop Now</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/category/t-shirts"
                  className="inline-flex items-center min-h-12 border border-[#070709]/35 bg-white/75 text-[#070709] px-6 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#070709] hover:text-white transition-colors"
                >
                  Explore Drops
                </Link>
                {!isAuthenticated ? (
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-2 min-h-12 border border-[#7C5E0B]/55 bg-white/55 px-5 text-xs font-semibold tracking-[0.16em] uppercase text-[#664D07] hover:border-[#070709] hover:bg-[#070709] hover:text-[#D4AF37] transition-colors"
                  >
                    <span>Customer Login</span>
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </HeroBannerVideo>

        {/* Category Navigation */}
        <section aria-labelledby="home-categories-heading" className="mx-auto max-w-7xl px-4 sm:px-6 py-9 sm:py-12 space-y-5 sm:space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
            <div className="space-y-1">
              <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
                Browse Collections
              </p>
              <h2
                id="home-categories-heading"
                className="text-xl sm:text-2xl font-light tracking-[0.1em] uppercase text-ink"
              >
                Shop By Category
              </h2>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-[#D4AF37] hover:text-[#E6C35A] transition-colors"
            >
              <span>View All Products</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {categories.map((category, idx) => {
              const catSlug = category.categorySlug || category.slug;
              const catName = category.categoryName || category.name;
              const indexLabel = String(idx + 1).padStart(2, '0');
              return (
                <Link
                  key={category.categoryId || catSlug}
                  to={`/category/${catSlug}`}
                  className="group border border-line bg-surface hover:border-[#D4AF37]/70 transition-colors flex flex-col justify-between p-4 sm:p-6 min-h-36 sm:min-h-48"
                >
                  <div className="flex items-start justify-between gap-2 sm:gap-3">
                    <span className="text-[11px] font-mono text-[#D4AF37]">
                      {indexLabel}
                    </span>
                    <div className="flex items-center gap-1.5 sm:gap-2">
                      {category.imageUrl ? (
                        <img
                          src={category.imageUrl}
                          alt={catName}
                          loading="lazy"
                          decoding="async"
                          className="h-8 w-8 sm:h-10 sm:w-10 border border-line object-cover"
                        />
                      ) : null}
                      <ArrowRight
                        className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-ink-muted group-hover:text-[#D4AF37] group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5 sm:space-y-2 pt-4 sm:pt-8">
                    <h3 className="text-sm sm:text-lg font-medium tracking-[0.1em] sm:tracking-[0.12em] uppercase text-ink">
                      {catName}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-ink-muted leading-relaxed line-clamp-2 sm:line-clamp-none">
                      {category.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* Featured Products */}
        <section
          aria-labelledby="featured-products-heading"
          className="border-t border-line bg-canvas"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-9 sm:py-12 space-y-5 sm:space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
              <div className="space-y-1">
                <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
                  Curated Selection
                </p>
                <h2
                  id="featured-products-heading"
                  className="text-xl sm:text-2xl font-light tracking-[0.1em] uppercase text-ink"
                >
                  Featured Pieces
                </h2>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-[#D4AF37] hover:text-[#E6C35A] transition-colors"
              >
                <span>Shop Full Catalog</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            {catalogError ? (
              <div className="border border-line bg-surface p-6 text-sm text-ink">
                {catalogError}
              </div>
            ) : catalogLoading ? (
              <div className="min-h-48" aria-busy="true" />
            ) : featuredProducts.length > 0 ? (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {featuredProducts.map((product) => (
                  <ProductCard key={product.productId} product={product} />
                ))}
              </div>
            ) : (
              <div className="border border-line bg-surface p-8 sm:p-10 text-center space-y-3">
                <p className="text-sm font-medium text-ink uppercase tracking-[0.14em]">
                  Catalog Launching Soon
                </p>
                <p className="text-xs text-ink-muted max-w-md mx-auto">
                  No active products are published in Firestore yet. Once administrators publish active
                  garments with variants, featured drops will appear here automatically.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* New Arrivals */}
        {newArrivals.length > 0 ? (
          <section
            aria-labelledby="new-arrivals-heading"
            className="border-t border-line bg-surface"
          >
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-9 sm:py-12 space-y-5 sm:space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-3 sm:gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
                    Just Landed
                  </p>
                  <h2
                    id="new-arrivals-heading"
                    className="text-xl sm:text-2xl font-light tracking-[0.1em] uppercase text-ink"
                  >
                    New Arrivals
                  </h2>
                </div>
                <Link
                  to="/shop?sort=newest"
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-[#D4AF37] hover:text-[#E6C35A] transition-colors"
                >
                  <span>View Latest</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                {newArrivals.map((product) => (
                  <ProductCard key={product.productId} product={product} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Brand Highlights */}
        <section className="border-t border-line bg-canvas">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 sm:py-10 grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            <div className="border border-line bg-surface p-5 sm:p-6 space-y-2">
              <Sparkles className="h-5 w-5 text-[#D4AF37]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink pt-1">
                Minimalist Streetwear
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Architectural luxury silhouettes crafted for effortless layering and longevity.
              </p>
            </div>

            <div className="border border-line bg-surface p-5 sm:p-6 space-y-2">
              <MessageCircle className="h-5 w-5 text-[#D4AF37]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink pt-1">
                WhatsApp Order Desk
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Submit your order at checkout and confirm directly with our team on WhatsApp.
              </p>
            </div>

            <div className="border border-line bg-surface p-5 sm:p-6 space-y-2">
              <Truck className="h-5 w-5 text-[#D4AF37]" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink pt-1">
                Firestore Order Tracking
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Every order summary is saved under your Customer ID in your personal order history.
              </p>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
