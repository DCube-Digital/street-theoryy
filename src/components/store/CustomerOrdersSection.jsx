import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  MessageCircle,
  Package,
  Shirt,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppOrderUrl,
  subscribeToCustomerOrders,
} from '../../services/orderService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';
import {
  getOrderStatusTheme,
  getPaymentStatusBadgeClass,
} from '../../utils/orderStatusStyles';
import OrderTrackingTimeline from './OrderTrackingTimeline';

const ORDERS_PER_PAGE = 5;

function CustomerOrderDetailsDialog({ order, onClose }) {
  const dialogRef = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (order && !dialog.open) {
      dialog.showModal();
    } else if (!order && dialog.open) {
      dialog.close();
    }

    return undefined;
  }, [order]);

  const handleClose = () => {
    if (dialogRef.current) {
      dialogRef.current.returnValue = '';
    }
    onClose?.();
  };

  if (!order) {
    return <dialog ref={dialogRef} className="hidden" />;
  }

  const addr = order.deliveryAddress || {};
  const waMessage = buildWhatsAppOrderMessage({
    orderId: order.orderId,
    customerId: order.customerId,
    fullName: addr.fullName || order.customerName,
    mobileNumber: addr.mobileNumber || addr.phone || order.mobileNumber,
    houseAddress: addr.houseAddress || addr.line1,
    area: addr.area,
    city: addr.city,
    state: addr.state,
    pincode: addr.pincode,
    products: order.products,
    subtotal: order.subtotal,
    deliveryCharge: order.deliveryCharge,
    totalAmount: order.totalAmount,
  });
  const waUrl = buildWhatsAppOrderUrl(waMessage);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onClose={handleClose}
      className="border border-[#D4AF37]/40 bg-surface text-ink shadow-2xl"
    >
      <div className="p-6 sm:p-8 space-y-6">
        <div className="flex items-start justify-between gap-4 border-b border-line pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono text-[#D4AF37]">
              Order ID: {order.orderId} · Placed on {formatTimestamp(order.createdAt)}
            </p>
            <h1 id={titleId} className="text-xl sm:text-2xl font-light tracking-[0.08em] uppercase text-ink">
              Order Details &amp; Tracking
            </h1>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close order details"
            className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-ink hover:border-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Status Summary Bar */}
        <div className="flex flex-wrap items-center gap-3">
          <span
            className={`border px-3 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase ${getOrderStatusTheme(order.orderStatus).badgeClass}`}
          >
            Order: {order.statusLabel}
          </span>
          <span
            className={`border px-3 py-1 text-[11px] font-semibold tracking-[0.14em] uppercase ${getPaymentStatusBadgeClass(order.paymentStatus)}`}
          >
            Payment: {order.paymentStatus}
          </span>
          <span className="border border-line bg-[#18181F] px-3 py-1 text-[11px] tracking-[0.12em] uppercase text-ink-muted">
            {order.paymentMethod}
          </span>
        </div>

        {/* Real-Time Tracking Timeline */}
        <OrderTrackingTimeline order={order} />

        {/* Ordered Products */}
        <div className="space-y-2">
          <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
            Products ({order.totalQuantity})
          </h2>
          <ul className="border border-line divide-y divide-line">
            {order.products.map((item, idx) => (
              <li
                key={`${order.orderId}-${item.productId}-${item.variantId}-${idx}`}
                className="p-3.5 flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-14 w-11 border border-line bg-surface shrink-0 overflow-hidden flex items-center justify-center">
                    {item.productImage ? (
                      <img
                        src={item.productImage}
                        alt={item.productName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Shirt className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-medium text-ink truncate">{item.productName}</p>
                    <p className="text-ink-muted">
                      {[
                        item.size ? `Size: ${item.size}` : null,
                        item.color ? `Color: ${item.color}` : null,
                        `Qty: ${item.quantity}`,
                        `Unit: ${formatCurrency(item.unitPrice)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {item.sku ? <p className="font-mono text-[11px] text-ink-muted">SKU: {item.sku}</p> : null}
                  </div>
                </div>
                <span className="font-semibold text-sm text-ink shrink-0">
                  {formatCurrency(item.subtotal)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Delivery Address & Totals */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border border-line bg-surface p-4 text-xs">
          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-[0.14em] text-ink">
              Delivery Address
            </p>
            <p className="font-medium text-ink">{addr.fullName}</p>
            <p className="font-mono text-ink-muted">+91 {addr.mobileNumber || addr.phone}</p>
            <p className="text-ink-muted leading-relaxed">
              {[addr.houseAddress || addr.line1, addr.area].filter(Boolean).join(', ')}
            </p>
            <p className="text-ink-muted">
              {addr.city}, {addr.state} – {addr.pincode}
            </p>
          </div>

          <dl className="space-y-2 sm:border-l sm:border-line sm:pl-4">
            <div className="flex items-center justify-between text-ink-muted">
              <dt>Subtotal</dt>
              <dd className="text-ink">{formatCurrency(order.subtotal)}</dd>
            </div>
            <div className="flex items-center justify-between text-ink-muted">
              <dt>Delivery Charge</dt>
              <dd className="text-ink">
                {order.deliveryCharge === 0 ? 'Free (₹0)' : formatCurrency(order.deliveryCharge)}
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-line pt-2 text-sm font-semibold text-ink">
              <dt>Total Amount</dt>
              <dd>{formatCurrency(order.totalAmount)}</dd>
            </div>
          </dl>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 min-h-11 bg-[#D4AF37] text-[#070709] px-5 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Open WhatsApp Summary</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="min-h-11 border border-[#383846] bg-[#18181F] px-5 text-xs font-medium tracking-[0.16em] uppercase text-ink hover:border-white transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </dialog>
  );
}

export default function CustomerOrdersSection({ id = 'my-orders', compactHeading = false }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || null;

  const [orderState, setOrderState] = useState({
    uid: null,
    orders: [],
    error: '',
  });
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    if (!uid) return undefined;
    let active = true;

    const unsubscribe = subscribeToCustomerOrders(
      uid,
      (list) => {
        if (!active) return;
        setOrderState({ uid, orders: list, error: '' });
      },
      (err) => {
        if (!active) return;
        setOrderState({
          uid,
          orders: [],
          error: getReadableFirebaseError(err, 'Unable to load your orders right now.'),
        });
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [uid]);

  const loading = Boolean(uid && orderState.uid !== uid);
  const orders = useMemo(
    () => (uid && orderState.uid === uid ? orderState.orders : []),
    [uid, orderState],
  );
  const error = uid && orderState.uid === uid ? orderState.error : '';

  const totalPages = Math.max(1, Math.ceil(orders.length / ORDERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * ORDERS_PER_PAGE;
    return orders.slice(start, start + ORDERS_PER_PAGE);
  }, [orders, safePage]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.orderId === selectedOrderId) || null,
    [orders, selectedOrderId],
  );

  return (
    <section id={id} className="space-y-6">
      <div className="border-b border-line pb-5 flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-[11px] tracking-[0.22em] uppercase text-[#D4AF37]">
            Real-Time Order Tracking
          </p>
          {compactHeading ? (
            <h2 className="text-xl sm:text-2xl font-light tracking-[0.08em] uppercase text-ink">
              My Orders
            </h2>
          ) : (
            <h1 className="text-3xl sm:text-4xl font-light tracking-[0.08em] uppercase text-ink">
              My Orders
            </h1>
          )}
        </div>
        <p className="text-xs tracking-[0.14em] uppercase text-[#D4AF37]">
          {loading ? 'Syncing...' : `${orders.length} ${orders.length === 1 ? 'Order' : 'Orders'}`}
        </p>
      </div>

      {error ? (
        <div role="alert" className="flex items-start gap-2.5 border border-red-500/60 bg-red-950/40 p-4 text-sm text-red-100">
          <AlertCircle className="h-4 w-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : loading ? (
        <div className="min-h-40" aria-busy="true" aria-label="Loading orders" />
      ) : orders.length === 0 ? (
        <div className="border border-line bg-surface p-10 sm:p-12 text-center space-y-4">
          <Package className="h-10 w-10 mx-auto text-[#D4AF37]/70 stroke-[1.25]" aria-hidden="true" />
          <h3 className="text-lg font-medium tracking-[0.12em] uppercase text-ink">
            No Orders Yet
          </h3>
          <p className="text-sm text-ink-muted max-w-md mx-auto">
            Once you place an order through WhatsApp checkout, its tracking status and details will appear here automatically in real time.
          </p>
          <Link
            to="/shop"
            className="inline-flex items-center min-h-11 bg-[#D4AF37] text-[#070709] px-6 text-xs font-semibold tracking-[0.16em] uppercase hover:bg-[#E6C35A] transition-colors"
          >
            Start Shopping
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-4">
            {paginatedOrders.map((order) => {
              const firstProduct = order.products[0];
              const extraCount = Math.max(0, order.products.length - 1);

              return (
                <article
                  key={order.orderId}
                  className="border border-line bg-surface p-5 sm:p-6 space-y-4 hover:border-[#D4AF37]/60 transition-colors"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
                    <div className="space-y-0.5">
                      <p className="text-xs font-mono font-semibold text-[#D4AF37]">
                        {order.orderId}
                      </p>
                      <p className="text-xs text-ink-muted">
                        Ordered on {formatTimestamp(order.createdAt)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`border px-2.5 py-1 text-[10px] font-semibold tracking-[0.14em] uppercase ${getOrderStatusTheme(order.orderStatus).badgeClass}`}
                      >
                        Order: {order.statusLabel}
                      </span>
                      <span
                        className={`border px-2.5 py-1 text-[10px] font-medium tracking-[0.14em] uppercase ${getPaymentStatusBadgeClass(order.paymentStatus)}`}
                      >
                        Payment: {order.paymentStatus}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="h-16 w-12 border border-line bg-[#18181F] shrink-0 overflow-hidden flex items-center justify-center">
                        {firstProduct?.productImage ? (
                          <img
                            src={firstProduct.productImage}
                            alt={firstProduct.productName}
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Shirt className="h-5 w-5 text-ink-muted" aria-hidden="true" />
                        )}
                      </div>
                      <div className="space-y-1 min-w-0">
                        <p className="text-sm font-medium text-ink truncate">
                          {firstProduct?.productName || 'Order Items'}
                          {extraCount > 0 ? ` (+${extraCount} more)` : ''}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Total Quantity: <span className="text-ink font-medium">{order.totalQuantity}</span> ·{' '}
                          {order.paymentMethod}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-5 pt-2 sm:pt-0 border-t sm:border-t-0 border-line">
                      <div className="sm:text-right">
                        <span className="block text-[10px] tracking-[0.14em] uppercase text-ink-muted">
                          Total Amount
                        </span>
                        <span className="text-base font-semibold text-ink">
                          {formatCurrency(order.totalAmount)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedOrderId(order.orderId)}
                        className="inline-flex items-center gap-2 min-h-11 border border-[#383846] bg-[#18181F] px-4 text-xs font-medium tracking-[0.14em] uppercase text-ink hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Details</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {totalPages > 1 ? (
            <nav aria-label="Orders pagination" className="flex items-center justify-between border-t border-line pt-4">
              <p className="text-xs text-ink-muted">
                Page {safePage} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 min-h-10 border border-line px-3 text-xs uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Previous</span>
                </button>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="inline-flex items-center gap-1 min-h-10 border border-line px-3 text-xs uppercase tracking-[0.12em] text-ink hover:border-ink disabled:opacity-40 cursor-pointer"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </nav>
          ) : null}
        </>
      )}

      <CustomerOrderDetailsDialog
        order={selectedOrder}
        onClose={() => setSelectedOrderId('')}
      />
    </section>
  );
}
