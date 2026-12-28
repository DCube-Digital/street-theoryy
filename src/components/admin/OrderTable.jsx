import { useId } from 'react';
import { Eye } from 'lucide-react';
import {
  getAllowedNextOrderStatuses,
  normalizeOrderStatusLabel,
} from '../../services/orderService';
import { formatCurrency, formatTimestamp } from '../../utils/formatters';

function getPaymentBadgeClasses(paymentStatus) {
  switch (paymentStatus) {
    case 'paid':
      return 'border-black bg-black text-white';
    case 'failed':
      return 'border-black bg-neutral-200 text-white';
    case 'refunded':
      return 'border-neutral-400 bg-neutral-900 text-neutral-800';
    default:
      return 'border-black bg-black text-white';
  }
}

export default function OrderTable({
  orders = [],
  updatingOrderId = '',
  onStatusChange,
  onViewOrder,
}) {
  const captionId = useId();

  return (
    <div
      tabIndex={0}
      role="region"
      aria-labelledby={captionId}
      className="admin-table-container border border-neutral-800 bg-black overflow-auto max-h-[70dvh]"
    >
      <table className="w-full text-left border-separate border-spacing-0 min-w-[1040px]">
        <caption id={captionId} className="visually-hidden">
          Admin Customer Orders Management Table
        </caption>
        <thead>
          <tr className="bg-neutral-900 text-[11px] font-semibold tracking-[0.16em] uppercase text-white">
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Order ID
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Customer ID
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Customer Name
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Mobile Number
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Order Date
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Total Amount
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Payment Status
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4">
              Order Status
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-900 border-b border-black py-3.5 px-4 text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 text-sm text-white">
          {orders.map((order) => {
            const allowedNext = getAllowedNextOrderStatuses(order.orderStatus);
            const statusOptions = [
              { raw: order.orderStatus, label: order.statusLabel },
              ...allowedNext.map((raw) => ({ raw, label: normalizeOrderStatusLabel(raw) })),
            ];

            return (
              <tr key={order.orderId} className="hover:bg-neutral-900 transition-colors">
                <th scope="row" className="py-3.5 px-4 font-mono text-xs font-semibold whitespace-nowrap border-b border-neutral-800">
                  {order.orderId}
                </th>
                <td className="py-3.5 px-4 font-mono text-xs whitespace-nowrap border-b border-neutral-800">
                  {order.customerId && order.customerId.startsWith('CUST') ? (
                    <span className="font-bold text-[#D4AF37]">{order.customerId}</span>
                  ) : (
                    <span className="text-neutral-500 text-[10px]" title={order.customerId || order.customerUid}>
                      {(order.customerId || order.customerUid || 'N/A').substring(0, 8)}...
                    </span>
                  )}
                </td>
                <td className="py-3.5 px-4 border-b border-neutral-800">
                  <p className="font-medium text-white">{order.customerName}</p>
                  <p className="text-xs text-neutral-400">{order.totalQuantity} item(s)</p>
                </td>
                <td className="py-3.5 px-4 font-mono text-xs text-neutral-400 whitespace-nowrap border-b border-neutral-800">
                  {order.mobileNumber || order.phone || order.customerPhone || '—'}
                </td>
                <td className="py-3.5 px-4 text-xs text-neutral-300 whitespace-nowrap border-b border-neutral-800">
                  {formatTimestamp(order.createdAt)}
                </td>
                <td className="py-3.5 px-4 font-semibold whitespace-nowrap border-b border-neutral-800">
                  {formatCurrency(order.totalAmount)}
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap border-b border-neutral-800">
                  <span
                    className={`inline-block border px-2.5 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase ${getPaymentBadgeClasses(order.paymentStatus)}`}
                  >
                    {order.paymentStatus}
                  </span>
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap border-b border-neutral-800">
                  <label htmlFor={`status-${order.orderId}`} className="visually-hidden">
                    Update status for order {order.orderId}
                  </label>
                  <select
                    id={`status-${order.orderId}`}
                    value={order.orderStatus}
                    disabled={updatingOrderId === order.orderId || allowedNext.length === 0}
                    onChange={(e) => onStatusChange(order, e.target.value)}
                    className="min-h-9 border border-black bg-black px-2.5 text-xs uppercase tracking-[0.1em] text-white disabled:opacity-60 cursor-pointer"
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.raw} value={opt.raw}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap border-b border-neutral-800">
                  <button
                    type="button"
                    onClick={() => onViewOrder(order.orderId)}
                    className="inline-flex items-center gap-1.5 min-h-9 border border-black bg-black px-3 text-[11px] font-medium tracking-[0.12em] uppercase text-white hover:bg-black hover:text-white transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Details</span>
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
