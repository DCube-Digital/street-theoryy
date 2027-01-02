export const ORDER_STATUS_THEME = Object.freeze({
  placed: {
    badgeClass: 'border-blue-400/70 bg-blue-950/60 text-blue-200',
    activeNodeClass:
      'border-blue-300 bg-blue-600 text-white shadow-[0_0_20px_rgba(59,130,246,0.55)]',
    completedNodeClass:
      'border-blue-400 bg-blue-500/20 text-blue-300 shadow-[0_0_12px_rgba(59,130,246,0.28)]',
    haloClass: 'border-blue-400/70 bg-blue-500/20',
    stateTextClass: 'text-blue-300',
    statePillClass: 'border-blue-400/50 bg-blue-500/15 text-blue-200',
  },
  confirmed: {
    badgeClass: 'border-cyan-400/70 bg-cyan-950/60 text-cyan-200',
    activeNodeClass:
      'border-cyan-200 bg-cyan-400 text-[#070709] shadow-[0_0_20px_rgba(34,211,238,0.55)]',
    completedNodeClass:
      'border-cyan-400 bg-cyan-500/20 text-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.28)]',
    haloClass: 'border-cyan-300/70 bg-cyan-400/20',
    stateTextClass: 'text-cyan-300',
    statePillClass: 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200',
  },
  processing: {
    badgeClass: 'border-purple-400/70 bg-purple-950/60 text-purple-200',
    activeNodeClass:
      'border-purple-300 bg-purple-600 text-white shadow-[0_0_20px_rgba(168,85,247,0.55)]',
    completedNodeClass:
      'border-purple-400 bg-purple-500/20 text-purple-300 shadow-[0_0_12px_rgba(168,85,247,0.28)]',
    haloClass: 'border-purple-400/70 bg-purple-500/20',
    stateTextClass: 'text-purple-300',
    statePillClass: 'border-purple-400/50 bg-purple-500/15 text-purple-200',
  },
  shipped: {
    badgeClass: 'border-indigo-400/70 bg-indigo-950/60 text-indigo-200',
    activeNodeClass:
      'border-indigo-300 bg-indigo-600 text-white shadow-[0_0_20px_rgba(99,102,241,0.55)]',
    completedNodeClass:
      'border-indigo-400 bg-indigo-500/20 text-indigo-300 shadow-[0_0_12px_rgba(99,102,241,0.28)]',
    haloClass: 'border-indigo-400/70 bg-indigo-500/20',
    stateTextClass: 'text-indigo-300',
    statePillClass: 'border-indigo-400/50 bg-indigo-500/15 text-indigo-200',
  },
  delivered: {
    badgeClass: 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200',
    activeNodeClass:
      'border-emerald-200 bg-emerald-400 text-[#070709] shadow-[0_0_22px_rgba(16,185,129,0.62)]',
    completedNodeClass:
      'border-emerald-300 bg-emerald-400 text-[#070709] shadow-[0_0_18px_rgba(16,185,129,0.5)]',
    haloClass: 'border-emerald-400/75 bg-emerald-500/20',
    stateTextClass: 'text-emerald-300',
    statePillClass: 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200',
  },
  cancelled: {
    badgeClass: 'border-red-400/70 bg-red-950/60 text-red-200',
    activeNodeClass:
      'border-red-300 bg-red-600 text-white shadow-[0_0_20px_rgba(239,68,68,0.58)]',
    completedNodeClass:
      'border-red-400 bg-red-500/20 text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.3)]',
    haloClass: 'border-red-400/70 bg-red-500/20',
    stateTextClass: 'text-red-300',
    statePillClass: 'border-red-400/55 bg-red-500/15 text-red-200',
  },
});

export const PAYMENT_STATUS_BADGE_CLASSES = Object.freeze({
  paid: 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200',
  pending: 'border-amber-400/60 bg-amber-950/55 text-amber-200',
  failed: 'border-red-400/70 bg-red-950/60 text-red-200',
  refunded: 'border-blue-400/60 bg-blue-950/60 text-blue-200',
});

export function getOrderStatusTheme(status) {
  const key = String(status || 'placed').trim().toLowerCase();
  return ORDER_STATUS_THEME[key] || ORDER_STATUS_THEME.placed;
}

export function getPaymentStatusBadgeClass(status) {
  const key = String(status || 'pending').trim().toLowerCase();
  return PAYMENT_STATUS_BADGE_CLASSES[key] || 'border-[#383846] bg-[#18181F] text-ink';
}
