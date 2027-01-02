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
    <article className="group border border-line bg-surface flex flex-col transition-all duration-300 hover:border-[#D4AF37]/60 card-hover border-gradient min-w-0">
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
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-ink-muted p-3 sm:p-4">
            <Shirt className="h-7 w-7 sm:h-8 sm:w-8 stroke-[1.25]" aria-hidden="true" />
            <span className="text-[9px] sm:text-[10px] tracking-[0.2em] uppercase">
              STREET.THEORYY
            </span>
          </div>
        )}

        {!product.isAvailable ? (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-ink text-canvas px-2 py-1 sm:px-3 sm:py-1.5 text-[9px] sm:text-[10px] font-medium tracking-[0.14em] sm:tracking-[0.16em] uppercase shadow-lg">
            Out of Stock
          </span>
        ) : product.hasDiscount ? (
          <span className="absolute top-2 left-2 sm:top-3 sm:left-3 bg-gradient-to-r from-[#D4AF37] to-[#FFD700] text-black px-2 py-1 sm:px-3 sm:py-1.5 text-[9px] sm:text-[10px] font-bold tracking-[0.14em] sm:tracking-[0.16em] uppercase shadow-lg">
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
          className="absolute top-2 right-2 sm:top-3 sm:right-3 inline-flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 glass backdrop-blur-md text-ink hover:border-line-strong transition-all duration-300 cursor-pointer transform hover:scale-110"
        >
          <Heart
            className={`h-4 w-4 sm:h-5 sm:w-5 transition-all duration-300 ${
              wishlisted ? 'fill-[#D4AF37] text-[#D4AF37] scale-110' : 'text-ink'
            }`}
            aria-hidden="true"
          />
        </button>
      </Link>

      <div className="flex-1 p-3 sm:p-5 flex flex-col justify-between gap-2 sm:gap-3 bg-gradient-to-b from-transparent to-surface/30 min-w-0">
        <div className="space-y-1.5 sm:space-y-2 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <p className="text-[10px] sm:text-[11px] tracking-[0.16em] sm:tracking-[0.2em] uppercase text-ink-muted font-medium truncate">
              {product.categoryLabel}
            </p>
            {product.fit ? (
              <span className="hidden sm:inline-block shrink-0 text-[10px] tracking-[0.12em] uppercase text-ink-muted px-2 py-0.5 bg-surface border border-line">
                {product.fit}
              </span>
            ) : null}
          </div>

          <h3 className="text-xs sm:text-sm font-semibold text-ink leading-snug line-clamp-2 group-hover:text-[#D4AF37] transition-colors duration-300">
            <Link
              to={`/product/${product.productId}${activeColor ? `?color=${encodeURIComponent(activeColor.colorId)}` : ''}`}
              className="hover:underline underline-offset-4"
            >
              {product.productName}
            </Link>
          </h3>

          {activeColors.length > 0 ? (
            <div
              className="flex flex-wrap items-center gap-1.5 sm:gap-2 pt-0.5 sm:pt-1"
              role="group"
              aria-label={`Available colors for ${product.productName}`}
            >
              {activeColors.slice(0, 5).map((c) => {
                const selected = activeColor?.colorId === c.colorId;
                return (
                  <button
                    key={c.colorId}
                    type="button"
                    onClick={() => setPreviewColorId(c.colorId)}
                    title={c.colorName}
                    aria-label={`Preview ${c.colorName} for ${product.productName}`}
                    aria-pressed={selected}
                    className={`h-4 w-4 sm:h-5 sm:w-5 border cursor-pointer transition-all duration-300 ${
                      selected
                        ? 'border-[#D4AF37] scale-115 sm:scale-125 ring-2 ring-[#D4AF37]/50 ring-offset-1 sm:ring-offset-2 ring-offset-[#111115] shadow-lg'
                        : 'border-neutral-600 hover:border-ink hover:scale-110'
                    }`}
                    style={{ backgroundColor: c.colorCode }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 pt-2 border-t border-line/50">
          <div className="flex flex-wrap items-baseline gap-1.5 sm:gap-2">
            <span className="text-sm sm:text-base font-bold text-ink">
              {product.hasPriceRange
                ? `From ${formatCurrency(product.minSellingPrice)}`
                : formatCurrency(product.effectivePrice)}
            </span>
            {product.hasDiscount ? (
              <span className="text-[11px] sm:text-xs text-ink-muted line-through">
                {formatCurrency(product.originalPrice)}
              </span>
            ) : null}
          </div>

          {product.sizes.length > 0 ? (
            <span className="hidden sm:inline text-[11px] text-ink-muted font-medium truncate">
              {product.sizes.slice(0, 4).join(' · ')}
              {product.sizes.length > 4 ? ' +' : ''}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
