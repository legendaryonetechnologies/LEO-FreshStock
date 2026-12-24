import { useState, useRef, useEffect } from 'react';
import { Download, FileSpreadsheet, FileText, Printer, ChevronDown } from 'lucide-react';
import { exportToCsv, exportToExcel, exportToPdf, type ExportColumn } from '@/lib/export';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';

interface ExportMenuProps<T> {
  filename: string;
  title: string;
  subtitle?: string;
  rows: T[];
  columns: ExportColumn<T>[];
}

export function ExportMenu<T>({ filename, title, subtitle = 'Filtered workspace export', rows, columns }: ExportMenuProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const businessName = useFreshStockStore((s) => s.settings.businessName);
  const push = useToastStore((s) => s.push);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div ref={ref} className="relative no-print">
      <button
        type="button"
        className="btn-secondary"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <Download className="h-4 w-4" />
        <span className="hidden sm:inline">Export</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-60" />
      </button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 z-30 mt-1.5 w-48 overflow-hidden rounded-xl border border-forest-900/10 bg-white py-1 shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard"
        >
          <button
            type="button"
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-forest-900 hover:bg-forest-50 dark:text-forest-50 dark:hover:bg-forest-900/50"
            onClick={() => {
              exportToCsv(filename, rows, columns);
              push('CSV exported', 'success', `${rows.length} rows saved.`);
              setOpen(false);
            }}
          >
            <FileText className="h-4 w-4 text-forest-600" />
            Export CSV ({rows.length})
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-forest-900 hover:bg-forest-50 dark:text-forest-50 dark:hover:bg-forest-900/50"
            onClick={() => {
              exportToExcel(filename, title, rows, columns);
              push('Excel exported', 'success', `${rows.length} rows saved (.xlsx).`);
              setOpen(false);
            }}
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
            Export Excel (.xlsx)
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-forest-900 hover:bg-forest-50 dark:text-forest-50 dark:hover:bg-forest-900/50"
            onClick={() => {
              exportToPdf(filename, title, subtitle, rows, columns, businessName);
              push('PDF exported', 'success', `Generated ${title} PDF.`);
              setOpen(false);
            }}
          >
            <Download className="h-4 w-4 text-red-600" />
            Export PDF
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-2.5 border-t border-forest-900/5 px-3 py-2 text-left text-sm text-forest-900 hover:bg-forest-50 dark:border-forest-100/10 dark:text-forest-50 dark:hover:bg-forest-900/50"
            onClick={() => {
              setOpen(false);
              setTimeout(() => window.print(), 100);
            }}
          >
            <Printer className="h-4 w-4 text-forest-600" />
            Print View
          </button>
        </div>
      )}
    </div>
  );
}
