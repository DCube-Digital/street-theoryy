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
    <article className="group border border-line bg-canvas flex flex-col transition-colors hover:border-ink">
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
            className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center gap-2 text-ink-muted p-4">
            <Shirt className="h-8 w-8 stroke-[1.25]" aria-hidden="true" />
            <span className="text-[10px] tracking-[0.2em] uppercase">STREET.THEORYY</span>
          </div>
        )}

        {!product.isAvailable ? (
          <span className="absolute top-3 left-3 bg-ink text-canvas px-2.5 py-1 text-[10px] font-medium tracking-[0.16em] uppercase">
            Out of Stock
          </span>
        ) : product.hasDiscount ? (
          <span className="absolute top-3 left-3 bg-ink text-canvas px-2.5 py-1 text-[10px] font-medium tracking-[0.16em] uppercase">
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
          className="absolute top-3 right-3 inline-flex items-center justify-center h-9 w-9 border border-line bg-canvas/90 text-ink hover:border-ink transition-colors cursor-pointer"
        >
          <Heart
            className={`h-4 w-4 ${wishlisted ? 'fill-ink text-ink' : 'text-ink'}`}
            aria-hidden="true"
          />
        </button>
      </Link>

      <div className="flex-1 p-4 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] tracking-[0.16em] uppercase text-ink-muted">
              {product.categoryLabel}
            </p>
            {product.fit ? (
              <span className="text-[10px] tracking-[0.12em] uppercase text-ink-muted">
                {product.fit}
              </span>
            ) : null}
          </div>
          <h3 className="text-sm font-medium text-ink leading-snug line-clamp-2">
            <Link
              to={`/product/${product.productId}${activeColor ? `?color=${encodeURIComponent(activeColor.colorId)}` : ''}`}
              className="hover:underline underline-offset-4"
            >
              {product.productName}
            </Link>
          </h3>

          {activeColors.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1" role="group" aria-label={`Available colors for ${product.productName}`}>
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
                    className={`h-4 w-4 border cursor-pointer transition-transform ${
                      selected ? 'border-ink scale-110 ring-1 ring-ink ring-offset-1' : 'border-neutral-400 hover:border-ink'
                    }`}
                    style={{ backgroundColor: c.colorCode }}
                  />
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex items-baseline justify-between gap-2 pt-1">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-ink">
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
            <span className="text-[11px] text-ink-muted">
              {product.sizes.slice(0, 4).join(' · ')}
              {product.sizes.length > 4 ? ' +' : ''}
            </span>
          ) : null}
        </div>
      </div>
    </article>
  );
}
