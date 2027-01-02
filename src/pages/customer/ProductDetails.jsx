import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  Heart,
  Minus,
  Plus,
  Shirt,
  ShoppingBag,
} from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import { useAuth } from '../../context/AuthContext';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { subscribeToProductById } from '../../services/productService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency } from '../../utils/formatters';
import { STORE_INFO } from '../../config/store';

export default function ProductDetails() {
  const { productId } = useParams();
  return <ProductDetailsContent key={productId || 'missing'} productId={productId} />;
}

function ProductDetailsContent({ productId }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { isAuthenticated } = useAuth();
  const { addToCart, isWishlisted, toggleWishlist } = useCart();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [selectedColorId, setSelectedColorId] = useState(() => searchParams.get('color') || '');
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);

  const [validationError, setValidationError] = useState('');
  const [adding, setAdding] = useState(false);
  const [addedSuccess, setAddedSuccess] = useState(false);

  useDocumentTitle(product ? product.productName : 'Product Details');

  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeToProductById(
      productId,
      (fetched) => {
        if (!active) return;
        setProduct(fetched);
        setLoadError('');
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setLoadError(
          getReadableFirebaseError(err, 'Unable to load product details right now.'),
        );
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [productId]);

  const activeColors = useMemo(() => product?.colors || [], [product]);

  const selectedColor = useMemo(() => {
    if (activeColors.length === 0) return null;
    return (
      activeColors.find((c) => c.colorId === selectedColorId) ||
      activeColors.find((c) => c.hasInStockVariant) ||
      activeColors[0]
    );
  }, [activeColors, selectedColorId]);

  const colorImages = useMemo(() => {
    if (!selectedColor) return [];
    return selectedColor.images || [];
  }, [selectedColor]);

  const colorVariants = useMemo(() => {
    if (!selectedColor) return [];
    return selectedColor.variants || [];
  }, [selectedColor]);

  const selectedVariant = useMemo(() => {
    if (colorVariants.length === 0) return null;
    return (
      colorVariants.find((v) => v.variantId === selectedVariantId) ||
      colorVariants.find((v) => v.isActive && v.stockQuantity > 0) ||
      colorVariants[0]
    );
  }, [colorVariants, selectedVariantId]);

  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 bg-canvas" aria-busy="true" />
        <Footer />
      </div>
    );
  }

  if (loadError || !product) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-4xl px-4 sm:px-6 py-16">
          <div className="border border-line bg-surface p-10 text-center space-y-4">
            <h1 className="text-xl font-medium tracking-[0.14em] uppercase text-ink">
              Product Unavailable
            </h1>
            <p className="text-sm text-ink-muted">
              {loadError || 'This product does not exist or is currently unavailable.'}
            </p>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 min-h-11 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Shop</span>
            </Link>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const safeImageIndex = activeImageIndex < colorImages.length ? activeImageIndex : 0;
  const currentImage =
    colorImages[safeImageIndex]?.imageUrl ||
    selectedColor?.primaryImage ||
    product.primaryImage;
  const currentAlt =
    colorImages[safeImageIndex]?.altText ||
    `${product.productName} — ${selectedColor?.colorName || ''}`;

  const variantInStock = Boolean(
    selectedVariant && selectedVariant.isActive && selectedVariant.stockQuantity > 0,
  );
  const maxQuantity = variantInStock
    ? Math.min(STORE_INFO.MAX_ITEM_QUANTITY, selectedVariant.stockQuantity)
    : 1;
  const safeQuantity = Math.min(Math.max(1, quantity), maxQuantity);

  const displaySellingPrice = selectedVariant
    ? selectedVariant.sellingPrice
    : product.effectivePrice;
  const displayOriginalPrice = selectedVariant
    ? selectedVariant.originalPrice
    : product.originalPrice;
  const variantHasDiscount =
    displaySellingPrice > 0 && displayOriginalPrice > displaySellingPrice;

  const wishlisted = isWishlisted(product.productId);

  const handleSelectColor = (color) => {
    setSelectedColorId(color.colorId);
    setActiveImageIndex(0);
    setSelectedVariantId('');
    setQuantity(1);
    setValidationError('');
    setAddedSuccess(false);
  };

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.variantId);
    setQuantity(1);
    setValidationError('');
    setAddedSuccess(false);
  };

  const handleAddToCart = async () => {
    setValidationError('');
    setAddedSuccess(false);

    if (!product.isAvailable) {
      setValidationError('This product is currently out of stock.');
      return;
    }

    if (!selectedColor) {
      setValidationError('Please select a color before adding to cart.');
      return;
    }

    if (!selectedVariant) {
      setValidationError('Please select a size before adding to cart.');
      return;
    }

    if (!variantInStock) {
      setValidationError('The selected color and size variant is currently out of stock.');
      return;
    }

    if (safeQuantity < 1 || safeQuantity > selectedVariant.stockQuantity) {
      setValidationError(`Only ${selectedVariant.stockQuantity} unit(s) available for this variant.`);
      return;
    }

    if (!isAuthenticated) {
      navigate('/login', { state: { from: location } });
      return;
    }

    setAdding(true);
    try {
      await addToCart(product, {
        color: selectedColor,
        variant: selectedVariant,
        size: selectedVariant.size,
        quantity: safeQuantity,
      });
      setAddedSuccess(true);
    } catch (err) {
      setValidationError(err?.message || 'Could not add item to cart.');
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-5 sm:py-10 space-y-5 sm:space-y-8">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
          <Link to="/" className="hover:text-ink">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link
            to={product.categorySlug ? `/category/${product.categorySlug}` : '/shop'}
            className="hover:text-ink"
          >
            {product.categoryLabel}
          </Link>
          <span aria-hidden="true">/</span>
          <span className="text-ink font-medium truncate max-w-[12rem] sm:max-w-xs">{product.productName}</span>
        </nav>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10">
          {/* Product Gallery (Bound to Selected Color) */}
          <div className="lg:col-span-7 space-y-3 sm:space-y-4 min-w-0">
            <div className="border border-line bg-surface overflow-hidden flex items-center justify-center h-[340px] sm:h-[480px] lg:h-[600px] w-full">
              {currentImage ? (
                <img
                  src={currentImage}
                  alt={currentAlt}
                  decoding="async"
                  className="max-w-full max-h-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-3 text-ink-muted">
                  <Shirt className="h-12 w-12 stroke-[1.25]" aria-hidden="true" />
                  <span className="text-xs tracking-[0.2em] uppercase">STREET.THEORYY</span>
                </div>
              )}
            </div>

            {colorImages.length > 1 ? (
              <div className="flex overflow-x-auto sm:grid sm:grid-cols-5 gap-2.5 sm:gap-3 pb-1 scrollbar-hide">
                {colorImages.map((img, idx) => (
                  <button
                    key={img.imageId || `${img.imageUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImageIndex(idx)}
                    aria-label={`View ${selectedColor?.colorName || ''} image ${idx + 1}`}
                    aria-current={safeImageIndex === idx ? 'true' : undefined}
                    className={`w-16 h-20 sm:w-auto sm:h-24 shrink-0 border overflow-hidden bg-surface cursor-pointer flex items-center justify-center transition-colors ${
                      safeImageIndex === idx
                        ? 'border-[#D4AF37] ring-1 ring-[#D4AF37]'
                        : 'border-line hover:border-white'
                    }`}
                  >
                    <img
                      src={img.imageUrl}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="max-w-full max-h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Product Details & Color/Variant Selection Controls */}
          <div className="lg:col-span-5 space-y-6">
            <div className="space-y-2 border-b border-line pb-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs tracking-[0.18em] uppercase text-ink-muted">
                  {[product.categoryLabel, product.gender, product.fit].filter(Boolean).join(' · ')}
                </span>
                <span
                  className={`px-2.5 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase border ${
                    variantInStock
                      ? 'border-[#D4AF37]/60 bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-red-500/50 bg-red-950/40 text-red-200'
                  }`}
                >
                  {variantInStock ? `In Stock (${selectedVariant.stockQuantity})` : 'Out of Stock'}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-light tracking-[0.06em] uppercase text-ink">
                {product.productName}
              </h1>

              {/* DRD Section 9: Dynamic variant price */}
              <div className="flex items-baseline gap-3 pt-1">
                <span className="text-2xl font-semibold text-ink">
                  {formatCurrency(displaySellingPrice)}
                </span>
                {variantHasDiscount ? (
                  <span className="text-base text-ink-muted line-through">
                    {formatCurrency(displayOriginalPrice)}
                  </span>
                ) : null}
              </div>

              {selectedVariant?.sku ? (
                <p className="text-[11px] font-mono text-ink-muted pt-1">
                  SKU: {selectedVariant.sku}
                </p>
              ) : null}
            </div>

            {product.description ? (
              <div className="space-y-2">
                <h2 className="text-xs font-semibold tracking-[0.18em] uppercase text-ink">
                  Description
                </h2>
                <p className="text-sm text-ink-muted leading-relaxed whitespace-pre-line">
                  {product.description}
                </p>
              </div>
            ) : null}

            {/* Color Selection */}
            {activeColors.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
                    Select Color <span aria-hidden="true">*</span>
                  </span>
                  {selectedColor ? (
                    <span className="text-xs text-ink-muted">
                      Selected: {selectedColor.colorName}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Select color">
                  {activeColors.map((color) => {
                    const active = selectedColor?.colorId === color.colorId;
                    return (
                      <button
                        key={color.colorId}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => handleSelectColor(color)}
                        className={`inline-flex items-center gap-2 min-h-11 px-3.5 border text-xs tracking-[0.12em] uppercase transition-colors cursor-pointer ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] font-semibold'
                            : 'border-[#2F2F3A] bg-surface text-neutral-200 hover:border-[#D4AF37]'
                        }`}
                      >
                        <span
                          className="h-3.5 w-3.5 border border-neutral-400 shrink-0"
                          style={{ backgroundColor: color.colorCode }}
                          aria-hidden="true"
                        />
                        <span>{color.colorName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Size / Variant Selection */}
            {colorVariants.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
                    Select Size <span aria-hidden="true">*</span>
                  </span>
                  {selectedVariant ? (
                    <span className="text-xs text-ink-muted">
                      Selected: {selectedVariant.size}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Select size">
                  {colorVariants.map((variant) => {
                    const active = selectedVariant?.variantId === variant.variantId;
                    const outOfStock = !variant.isActive || variant.stockQuantity <= 0;
                    return (
                      <button
                        key={variant.variantId}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={outOfStock}
                        onClick={() => handleSelectVariant(variant)}
                        title={
                          outOfStock
                            ? `${variant.size} — Out of stock`
                            : `${variant.size} — ${formatCurrency(variant.sellingPrice)} (${variant.stockQuantity} left)`
                        }
                        className={`min-w-12 min-h-11 px-4 border text-xs tracking-[0.14em] uppercase transition-colors cursor-pointer disabled:opacity-35 disabled:line-through disabled:cursor-not-allowed ${
                          active
                            ? 'border-[#D4AF37] bg-[#D4AF37] text-[#070709] font-semibold'
                            : 'border-[#2F2F3A] bg-surface text-neutral-200 hover:border-[#D4AF37] hover:text-[#D4AF37]'
                        }`}
                      >
                        {variant.size}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {/* Quantity Selection */}
            <div className="space-y-2.5">
              <span className="block text-xs font-semibold tracking-[0.16em] uppercase text-ink">
                Quantity
              </span>
              <div className="inline-flex items-center border border-line">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  disabled={!variantInStock || safeQuantity <= 1}
                  aria-label="Decrease quantity"
                  className="inline-flex items-center justify-center h-11 w-11 text-ink hover:bg-surface disabled:opacity-40 cursor-pointer"
                >
                  <Minus className="h-4 w-4" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  className="min-w-12 text-center text-sm font-medium text-ink"
                >
                  {safeQuantity}
                </span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                  disabled={!variantInStock || safeQuantity >= maxQuantity}
                  aria-label="Increase quantity"
                  className="inline-flex items-center justify-center h-11 w-11 text-ink hover:bg-surface disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {validationError ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 border border-red-500/60 bg-red-950/40 p-3.5 text-sm text-red-100"
              >
                <AlertCircle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{validationError}</span>
              </div>
            ) : null}

            {addedSuccess ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-wrap items-center justify-between gap-3 border border-[#D4AF37]/60 bg-[#181610] p-3.5 text-sm text-[#E6C35A]"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  Added to your shopping cart.
                </span>
                <Link
                  to="/cart"
                  className="text-xs font-semibold tracking-[0.16em] uppercase underline underline-offset-4 hover:text-white"
                >
                  View Cart
                </Link>
              </div>
            ) : null}

            {/* Primary Action Buttons */}
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <button
                type="button"
                onClick={handleAddToCart}
                disabled={adding || !variantInStock}
                className="flex-1 inline-flex items-center justify-center gap-2 min-h-12 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span>
                  {!variantInStock
                    ? 'Out of Stock'
                    : adding
                      ? 'Adding...'
                      : 'Add To Cart'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    navigate('/login', { state: { from: location } });
                    return;
                  }
                  toggleWishlist(product.productId);
                }}
                aria-pressed={wishlisted}
                className={`inline-flex items-center justify-center gap-2 min-h-12 border px-5 text-xs font-medium tracking-[0.16em] uppercase transition-colors cursor-pointer ${
                  wishlisted
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-[#383846] bg-[#18181F] text-white hover:border-[#D4AF37] hover:text-[#D4AF37]'
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${wishlisted ? 'fill-[#D4AF37] text-[#D4AF37]' : 'text-current'}`}
                  aria-hidden="true"
                />
                <span>{wishlisted ? 'Saved' : 'Save'}</span>
              </button>
            </div>

            {/* Product Specifications (Material, Care, Tags) */}
            {product.material || product.careInstructions || (product.tags || []).length > 0 ? (
              <dl className="border-t border-line pt-5 space-y-3 text-xs">
                {product.material ? (
                  <div>
                    <dt className="font-semibold uppercase tracking-[0.14em] text-ink">
                      Material
                    </dt>
                    <dd className="mt-1 text-ink-muted">{product.material}</dd>
                  </div>
                ) : null}
                {product.careInstructions ? (
                  <div>
                    <dt className="font-semibold uppercase tracking-[0.14em] text-ink">
                      Care Instructions
                    </dt>
                    <dd className="mt-1 text-ink-muted">{product.careInstructions}</dd>
                  </div>
                ) : null}
                {(product.tags || []).length > 0 ? (
                  <div>
                    <dt className="font-semibold uppercase tracking-[0.14em] text-ink">
                      Tags
                    </dt>
                    <dd className="mt-1.5 flex flex-wrap gap-1.5">
                      {product.tags.map((tag) => (
                        <span
                          key={tag}
                          className="border border-line bg-surface px-2 py-0.5 text-[11px] text-ink-muted"
                        >
                          #{tag}
                        </span>
                      ))}
                    </dd>
                  </div>
                ) : null}
              </dl>
            ) : null}
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
