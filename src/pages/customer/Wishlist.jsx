import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import LoadingScreen from '../../components/common/LoadingScreen';
import ProductCard from '../../components/store/ProductCard';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { subscribeToActiveProducts } from '../../services/productService';

export default function Wishlist() {
  useDocumentTitle('Wishlist');
  const { wishlistIds, loading: cartLoading } = useCart();

  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);

  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeToActiveProducts(
      (list) => {
        if (!active) return;
        setProducts(list);
        setLoadingProducts(false);
      },
      () => {
        if (!active) return;
        setLoadingProducts(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const wishlistedProducts = useMemo(() => {
    const idSet = new Set(wishlistIds);
    return products.filter((p) => idSet.has(p.productId));
  }, [products, wishlistIds]);

  if (cartLoading || loadingProducts) {
    return <LoadingScreen message="Loading your wishlist..." tone="light" />;
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-10 space-y-8">
        <div className="border-b border-line pb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="text-[11px] tracking-[0.22em] uppercase text-ink-muted">Saved Pieces</p>
            <h1 className="text-3xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              Wishlist
            </h1>
          </div>
          <p className="text-xs tracking-[0.14em] uppercase text-ink-muted">
            {wishlistedProducts.length} {wishlistedProducts.length === 1 ? 'Item' : 'Items'}
          </p>
        </div>

        {wishlistedProducts.length === 0 ? (
          <div className="border border-line bg-surface p-12 text-center space-y-4">
            <Heart className="h-10 w-10 mx-auto text-ink-muted stroke-[1.25]" aria-hidden="true" />
            <h2 className="text-lg font-medium tracking-[0.12em] uppercase text-ink">
              Your Wishlist Is Empty
            </h2>
            <p className="text-sm text-ink-muted max-w-md mx-auto">
              Save garments from the Shop or Product pages to revisit them quickly later.
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center min-h-11 bg-ink text-canvas px-6 text-xs font-medium tracking-[0.16em] uppercase hover:bg-neutral-800"
            >
              Explore Shop
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {wishlistedProducts.map((product) => (
              <ProductCard key={product.productId} product={product} />
            ))}
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
