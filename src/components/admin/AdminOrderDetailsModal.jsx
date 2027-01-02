import { useEffect, useId, useRef } from 'react';
import { Check, CreditCard, MapPin, PackageCheck, Shirt, Truck, User, X, XCircle } from 'lucide-react';
import {
  getAllowedNextOrderStatuses,
  getAllowedNextPaymentStatuses,
  normalizeOrderStatusLabel,
} from '../../services/orderService';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

export default function AdminOrderDetailsModal({
  order,
  busy = false,
  onClose,
  onRequestOrderAction,
  onRequestPaymentAction,
}) {
  const dialogRef = useRef(null);
  const pressedOutsideRef = useRef(false);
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

  const isPointOutsideDialog = (event, dialogEl) => {
    const rect = dialogEl.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  const handlePointerDown = (event) => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    pressedOutsideRef.current = isPointOutsideDialog(event, dialog);
  };

  const handlePointerUp = (event) => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    if (pressedOutsideRef.current && isPointOutsideDialog(event, dialog)) {
      dialog.close();
    }
    pressedOutsideRef.current = false;
  };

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
  const allowedOrderNext = getAllowedNextOrderStatuses(order.orderStatus);
  const allowedPaymentNext = getAllowedNextPaymentStatuses(order.paymentStatus);
  const history = Array.isArray(order.statusHistory) ? [...order.statusHistory].reverse() : [];

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onClose={handleClose}
      className="border border-[#D4AF37]/40 bg-[#111115] text-white shadow-2xl w-[calc(100vw-1rem)] sm:w-full max-w-4xl overscroll-contain"
    >
      <div className="p-4 sm:p-8 space-y-5 sm:space-y-6">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#272730] pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono text-[#D4AF37]">
              {order.orderId} · {order.inventoryDeducted ? 'Stock Deducted' : 'Stock Reserved Only on Confirm'}
            </p>
            <h1
              id={titleId}
              className="text-xl sm:text-2xl font-medium tracking-[0.08em] uppercase text-white"
            >
              Order Details
            </h1>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close order details"
            className="inline-flex h-10 w-10 items-center justify-center border border-[#383846] bg-[#18181F] text-white hover:border-white transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Customer Information & Delivery Information */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="border border-[#272730] bg-[#18181F] p-4 text-xs space-y-1.5">
            <h2 className="font-semibold uppercase tracking-[0.14em] text-white flex items-center gap-1.5 pb-1 border-b border-[#272730]">
              <User className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>Customer Information</span>
            </h2>
            <p>
              <span className="text-neutral-400 uppercase">Customer ID: </span>
              <span className="font-mono font-semibold text-[#D4AF37]">
                {order.customerId || (order.isAdminOrder ? 'ADMIN ACCOUNT' : '—')}
              </span>
            </p>
            <p>
              <span className="text-neutral-400 uppercase">Name: </span>
              <span className="font-semibold text-white">{order.customerName}</span>
            </p>
            <p>
              <span className="text-neutral-400 uppercase">Email: </span>
              <span className="text-white break-all">{order.customerEmail || '—'}</span>
            </p>
            <p>
              <span className="text-neutral-400 uppercase">Mobile: </span>
              <span className="font-mono text-white">{order.mobileNumber || order.phone || '—'}</span>
            </p>
          </section>

          <section className="border border-[#272730] bg-[#18181F] p-4 text-xs space-y-1.5">
            <h2 className="font-semibold uppercase tracking-[0.14em] text-white flex items-center gap-1.5 pb-1 border-b border-[#272730]">
              <MapPin className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>Delivery Information</span>
            </h2>
            <p className="font-semibold text-white">{addr.fullName || order.customerName}</p>
            <p className="text-neutral-300 leading-relaxed">
              {[addr.houseAddress || addr.line1, addr.area].filter(Boolean).join(', ') || '—'}
            </p>
            <p className="text-neutral-300">
              City: {addr.city || '—'} · State: {addr.state || '—'}
            </p>
            <p className="font-mono text-white">Pincode: {addr.pincode || '—'}</p>
          </section>
        </div>

        {/* Product Information */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-white">
            Product Information ({order.totalQuantity} item(s))
          </h2>
          <ul className="divide-y divide-neutral-800 border border-neutral-800">
            {order.products.map((item, idx) => (
              <li
                key={`${order.orderId}-${item.productId}-${item.variantId}-${idx}`}
                className="flex items-center justify-between gap-4 p-3.5 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="h-14 w-11 border border-neutral-800 bg-neutral-900 shrink-0 overflow-hidden flex items-center justify-center">
                    {item.productImage ? (
                      <img
                        src={item.productImage}
                        alt={item.productName}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Shirt className="h-4 w-4 text-neutral-500" aria-hidden="true" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <p className="font-semibold text-white truncate">{item.productName}</p>
                    <p className="text-neutral-300">
                      {[
                        item.size ? `Size: ${item.size}` : null,
                        item.color ? `Color: ${item.color}` : null,
                        `Qty: ${item.quantity}`,
                        `Unit Price: ${formatCurrency(item.unitPrice)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {item.sku ? <p className="font-mono text-[11px] text-neutral-400">SKU: {item.sku}</p> : null}
                  </div>
                </div>
                <span className="font-semibold text-sm text-white shrink-0">
                  {formatCurrency(item.subtotal)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Payment Information & Order Information */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <section className="border border-[#272730] bg-[#16161C] p-4 text-xs space-y-3">
            <h2 className="font-semibold uppercase tracking-[0.14em] text-white flex items-center gap-1.5 pb-1 border-b border-[#272730]">
              <CreditCard className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>Payment Information</span>
            </h2>
            <div className="space-y-1">
              <p>
                <span className="text-neutral-400 uppercase">Method: </span>
                <span className="font-medium text-white">{order.paymentMethod}</span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Payment Status: </span>
                <span
                  className={`inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                    order.paymentStatus === 'paid'
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                      : order.paymentStatus === 'failed'
                        ? 'border-red-500/70 bg-red-950/50 text-red-200'
                        : order.paymentStatus === 'refunded'
                          ? 'border-blue-500/70 bg-blue-950/50 text-blue-200'
                          : 'border-neutral-600 bg-neutral-900 text-white'
                  }`}
                >
                  {order.paymentStatus}
                </span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Verified By: </span>
                <span className="font-mono text-white">{order.verifiedBy || 'Not yet verified'}</span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Verified At: </span>
                <span className="text-white">
                  {order.verifiedAt ? formatTimestamp(order.verifiedAt) : '—'}
                </span>
              </p>
            </div>

            {allowedPaymentNext.length > 0 ? (
              <div className="pt-2 border-t border-neutral-800 flex flex-wrap gap-2">
                {allowedPaymentNext.includes('paid') ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestPaymentAction(order, 'paid')}
                    className="inline-flex items-center gap-1.5 min-h-9 bg-[#D4AF37] text-black px-3 text-[11px] font-semibold tracking-[0.12em] uppercase hover:bg-[#FFD700] transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mark Payment Paid</span>
                  </button>
                ) : null}
                {allowedPaymentNext.includes('failed') ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestPaymentAction(order, 'failed')}
                    className="inline-flex items-center gap-1.5 min-h-9 border border-red-500/70 bg-red-950/50 text-red-200 px-3 text-[11px] font-medium tracking-[0.12em] uppercase hover:bg-red-900/60 hover:border-red-400 transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mark Payment Failed</span>
                  </button>
                ) : null}
                {allowedPaymentNext.includes('refunded') ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestPaymentAction(order, 'refunded')}
                    className="inline-flex items-center gap-1.5 min-h-9 border border-blue-500/70 bg-blue-950/50 text-blue-200 px-3 text-[11px] font-medium tracking-[0.12em] uppercase hover:bg-blue-900/60 transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <span>Mark Refunded</span>
                  </button>
                ) : null}
                {allowedPaymentNext.includes('pending') ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onRequestPaymentAction(order, 'pending')}
                    className="inline-flex items-center gap-1.5 min-h-9 border border-neutral-600 bg-neutral-900 text-neutral-200 px-3 text-[11px] font-medium tracking-[0.12em] uppercase hover:border-white hover:text-white transition-colors disabled:opacity-40 cursor-pointer"
                  >
                    <span>Reset to Pending</span>
                  </button>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="border border-[#272730] bg-[#16161C] p-4 text-xs space-y-3">
            <h2 className="font-semibold uppercase tracking-[0.14em] text-white flex items-center gap-1.5 pb-1 border-b border-[#272730]">
              <PackageCheck className="h-3.5 w-3.5 text-[#D4AF37]" aria-hidden="true" />
              <span>Order Information</span>
            </h2>
            <div className="space-y-1">
              <p>
                <span className="text-neutral-400 uppercase">Order ID: </span>
                <span className="font-mono font-semibold text-white">{order.orderId}</span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Order Date: </span>
                <span className="text-white">{formatTimestamp(order.createdAt)}</span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Order Status: </span>
                <span
                  className={`inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                    order.orderStatus === 'cancelled'
                      ? 'border-red-500/70 bg-red-950/50 text-red-200'
                      : order.orderStatus === 'delivered' || order.orderStatus === 'confirmed'
                        ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                        : 'border-neutral-600 bg-neutral-900 text-white'
                  }`}
                >
                  {order.statusLabel}
                </span>
              </p>
              <p>
                <span className="text-neutral-400 uppercase">Pricing: </span>
                <span className="text-white">
                  Subtotal {formatCurrency(order.subtotal)} + Delivery {formatCurrency(order.deliveryCharge)} ={' '}
                  <strong>{formatCurrency(order.totalAmount)}</strong>
                </span>
              </p>
            </div>

            {allowedOrderNext.length > 0 ? (
              <div className="pt-2 border-t border-neutral-800 flex flex-wrap gap-2">
                {allowedOrderNext.map((nextRaw) => {
                  const nextLabel = normalizeOrderStatusLabel(nextRaw);
                  const isCancel = nextRaw === 'cancelled';
                  const isConfirm = nextRaw === 'confirmed';
                  return (
                    <button
                      key={nextRaw}
                      type="button"
                      disabled={busy}
                      onClick={() => onRequestOrderAction(order, nextRaw)}
                      className={`inline-flex items-center gap-1.5 min-h-9 px-3 text-[11px] font-medium tracking-[0.12em] uppercase transition-colors disabled:opacity-40 cursor-pointer ${
                        isCancel
                          ? 'border border-red-500/70 bg-red-950/50 text-red-200 hover:bg-red-900/60 hover:border-red-400'
                          : isConfirm
                            ? 'bg-[#D4AF37] text-black font-semibold hover:bg-[#FFD700]'
                            : 'border border-neutral-600 bg-neutral-900 text-white hover:border-white hover:bg-neutral-800'
                      }`}
                    >
                      {nextRaw === 'shipped' ? <Truck className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                      <span>{isConfirm ? 'Confirm Order' : isCancel ? 'Cancel Order' : `Mark ${nextLabel}`}</span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>
        </div>

        {/* Status History */}
        <section className="space-y-2">
          <h2 className="text-xs font-semibold tracking-[0.16em] uppercase text-white">
            Status History
          </h2>
          {history.length === 0 ? (
            <p className="border border-neutral-800 bg-neutral-900 p-3 text-xs text-neutral-400">
              No status transitions logged on this legacy order yet.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-800 border border-neutral-800 text-xs">
              {history.map((entry, idx) => (
                <li
                  key={`${entry.type}-${entry.newStatus}-${idx}`}
                  className="p-3 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <p className="font-medium text-white">
                      [{entry.type === 'payment' ? 'Payment' : 'Order'}]{' '}
                      {entry.previousStatus ? `${entry.previousStatus} -> ` : ''}
                      <span className="uppercase font-semibold">{entry.newStatus}</span>
                    </p>
                    <p className="text-neutral-300">
                      {entry.note || 'Status updated'} · By:{' '}
                      <span className="font-mono text-neutral-200">{entry.updatedBy || 'system'}</span>
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-neutral-400">
                    {entry.timestamp ? formatTimestamp(entry.timestamp) : 'Recorded'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </dialog>
  );
}
