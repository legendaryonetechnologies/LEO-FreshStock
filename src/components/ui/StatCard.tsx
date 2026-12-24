import type { LucideIcon } from 'lucide-react';
import { ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string;
  sublabel?: string;
  icon: LucideIcon;
  accent?: 'lime' | 'forest' | 'amber' | 'red' | 'teal';
  onClick?: () => void;
}

const ACCENTS = {
  lime: 'bg-limefresh-100 text-limefresh-800 dark:bg-limefresh-900/50 dark:text-limefresh-300',
  forest: 'bg-forest-100 text-forest-800 dark:bg-forest-900/70 dark:text-forest-200',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
  red: 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300',
  teal: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
};

export function StatCard({ label, value, sublabel, icon: Icon, accent = 'forest', onClick }: StatCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'card group flex w-full flex-col justify-between p-4 text-left transition',
        onClick && 'hover:border-limefresh-500/50 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-limefresh-500/50'
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-forest-900/60 dark:text-forest-100/60">
          {label}
        </span>
        <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-lg', ACCENTS[accent])}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <div className="mt-2.5 flex items-baseline justify-between gap-2">
        <div className="font-mono text-2xl font-bold tracking-tight text-forest-950 dark:text-white">
          {value}
        </div>
        {onClick && (
          <ArrowUpRight className="h-4 w-4 text-forest-900/30 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-limefresh-600 dark:text-forest-100/30 dark:group-hover:text-limefresh-400" />
        )}
      </div>
      {sublabel && (
        <div className="mt-1 text-xs text-forest-900/60 dark:text-forest-100/60">{sublabel}</div>
      )}
    </button>
  );
}
