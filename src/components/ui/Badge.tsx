import { cn } from '@/lib/utils';

export type BadgeTone =
  | 'green'
  | 'lime'
  | 'amber'
  | 'orange'
  | 'red'
  | 'blue'
  | 'teal'
  | 'slate'
  | 'forest';

const TONES: Record<BadgeTone, string> = {
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/25',
  lime: 'bg-limefresh-100 text-limefresh-900 ring-limefresh-600/25 dark:bg-limefresh-900/40 dark:text-limefresh-200 dark:ring-limefresh-400/25',
  amber: 'bg-amber-50 text-amber-800 ring-amber-600/25 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/25',
  orange: 'bg-orange-50 text-orange-800 ring-orange-600/25 dark:bg-orange-950/60 dark:text-orange-300 dark:ring-orange-400/25',
  red: 'bg-red-50 text-red-800 ring-red-600/25 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-400/25',
  blue: 'bg-sky-50 text-sky-800 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-400/25',
  teal: 'bg-teal-50 text-teal-800 ring-teal-600/20 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-400/25',
  slate: 'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800/70 dark:text-slate-300 dark:ring-slate-500/30',
  forest: 'bg-forest-100 text-forest-900 ring-forest-700/20 dark:bg-forest-900/60 dark:text-forest-100 dark:ring-forest-400/25',
};

export function Badge({
  children,
  tone = 'slate',
  className,
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; tone: BadgeTone }> = {
    active: { label: 'Active', tone: 'green' },
    seasonal: { label: 'Seasonal', tone: 'amber' },
    archived: { label: 'Archived', tone: 'slate' },
    on_hold: { label: 'Credit Hold', tone: 'red' },
    pending_inspection: { label: 'Pending QC', tone: 'amber' },
    accepted: { label: 'Accepted', tone: 'lime' },
    in_stock: { label: 'In Stock', tone: 'green' },
    depleted: { label: 'Depleted', tone: 'slate' },
    rejected: { label: 'Rejected', tone: 'red' },
    fresh: { label: 'Fresh', tone: 'green' },
    aging: { label: 'Aging', tone: 'amber' },
    urgent: { label: 'Urgent FEFO', tone: 'orange' },
    quarantined: { label: 'Quarantined', tone: 'red' },
    expired: { label: 'Expired', tone: 'red' },
    draft: { label: 'Draft', tone: 'slate' },
    confirmed: { label: 'Confirmed', tone: 'blue' },
    dispatched: { label: 'Dispatched', tone: 'teal' },
    invoiced: { label: 'Invoiced', tone: 'amber' },
    partial_paid: { label: 'Part Paid', tone: 'orange' },
    paid: { label: 'Paid', tone: 'green' },
    cancelled: { label: 'Cancelled', tone: 'red' },
    returned: { label: 'Returned', tone: 'red' },
    scheduled: { label: 'Scheduled', tone: 'blue' },
    in_transit: { label: 'In Transit', tone: 'teal' },
    delivered: { label: 'Delivered', tone: 'lime' },
    crates_pending: { label: 'Crates Pending', tone: 'amber' },
    closed: { label: 'Closed', tone: 'green' },
  };
  const info = map[status] ?? { label: status.replace(/_/g, ' '), tone: 'slate' as BadgeTone };
  return <Badge tone={info.tone}>{info.label}</Badge>;
}

export function GradeBadge({ grade }: { grade: string }) {
  const tone: BadgeTone =
    grade === 'A+' ? 'lime' : grade === 'A' ? 'green' : grade === 'B' ? 'amber' : 'slate';
  return <Badge tone={tone}>Grade {grade}</Badge>;
}
