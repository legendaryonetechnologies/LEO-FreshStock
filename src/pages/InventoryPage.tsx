import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, Trash2, SlidersHorizontal, History, Layers } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { getFefoSortedInventory } from '@/lib/calculations';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, formatKg, getFreshnessInfo } from '@/lib/utils';
import type { InventoryMovement, InventoryRecord, WastageReason } from '@/types/models';

const WASTAGE_REASONS: WastageReason[] = [
  'Wilting',
  'Bruising',
  'Rot / Decay',
  'Transit Damage',
  'Weight Shrinkage',
  'Overripe',
];

export function InventoryPage() {
  const [params] = useSearchParams();
  const { inventory, movements, lots, produce, branches, settings, recordWastage, adjustInventory } =
    useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const [tab, setTab] = useState<'stock' | 'movements'>(
    params.get('tab') === 'movements' ? 'movements' : 'stock'
  );
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [wastageTarget, setWastageTarget] = useState<InventoryRecord | null>(null);
  const [wastageQty, setWastageQty] = useState(5);
  const [wastageReason, setWastageReason] = useState<WastageReason>('Wilting');
  const [wastageNote, setWastageNote] = useState('');
  const [modalError, setModalError] = useState('');

  const [adjustTarget, setAdjustTarget] = useState<InventoryRecord | null>(null);
  const [adjustDelta, setAdjustDelta] = useState(0);
  const [adjustReason, setAdjustReason] = useState('Physical weighbridge recount');

  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const prodMap = useMemo(() => new Map(produce.map((p) => [p.id, p])), [produce]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const sortedStock = useMemo(() => {
    const q = query.trim().toLowerCase();
    return getFefoSortedInventory(inventory, { branchId: settings.activeBranchId }).filter((inv) => {
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      if (q) {
        const lot = lotMap.get(inv.lotRefId);
        const prod = prodMap.get(inv.produceId);
        if (
          !(lot?.lotId ?? '').toLowerCase().includes(q) &&
          !(prod?.name ?? '').toLowerCase().includes(q) &&
          !(prod?.produceCode ?? '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [inventory, settings.activeBranchId, statusFilter, query, lotMap, prodMap]);

  const filteredMovements = useMemo(() => {
    const q = query.trim().toLowerCase();
    return movements.filter((m) => {
      if (settings.activeBranchId !== 'all' && m.branchId !== settings.activeBranchId) return false;
      if (q) {
        const prod = prodMap.get(m.produceId);
        if (
          !m.lotCode.toLowerCase().includes(q) &&
          !(prod?.name ?? '').toLowerCase().includes(q) &&
          !m.note.toLowerCase().includes(q) &&
          !m.type.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [movements, settings.activeBranchId, query, prodMap]);

  const totals = useMemo(
    () =>
      sortedStock.reduce(
        (acc, i) => ({
          available: acc.available + i.availableKg,
          reserved: acc.reserved + i.reservedKg,
          sold: acc.sold + i.soldKg,
          damaged: acc.damaged + i.damagedKg,
        }),
        { available: 0, reserved: 0, sold: 0, damaged: 0 }
      ),
    [sortedStock]
  );

  const stockExportCols = [
    { header: 'Ref ID', accessor: (r: InventoryRecord) => r.refId },
    { header: 'Lot ID', accessor: (r: InventoryRecord) => lotMap.get(r.lotRefId)?.lotId ?? '' },
    { header: 'Produce', accessor: (r: InventoryRecord) => prodMap.get(r.produceId)?.name ?? '' },
    { header: 'Branch', accessor: (r: InventoryRecord) => branchMap.get(r.branchId)?.code ?? '' },
    { header: 'Available (kg)', accessor: (r: InventoryRecord) => r.availableKg },
    { header: 'Reserved (kg)', accessor: (r: InventoryRecord) => r.reservedKg },
    { header: 'Sold (kg)', accessor: (r: InventoryRecord) => r.soldKg },
    { header: 'Damaged/Lost (kg)', accessor: (r: InventoryRecord) => r.damagedKg },
    { header: 'Expiry Estimate', accessor: (r: InventoryRecord) => formatDateIN(r.expiryEstimate) },
    { header: 'Wastage Reason', accessor: (r: InventoryRecord) => r.lastWastageReason ?? '' },
    { header: 'Status', accessor: (r: InventoryRecord) => r.status },
  ];

  const movementExportCols = [
    { header: 'Time', accessor: (r: InventoryMovement) => formatDateIN(r.timestamp, true) },
    { header: 'Lot Code', accessor: (r: InventoryMovement) => r.lotCode },
    { header: 'Produce', accessor: (r: InventoryMovement) => prodMap.get(r.produceId)?.name ?? '' },
    { header: 'Type', accessor: (r: InventoryMovement) => r.type },
    { header: 'Qty (kg)', accessor: (r: InventoryMovement) => r.quantityKg },
    { header: 'Before Avail', accessor: (r: InventoryMovement) => r.beforeAvailableKg },
    { header: 'After Avail', accessor: (r: InventoryMovement) => r.afterAvailableKg },
    { header: 'Note', accessor: (r: InventoryMovement) => r.note },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Inventory &amp; Wastage
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            FEFO-sorted live balance ledger distinguishing available, reserved, sold &amp; damaged stock
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-forest-900/15 bg-white p-0.5 dark:border-forest-100/15 dark:bg-canvas-darkCard">
            <button
              type="button"
              onClick={() => setTab('stock')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'stock'
                  ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                  : 'text-forest-900/65 dark:text-forest-100/65'
              }`}
            >
              <Layers className="h-3.5 w-3.5" /> FEFO Balances
            </button>
            <button
              type="button"
              onClick={() => setTab('movements')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold ${
                tab === 'movements'
                  ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                  : 'text-forest-900/65 dark:text-forest-100/65'
              }`}
            >
              <History className="h-3.5 w-3.5" /> Movement Ledger ({filteredMovements.length})
            </button>
          </div>
          {tab === 'stock' ? (
            <ExportMenu
              filename="leo-freshstock-inventory"
              title="FEFO Inventory Balance"
              rows={sortedStock}
              columns={stockExportCols}
            />
          ) : (
            <ExportMenu
              filename="leo-freshstock-movements"
              title="Inventory Movement Ledger"
              rows={filteredMovements}
              columns={movementExportCols}
            />
          )}
        </div>
      </div>

      {/* Live Stock Breakdown Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            Available (Unreserved)
          </div>
          <div className="mt-1 font-mono text-xl font-bold">{formatKg(totals.available)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-sky-700 dark:text-sky-300">
            Reserved (Allocated)
          </div>
          <div className="mt-1 font-mono text-xl font-bold">{formatKg(totals.reserved)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-limefresh-700 dark:text-limefresh-300">
            Sold / Dispatched
          </div>
          <div className="mt-1 font-mono text-xl font-bold">{formatKg(totals.sold)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-300">
            Damaged / Wastage
          </div>
          <div className="mt-1 font-mono text-xl font-bold">{formatKg(totals.damaged)}</div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="card flex flex-col gap-3 p-3.5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-forest-900/40 dark:text-forest-100/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'stock' ? 'Search lot ID or produce name...' : 'Search movement type, lot or note...'}
            className="input pl-9"
          />
        </div>
        {tab === 'stock' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input md:w-44"
            aria-label="Filter by freshness status"
          >
            <option value="all">All Statuses</option>
            <option value="urgent">Urgent FEFO</option>
            <option value="aging">Aging</option>
            <option value="fresh">Fresh</option>
            <option value="depleted">Depleted</option>
          </select>
        )}
      </div>

      {tab === 'stock' ? (
        sortedStock.length === 0 ? (
          <EmptyState
            title="No inventory lots match your filters"
            description="Accept incoming receiving lots to populate the live FEFO ledger."
          />
        ) : (
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px]">
                <thead>
                  <tr>
                    <th className="th">Lot / Produce</th>
                    <th className="th">Branch</th>
                    <th className="th text-right">Available kg</th>
                    <th className="th text-right">Reserved kg</th>
                    <th className="th text-right">Sold kg</th>
                    <th className="th text-right">Weight Loss</th>
                    <th className="th">Expiry / FEFO</th>
                    <th className="th">Wastage Reason</th>
                    <th className="th">Status</th>
                    <th className="th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {sortedStock.map((inv) => {
                    const lot = lotMap.get(inv.lotRefId);
                    const prod = prodMap.get(inv.produceId);
                    const br = branchMap.get(inv.branchId);
                    const fresh = getFreshnessInfo(inv.expiryEstimate);
                    return (
                      <tr key={inv.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                        <td className="td">
                          <div className="font-mono text-xs font-bold text-forest-800 dark:text-limefresh-300">
                            {lot?.lotId ?? inv.lotRefId}
                          </div>
                          <div className="text-xs">{prod?.name ?? '—'}</div>
                        </td>
                        <td className="td text-xs font-medium">{br?.code ?? '—'}</td>
                        <td className="td text-right font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300">
                          {formatKg(inv.availableKg)}
                        </td>
                        <td className="td text-right font-mono text-xs text-sky-700 dark:text-sky-300">
                          {formatKg(inv.reservedKg)}
                        </td>
                        <td className="td text-right font-mono text-xs">
                          {formatKg(inv.soldKg)}
                        </td>
                        <td className="td text-right font-mono text-xs text-red-700 dark:text-red-300">
                          {formatKg(inv.damagedKg)}
                        </td>
                        <td className="td">
                          <div className="text-xs font-medium">{formatDateIN(inv.expiryEstimate)}</div>
                          <Badge
                            tone={
                              fresh.tone === 'expired'
                                ? 'red'
                                : fresh.tone === 'urgent'
                                ? 'orange'
                                : fresh.tone === 'aging'
                                ? 'amber'
                                : 'green'
                            }
                            className="mt-0.5"
                          >
                            {fresh.label}
                          </Badge>
                        </td>
                        <td className="td text-xs opacity-75">{inv.lastWastageReason ?? '—'}</td>
                        <td className="td"><StatusBadge status={inv.status} /></td>
                        <td className="td">
                          <div className="flex items-center justify-end gap-1">
                            {can(role, 'inventory', 'create') && inv.availableKg > 0 && (
                              <button
                                type="button"
                                className="btn-ghost p-1.5 text-red-600"
                                title="Log spoilage / wastage"
                                onClick={() => {
                                  setWastageTarget(inv);
                                  setWastageQty(Math.min(5, inv.availableKg));
                                  setWastageReason('Wilting');
                                  setWastageNote('');
                                  setModalError('');
                                }}
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                            {can(role, 'inventory', 'edit') && (
                              <button
                                type="button"
                                className="btn-ghost p-1.5"
                                title="Manual stock adjustment"
                                onClick={() => {
                                  setAdjustTarget(inv);
                                  setAdjustDelta(0);
                                  setAdjustReason('Physical weighbridge recount');
                                  setModalError('');
                                }}
                              >
                                <SlidersHorizontal className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead>
                <tr>
                  <th className="th">Timestamp</th>
                  <th className="th">Type</th>
                  <th className="th">Lot / Produce</th>
                  <th className="th text-right">Qty (kg)</th>
                  <th className="th text-right">Avail (Before → After)</th>
                  <th className="th">Role</th>
                  <th className="th">Note</th>
                </tr>
              </thead>
              <tbody>
                {filteredMovements.map((m) => (
                  <tr key={m.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                    <td className="td whitespace-nowrap text-xs">{formatDateIN(m.timestamp, true)}</td>
                    <td className="td">
                      <Badge
                        tone={
                          m.type === 'receive'
                            ? 'green'
                            : m.type === 'wastage'
                            ? 'red'
                            : m.type === 'sell'
                            ? 'lime'
                            : m.type === 'reserve'
                            ? 'blue'
                            : m.type === 'release'
                            ? 'amber'
                            : 'slate'
                        }
                      >
                        {m.type.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="td">
                      <div className="font-mono text-xs font-semibold">{m.lotCode}</div>
                      <div className="text-[11px] opacity-65">{prodMap.get(m.produceId)?.name ?? '—'}</div>
                    </td>
                    <td className="td text-right font-mono text-xs font-bold">{formatKg(m.quantityKg)}</td>
                    <td className="td text-right font-mono text-xs opacity-75">
                      {m.beforeAvailableKg} → {m.afterAvailableKg} kg
                    </td>
                    <td className="td text-xs capitalize opacity-75">{m.actorRole.replace('_', ' ')}</td>
                    <td className="td text-xs">{m.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Wastage Modal */}
      <Modal
        open={Boolean(wastageTarget)}
        onClose={() => setWastageTarget(null)}
        title={`Log Spoilage / Wastage`}
        subtitle={
          wastageTarget
            ? `Lot ${lotMap.get(wastageTarget.lotRefId)?.lotId} · Available: ${formatKg(wastageTarget.availableKg)}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setWastageTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                if (!wastageTarget) return;
                const res = recordWastage(wastageTarget.id, wastageQty, wastageReason, wastageNote);
                if (!res.ok) {
                  setModalError(res.error ?? 'Could not record wastage.');
                  return;
                }
                push('Wastage recorded', 'warning', `${formatKg(wastageQty)} deducted (${wastageReason}).`);
                setWastageTarget(null);
              }}
            >
              Record Wastage
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {modalError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {modalError}
            </div>
          )}
          <div>
            <label className="label">Weight Loss (kg) *</label>
            <input
              type="number"
              step="0.5"
              min="0.5"
              max={wastageTarget?.availableKg ?? 0}
              className="input font-mono"
              value={wastageQty}
              onChange={(e) => setWastageQty(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Wastage Reason *</label>
            <select
              className="input"
              value={wastageReason}
              onChange={(e) => setWastageReason(e.target.value as WastageReason)}
            >
              {WASTAGE_REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Notes</label>
            <textarea
              rows={2}
              className="input"
              value={wastageNote}
              onChange={(e) => setWastageNote(e.target.value)}
              placeholder="Optional supervisor note..."
            />
          </div>
        </div>
      </Modal>

      {/* Adjustment Modal */}
      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title="Manual Stock Adjustment"
        subtitle={
          adjustTarget
            ? `Lot ${lotMap.get(adjustTarget.lotRefId)?.lotId} · Current Available: ${formatKg(adjustTarget.availableKg)}`
            : ''
        }
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setAdjustTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (!adjustTarget) return;
                const res = adjustInventory(adjustTarget.id, adjustDelta, adjustReason);
                if (!res.ok) {
                  setModalError(res.error ?? 'Could not adjust stock.');
                  return;
                }
                push('Stock adjusted', 'success', `Logged ${adjustDelta > 0 ? '+' : ''}${adjustDelta} kg adjustment.`);
                setAdjustTarget(null);
              }}
            >
              Apply Adjustment
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {modalError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {modalError}
            </div>
          )}
          <div>
            <label className="label">Signed Adjustment (kg)</label>
            <input
              type="number"
              step="0.5"
              className="input font-mono"
              value={adjustDelta}
              onChange={(e) => setAdjustDelta(Number(e.target.value))}
            />
            <p className="mt-1 text-[11px] opacity-65">Use positive to add or negative to deduct. Cannot go below zero.</p>
          </div>
          <div>
            <label className="label">Reason *</label>
            <input
              className="input"
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
