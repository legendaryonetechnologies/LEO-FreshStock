import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useToastStore } from '@/store/useToastStore';
import { cn } from '@/lib/utils';

export function ToastContainer() {
  const { toasts, dismiss } = useToastStore();
  if (toasts.length === 0) return null;

  return (
    <div
      className="no-print fixed bottom-4 right-4 z-[70] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon =
          t.tone === 'success'
            ? CheckCircle2
            : t.tone === 'error'
            ? AlertCircle
            : t.tone === 'warning'
            ? AlertTriangle
            : Info;
        return (
          <div
            key={t.id}
            className={cn(
              'flex items-start gap-2.5 rounded-xl border p-3 shadow-elevated backdrop-blur',
              t.tone === 'success' && 'border-emerald-500/30 bg-white text-forest-950 dark:bg-canvas-darkCard dark:text-white',
              t.tone === 'error' && 'border-red-500/40 bg-red-50 text-red-950 dark:bg-red-950/90 dark:text-red-100',
              t.tone === 'warning' && 'border-amber-500/40 bg-amber-50 text-amber-950 dark:bg-amber-950/90 dark:text-amber-100',
              t.tone === 'info' && 'border-sky-500/30 bg-white text-forest-950 dark:bg-canvas-darkCard dark:text-white'
            )}
          >
            <Icon
              className={cn(
                'mt-0.5 h-4 w-4 shrink-0',
                t.tone === 'success' && 'text-emerald-600 dark:text-limefresh-400',
                t.tone === 'error' && 'text-red-600 dark:text-red-400',
                t.tone === 'warning' && 'text-amber-600 dark:text-amber-400',
                t.tone === 'info' && 'text-sky-600 dark:text-sky-400'
              )}
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold">{t.title}</div>
              {t.description && <div className="mt-0.5 text-xs opacity-80">{t.description}</div>}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
