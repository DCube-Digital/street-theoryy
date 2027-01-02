import { Link } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { ArrowRight, Minus, Plus, Shirt, ShoppingBag, Trash2 } from 'lucide-react';
import Footer from '../../components/common/Footer';
import Header from '../../components/common/Header';
import CartItemErrorBoundary from '../../components/common/CartItemErrorBoundary';
import { STORE_INFO } from '../../config/store';
import { useCart } from '../../context/CartContext';
import { useDocumentTitle } from '../../hooks/useDocumentTitle';
import { buildCartItemKey, getCartItemUnitPrice } from '../../services/cartService';
import { formatCurrency } from '../../utils/formatters';

export default function Cart() {
  useDocumentTitle('Shopping Cart');
  const {
    items,
    loading,
    syncing,
    cartError,
    totalQuantity,
    subtotal,
    updateItemQuantity,
    removeFromCart,
  } = useCart();

  // Local state for direct quantity input
  const [editingQuantity, setEditingQuantity] = useState({});

  // Memoize cart item keys to avoid recalculation
  const itemsWithKeys = useMemo(() => {
    return items.map((item) => ({
      ...item,
      itemKey: buildCartItemKey(
        item.productId,
        item.size,
        item.color,
        item.variantId,
        item.colorId,
      ),
    }));
  }, [items]);

  const handleQuantityInputChange = (itemKey, value) => {
    setEditingQuantity((prev) => ({ ...prev, [itemKey]: value }));
  };

  const handleQuantityInputBlur = async (itemKey, currentQuantity) => {
    const inputValue = editingQuantity[itemKey];
    if (inputValue === undefined || inputValue === '') {
      setEditingQuantity((prev) => {
        const next = { ...prev };
        delete next[itemKey];
        return next;
      });
      return;
    }

    const newQuantity = Math.floor(Number(inputValue) || 0);
    if (newQuantity !== currentQuantity) {
      await updateItemQuantity(itemKey, newQuantity);
    }

    setEditingQuantity((prev) => {
      const next = { ...prev };
      delete next[itemKey];
      return next;
    });
  };

  const handleQuantityInputKeyDown = (e, itemKey, currentQuantity) => {
    if (e.key === 'Enter') {
      e.target.blur();
    } else if (e.key === 'Escape') {
      setEditingQuantity((prev) => {
        const next = { ...prev };
        delete next[itemKey];
        return next;
      });
      e.target.blur();
    }
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-canvas text-ink flex flex-col">
        <Header />
        <main id="storefront" tabIndex={-1} className="flex-1 bg-canvas" aria-busy="true" />
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-canvas text-ink flex flex-col">
      <Header />

      <main id="storefront" tabIndex={-1} className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-6 sm:py-10 space-y-6 sm:space-y-8">
        <div className="border-b border-line pb-5 sm:pb-6 flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
              Bag &amp; Review
            </p>
            <h1 className="text-2xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              Shopping Cart
            </h1>
          </div>
          <p className="text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
            {totalQuantity} {totalQuantity === 1 ? 'Item' : 'Items'}
          </p>
        </div>

        {cartError ? (
          <div role="alert" className="border border-red-500/60 bg-red-950/40 p-4 text-sm text-red-100">
            {cartError}
          </div>
        ) : null}

        {items.length === 0 ? (
          <div className="border border-line bg-surface p-12 text-center space-y-5">
            <ShoppingBag 
              className="h-10 w-10 mx-auto text-[#D4AF37]/70 stroke-[1.25]" 
              aria-hidden="true"
              role="img"
              aria-label="Empty shopping cart"
            />
            <div className="space-y-2">
              <h2 className="text-lg font-medium tracking-[0.12em] uppercase text-ink">
                Your Cart Is Empty
              </h2>
              <p className="text-sm text-ink-muted max-w-md mx-auto">
                Explore T-Shirts, Shirts, Bottomwear, and Accessories to add pieces to your bag.
              </p>
            </div>
            <Link
              to="/shop"
              className="inline-flex items-center gap-2 min-h-12 bg-[#D4AF37] text-[#070709] px-7 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] transition-colors"
            >
              <span>Continue Shopping</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Cart Items List */}
            <section aria-label="Cart items" className="lg:col-span-8 divide-y divide-line border border-line bg-surface">
              {itemsWithKeys.map((item) => {
                const itemKey = item.itemKey;
                const unitPrice = getCartItemUnitPrice(item);
                const lineTotal = unitPrice * item.quantity;
                const detailLink = `/product/${item.productId}${item.colorId ? `?color=${encodeURIComponent(item.colorId)}` : ''}`;
                const isMaxQuantity = item.quantity >= STORE_INFO.MAX_ITEM_QUANTITY;
                const displayQuantity = editingQuantity[itemKey] ?? item.quantity;

                return (
                  <CartItemErrorBoundary
                    key={itemKey}
                    onRemove={() => removeFromCart(itemKey)}
                  >
                    <article
                      className="p-4 sm:p-6 flex items-start gap-3.5 sm:gap-6 bg-surface"
                    >
                    <Link
                      to={detailLink}
                      className="w-20 sm:w-28 aspect-[3/4] bg-surface border border-line shrink-0 overflow-hidden flex items-center justify-center"
                    >
                      {item.imageUrl ? (
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <Shirt className="h-6 w-6 text-ink-muted" aria-hidden="true" />
                      )}
                    </Link>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-3 sm:gap-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          {item.category ? (
                            <p className="text-[11px] tracking-[0.16em] uppercase text-ink-muted">
                              {item.category}
                            </p>
                          ) : null}
                          <h2 className="text-base font-medium text-ink">
                            <Link
                              to={detailLink}
                              className="hover:underline underline-offset-4"
                            >
                              {item.name}
                            </Link>
                          </h2>
                          <div className="flex flex-wrap gap-3 text-xs text-ink-muted pt-0.5">
                            {item.size ? <span>Size: {item.size}</span> : null}
                            {item.color ? <span>Color: {item.color}</span> : null}
                            {item.sku ? <span className="font-mono">SKU: {item.sku}</span> : null}
                            <span>Unit: {formatCurrency(unitPrice)}</span>
                          </div>
                        </div>

                        <p className="text-base font-semibold text-ink">
                          {formatCurrency(lineTotal)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-line">
                        <div className="inline-flex items-center border border-line">
                          <button
                            type="button"
                            disabled={syncing || item.quantity <= 1}
                            onClick={() => updateItemQuantity(itemKey, item.quantity - 1)}
                            aria-label={`Decrease quantity for ${item.name}`}
                            className="inline-flex items-center justify-center h-10 w-10 text-ink hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          
                          <label htmlFor={`qty-${itemKey}`} className="sr-only">
                            Quantity for {item.name}
                          </label>
                          <input
                            id={`qty-${itemKey}`}
                            type="number"
                            min="1"
                            max={STORE_INFO.MAX_ITEM_QUANTITY}
                            value={displayQuantity}
                            disabled={syncing}
                            onChange={(e) => handleQuantityInputChange(itemKey, e.target.value)}
                            onBlur={() => handleQuantityInputBlur(itemKey, item.quantity)}
                            onKeyDown={(e) => handleQuantityInputKeyDown(e, itemKey, item.quantity)}
                            className="w-14 text-center text-sm font-medium text-ink bg-transparent border-0 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-ink disabled:opacity-40"
                            aria-label={`Quantity: ${item.quantity}`}
                          />
                          
                          <button
                            type="button"
                            disabled={syncing || isMaxQuantity}
                            onClick={() => updateItemQuantity(itemKey, item.quantity + 1)}
                            aria-label={`Increase quantity for ${item.name}${isMaxQuantity ? ' (maximum reached)' : ''}`}
                            className="inline-flex items-center justify-center h-10 w-10 text-ink hover:bg-surface disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        {isMaxQuantity && (
                          <span className="text-xs text-ink-muted">
                            Maximum quantity reached
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={syncing}
                          onClick={() => removeFromCart(itemKey)}
                          aria-label={`Remove ${item.name} from cart`}
                          className="inline-flex items-center gap-1.5 min-h-10 px-2 text-xs tracking-[0.12em] uppercase text-ink-muted hover:text-red-300 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>
                  </article>
                </CartItemErrorBoundary>
                );
              })}
            </section>

            {/* Summary Panel */}
            <aside className="lg:col-span-4 border border-line bg-surface p-6 space-y-6">
              <h2 className="text-sm font-semibold tracking-[0.18em] uppercase text-ink border-b border-line pb-4">
                Order Summary
              </h2>

              <dl className="space-y-3 text-sm">
                <div className="flex items-center justify-between text-ink-muted">
                  <dt>Total Quantity</dt>
                  <dd className="font-medium text-ink">{totalQuantity}</dd>
                </div>
                <div className="flex items-center justify-between text-ink-muted">
                  <dt>Subtotal</dt>
                  <dd className="font-medium text-ink">{formatCurrency(subtotal)}</dd>
                </div>
                <div className="flex items-center justify-between border-t border-line pt-3 text-base font-semibold text-ink">
                  <dt>Estimated Total</dt>
                  <dd>{formatCurrency(subtotal)}</dd>
                </div>
              </dl>

              <div className="space-y-3 pt-2">
                <Link
                  to="/checkout"
                  className="w-full inline-flex items-center justify-center gap-2 min-h-12 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.18em] uppercase hover:bg-[#E6C35A] transition-colors"
                >
                  <span>Proceed to Checkout</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/shop"
                  className="w-full inline-flex items-center justify-center min-h-11 border border-[#383846] bg-[#18181F] text-white px-6 text-xs font-medium tracking-[0.16em] uppercase hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors"
                >
                  Continue Shopping
                </Link>
              </div>
            </aside>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
