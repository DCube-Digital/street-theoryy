import { useEffect, useMemo, useRef, useState } from 'react';
import { Eye, Package, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminOrderDetailsModal from '../../components/admin/AdminOrderDetailsModal';
import { useAuth } from '../../context/AuthContext';
import { subscribeToAllUsersAdmin } from '../../services/customerService';
import {
  subscribeToAllOrdersAdmin,
  syncMissingOrderCustomerIdsAdmin,
  updateOrderStatusAdmin,
  updatePaymentStatusAdmin,
} from '../../services/orderService';
import { isFriendlyCustomerId } from '../../utils/customerId';
import { getReadableFirebaseError } from '../../utils/firebaseErrors';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';
import { ROLES } from '../../utils/roles';

export default function OrdersPage() {
  const { firebaseUser } = useAuth();
  const [orders, setOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [updating, setUpdating] = useState({});
  const [syncingIds, setSyncingIds] = useState(false);

  const syncedOrderIdsRef = useRef(new Set());

  // Build quick user lookups (UID primary, lowercase email fallback)
  const { userByUid, userByEmail } = useMemo(() => {
    const byUid = new Map();
    const byEmail = new Map();
    users.forEach((user) => {
      if (user.uid) byUid.set(user.uid, user);
      const email = String(user.email || '').trim().toLowerCase();
      if (email && !byEmail.has(email)) byEmail.set(email, user);
    });
    return { userByUid: byUid, userByEmail: byEmail };
  }, [users]);

  // Resolve authoritative Customer ID from users/{uid} whenever an order doc has empty/UID customerId
  const enrichedOrders = useMemo(() => {
    return orders.map((order) => {
      const rawCustomerId = String(order.customerId || '').trim();
      const rawEmail = String(order.customerEmail || order.customerDetails?.email || '')
        .trim()
        .toLowerCase();
      const lookupUid =
        order.userId ||
        order.customerUid ||
        (rawCustomerId && !isFriendlyCustomerId(rawCustomerId) ? rawCustomerId : '');

      const matchedUser =
        (lookupUid ? userByUid.get(lookupUid) : null) ||
        (rawEmail ? userByEmail.get(rawEmail) : null);

      const userFriendlyId = isFriendlyCustomerId(matchedUser?.customerId)
        ? String(matchedUser.customerId).trim()
        : '';
      const resolvedCustomerId = isFriendlyCustomerId(rawCustomerId)
        ? rawCustomerId
        : userFriendlyId || rawCustomerId;
      const isAdminOrder = Boolean(!resolvedCustomerId && matchedUser?.role === ROLES.ADMIN);
      const needsSync = Boolean(userFriendlyId && rawCustomerId !== userFriendlyId);

      return {
        ...order,
        rawCustomerId,
        customerId: resolvedCustomerId,
        isAdminOrder,
        needsSync,
      };
    });
  }, [orders, userByUid, userByEmail]);

  const unsyncedCount = useMemo(
    () => enrichedOrders.filter((o) => o.needsSync).length,
    [enrichedOrders],
  );

  const selectedOrder = useMemo(
    () =>
      enrichedOrders.find((o) => o.id === selectedOrderId || o.orderId === selectedOrderId) ||
      null,
    [enrichedOrders, selectedOrderId],
  );

  // Real-time orders & users subscriptions
  useEffect(() => {
    const unsubOrders = subscribeToAllOrdersAdmin(
      (ordersList) => {
        setOrders(ordersList);
        setLoading(false);
        setError('');
      },
      (err) => {
        console.error('Orders subscription error:', err);
        setError(getReadableFirebaseError(err, 'Failed to load orders'));
        setLoading(false);
      },
    );

    const unsubUsers = subscribeToAllUsersAdmin(
      (usersList) => {
        setUsers(usersList);
      },
      () => {},
    );

    return () => {
      unsubOrders();
      unsubUsers();
    };
  }, []);

  // Automatically backfill missing Customer IDs onto existing Firestore order documents (Option B)
  useEffect(() => {
    if (loading || orders.length === 0 || users.length === 0) return;

    const pendingSync = enrichedOrders.filter(
      (o) => o.needsSync && !syncedOrderIdsRef.current.has(o.id || o.orderId),
    );
    if (pendingSync.length === 0) return;

    pendingSync.forEach((o) => syncedOrderIdsRef.current.add(o.id || o.orderId));

    syncMissingOrderCustomerIdsAdmin({ orders, users })
      .then((res) => {
        if (res.updatedCount > 0) {
          setNotice((prev) =>
            prev
              ? prev
              : `Synced Customer ID onto ${res.updatedCount} existing order${
                  res.updatedCount === 1 ? '' : 's'
                } in Firestore.`,
          );
        }
      })
      .catch((err) => {
        console.error('Automatic Customer ID backfill skipped:', err);
      });
  }, [loading, orders, users, enrichedOrders]);

  const handleManualSyncCustomerIds = async () => {
    setSyncingIds(true);
    setError('');
    setNotice('');
    try {
      const res = await syncMissingOrderCustomerIdsAdmin();
      setNotice(
        res.updatedCount > 0
          ? `Synced Customer ID onto ${res.updatedCount} order${res.updatedCount === 1 ? '' : 's'} in Firestore.`
          : 'All customer orders already have up-to-date Customer IDs.',
      );
    } catch (err) {
      console.error('Failed to sync customer IDs:', err);
      setError(getReadableFirebaseError(err, 'Failed to sync Customer IDs onto orders.'));
    } finally {
      setSyncingIds(false);
    }
  };

  // Update payment status (writes paymentStatus, verifiedBy, verifiedAt & statusHistory)
  const handlePaymentStatusChange = async (orderId, newStatus) => {
    setUpdating((prev) => ({ ...prev, [orderId]: 'payment' }));
    setError('');
    setNotice('');

    try {
      await updatePaymentStatusAdmin(orderId, newStatus, {
        adminUid: firebaseUser?.uid || 'admin',
      });
      setNotice(`Payment status for ${orderId} updated to ${String(newStatus).toUpperCase()}.`);
    } catch (err) {
      console.error('Failed to update payment status:', err);
      setError(getReadableFirebaseError(err, 'Failed to update payment status.'));
    } finally {
      setUpdating((prev) => {
        const newState = { ...prev };
        delete newState[orderId];
        return newState;
      });
    }
  };

  // Update order status (writes orderStatus & statusHistory for customer live tracking)
  const handleOrderStatusChange = async (orderId, newStatus) => {
    setUpdating((prev) => ({ ...prev, [orderId]: 'order' }));
    setError('');
    setNotice('');

    try {
      const result = await updateOrderStatusAdmin(orderId, newStatus, {
        adminUid: firebaseUser?.uid || 'admin',
      });
      setNotice(
        `Order status for ${orderId} updated to ${result?.statusLabel || newStatus}.`,
      );
    } catch (err) {
      console.error('Failed to update order status:', err);
      setError(getReadableFirebaseError(err, 'Failed to update order status.'));
    } finally {
      setUpdating((prev) => {
        const newState = { ...prev };
        delete newState[orderId];
        return newState;
      });
    }
  };

  // Payment status options
  const paymentStatuses = [
    { value: 'pending', label: 'Pending', color: 'bg-yellow-600' },
    { value: 'paid', label: 'Paid', color: 'bg-green-600' },
    { value: 'failed', label: 'Failed', color: 'bg-red-600' },
    { value: 'refunded', label: 'Refunded', color: 'bg-blue-600' },
  ];

  // Order status options
  const orderStatuses = [
    { value: 'placed', label: 'Placed', color: 'bg-blue-600' },
    { value: 'confirmed', label: 'Confirmed', color: 'bg-cyan-600' },
    { value: 'processing', label: 'Processing', color: 'bg-purple-600' },
    { value: 'shipped', label: 'Shipped', color: 'bg-indigo-600' },
    { value: 'delivered', label: 'Delivered', color: 'bg-green-600' },
    { value: 'cancelled', label: 'Cancelled', color: 'bg-red-600' },
  ];

  const getStatusColor = (statuses, value) => {
    return statuses.find((s) => s.value === value)?.color || 'bg-gray-600';
  };

  if (loading) {
    return (
      <AdminLayout title="Orders" subtitle="Order Management">
        <div className="min-h-[300px]" aria-busy="true" />
      </AdminLayout>
    );
  }

  return (
    <AdminLayout
      title="Orders"
      subtitle="Order Management System"
      actions={
        <button
          type="button"
          disabled={syncingIds}
          onClick={handleManualSyncCustomerIds}
          className={`inline-flex items-center gap-2 min-h-10 border px-3.5 text-xs font-medium tracking-[0.14em] uppercase transition-colors disabled:opacity-50 cursor-pointer ${
            unsyncedCount > 0
              ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#070709]'
              : 'border-[#383846] bg-[#18181F] text-neutral-300 hover:border-[#D4AF37] hover:text-[#D4AF37]'
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            {syncingIds
              ? 'Syncing IDs...'
              : unsyncedCount > 0
                ? `Sync Customer IDs (${unsyncedCount})`
                : 'Sync Customer IDs'}
          </span>
        </button>
      }
    >
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="border border-[#272730] bg-gradient-to-br from-[#16161C] to-[#111115] p-4 sm:p-5 border-gradient">
            <Package className="h-5 w-5 text-[#D4AF37] mb-2" aria-hidden="true" />
            <p className="text-xl sm:text-2xl font-bold text-white">{orders.length}</p>
            <p className="text-[11px] sm:text-xs text-neutral-400 uppercase tracking-wider mt-1">Total Orders</p>
          </div>

          <div className="border border-[#272730] bg-gradient-to-br from-[#16161C] to-[#111115] p-4 sm:p-5">
            <div className="text-xl sm:text-2xl font-bold text-green-500">
              {orders.filter((o) => o.paymentStatus === 'paid').length}
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-400 uppercase tracking-wider mt-1">Paid</p>
          </div>

          <div className="border border-[#272730] bg-gradient-to-br from-[#16161C] to-[#111115] p-4 sm:p-5">
            <div className="text-xl sm:text-2xl font-bold text-yellow-500">
              {orders.filter((o) => o.paymentStatus === 'pending').length}
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-400 uppercase tracking-wider mt-1">Payment Pending</p>
          </div>

          <div className="border border-[#272730] bg-gradient-to-br from-[#16161C] to-[#111115] p-4 sm:p-5">
            <div className="text-xl sm:text-2xl font-bold text-blue-500">
              {orders.filter((o) => o.orderStatus === 'processing').length}
            </div>
            <p className="text-[11px] sm:text-xs text-neutral-400 uppercase tracking-wider mt-1">Processing</p>
          </div>
        </div>

        {/* Notice & Error Messages */}
        {notice && (
          <div
            role="status"
            className="bg-[#181610] border border-[#D4AF37]/50 text-[#E6C35A] px-4 py-3 text-xs tracking-wider uppercase"
          >
            {notice}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="bg-red-950/50 border border-red-500/60 text-red-200 p-4 text-xs"
          >
            {error}
          </div>
        )}

        {/* Mobile Orders Cards (< md) */}
        <div className="md:hidden space-y-3">
          {enrichedOrders.length === 0 ? (
            <div className="border border-[#272730] bg-[#111115] p-8 text-center text-sm text-neutral-400">
              No orders found
            </div>
          ) : (
            enrichedOrders.map((order) => (
              <article
                key={order.id}
                className="border border-[#272730] bg-[#111115] p-4 space-y-3.5"
              >
                <div className="flex items-start justify-between gap-2 border-b border-[#24242C] pb-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-mono font-semibold text-white truncate">
                      {order.orderId}
                    </p>
                    <p className="text-[11px] font-mono">
                      {isFriendlyCustomerId(order.customerId) ? (
                        <span className="text-[#D4AF37] font-bold">{order.customerId}</span>
                      ) : order.isAdminOrder ? (
                        <span className="text-neutral-300 uppercase">ADMIN</span>
                      ) : (
                        <span className="text-neutral-400">{order.customerId || '—'}</span>
                      )}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-[#D4AF37]">
                      {formatCurrency(order.totalAmount)}
                    </p>
                    <p className="text-[11px] text-neutral-400">
                      {formatTimestamp(order.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-white truncate">{order.customerName}</p>
                    <p className="text-neutral-400 font-mono">{order.customerPhone || '—'}</p>
                  </div>
                  <span className="text-neutral-300 shrink-0">{order.totalQuantity} items</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 pt-1">
                  <div className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      Payment
                    </span>
                    <select
                      aria-label={`Mobile payment status for ${order.orderId}`}
                      value={order.paymentStatus}
                      onChange={(e) => handlePaymentStatusChange(order.id, e.target.value)}
                      disabled={updating[order.id] === 'payment'}
                      className={`w-full min-h-10 px-2.5 py-1.5 text-xs font-semibold text-white uppercase tracking-wider border border-neutral-700 rounded cursor-pointer disabled:opacity-50 ${getStatusColor(paymentStatuses, order.paymentStatus)}`}
                    >
                      {paymentStatuses.map((status) => (
                        <option
                          key={status.value}
                          value={status.value}
                          className="bg-neutral-900 text-white"
                        >
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      Order Status
                    </span>
                    <select
                      aria-label={`Mobile order status for ${order.orderId}`}
                      value={order.orderStatus}
                      onChange={(e) => handleOrderStatusChange(order.id, e.target.value)}
                      disabled={updating[order.id] === 'order'}
                      className={`w-full min-h-10 px-2.5 py-1.5 text-xs font-semibold text-white uppercase tracking-wider border border-neutral-700 rounded cursor-pointer disabled:opacity-50 ${getStatusColor(orderStatuses, order.orderStatus)}`}
                    >
                      {orderStatuses.map((status) => (
                        <option
                          key={status.value}
                          value={status.value}
                          className="bg-neutral-900 text-white"
                        >
                          {status.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedOrderId(order.id)}
                  className="w-full inline-flex items-center justify-center gap-2 min-h-11 px-4 bg-[#D4AF37] text-[#070709] text-xs font-semibold uppercase tracking-wider hover:bg-[#E6C35A] transition-colors cursor-pointer"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>View Order Details</span>
                </button>
              </article>
            ))
          )}
        </div>

        {/* Desktop Orders Table (md+) */}
        <div
          tabIndex={0}
          role="region"
          aria-label="Admin orders table"
          className="hidden md:block bg-[#111115] border border-[#272730] overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-[#18181F] border-b border-[#272730]">
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Order ID
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Customer ID
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Customer Name
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Phone
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Amount
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Date
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Payment Status
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-left text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Order Status
                  </th>
                  <th scope="col" className="px-4 py-3.5 text-center text-xs font-semibold text-neutral-300 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#24242C]">
                {enrichedOrders.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="px-4 py-8 text-center text-neutral-400">
                      No orders found
                    </td>
                  </tr>
                ) : (
                  enrichedOrders.map((order) => (
                    <tr key={order.id} className="hover:bg-[#1A1A22] transition-colors">
                      {/* Order ID */}
                      <td className="px-4 py-3 text-sm font-mono text-white">
                        {order.orderId}
                      </td>

                      {/* Customer ID */}
                      <td className="px-4 py-3 text-sm font-mono">
                        {isFriendlyCustomerId(order.customerId) ? (
                          <span className="text-[#D4AF37] font-bold">{order.customerId}</span>
                        ) : order.isAdminOrder ? (
                          <span
                            className="inline-block border border-[#383846] bg-[#18181F] text-neutral-300 px-2 py-0.5 text-[10px] uppercase tracking-[0.12em]"
                            title={`Placed by Admin account (${order.userId || order.customerEmail})`}
                          >
                            ADMIN
                          </span>
                        ) : order.customerId ? (
                          <span className="text-neutral-300 text-xs" title={order.customerId}>
                            {order.customerId.length > 10
                              ? `${order.customerId.substring(0, 8)}...`
                              : order.customerId}
                          </span>
                        ) : (
                          <span className="text-neutral-500 text-xs">—</span>
                        )}
                      </td>

                      {/* Customer Name */}
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-white">{order.customerName}</p>
                          <p className="text-xs text-neutral-400">{order.totalQuantity} items</p>
                        </div>
                      </td>

                      {/* Phone */}
                      <td className="px-4 py-3 text-sm text-neutral-300 font-mono">
                        {order.customerPhone || '—'}
                      </td>

                      {/* Amount */}
                      <td className="px-4 py-3 text-sm font-semibold text-white">
                        {formatCurrency(order.totalAmount)}
                      </td>

                      {/* Date */}
                      <td className="px-4 py-3 text-xs text-neutral-400">
                        {formatTimestamp(order.createdAt)}
                      </td>

                      {/* Payment Status Dropdown */}
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Payment status for ${order.orderId}`}
                          value={order.paymentStatus}
                          onChange={(e) => handlePaymentStatusChange(order.id, e.target.value)}
                          disabled={updating[order.id] === 'payment'}
                          className={`
                            w-full px-3 py-1.5 text-xs font-semibold text-white uppercase tracking-wider
                            border border-neutral-700 rounded cursor-pointer
                            disabled:opacity-50 disabled:cursor-not-allowed
                            ${getStatusColor(paymentStatuses, order.paymentStatus)}
                          `}
                        >
                          {paymentStatuses.map((status) => (
                            <option
                              key={status.value}
                              value={status.value}
                              className="bg-neutral-900 text-white"
                            >
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Order Status Dropdown */}
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Order status for ${order.orderId}`}
                          value={order.orderStatus}
                          onChange={(e) => handleOrderStatusChange(order.id, e.target.value)}
                          disabled={updating[order.id] === 'order'}
                          className={`
                            w-full px-3 py-1.5 text-xs font-semibold text-white uppercase tracking-wider
                            border border-neutral-700 rounded cursor-pointer
                            disabled:opacity-50 disabled:cursor-not-allowed
                            ${getStatusColor(orderStatuses, order.orderStatus)}
                          `}
                        >
                          {orderStatuses.map((status) => (
                            <option
                              key={status.value}
                              value={status.value}
                              className="bg-neutral-900 text-white"
                            >
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedOrderId(order.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#D4AF37] text-[#070709] text-xs font-semibold uppercase tracking-wider hover:bg-[#E6C35A] transition-colors cursor-pointer"
                        >
                          <Eye className="h-4 w-4" aria-hidden="true" />
                          View
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Order Details Modal */}
      <AdminOrderDetailsModal
        order={selectedOrder}
        busy={Boolean(selectedOrder && updating[selectedOrder.id])}
        onClose={() => setSelectedOrderId('')}
        onRequestOrderAction={(ord, nextRaw) =>
          handleOrderStatusChange(ord.id || ord.orderId, nextRaw)
        }
        onRequestPaymentAction={(ord, nextPay) =>
          handlePaymentStatusChange(ord.id || ord.orderId, nextPay)
        }
      />
    </AdminLayout>
  );
}
