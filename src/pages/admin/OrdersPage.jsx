import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Package,
  PackageCheck,
  Search,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminOrderDetailsModal from '../../components/admin/AdminOrderDetailsModal';
import ConfirmDialog from '../../components/admin/ConfirmDialog';
import DashboardCard from '../../components/admin/DashboardCard';
import OrderTable from '../../components/admin/OrderTable';
import { useAuth } from '../../context/AuthContext';
import {
  ADMIN_ORDER_STATUSES,
  ADMIN_PAYMENT_STATUSES,
  subscribeToAllOrdersAdmin,
  toFirestoreOrderStatus,
  updateOrderStatusAdmin,
  updatePaymentStatusAdmin,
} from '../../services/orderService';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';

const ADMIN_ORDERS_PER_PAGE = 15;

function toLocalDateKey(ms) {
  if (!ms) return '';
  const date = new Date(ms);
  if (Number.isNaN(date.getTime())) return '';
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function OrdersPage() {
  const { firebaseUser } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  const [updatingOrderId, setUpdatingOrderId] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [pendingAction, setPendingAction] = useState(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = subscribeToAllOrdersAdmin(
      (list) => {
        if (!active) return;
        setOrders(list);
        setError('');
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setError(getReadableFirebaseError(err, 'Unable to load orders.'));
        setLoading(false);
      },
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // Section 11: Order Dashboard KPI Summary
  const metrics = useMemo(() => {
    let pendingOrders = 0;
    let paymentPending = 0;
    let paymentCompleted = 0;
    let processingOrders = 0;
    let shippedOrders = 0;
    let deliveredOrders = 0;
    let cancelledOrders = 0;

    for (const order of orders) {
      if (order.orderStatus === 'placed') pendingOrders += 1;
      if (order.orderStatus === 'processing' || order.orderStatus === 'confirmed') processingOrders += 1;
      if (order.orderStatus === 'shipped') shippedOrders += 1;
      if (order.orderStatus === 'delivered') deliveredOrders += 1;
      if (order.orderStatus === 'cancelled') cancelledOrders += 1;

      if (order.paymentStatus === 'pending') paymentPending += 1;
      if (order.paymentStatus === 'paid') paymentCompleted += 1;
    }

    return {
      totalOrders: orders.length,
      pendingOrders,
      paymentPending,
      paymentCompleted,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((order) => {
      if (statusFilter !== 'all' && order.orderStatus !== statusFilter) {
        return false;
      }

      if (paymentFilter !== 'all' && order.paymentStatus !== paymentFilter) {
        return false;
      }

      if (dateFilter && toLocalDateKey(order.createdAtMs) !== dateFilter) {
        return false;
      }

      if (q) {
        const text = `${order.orderId} ${order.customerId} ${order.customerName} ${order.mobileNumber} ${order.phone}`.toLowerCase();
        if (!text.includes(q)) return false;
      }

      return true;
    });
  }, [orders, searchQuery, statusFilter, paymentFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ADMIN_ORDERS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedOrders = useMemo(() => {
    const start = (safePage - 1) * ADMIN_ORDERS_PER_PAGE;
    return filteredOrders.slice(start, start + ADMIN_ORDERS_PER_PAGE);
  }, [filteredOrders, safePage]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.orderId === selectedOrderId) || null,
    [orders, selectedOrderId],
  );

  const executeOrderStatusUpdate = async (orderId, nextRawStatus) => {
    setUpdatingOrderId(orderId);
    setError('');
    try {
      const result = await updateOrderStatusAdmin(orderId, nextRawStatus, {
        adminUid: firebaseUser?.uid || 'admin',
      });
      setNotice(`Order ${orderId} status updated to ${result.statusLabel}.`);
    } catch (err) {
      setError(getReadableFirebaseError(err, 'Could not update order status.'));
    } finally {
      setUpdatingOrderId('');
      setPendingAction(null);
    }
  };

  const executePaymentStatusUpdate = async (orderId, nextPayment) => {
    setUpdatingOrderId(orderId);
    setError('');
    try {
      const result = await updatePaymentStatusAdmin(orderId, nextPayment, {
        adminUid: firebaseUser?.uid || 'admin',
      });
      setNotice(`Payment for order ${orderId} marked ${result.paymentStatus}.`);
    } catch (err) {
      setError(getReadableFirebaseError(err, 'Could not update payment status.'));
    } finally {
      setUpdatingOrderId('');
      setPendingAction(null);
    }
  };

  const handleRequestOrderAction = (order, nextRawInput) => {
    const nextRaw = toFirestoreOrderStatus(nextRawInput);
    if (!order || nextRaw === order.orderStatus) return;

    // Require explicit confirmation for sensitive fulfillment actions (confirmation/stock deduction & cancellation)
    if (nextRaw === 'cancelled' || (nextRaw === 'confirmed' && !order.inventoryDeducted)) {
      setPendingAction({
        kind: 'order',
        orderId: order.orderId,
        target: nextRaw,
        title: nextRaw === 'cancelled' ? 'Cancel Order?' : 'Confirm Order & Deduct Stock?',
        confirmLabel: nextRaw === 'cancelled' ? 'Cancel Order' : 'Confirm Order',
        message:
          nextRaw === 'cancelled'
            ? order.inventoryDeducted
              ? `Cancel order ${order.orderId}? Reserved variant inventory will be atomically restored.`
              : `Cancel order ${order.orderId}? This cannot be undone.`
            : `Confirm order ${order.orderId}? Variant inventory for its items will be atomically checked and deducted.`,
      });
      return;
    }

    executeOrderStatusUpdate(order.orderId, nextRaw);
  };

  const handleRequestPaymentAction = (order, nextPayment) => {
    if (!order || nextPayment === order.paymentStatus) return;

    const actionLabels = {
      paid: {
        title: 'Verify & Mark Payment Paid?',
        confirmLabel: 'Mark Paid',
        message: `Confirm you verified manual UPI payment of ${order.totalAmount ? `₹${order.totalAmount}` : 'this order'} for ${order.orderId}? Your admin UID and timestamp will be recorded.`,
      },
      failed: {
        title: 'Mark Payment Failed?',
        confirmLabel: 'Mark Failed',
        message: `Mark manual UPI payment for ${order.orderId} as failed?`,
      },
      refunded: {
        title: 'Mark Payment Refunded?',
        confirmLabel: 'Mark Refunded',
        message: `Mark payment for ${order.orderId} as refunded?`,
      },
      pending: {
        title: 'Reset Payment to Pending?',
        confirmLabel: 'Reset Pending',
        message: `Reset payment status for ${order.orderId} back to pending?`,
      },
    };

    const meta = actionLabels[nextPayment] || {
      title: 'Update Payment Status?',
      confirmLabel: 'Update Payment',
      message: `Change payment status of ${order.orderId} to ${nextPayment}?`,
    };

    setPendingAction({
      kind: 'payment',
      orderId: order.orderId,
      target: nextPayment,
      ...meta,
    });
  };

  const hasFilters = Boolean(
    searchQuery.trim() || statusFilter !== 'all' || paymentFilter !== 'all' || dateFilter,
  );

  return (
    <AdminLayout title="Orders" subtitle="Order Fulfillment, Manual UPI Verification & Tracking">
      <div className="space-y-6">
        {notice ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-between gap-4 border border-black bg-neutral-100 p-3.5 text-xs text-black"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice('')}
              aria-label="Dismiss notification"
              className="p-1 hover:bg-neutral-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ) : null}

        {error ? (
          <div role="alert" className="border border-black bg-neutral-100 p-4 text-xs text-black">
            {error}
          </div>
        ) : null}

        {/* Section 11: Order Dashboard KPIs */}
        <section aria-label="Order Dashboard Metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <DashboardCard
            label="Total Orders"
            value={loading ? '—' : metrics.totalOrders}
            icon={Package}
          />
          <DashboardCard
            label="Pending Orders"
            value={loading ? '—' : metrics.pendingOrders}
            helperText="Awaiting confirmation"
            icon={Clock}
          />
          <DashboardCard
            label="Payment Pending"
            value={loading ? '—' : metrics.paymentPending}
            helperText="Manual UPI unverified"
            icon={CreditCard}
          />
          <DashboardCard
            label="Payment Completed"
            value={loading ? '—' : metrics.paymentCompleted}
            helperText="Verified paid"
            icon={CheckCircle2}
          />
          <DashboardCard
            label="Processing Orders"
            value={loading ? '—' : metrics.processingOrders}
            helperText="Confirmed / packing"
            icon={PackageCheck}
          />
          <DashboardCard
            label="Shipped Orders"
            value={loading ? '—' : metrics.shippedOrders}
            icon={Truck}
          />
          <DashboardCard
            label="Delivered Orders"
            value={loading ? '—' : metrics.deliveredOrders}
            icon={CheckCircle2}
          />
          <DashboardCard
            label="Cancelled Orders"
            value={loading ? '—' : metrics.cancelledOrders}
            icon={XCircle}
          />
        </section>

        {/* Search & Filters */}
        <search>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-3">
            <div className="xl:col-span-5 relative flex items-center">
              <Search
                className="h-4 w-4 text-neutral-500 absolute left-3 pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="admin-order-search" className="visually-hidden">
                Search by Order ID, Customer ID, Customer Name, or Mobile Number
              </label>
              <input
                id="admin-order-search"
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search Order ID, Customer ID, Name, or Mobile..."
                className="w-full min-h-11 border border-black bg-white pl-10 pr-3 text-sm text-black placeholder:text-neutral-500"
              />
            </div>

            <div className="xl:col-span-2">
              <label htmlFor="admin-order-payment-filter" className="visually-hidden">
                Filter by payment status
              </label>
              <select
                id="admin-order-payment-filter"
                value={paymentFilter}
                onChange={(e) => {
                  setPaymentFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-h-11 border border-black bg-white px-3 text-xs uppercase tracking-[0.12em] text-black cursor-pointer"
              >
                <option value="all">All Payments</option>
                {ADMIN_PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    Payment: {ps}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-2">
              <label htmlFor="admin-order-status-filter" className="visually-hidden">
                Filter by order status
              </label>
              <select
                id="admin-order-status-filter"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full min-h-11 border border-black bg-white px-3 text-xs uppercase tracking-[0.12em] text-black cursor-pointer"
              >
                <option value="all">All Order Statuses</option>
                {ADMIN_ORDER_STATUSES.map((st) => (
                  <option key={st} value={toFirestoreOrderStatus(st)}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="xl:col-span-2">
              <label htmlFor="admin-order-date-filter" className="visually-hidden">
                Filter by order date
              </label>
              <input
                id="admin-order-date-filter"
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by order date"
                className="w-full min-h-11 border border-black bg-white px-3 text-xs text-black"
              />
            </div>

            <div className="xl:col-span-1 flex items-center">
              <button
                type="button"
                disabled={!hasFilters}
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                  setPaymentFilter('all');
                  setDateFilter('');
                  setCurrentPage(1);
                }}
                className="w-full min-h-11 border border-black bg-white px-3 text-[11px] font-medium uppercase tracking-[0.12em] text-black hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
              >
                Reset
              </button>
            </div>
          </div>
        </search>

        {loading ? (
          <div className="border border-neutral-200 bg-white p-10 text-center text-xs text-neutral-600">
            Loading orders from Firestore...
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="border border-neutral-200 bg-white p-12 text-center space-y-3">
            <PackageCheck className="h-8 w-8 mx-auto text-neutral-500" aria-hidden="true" />
            <h2 className="text-sm font-medium tracking-[0.14em] uppercase text-black">
              No Orders Found
            </h2>
            <p className="text-xs text-neutral-600 max-w-md mx-auto">
              {hasFilters
                ? 'Try clearing search terms or filters to inspect all orders.'
                : 'Customer orders submitted through WhatsApp checkout will appear here automatically.'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <OrderTable
              orders={paginatedOrders}
              updatingOrderId={updatingOrderId}
              onStatusChange={handleRequestOrderAction}
              onViewOrder={setSelectedOrderId}
            />

            <div className="flex flex-wrap items-center justify-between gap-4 border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-700">
              <span>
                Showing {(safePage - 1) * ADMIN_ORDERS_PER_PAGE + 1}–
                {Math.min(safePage * ADMIN_ORDERS_PER_PAGE, filteredOrders.length)} of{' '}
                {filteredOrders.length} orders
              </span>

              {totalPages > 1 ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="inline-flex items-center gap-1 min-h-9 border border-black bg-white px-3 uppercase tracking-[0.12em] text-black hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>
                  <span className="font-mono px-2">
                    {safePage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex items-center gap-1 min-h-9 border border-black bg-white px-3 uppercase tracking-[0.12em] text-black hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Admin Order Details Modal */}
      <AdminOrderDetailsModal
        order={selectedOrder}
        busy={Boolean(updatingOrderId)}
        onClose={() => setSelectedOrderId('')}
        onRequestOrderAction={handleRequestOrderAction}
        onRequestPaymentAction={handleRequestPaymentAction}
      />

      {/* Confirmation Dialog for Sensitive Actions */}
      <ConfirmDialog
        open={Boolean(pendingAction)}
        title={pendingAction?.title || 'Confirm Action'}
        message={pendingAction?.message || ''}
        confirmLabel={pendingAction?.confirmLabel || 'Confirm'}
        busy={Boolean(updatingOrderId)}
        onCancel={() => setPendingAction(null)}
        onConfirm={() => {
          if (!pendingAction) return;
          if (pendingAction.kind === 'payment') {
            executePaymentStatusUpdate(pendingAction.orderId, pendingAction.target);
          } else {
            executeOrderStatusUpdate(pendingAction.orderId, pendingAction.target);
          }
        }}
      />
    </AdminLayout>
  );
}
