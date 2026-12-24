import { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

const SIZES = {
  sm: 'max-w-md',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
};

export function Modal({ open, onClose, title, subtitle, size = 'md', children, footer }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest-950/50 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={cn(
          'flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-forest-900/10 bg-white shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard',
          SIZES[size]
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-forest-900/10 px-5 py-4 dark:border-forest-100/10">
          <div>
            <h2 className="text-base font-bold text-forest-950 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-forest-900/60 dark:text-forest-100/60">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-forest-900/50 transition hover:bg-forest-900/5 hover:text-forest-950 dark:text-forest-100/60 dark:hover:bg-forest-100/10 dark:hover:text-white"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-forest-900/10 bg-canvas-subtle/50 px-5 py-3 dark:border-forest-100/10 dark:bg-canvas-darkSubtle/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function Drawer({ open, onClose, title, subtitle, children, footer }: DrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-forest-950/40 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-full w-full max-w-xl flex-col border-l border-forest-900/10 bg-white shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard">
        <div className="flex items-start justify-between gap-4 border-b border-forest-900/10 px-5 py-4 dark:border-forest-100/10">
          <div className="min-w-0">
            <h2 className="truncate text-base font-bold text-forest-950 dark:text-white">{title}</h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-forest-900/60 dark:text-forest-100/60">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-forest-900/50 transition hover:bg-forest-900/5 hover:text-forest-950 dark:text-forest-100/60 dark:hover:bg-forest-100/10 dark:hover:text-white"
            aria-label="Close drawer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-forest-900/10 bg-canvas-subtle/50 px-5 py-3 dark:border-forest-100/10 dark:bg-canvas-darkSubtle/50">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
