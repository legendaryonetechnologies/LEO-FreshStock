import { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Leaf, PackageCheck, ShoppingCart, Truck, Users, X } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { formatINR, formatKg } from '@/lib/utils';

interface GlobalLookupModalProps {
  open: boolean;
  onClose: () => void;
}

export function GlobalLookupModal({ open, onClose }: GlobalLookupModalProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const { produce, lots, inventory, orders, dispatches, parties } = useFreshStockStore();

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    const items: Array<{
      id: string;
      group: string;
      title: string;
      subtitle: string;
      route: string;
      icon: typeof Leaf;
    }> = [];

    for (const p of produce) {
      if (!q || p.name.toLowerCase().includes(q) || p.produceCode.toLowerCase().includes(q) || p.refId.toLowerCase().includes(q)) {
        const avail = inventory
          .filter((i) => i.produceId === p.id && i.status !== 'archived')
          .reduce((s, i) => s + i.availableKg, 0);
        items.push({
          id: p.id,
          group: 'Produce',
          title: `${p.name} (${p.produceCode})`,
          subtitle: `Grade ${p.grade} · Live avail: ${formatKg(avail)} · Sell ₹${p.defaultSellingRate}/kg`,
          route: `/catalogue?q=${encodeURIComponent(p.produceCode)}`,
          icon: Leaf,
        });
      }
    }

    for (const l of lots) {
      if (!q || l.lotId.toLowerCase().includes(q) || l.refId.toLowerCase().includes(q)) {
        const inv = inventory.find((i) => i.lotRefId === l.id);
        items.push({
          id: l.id,
          group: 'Lots',
          title: `${l.lotId} (${l.refId})`,
          subtitle: `Status: ${l.status.replace('_', ' ')} · Avail: ${formatKg(inv?.availableKg ?? l.netWeightKg)}`,
          route: `/receiving?q=${encodeURIComponent(l.lotId)}`,
          icon: PackageCheck,
        });
      }
    }

    for (const o of orders) {
      if (!q || o.refId.toLowerCase().includes(q) || (o.invoiceNo ?? '').toLowerCase().includes(q)) {
        items.push({
          id: o.id,
          group: 'Orders',
          title: `${o.refId}${o.invoiceNo ? ` · ${o.invoiceNo}` : ''}`,
          subtitle: `${o.status.replace('_', ' ')} · Total ${formatINR(o.grandTotal, false)}`,
          route: `/orders?q=${encodeURIComponent(o.refId)}`,
          icon: ShoppingCart,
        });
      }
    }

    for (const d of dispatches) {
      if (!q || d.refId.toLowerCase().includes(q) || d.vehicleNumber.toLowerCase().includes(q) || d.routeLabel.toLowerCase().includes(q)) {
        items.push({
          id: d.id,
          group: 'Dispatch',
          title: `${d.refId} · ${d.vehicleNumber}`,
          subtitle: `${d.routeLabel} · Crates ${d.cratesReturned}/${d.cratesIssued}`,
          route: `/dispatch?q=${encodeURIComponent(d.refId)}`,
          icon: Truck,
        });
      }
    }

    for (const p of parties) {
      if (!q || p.name.toLowerCase().includes(q) || p.phone.toLowerCase().includes(q) || p.city.toLowerCase().includes(q)) {
        items.push({
          id: p.id,
          group: 'Accounts',
          title: p.name,
          subtitle: `${p.type.toUpperCase()} · ${p.city} · ${p.phone}`,
          route: `/accounts?q=${encodeURIComponent(p.name)}`,
          icon: Users,
        });
      }
    }

    return items.slice(0, q ? 16 : 8);
  }, [q, produce, lots, inventory, orders, dispatches, parties]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-forest-950/55 px-4 pt-[12vh] backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Fast counter lookup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl overflow-hidden rounded-2xl border border-forest-900/15 bg-white shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard">
        <div className="flex items-center gap-3 border-b border-forest-900/10 px-4 py-3 dark:border-forest-100/10">
          <Search className="h-5 w-5 text-forest-700 dark:text-limefresh-400" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Fast lookup: produce code, lot ID, order, vehicle, buyer or supplier..."
            className="flex-1 bg-transparent text-sm text-forest-950 outline-none placeholder:text-forest-900/45 dark:text-white dark:placeholder:text-forest-100/40"
          />
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-forest-900/50 hover:bg-forest-900/5 dark:text-forest-100/50 dark:hover:bg-forest-100/10"
            aria-label="Close lookup"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {results.length === 0 ? (
            <div className="py-10 text-center text-sm text-forest-900/60 dark:text-forest-100/60">
              No matching records found for “{query}”.
            </div>
          ) : (
            <ul className="space-y-1">
              {results.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={`${item.group}_${item.id}`}>
                    <button
                      type="button"
                      onClick={() => {
                        navigate(item.route);
                        onClose();
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-forest-50 dark:hover:bg-forest-900/50"
                    >
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-forest-100 text-forest-800 dark:bg-forest-900/70 dark:text-limefresh-300">
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-forest-950 dark:text-white">
                          {item.title}
                        </div>
                        <div className="truncate text-xs text-forest-900/60 dark:text-forest-100/60">
                          {item.subtitle}
                        </div>
                      </div>
                      <span className="rounded bg-forest-900/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-forest-800 dark:bg-forest-100/10 dark:text-limefresh-200">
                        {item.group}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="flex items-center justify-between border-t border-forest-900/10 bg-canvas-subtle/50 px-4 py-2 text-[11px] text-forest-900/60 dark:border-forest-100/10 dark:bg-canvas-darkSubtle/40 dark:text-forest-100/60">
          <span>Fast counter-facing stock &amp; order lookup</span>
          <span>Press Esc to close</span>
        </div>
      </div>
    </div>
  );
}
