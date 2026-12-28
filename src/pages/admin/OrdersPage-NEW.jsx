import { useEffect, useState } from 'react';
import { Eye, Package, RefreshCw } from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import AdminOrderDetailsModal from '../../components/admin/AdminOrderDetailsModal';
import { collection, onSnapshot, doc, updateDoc, query, orderBy } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [updating, setUpdating] = useState({});

  // Real-time orders subscription
  useEffect(() => {
    const ordersRef = collection(db, 'orders');
    const q = query(ordersRef, orderBy('createdAt', 'desc'));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const ordersList = [];
        snapshot.forEach((doc) => {
          const data = doc.data();
          ordersList.push({
            id: doc.id,
            orderId: data.orderId || doc.id,
            customerId: data.customerId || 'N/A',
            customerUid: data.customerUid || data.customerId,
            customerName: data.customerName || 'Unknown',
            customerEmail: data.customerEmail || '',
            customerPhone: data.customerPhone || data.mobileNumber || data.phone || '',
            totalAmount: data.totalAmount || 0,
            totalQuantity: data.totalQuantity || 0,
            paymentStatus: data.paymentStatus || 'pending',
            orderStatus: data.orderStatus || 'placed',
            createdAt: data.createdAt,
            items: data.items || [],
            deliveryAddress: data.deliveryAddress || {},
          });
        });
        setOrders(ordersList);
        setLoading(false);
        setError('');
      },
      (err) => {
        console.error('Orders subscription error:', err);
        setError('Failed to load orders');
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // Update payment status
  const handlePaymentStatusChange = async (orderId, newStatus) => {
    setUpdating((prev) => ({ ...prev, [orderId]: 'payment' }));
    
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        paymentStatus: newStatus,
        updatedAt: new Date(),
      });
      
      console.log(`✅ Payment status updated to: ${newStatus}`);
    } catch (err) {
      console.error('Failed to update payment status:', err);
      alert('Failed to update payment status: ' + err.message);
    } finally {
      setUpdating((prev) => {
        const newState = { ...prev };
        delete newState[orderId];
        return newState;
      });
    }
  };

  // Update order status
  const handleOrderStatusChange = async (orderId, newStatus) => {
    setUpdating((prev) => ({ ...prev, [orderId]: 'order' }));
    
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, {
        orderStatus: newStatus,
        updatedAt: new Date(),
      });
      
      console.log(`✅ Order status updated to: ${newStatus}`);
    } catch (err) {
      console.error('Failed to update order status:', err);
      alert('Failed to update order status: ' + err.message);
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

  const getStatusLabel = (statuses, value) => {
    return statuses.find((s) => s.value === value)?.label || value;
  };

  if (loading) {
    return (
      <AdminLayout title="Orders" subtitle="Order Management">
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-center">
            <RefreshCw className="h-8 w-8 animate-spin text-[#D4AF37] mx-auto mb-4" />
            <p className="text-white">Loading orders...</p>
          </div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout title="Orders" subtitle="Order Management System">
      <div className="space-y-6">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-neutral-900 border border-neutral-800 p-4">
            <Package className="h-5 w-5 text-[#D4AF37] mb-2" />
            <p className="text-2xl font-bold text-white">{orders.length}</p>
            <p className="text-xs text-neutral-400 uppercase tracking-wider">Total Orders</p>
          </div>
          
          <div className="bg-neutral-900 border border-neutral-800 p-4">
            <div className="text-2xl font-bold text-green-500">
              {orders.filter((o) => o.paymentStatus === 'paid').length}
            </div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider">Paid</p>
          </div>
          
          <div className="bg-neutral-900 border border-neutral-800 p-4">
            <div className="text-2xl font-bold text-yellow-500">
              {orders.filter((o) => o.paymentStatus === 'pending').length}
            </div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider">Payment Pending</p>
          </div>
          
          <div className="bg-neutral-900 border border-neutral-800 p-4">
            <div className="text-2xl font-bold text-blue-500">
              {orders.filter((o) => o.orderStatus === 'processing').length}
            </div>
            <p className="text-xs text-neutral-400 uppercase tracking-wider">Processing</p>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-900/20 border border-red-500 text-red-500 p-4 rounded">
            {error}
          </div>
        )}

        {/* Orders Table */}
        <div className="bg-black border border-neutral-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-neutral-900 border-b border-neutral-800">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Order ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Customer ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Customer Name
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Phone
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Payment Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Order Status
                  </th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-neutral-400 uppercase tracking-wider">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan="9" className="px-4 py-8 text-center text-neutral-500">
                      No orders found
                    </td>
                  </tr>
                ) : (
                  orders.map((order) => (
                    <tr key={order.id} className="hover:bg-neutral-900/50 transition-colors">
                      {/* Order ID */}
                      <td className="px-4 py-3 text-sm font-mono text-white">
                        {order.orderId}
                      </td>

                      {/* Customer ID */}
                      <td className="px-4 py-3 text-sm font-mono">
                        {order.customerId.startsWith('CUST') ? (
                          <span className="text-[#D4AF37] font-bold">{order.customerId}</span>
                        ) : (
                          <span className="text-neutral-500 text-xs" title={order.customerId}>
                            {order.customerId.substring(0, 8)}...
                          </span>
                        )}
                      </td>

                      {/* Customer Name */}
                      <td className="px-4 py-3">
                        <div>
                          <p className="text-sm font-medium text-white">{order.customerName}</p>
                          <p className="text-xs text-neutral-500">{order.totalQuantity} items</p>
                        </div>
                      </td>

                      {/* Phone */}
                      <td className="px-4 py-3 text-sm text-neutral-400 font-mono">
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
                            <option key={status.value} value={status.value}>
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Order Status Dropdown */}
                      <td className="px-4 py-3">
                        <select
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
                            <option key={status.value} value={status.value}>
                              {status.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Actions */}
                      <td className="px-4 py-3 text-center">
                        <button
                          onClick={() => setSelectedOrderId(order.id)}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-[#D4AF37] text-black text-xs font-semibold uppercase tracking-wider hover:bg-[#FFD700] transition-colors"
                        >
                          <Eye className="h-4 w-4" />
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
      {selectedOrderId && (
        <AdminOrderDetailsModal
          orderId={selectedOrderId}
          onClose={() => setSelectedOrderId('')}
        />
      )}
    </AdminLayout>
  );
}
