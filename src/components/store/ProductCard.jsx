import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Heart, Shirt } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { formatCurrency } from '../../utils/formatters';

export default function ProductCard({ product }) {
  const { isAuthenticated } = useAuth();
  const { isWishlisted, toggleWishlist } = useCart();
  const [togglingWishlist, setTogglingWishlist] = useState(false);
  const [previewColorId, setPreviewColorId] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const wishlisted = isWishlisted(product.productId);
  const activeColors = product.colors || [];
  const activeColor =
    activeColors.find((c) => c.colorId === previewColorId) || activeColors[0] || null;
  const displayImage = activeColor?.primaryImage || product.primaryImage;

  const handleWishlistClick = async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }
    if (togglingWishlist) return;
    setTogglingWishlist(true);
    try {
      await toggleWishlist(product.productId);
    } finally {
      setTogglingWishlist(false);
    }
  };

  return (
    <article className="group border border-line bg-canvas flex flex-col transition-all duration-300 hover:border-line-strong card-hover border-gradient">
      <Link
        to={`/product/${product.productId}${activeColor ? `?color=${encodeURIComponent(activeColor.colorId)}` : ''}`}
        className="relative block aspect-[3/4] bg-surface overflow-hidden"
      >
        {displayImage ? (
          <img
            src={displayImage}
            alt={product.productName}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-110"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-ink-muted p-4">
            <Shirt className="h-8 w-8 stroke-[1.25]" aria-hidden="true" />
            <span className="text-[10px] tracking-[0.2em] uppercase">STREET.THEORYY</span>
          </div>
        )}

        {!product.isAvailable ? (
          <span className="absolute top-3 left-3 bg-ink text-canvas px-3 py-1.5 text-[10px] font-medium tracking-[0.16em] uppercase shadow-lg">
            Out of Stock
          </span>
        ) : product.hasDiscount ? (
          <span className="absolute top-3 left-3 bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-black px-3 py-1.5 text-[10px] font-bold tracking-[0.16em] uppercase shadow-lg">
            Sale
          </span>
        ) : null}

        <button
          type="button"
          onClick={handleWishlistClick}
          disabled={togglingWishlist}
          aria-pressed={wishlisted}
          aria-label={
            wishlisted
              ? `Remove ${product.productName} from wishlist`
              : `Add ${product.productName} to wishlist`
          }
          className="absolute top-3 right-3 inline-flex items-center justify-center h-10 w-10 glass backdrop-blur-md text-ink hover:border-line-strong transition-all duration-300 cursor-pointer transform hover:scale-110"
        >
          <Heart
            className={`h-5 w-5 transition-all duration-300 ${wishlisted ? 'fill-[#D4AF37] text-[#D4AF37] scale-110' : 'text-ink'}`}
            aria-hidden="true"
          />
        </button>
      </Link>

      <div className="flex-1 p-5 flex flex-col justify-between gap-3 bg-gradient-to-b from-transparent to-surface/30">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] tracking-[0.2em] uppercase text-ink-muted font-medium">
              {product.categoryLabel}
            </p>
            {product.fit ? (
              <span className="text-[10px] tracking-[0.12em] uppercase text-ink-muted px-2 py-0.5 bg-surface border border-line">
                {product.fit}
              </span>
            ) : null}
          </div>
          <h3 className="text-sm font-semibold text-ink leading-snug line-clamp-2 group-hover:text-[#D4AF37] transition-colors duration-300">
            <Link
              to={`/product/${product.productId}${activeColor ? `?color=${encodeURIComponent(activeColor.colorId)}` : ''}`}
              className="hover:underline underline-offset-4"
            >
              {product.productName}
            </Link>
          </h3>

          {activeColors.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 pt-1" role="group" aria-label={`Available colors for ${product.productName}`}>
              {activeColors.slice(0, 6).map((c) => {
                const selected = activeColor?.colorId === c.colorId;
                return (
                  <button
                    key={c.colorId}
                    type="button"
                    onClick={() => setPreviewColorId(c.colorId)}
                    title={c.colorName}
                    aria-label={`Preview ${c.colorName} for ${product.productName}`}
                    aria-pressed={selected}
                    className={`h-5 w-5 border-2 cursor-pointer transition-all duration-300 ${
                      selected ? 'border-[#D4AF37] scale-125 ring-2 ring-[#D4AF37]/50 ring-offset-2 ring-offset-black shadow-lg' : 'border-neutral-600 hover:border-ink hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.colorCode }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-2 border-t border-line/50">
          <div className="flex items-baseline gap-2">
            <span className="text-base font-bold text-ink">
              {product.hasPriceRange
                ? `From ${formatCurrency(product.minSellingPrice)}`
                : formatCurrency(product.effectivePrice)}
            </span>
            {product.hasDiscount ? (
              <span className="text-xs text-ink-muted line-through">
                {formatCurrency(product.originalPrice)}
              </span>
            ) : null}
          </div>

          {product.sizes.length > 0 ? (
            <span className="text-[11px] text-ink-muted font-medium">
              {product.sizes.slice(0, 4).join(' · ')}
              {product.sizes.length > 4 ? ' +' : ''}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
