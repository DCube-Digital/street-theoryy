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
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 outline-none">
        {accessDeniedMessage ? (
          <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6">
            <div
              role="alert"
              className="flex items-start justify-between gap-4 border border-ink bg-surface p-4 text-sm text-ink"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden="true" />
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
                className="min-h-9 min-w-9 inline-flex items-center justify-center hover:bg-line cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : null}

        <div className="mx-auto max-w-7xl px-4 sm:px-6 pt-6">
          <FirebaseConfigNotice tone="light" />
        </div>

        {/* Full-Screen Hero Banner */}
        <HeroBannerVideo>
          {({ isVideoActive }) => (
            <div className="max-w-3xl space-y-6">
              <p
                className={`text-xs font-medium tracking-[0.26em] uppercase ${
                  isVideoActive ? 'text-white/80' : 'text-ink-muted'
                }`}
              >
                Contemporary Men&apos;s Streetwear · Season Drop 01
              </p>
              <h1
                className={`text-4xl sm:text-6xl lg:text-7xl font-light tracking-[0.06em] uppercase leading-[1.06] ${
                  isVideoActive ? 'text-canvas' : 'text-ink'
                }`}
              >
                Engineered In Monochrome.
              </h1>
              <p
                className={`max-w-xl text-sm sm:text-base leading-relaxed ${
                  isVideoActive ? 'text-white/85' : 'text-ink-muted'
                }`}
              >
                Minimalist architectural silhouettes tailored for everyday movement. Explore
                heavyweight T-Shirts, structured Shirts, tailored Bottomwear, and monochrome
                Accessories.
              </p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <Link
                  to="/shop"
                  className={`inline-flex items-center gap-2 min-h-12 px-7 text-xs font-medium tracking-[0.18em] uppercase transition-colors ${
                    isVideoActive
                      ? 'bg-canvas text-ink hover:bg-neutral-200'
                      : 'bg-ink text-canvas hover:bg-neutral-800'
                  }`}
                >
                  <span>Shop Now</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/category/t-shirts"
                  className={`inline-flex items-center min-h-12 border px-6 text-xs font-medium tracking-[0.18em] uppercase transition-colors ${
                    isVideoActive
                      ? 'border-canvas bg-transparent text-canvas hover:bg-canvas hover:text-ink'
                      : 'border-ink bg-canvas text-ink hover:bg-ink hover:text-canvas'
                  }`}
                >
                  Explore Drops
                </Link>
                {!isAuthenticated ? (
                  <Link
                    to="/login"
                    className={`inline-flex items-center gap-2 min-h-12 border px-5 text-xs tracking-[0.16em] uppercase transition-colors ${
                      isVideoActive
                        ? 'border-white/40 bg-black/50 text-canvas hover:border-canvas'
                        : 'border-line bg-canvas text-ink hover:border-ink'
                    }`}
                  >
                    <span>Customer Login</span>
                  </Link>
                ) : null}
              </div>
            </div>
          )}
        </HeroBannerVideo>

        {/* Category Navigation */}
        <section aria-labelledby="home-categories-heading" className="mx-auto max-w-7xl px-4 sm:px-6 py-14 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] tracking-[0.22em] uppercase text-ink-muted">
                Browse Collections
              </p>
              <h2
                id="home-categories-heading"
                className="text-2xl font-light tracking-[0.1em] uppercase text-ink"
              >
                Shop By Category
              </h2>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:underline underline-offset-4"
            >
              <span>View All Products</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {categories.map((category, idx) => {
              const catSlug = category.categorySlug || category.slug;
              const catName = category.categoryName || category.name;
              const indexLabel = String(idx + 1).padStart(2, '0');
              return (
                <Link
                  key={category.categoryId || catSlug}
                  to={`/category/${catSlug}`}
                  className="group border border-line bg-canvas hover:border-ink transition-colors flex flex-col justify-between p-6 min-h-48"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[11px] font-mono text-ink-muted">
                      {indexLabel}
                    </span>
                    <div className="flex items-center gap-2">
                      {category.imageUrl ? (
                        <img
                          src={category.imageUrl}
                          alt={catName}
                          loading="lazy"
                          decoding="async"
                          className="h-10 w-10 border border-line object-cover"
                        />
                      ) : null}
                      <ArrowRight
                        className="h-4 w-4 text-ink-muted group-hover:text-ink group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                  <div className="space-y-2 pt-8">
                    <h3 className="text-lg font-medium tracking-[0.12em] uppercase text-ink">
                      {catName}
                    </h3>
                    <p className="text-xs text-ink-muted leading-relaxed">{category.description}</p>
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
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-[11px] tracking-[0.22em] uppercase text-ink-muted">
                  Curated Selection
                </p>
                <h2
                  id="featured-products-heading"
                  className="text-2xl font-light tracking-[0.1em] uppercase text-ink"
                >
                  Featured Pieces
                </h2>
              </div>
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:underline underline-offset-4"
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
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((slot) => (
                  <div key={slot} className="border border-line bg-surface h-96 animate-pulse" />
                ))}
              </div>
            ) : featuredProducts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {featuredProducts.map((product) => (
                  <ProductCard key={product.productId} product={product} />
                ))}
              </div>
            ) : (
              <div className="border border-line bg-surface p-10 text-center space-y-3">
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
            <div className="mx-auto max-w-7xl px-4 sm:px-6 py-14 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-[11px] tracking-[0.22em] uppercase text-ink-muted">
                    Just Landed
                  </p>
                  <h2
                    id="new-arrivals-heading"
                    className="text-2xl font-light tracking-[0.1em] uppercase text-ink"
                  >
                    New Arrivals
                  </h2>
                </div>
                <Link
                  to="/shop?sort=newest"
                  className="inline-flex items-center gap-1.5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:underline underline-offset-4"
                >
                  <span>View Latest</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {newArrivals.map((product) => (
                  <ProductCard key={product.productId} product={product} />
                ))}
              </div>
            </div>
          </section>
        ) : null}

        {/* Brand Highlights */}
        <section className="border-t border-line bg-canvas">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="border border-line p-6 space-y-2">
              <Sparkles className="h-5 w-5 text-ink" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink pt-1">
                Minimalist Streetwear
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Clean black-and-white silhouettes designed for effortless layering and longevity.
              </p>
            </div>

            <div className="border border-line p-6 space-y-2">
              <MessageCircle className="h-5 w-5 text-ink" aria-hidden="true" />
              <h3 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink pt-1">
                WhatsApp Order Desk
              </h3>
              <p className="text-xs text-ink-muted leading-relaxed">
                Submit your order at checkout and confirm directly with our team on WhatsApp.
              </p>
            </div>

            <div className="border border-line p-6 space-y-2">
              <Truck className="h-5 w-5 text-ink" aria-hidden="true" />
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
