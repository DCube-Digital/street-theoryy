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
      return 'border-black bg-neutral-200 text-black';
    case 'refunded':
      return 'border-neutral-400 bg-neutral-100 text-neutral-800';
    default:
      return 'border-black bg-white text-black';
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
      className="admin-table-container border border-neutral-200 bg-white overflow-auto max-h-[70dvh]"
    >
      <table className="w-full text-left border-separate border-spacing-0 min-w-[1040px]">
        <caption id={captionId} className="visually-hidden">
          Admin Customer Orders Management Table
        </caption>
        <thead>
          <tr className="bg-neutral-50 text-[11px] font-semibold tracking-[0.16em] uppercase text-black">
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Order ID
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Customer ID
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Customer Name
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Mobile Number
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Order Date
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Total Amount
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Payment Status
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4">
              Order Status
            </th>
            <th scope="col" className="sticky top-0 z-10 bg-neutral-50 border-b border-black py-3.5 px-4 text-right">
              Actions
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-200 text-sm text-black">
          {orders.map((order) => {
            const allowedNext = getAllowedNextOrderStatuses(order.orderStatus);
            const statusOptions = [
              { raw: order.orderStatus, label: order.statusLabel },
              ...allowedNext.map((raw) => ({ raw, label: normalizeOrderStatusLabel(raw) })),
            ];

            return (
              <tr key={order.orderId} className="hover:bg-neutral-50 transition-colors">
                <th scope="row" className="py-3.5 px-4 font-mono text-xs font-semibold whitespace-nowrap border-b border-neutral-200">
                  {order.orderId}
                </th>
                <td className="py-3.5 px-4 font-mono text-xs text-neutral-700 whitespace-nowrap border-b border-neutral-200">
                  {order.customerId || '—'}
                </td>
                <td className="py-3.5 px-4 border-b border-neutral-200">
                  <p className="font-medium text-black">{order.customerName}</p>
                  <p className="text-xs text-neutral-600">{order.totalQuantity} item(s)</p>
                </td>
                <td className="py-3.5 px-4 font-mono text-xs text-neutral-800 whitespace-nowrap border-b border-neutral-200">
                  {order.mobileNumber || order.phone || '—'}
                </td>
                <td className="py-3.5 px-4 text-xs text-neutral-700 whitespace-nowrap border-b border-neutral-200">
                  {formatTimestamp(order.createdAt)}
                </td>
                <td className="py-3.5 px-4 font-semibold whitespace-nowrap border-b border-neutral-200">
                  {formatCurrency(order.totalAmount)}
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap border-b border-neutral-200">
                  <span
                    className={`inline-block border px-2.5 py-0.5 text-[10px] font-medium tracking-[0.14em] uppercase ${getPaymentBadgeClasses(order.paymentStatus)}`}
                  >
                    {order.paymentStatus}
                  </span>
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap border-b border-neutral-200">
                  <label htmlFor={`status-${order.orderId}`} className="visually-hidden">
                    Update status for order {order.orderId}
                  </label>
                  <select
                    id={`status-${order.orderId}`}
                    value={order.orderStatus}
                    disabled={updatingOrderId === order.orderId || allowedNext.length === 0}
                    onChange={(e) => onStatusChange(order, e.target.value)}
                    className="min-h-9 border border-black bg-white px-2.5 text-xs uppercase tracking-[0.1em] text-black disabled:opacity-60 cursor-pointer"
                  >
                    {statusOptions.map((opt) => (
                      <option key={opt.raw} value={opt.raw}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="py-3.5 px-4 text-right whitespace-nowrap border-b border-neutral-200">
                  <button
                    type="button"
                    onClick={() => onViewOrder(order.orderId)}
                    className="inline-flex items-center gap-1.5 min-h-9 border border-black bg-white px-3 text-[11px] font-medium tracking-[0.12em] uppercase text-black hover:bg-black hover:text-white transition-colors cursor-pointer"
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
