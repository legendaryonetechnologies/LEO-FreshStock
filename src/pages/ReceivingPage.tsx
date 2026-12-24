import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, CheckCircle2, XCircle, Eye, Printer } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { computeLotTotalCost, computeNetWeight } from '@/lib/calculations';
import { GradeBadge, StatusBadge } from '@/components/ui/Badge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, formatINR, formatKg, toInputDate } from '@/lib/utils';
import type { ProduceGrade, ReceivingLot } from '@/types/models';

export function ReceivingPage() {
  const [params] = useSearchParams();
  const { lots, branches, produce, parties, inventory, settings, addLot, acceptLot, rejectLot } =
    useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const suppliers = useMemo(
    () => parties.filter((p) => p.type === 'supplier' || p.type === 'both'),
    [parties]
  );

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(params.get('status') ?? 'all');
  const [modalOpen, setModalOpen] = useState(params.get('new') === '1');
  const [selected, setSelected] = useState<ReceivingLot | null>(null);
  const [rejectTarget, setRejectTarget] = useState<ReceivingLot | null>(null);
  const [rejectReason, setRejectReason] = useState('Quality below grade threshold / excessive wilting');

  const defaultBranch = settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? '';
  const defaultProd = produce.find((p) => p.status !== 'archived') ?? produce[0];

  const [form, setForm] = useState({
    branchId: defaultBranch,
    supplierId: suppliers[0]?.id ?? '',
    produceId: defaultProd?.id ?? '',
    lotId: `LOT-${new Date().getDate()}${String(lots.length + 1).padStart(3, '0')}`,
    arrivalTime: toInputDate(),
    grossWeightKg: 250,
    tareWeightKg: 18,
    cratesCount: 10,
    grade: (defaultProd?.grade ?? 'A') as ProduceGrade,
    purchaseRatePerKg: defaultProd?.defaultPurchaseRate ?? 24,
    vehicleNumber: 'TN 38 BQ 4521',
    notes: '',
    autoAccept: false,
  });
  const [formError, setFormError] = useState('');

  const netPreview = computeNetWeight(form.grossWeightKg, form.tareWeightKg);
  const costPreview = computeLotTotalCost(netPreview, form.purchaseRatePerKg);

  const partyMap = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const prodMap = useMemo(() => new Map(produce.map((p) => [p.id, p])), [produce]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lots.filter((l) => {
      if (settings.activeBranchId !== 'all' && l.branchId !== settings.activeBranchId) return false;
      if (statusFilter !== 'all' && l.status !== statusFilter) return false;
      if (q) {
        const supName = partyMap.get(l.supplierId)?.name.toLowerCase() ?? '';
        const prodName = prodMap.get(l.produceId)?.name.toLowerCase() ?? '';
        if (
          !l.lotId.toLowerCase().includes(q) &&
          !l.refId.toLowerCase().includes(q) &&
          !supName.includes(q) &&
          !prodName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [lots, query, statusFilter, settings.activeBranchId, partyMap, prodMap]);

  const openCreate = () => {
    setForm({
      branchId: settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? '',
      supplierId: suppliers[0]?.id ?? '',
      produceId: defaultProd?.id ?? '',
      lotId: `LOT-${String(new Date().getMonth() + 1).padStart(2, '0')}${String(new Date().getDate()).padStart(2, '0')}-${lots.length + 1}`,
      arrivalTime: toInputDate(),
      grossWeightKg: 250,
      tareWeightKg: Math.round(10 * settings.defaultCrateTareKg * 10) / 10,
      cratesCount: 10,
      grade: (defaultProd?.grade ?? 'A') as ProduceGrade,
      purchaseRatePerKg: defaultProd?.defaultPurchaseRate ?? 24,
      vehicleNumber: '',
      notes: '',
      autoAccept: false,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addLot(
      {
        branchId: form.branchId,
        supplierId: form.supplierId,
        produceId: form.produceId,
        lotId: form.lotId,
        arrivalTime: new Date(`${form.arrivalTime}T06:30:00`).toISOString(),
        grossWeightKg: form.grossWeightKg,
        tareWeightKg: form.tareWeightKg,
        cratesCount: form.cratesCount,
        grade: form.grade,
        purchaseRatePerKg: form.purchaseRatePerKg,
        vehicleNumber: form.vehicleNumber,
        notes: form.notes,
      },
      form.autoAccept
    );
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save lot.');
      return;
    }
    push(
      form.autoAccept ? 'Lot received & accepted into stock' : 'Lot recorded (Pending QC)',
      'success',
      `${res.data?.lotId} · Net ${formatKg(netPreview)} · ${formatINR(costPreview, false)}`
    );
    setModalOpen(false);
  };

  const exportColumns = [
    { header: 'Ref ID', accessor: (r: ReceivingLot) => r.refId },
    { header: 'Lot ID', accessor: (r: ReceivingLot) => r.lotId },
    { header: 'Branch', accessor: (r: ReceivingLot) => branchMap.get(r.branchId)?.code ?? '' },
    { header: 'Supplier', accessor: (r: ReceivingLot) => partyMap.get(r.supplierId)?.name ?? '' },
    { header: 'Produce', accessor: (r: ReceivingLot) => prodMap.get(r.produceId)?.name ?? '' },
    { header: 'Arrival', accessor: (r: ReceivingLot) => formatDateIN(r.arrivalTime, true) },
    { header: 'Gross (kg)', accessor: (r: ReceivingLot) => r.grossWeightKg },
    { header: 'Tare (kg)', accessor: (r: ReceivingLot) => r.tareWeightKg },
    { header: 'Net (kg)', accessor: (r: ReceivingLot) => r.netWeightKg },
    { header: 'Grade', accessor: (r: ReceivingLot) => r.grade },
    { header: 'Rate ₹/kg', accessor: (r: ReceivingLot) => r.purchaseRatePerKg },
    { header: 'Total Cost ₹', accessor: (r: ReceivingLot) => r.totalCost },
    { header: 'Status', accessor: (r: ReceivingLot) => r.status },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Receiving &amp; Lots
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            Weigh incoming supplier lots, auto-compute net weight &amp; cost, and accept into live FEFO stock
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            filename="leo-freshstock-receiving"
            title="Receiving & Lots"
            rows={filtered}
            columns={exportColumns}
          />
          {can(role, 'receiving', 'create') && (
            <button type="button" className="btn-lime" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Receive Lot
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="card flex flex-col gap-3 p-3.5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-forest-900/40 dark:text-forest-100/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search lot ID, ref, supplier or produce item..."
            className="input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input md:w-48"
          aria-label="Filter by lot status"
        >
          <option value="all">All Statuses</option>
          <option value="pending_inspection">Pending QC</option>
          <option value="in_stock">In Stock</option>
          <option value="depleted">Depleted</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No receiving lots found"
          description="Record an incoming supplier lot to weigh and post it to inventory."
          action={
            can(role, 'receiving', 'create') ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Receive Lot
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1020px]">
              <thead>
                <tr>
                  <th className="th">Ref / Lot ID</th>
                  <th className="th">Supplier</th>
                  <th className="th">Produce Item</th>
                  <th className="th">Arrival</th>
                  <th className="th text-right">Gross / Tare / Net</th>
                  <th className="th">Grade</th>
                  <th className="th text-right">Total Cost</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((lot) => {
                  const sup = partyMap.get(lot.supplierId);
                  const prod = prodMap.get(lot.produceId);
                  const br = branchMap.get(lot.branchId);
                  return (
                    <tr key={lot.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                      <td className="td">
                        <div className="font-mono text-xs font-bold text-forest-800 dark:text-limefresh-300">
                          {lot.lotId}
                        </div>
                        <div className="font-mono text-[11px] opacity-60">
                          {lot.refId} · {br?.code}
                        </div>
                      </td>
                      <td className="td text-xs font-medium">{sup?.name ?? '—'}</td>
                      <td className="td text-xs">
                        <div className="font-semibold">{prod?.name ?? '—'}</div>
                        <div className="opacity-60">{lot.cratesCount} crates</div>
                      </td>
                      <td className="td text-xs">{formatDateIN(lot.arrivalTime, true)}</td>
                      <td className="td text-right font-mono text-xs">
                        <span className="opacity-60">{lot.grossWeightKg} / {lot.tareWeightKg} / </span>
                        <span className="font-bold text-forest-950 dark:text-white">
                          {lot.netWeightKg} kg
                        </span>
                      </td>
                      <td className="td"><GradeBadge grade={lot.grade} /></td>
                      <td className="td text-right font-mono text-xs font-semibold">
                        <div>{formatINR(lot.totalCost, false)}</div>
                        <div className="text-[10px] opacity-60">₹{lot.purchaseRatePerKg}/kg</div>
                      </td>
                      <td className="td"><StatusBadge status={lot.status} /></td>
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          {lot.status === 'pending_inspection' && can(role, 'receiving', 'approve') && (
                            <>
                              <button
                                type="button"
                                className="btn-ghost p-1.5 text-emerald-700 dark:text-limefresh-400"
                                title="Accept lot into inventory"
                                onClick={() => {
                                  const res = acceptLot(lot.id);
                                  if (res.ok) {
                                    push('Lot accepted', 'success', `${lot.lotId} posted to inventory & supplier ledger.`);
                                  } else {
                                    push('Cannot accept lot', 'error', res.error);
                                  }
                                }}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                className="btn-ghost p-1.5 text-red-600"
                                title="Reject lot"
                                onClick={() => setRejectTarget(lot)}
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            title="View lot details"
                            onClick={() => setSelected(lot)}
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receive Lot Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Receive Supplier Lot"
        subtitle="Net weight and purchase cost are calculated automatically"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="lot-form" className="btn-primary">
              {form.autoAccept ? 'Receive & Post to Stock' : 'Save Pending QC'}
            </button>
          </>
        }
      >
        <form id="lot-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Lot ID *</label>
              <input
                className="input font-mono uppercase"
                value={form.lotId}
                onChange={(e) => setForm({ ...form, lotId: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Branch *</label>
              <select
                className="input"
                value={form.branchId}
                onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              >
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>{b.code} · {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Supplier *</label>
              <select
                className="input"
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.city})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Produce Item *</label>
              <select
                className="input"
                value={form.produceId}
                onChange={(e) => {
                  const p = prodMap.get(e.target.value);
                  setForm({
                    ...form,
                    produceId: e.target.value,
                    grade: (p?.grade ?? form.grade) as ProduceGrade,
                    purchaseRatePerKg: p?.defaultPurchaseRate ?? form.purchaseRatePerKg,
                  });
                }}
              >
                {produce.filter((p) => p.status !== 'archived').map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.produceCode} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Arrival Date</label>
              <input
                type="date"
                className="input"
                value={form.arrivalTime}
                onChange={(e) => setForm({ ...form, arrivalTime: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Quality Grade</label>
              <select
                className="input"
                value={form.grade}
                onChange={(e) => setForm({ ...form, grade: e.target.value as ProduceGrade })}
              >
                {settings.gradeOptions.map((g) => (
                  <option key={g} value={g}>Grade {g}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Gross Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                className="input font-mono"
                value={form.grossWeightKg}
                onChange={(e) => setForm({ ...form, grossWeightKg: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Crates / Packs Count</label>
              <input
                type="number"
                min="1"
                className="input font-mono"
                value={form.cratesCount}
                onChange={(e) => {
                  const cnt = Number(e.target.value);
                  setForm({
                    ...form,
                    cratesCount: cnt,
                    tareWeightKg: Math.round(cnt * settings.defaultCrateTareKg * 10) / 10,
                  });
                }}
              />
            </div>
            <div>
              <label className="label">Tare Weight (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0"
                className="input font-mono"
                value={form.tareWeightKg}
                onChange={(e) => setForm({ ...form, tareWeightKg: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Purchase Rate (₹/kg) *</label>
              <input
                type="number"
                step="0.5"
                min="0"
                className="input font-mono"
                value={form.purchaseRatePerKg}
                onChange={(e) => setForm({ ...form, purchaseRatePerKg: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Vehicle Number</label>
              <input
                className="input font-mono uppercase"
                value={form.vehicleNumber}
                onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                placeholder="TN 38 BQ 4521"
              />
            </div>
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-forest-900/15 bg-canvas-subtle px-3 py-2 text-xs font-semibold dark:border-forest-100/15 dark:bg-canvas-darkSubtle">
                <input
                  type="checkbox"
                  checked={form.autoAccept}
                  onChange={(e) => setForm({ ...form, autoAccept: e.target.checked })}
                  className="h-4 w-4 accent-forest-800"
                />
                Accept immediately into live stock &amp; post payable
              </label>
            </div>
          </div>

          {/* Live Calculation Summary */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-limefresh-500/40 bg-limefresh-50 px-4 py-3 dark:border-limefresh-500/30 dark:bg-limefresh-950/30">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-forest-800 dark:text-limefresh-300">
                Computed Net Weight
              </div>
              <div className="font-mono text-xl font-bold text-forest-950 dark:text-white">
                {formatKg(netPreview)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-forest-800 dark:text-limefresh-300">
                Estimated Lot Purchase Cost
              </div>
              <div className="font-mono text-xl font-bold text-forest-950 dark:text-white">
                {formatINR(costPreview)}
              </div>
            </div>
          </div>

          <div>
            <label className="label">Inspection / Arrival Notes</label>
            <textarea
              rows={2}
              className="input"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </div>
        </form>
      </Modal>

      {/* Reject Modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title={`Reject Lot ${rejectTarget?.lotId ?? ''}`}
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setRejectTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-danger"
              onClick={() => {
                if (!rejectTarget) return;
                rejectLot(rejectTarget.id, rejectReason);
                push('Lot rejected', 'warning', `${rejectTarget.lotId} marked rejected.`);
                setRejectTarget(null);
              }}
            >
              Confirm Reject
            </button>
          </>
        }
      >
        <label className="label">Rejection Reason</label>
        <textarea
          rows={3}
          className="input"
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
        />
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.lotId ?? ''}
        subtitle={selected ? `${selected.refId} · ${partyMap.get(selected.supplierId)?.name ?? ''}` : ''}
        footer={
          <button type="button" className="btn-secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" /> Print Lot Tag
          </button>
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <GradeBadge grade={selected.grade} />
              <StatusBadge status={selected.status} />
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-canvas-subtle p-4 text-xs dark:bg-canvas-darkSubtle">
              <div>
                <div className="opacity-60">Produce</div>
                <div className="font-semibold">{prodMap.get(selected.produceId)?.name}</div>
              </div>
              <div>
                <div className="opacity-60">Branch</div>
                <div className="font-semibold">{branchMap.get(selected.branchId)?.name}</div>
              </div>
              <div>
                <div className="opacity-60">Gross / Tare / Net</div>
                <div className="font-mono font-semibold">
                  {selected.grossWeightKg} / {selected.tareWeightKg} / {selected.netWeightKg} kg
                </div>
              </div>
              <div>
                <div className="opacity-60">Total Cost</div>
                <div className="font-mono font-semibold">{formatINR(selected.totalCost)}</div>
              </div>
              <div>
                <div className="opacity-60">Arrival</div>
                <div className="font-semibold">{formatDateIN(selected.arrivalTime, true)}</div>
              </div>
              <div>
                <div className="opacity-60">Expiry Estimate (FEFO)</div>
                <div className="font-semibold">{formatDateIN(selected.expiryEstimate)}</div>
              </div>
              <div>
                <div className="opacity-60">Vehicle</div>
                <div className="font-mono font-semibold">{selected.vehicleNumber || '—'}</div>
              </div>
              <div>
                <div className="opacity-60">Crates</div>
                <div className="font-mono font-semibold">{selected.cratesCount}</div>
              </div>
            </div>
            {(() => {
              const inv = inventory.find((i) => i.lotRefId === selected.id);
              if (!inv) return null;
              return (
                <div className="rounded-xl border border-forest-900/10 p-3.5 text-xs dark:border-forest-100/10">
                  <div className="mb-2 font-bold uppercase tracking-wide opacity-65">Live Inventory Balance</div>
                  <div className="grid grid-cols-4 gap-2 text-center font-mono">
                    <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950/50">
                      <div className="text-[10px] opacity-70">Avail</div>
                      <div className="font-bold">{inv.availableKg}</div>
                    </div>
                    <div className="rounded-lg bg-sky-50 p-2 dark:bg-sky-950/50">
                      <div className="text-[10px] opacity-70">Res</div>
                      <div className="font-bold">{inv.reservedKg}</div>
                    </div>
                    <div className="rounded-lg bg-limefresh-100 p-2 dark:bg-limefresh-900/40">
                      <div className="text-[10px] opacity-70">Sold</div>
                      <div className="font-bold">{inv.soldKg}</div>
                    </div>
                    <div className="rounded-lg bg-red-50 p-2 dark:bg-red-950/50">
                      <div className="text-[10px] opacity-70">Lost</div>
                      <div className="font-bold">{inv.damagedKg}</div>
                    </div>
                  </div>
                </div>
              );
            })()}
            <div>
              <div className="text-xs font-bold uppercase tracking-wide opacity-60">Notes</div>
              <p className="mt-1 whitespace-pre-line text-sm">{selected.notes || 'No notes.'}</p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
