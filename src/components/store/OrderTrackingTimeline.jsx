import { Calendar, Check, Clock, PackageCheck, Truck, XCircle } from 'lucide-react';
import { formatTimestamp } from '../../utils/formatters';
import { getOrderStatusTheme } from '../../utils/orderStatusStyles';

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

function findLatestStepEntry(statusHistory = [], stepKey) {
  return [...statusHistory]
    .reverse()
    .find((entry) => entry?.type === 'order' && entry?.newStatus === stepKey);
}

export default function OrderTrackingTimeline({ order }) {
  if (!order) return null;

  const isCancelled = order.orderStatus === 'cancelled';
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const activeTheme = getOrderStatusTheme(order.orderStatus);

  let activeIndex = STEP_INDEX_MAP[order.orderStatus] ?? 0;
  let cancellationEntry = null;

  if (isCancelled) {
    let maxReached = 0;
    history.forEach((entry) => {
      if (entry?.type === 'order' && entry?.newStatus in STEP_INDEX_MAP) {
        maxReached = Math.max(maxReached, STEP_INDEX_MAP[entry.newStatus]);
      }
    });
    activeIndex = maxReached;
    cancellationEntry = findLatestStepEntry(history, 'cancelled');
  }

  // Build Flipkart-style progression list: 5 standard steps, or reached milestones -> Order Cancelled
  const stepsToRender = isCancelled
    ? [
        ...TIMELINE_STEPS.slice(0, activeIndex + 1).map((step, index) => ({
          ...step,
          stepNumber: index + 1,
          kind: 'completed',
          dateText:
            formatTimestamp(findLatestStepEntry(history, step.key)?.timestamp) ||
            (step.key === 'placed' ? formatTimestamp(order.createdAt) : ''),
        })),
        {
          key: 'cancelled',
          label: 'Order Cancelled',
          icon: XCircle,
          stepNumber: activeIndex + 2,
          kind: 'cancelled',
          dateText: cancellationEntry?.timestamp
            ? formatTimestamp(cancellationEntry.timestamp)
            : '',
          note: cancellationEntry?.note || '',
        },
      ]
    : TIMELINE_STEPS.map((step, index) => {
        const isDeliveredFinal =
          index === activeIndex && order.orderStatus === 'delivered';
        const isCompleted = index < activeIndex || isDeliveredFinal;
        const isCurrent = index === activeIndex && order.orderStatus !== 'delivered';
        const isReached = isCompleted || isCurrent;
        const matchedEntry = isReached ? findLatestStepEntry(history, step.key) : null;
        const rawTime =
          matchedEntry?.timestamp || (step.key === 'placed' ? order.createdAt : null);

        return {
          ...step,
          stepNumber: index + 1,
          kind: isCurrent ? 'current' : isCompleted ? 'completed' : 'pending',
          dateText: isReached && rawTime ? formatTimestamp(rawTime) : '',
        };
      });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <h3 className="text-xs font-semibold tracking-[0.16em] uppercase text-ink">
          Order Tracking Timeline
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          {order.expectedDeliveryDate ? (
            <span className="inline-flex items-center gap-1.5 border border-[#383846] bg-[#18181F] px-2.5 py-1 text-[11px] uppercase tracking-[0.12em] text-ink-muted">
              <Calendar className="h-3 w-3 text-[#D4AF37]" aria-hidden="true" />
              <span>Est. Delivery: {formatTimestamp(order.expectedDeliveryDate)}</span>
            </span>
          ) : null}
          <span
            className={`inline-flex items-center border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] ${activeTheme.badgeClass}`}
          >
            Current: {order.statusLabel}
          </span>
        </div>
      </div>

      {/* Unified Flipkart-style connected track container */}
      <div className="border border-line bg-[#0B0B0F] p-4 sm:px-5 sm:py-6">
        <ol
          aria-label="Order fulfillment progress"
          style={{
            '--step-cols': stepsToRender.length,
          }}
          className="flex flex-col sm:grid sm:grid-cols-[repeat(var(--step-cols),minmax(0,1fr))] sm:gap-0"
        >
          {stepsToRender.map((step, index) => {
            const Icon = step.icon;
            const stepTheme = getOrderStatusTheme(step.key);
            const hasNext = index < stepsToRender.length - 1;
            const nextStep = hasNext ? stepsToRender[index + 1] : null;

            const isCompleted = step.kind === 'completed';
            const isCurrent = step.kind === 'current';
            const isTerminalCancel = step.kind === 'cancelled';

            const connectorActive =
              hasNext && nextStep.kind !== 'pending';
            const connectorRed =
              hasNext && nextStep.kind === 'cancelled';

            const nodeClass =
              isCurrent || isTerminalCancel || (isCompleted && step.key === 'delivered')
                ? stepTheme.activeNodeClass
                : isCompleted
                  ? stepTheme.completedNodeClass
                  : 'border-[#383846] bg-[#18181F] text-ink-muted';

            const statusLabel = isCurrent
              ? 'In Progress'
              : isTerminalCancel
                ? 'Cancelled'
                : isCompleted
                  ? 'Completed'
                  : 'Pending';

            const statePillClass =
              isCurrent || isTerminalCancel || isCompleted
                ? stepTheme.statePillClass
                : 'border-[#272730] bg-[#14141A] text-ink-muted';

            return (
              <li
                key={step.key}
                aria-current={isCurrent || isTerminalCancel ? 'step' : undefined}
                className={`relative flex sm:flex-col items-start sm:items-center gap-4 sm:gap-3 sm:px-1.5 ${
                  hasNext ? 'pb-6 sm:pb-0' : ''
                }`}
              >
                {/* Desktop horizontal connecting track segment (center of col i -> center of col i+1) */}
                {hasNext ? (
                  <span
                    aria-hidden="true"
                    className={`hidden sm:block absolute top-[20px] left-1/2 w-full h-[3px] -translate-y-1/2 z-0 rounded-full ${
                      connectorRed
                        ? 'st-track-glow-red'
                        : connectorActive
                          ? 'st-track-glow-green'
                          : 'bg-[#272730]'
                    }`}
                  />
                ) : null}

                {/* Mobile vertical connecting track segment (center of node i -> center of node i+1) */}
                {hasNext ? (
                  <span
                    aria-hidden="true"
                    className={`sm:hidden absolute left-[20px] top-[20px] bottom-[-20px] w-[3px] -translate-x-1/2 z-0 rounded-full ${
                      connectorRed
                        ? 'st-track-glow-red-vertical'
                        : connectorActive
                          ? 'st-track-glow-green-vertical'
                          : 'bg-[#272730]'
                    }`}
                  />
                ) : null}

                {/* Milestone Node Circle */}
                <div className="relative z-10 shrink-0 flex items-center justify-center w-10 h-10 rounded-full bg-[#0B0B0F] ring-4 ring-[#0B0B0F]">
                  {isCurrent || isTerminalCancel ? (
                    <span
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-full border st-node-pulse ${stepTheme.haloClass}`}
                    />
                  ) : null}
                  <span
                    className={`relative inline-flex w-10 h-10 items-center justify-center rounded-full border-2 transition-colors ${nodeClass}`}
                  >
                    {isCompleted && step.key !== 'delivered' ? (
                      <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    ) : (
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                </div>

                {/* Milestone Text & Status Data */}
                <div className="flex-1 min-w-0 sm:text-center flex sm:flex-col items-start sm:items-center justify-between sm:justify-start gap-2 pt-0.5 sm:pt-0 w-full">
                  <div className="space-y-0.5 min-w-0">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.16em] text-ink-muted">
                      Step {step.stepNumber}
                    </span>
                    <p
                      className={`text-xs sm:text-[13px] font-semibold uppercase tracking-[0.1em] ${
                        isCurrent || isTerminalCancel || isCompleted
                          ? 'text-white'
                          : 'text-ink-muted'
                      }`}
                    >
                      {step.label}
                    </p>
                  </div>

                  <div className="text-right sm:text-center shrink-0 space-y-1 sm:pt-0.5">
                    <span
                      className={`inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] rounded-full ${statePillClass}`}
                    >
                      {statusLabel}
                    </span>
                    {step.dateText ? (
                      <p className="font-mono text-[10px] text-ink-muted block">
                        {step.dateText}
                      </p>
                    ) : null}
                    {step.note ? (
                      <p className="text-[11px] text-red-200/90 leading-snug pt-0.5 max-w-[18ch] ml-auto sm:mx-auto">
                        {step.note}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
