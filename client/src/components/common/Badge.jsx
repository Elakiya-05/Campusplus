const VARIANT_CLASSES = {
  cyan: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-300',
  violet: 'border-violet-500/30 bg-violet-500/10 text-violet-300',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  rose: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  slate: 'border-slate-600/40 bg-slate-800/70 text-slate-300',
};

const STATUS_MAP = {
  available: { variant: 'emerald', label: 'Available' },
  maintenance: { variant: 'amber', label: 'Maintenance' },
  deactivated: { variant: 'slate', label: 'Deactivated' },
  pending: { variant: 'amber', label: 'Pending' },
  approved: { variant: 'emerald', label: 'Approved' },
  rejected: { variant: 'rose', label: 'Rejected' },
  cancelled: { variant: 'slate', label: 'Cancelled' },
  checked_in: { variant: 'cyan', label: 'Checked In' },
  completed: { variant: 'violet', label: 'Completed' },
  expired: { variant: 'slate', label: 'Expired' },
  open: { variant: 'rose', label: 'Open' },
  assigned: { variant: 'violet', label: 'Assigned' },
  in_progress: { variant: 'amber', label: 'In Progress' },
  resolved: { variant: 'emerald', label: 'Resolved' },
  low: { variant: 'slate', label: 'Low' },
  medium: { variant: 'cyan', label: 'Medium' },
  high: { variant: 'amber', label: 'High' },
  critical: { variant: 'rose', label: 'Critical' },
};

export function Badge({ children, variant = 'slate', className = '' }) {
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${
        VARIANT_CLASSES[variant] || VARIANT_CLASSES.slate
      } ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status, className = '' }) {
  const mapped = STATUS_MAP[status] || { variant: 'slate', label: status || 'Unknown' };
  return (
    <Badge variant={mapped.variant} className={className}>
      {mapped.label}
    </Badge>
  );
}
