import { Check, Clock, PackageCheck, ShieldAlert, Truck, XCircle } from 'lucide-react';
import { formatTimestamp } from '../../utils/formatters';

const TIMELINE_STEPS = [
  { key: 'placed', label: 'Order Placed', icon: Clock },
  { key: 'confirmed', label: 'Order Confirmed', icon: Check },
  { key: 'processing', label: 'Processing', icon: PackageCheck },
  { key: 'shipped', label: 'Shipped', icon: Truck },
  { key: 'delivered', label: 'Delivered', icon: Check },
];

const STEP_INDEX_MAP = {
  placed: 0,
  confirmed: 1,
  processing: 2,
  shipped: 3,
  delivered: 4,
};

function findStepTimestamp(statusHistory = [], stepKey) {
  const match = statusHistory.find(
    (entry) => entry?.type === 'order' && entry?.newStatus === stepKey,
  );
  return match?.timestamp ? formatTimestamp(match.timestamp) : null;
}

export default function OrderTrackingTimeline({ order }) {
  if (!order) return null;

  const isCancelled = order.orderStatus === 'cancelled';
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];

  // Determine furthest reached step if cancelled; otherwise current active index
  let activeIndex = STEP_INDEX_MAP[order.orderStatus] ?? 0;
  if (isCancelled) {
    let maxReached = 0;
    history.forEach((entry) => {
      if (entry?.type === 'order' && entry?.newStatus in STEP_INDEX_MAP) {
        maxReached = Math.max(maxReached, STEP_INDEX_MAP[entry.newStatus]);
      }
    });
    activeIndex = maxReached;
  }

  const cancellationEntry = isCancelled
    ? [...history]
        .reverse()
        .find((entry) => entry?.type === 'order' && entry?.newStatus === 'cancelled')
    : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
          Order Tracking Timeline
        </h3>
        <span className="text-[11px] uppercase tracking-[0.14em] text-ink-muted">
          Current Status: <strong className="text-ink">{order.statusLabel}</strong>
        </span>
      </div>

      {isCancelled ? (
        <div
          role="status"
          className="border border-ink bg-surface p-4 flex items-start gap-3 text-xs"
        >
          <XCircle className="h-4 w-4 text-ink shrink-0 mt-0.5" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-semibold uppercase tracking-[0.14em] text-ink">
              Order Cancelled
            </p>
            <p className="text-ink-muted">
              {cancellationEntry?.note || 'This order was cancelled.'}
            </p>
            {cancellationEntry?.timestamp ? (
              <p className="font-mono text-[11px] text-ink-muted">
                Cancelled on {formatTimestamp(cancellationEntry.timestamp)}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <ol aria-label="Order fulfillment progress" className="grid grid-cols-1 sm:grid-cols-5 gap-3">
        {TIMELINE_STEPS.map((step, index) => {
          const Icon = step.icon;
          const isCompleted = isCancelled ? index <= activeIndex : index < activeIndex || (index === activeIndex && order.orderStatus === 'delivered');
          const isCurrent = !isCancelled && index === activeIndex && order.orderStatus !== 'delivered';
          const stepTime = findStepTimestamp(history, step.key);

          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className={`border p-3 space-y-1.5 transition-colors ${
                isCompleted
                  ? 'border-ink bg-ink text-canvas'
                  : isCurrent
                    ? 'border-ink bg-surface text-ink'
                    : 'border-line bg-canvas text-ink-muted'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em]">
                  Step {index + 1}
                </span>
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              </div>
              <p className="text-xs font-semibold uppercase tracking-[0.12em]">
                {step.label}
              </p>
              <p className={`text-[11px] ${isCompleted ? 'text-chrome-bright' : 'text-ink-muted'}`}>
                {isCompleted
                  ? stepTime || 'Completed'
                  : isCurrent
                    ? 'In Progress'
                    : isCancelled
                      ? 'Halted'
                      : 'Pending'}
              </p>
            </li>
          );
        })}
      </ol>

      {history.length > 0 ? (
        <div className="space-y-2 pt-2">
          <h4 className="text-[11px] font-semibold tracking-[0.16em] uppercase text-ink-muted flex items-center gap-1.5">
            <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Status &amp; Payment Updates</span>
          </h4>
          <ul className="border border-line divide-y divide-line text-xs">
            {[...history].reverse().map((entry, idx) => (
              <li key={`${entry.type}-${entry.newStatus}-${idx}`} className="p-3 flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="font-medium text-ink">
                    {entry.type === 'payment' ? 'Payment Status' : 'Order Status'}:{' '}
                    <span className="uppercase">{entry.newStatus}</span>
                    {entry.previousStatus ? (
                      <span className="text-ink-muted font-normal">
                        {' '}
                        (from {entry.previousStatus})
                      </span>
                    ) : null}
                  </p>
                  {entry.note ? <p className="text-ink-muted">{entry.note}</p> : null}
                </div>
                <span className="text-[11px] font-mono text-ink-muted">
                  {entry.timestamp ? formatTimestamp(entry.timestamp) : 'Recorded'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
