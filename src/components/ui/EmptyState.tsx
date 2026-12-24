import type { LucideIcon } from 'lucide-react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-forest-900/15 bg-canvas-subtle/40 px-6 py-12 text-center dark:border-forest-100/15 dark:bg-canvas-darkSubtle/30">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-forest-100 text-forest-700 dark:bg-forest-900/60 dark:text-limefresh-300">
        <Icon className="h-6 w-6" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-forest-950 dark:text-white">{title}</h3>
      <p className="mt-1 max-w-sm text-xs text-forest-900/60 dark:text-forest-100/60">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
