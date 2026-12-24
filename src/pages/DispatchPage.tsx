import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Truck, RotateCcw, CheckCircle2, Printer } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { StatusBadge, Badge } from '@/components/ui/Badge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, toInputDate } from '@/lib/utils';
import type { DispatchManifest } from '@/types/models';

export function DispatchPage() {
  const [params] = useSearchParams();
  const {
    dispatches,
    orders,
    parties,
    branches,
    settings,
    createDispatch,
    updateDispatchStatus,
    recordCrateReturn,
  } = useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(Boolean(params.get('order')));
  const [returnTarget, setReturnTarget] = useState<DispatchManifest | null>(null);
  const [returnCount, setReturnCount] = useState(1);
  const [returnNote, setReturnNote] = useState('');
  const [formError, setFormError] = useState('');

  const orderMap = useMemo(() => new Map(orders.map((o) => [o.id, o])), [orders]);
  const partyMap = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const dispatchableOrders = useMemo(
    () => orders.filter((o) => !o.archived && (o.status === 'confirmed' || o.status === 'invoiced' || o.status === 'dispatched')),
    [orders]
  );

  const [form, setForm] = useState({
    orderId: params.get('order') ?? dispatchableOrders[0]?.id ?? '',
    vehicleNumber: 'TN 38 CV 1120',
    routeLabel: 'CBE-Peelamedu Loop',
    driverName: 'Murugesan P.',
    driverPhone: '+91 98422 50011',
    cratesIssued: 10,
    dispatchDate: toInputDate(),
    receiverName: '',
    notes: '',
    markDispatchedNow: true,
  });

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return dispatches.filter((d) => {
      if (settings.activeBranchId !== 'all' && d.branchId !== settings.activeBranchId) return false;
      if (d.archived) return false;
      if (statusFilter !== 'all' && d.status !== statusFilter) return false;
      if (q) {
        const ord = orderMap.get(d.orderId);
        if (
          !d.refId.toLowerCase().includes(q) &&
          !d.vehicleNumber.toLowerCase().includes(q) &&
          !d.routeLabel.toLowerCase().includes(q) &&
          !(ord?.refId ?? '').toLowerCase().includes(q) &&
          !d.receiverName.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [dispatches, settings.activeBranchId, statusFilter, query, orderMap]);

  const totalPendingCrates = filtered.reduce(
    (s, d) => s + Math.max(0, d.cratesIssued - d.cratesReturned),
    0
  );

  const openCreate = () => {
    const first = dispatchableOrders[0];
    const buyer = first ? partyMap.get(first.buyerId) : undefined;
    setForm({
      orderId: first?.id ?? '',
      vehicleNumber: 'TN 38 CV 1120',
      routeLabel: 'City Morning Express',
      driverName: 'Murugesan P.',
      driverPhone: '+91 98422 50011',
      cratesIssued: 8,
      dispatchDate: toInputDate(),
      receiverName: buyer?.contactPerson ?? '',
      notes: '',
      markDispatchedNow: true,
    });
    setFormError('');
    setCreateOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createDispatch({
      orderId: form.orderId,
      vehicleNumber: form.vehicleNumber,
      routeLabel: form.routeLabel,
      driverName: form.driverName,
      driverPhone: form.driverPhone,
      cratesIssued: form.cratesIssued,
      dispatchTime: new Date(`${form.dispatchDate}T09:00:00`).toISOString(),
      receiverName: form.receiverName,
      notes: form.notes,
      markDispatchedNow: form.markDispatchedNow,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not create dispatch manifest.');
      return;
    }
    push(
      form.markDispatchedNow ? 'Manifest dispatched' : 'Dispatch scheduled',
      'success',
      `${res.data?.refId} · ${form.vehicleNumber}`
    );
    setCreateOpen(false);
  };

  const exportCols = [
    { header: 'Manifest Ref', accessor: (r: DispatchManifest) => r.refId },
    { header: 'Order Ref', accessor: (r: DispatchManifest) => orderMap.get(r.orderId)?.refId ?? '' },
    { header: 'Branch', accessor: (r: DispatchManifest) => branchMap.get(r.branchId)?.code ?? '' },
    { header: 'Vehicle', accessor: (r: DispatchManifest) => r.vehicleNumber },
    { header: 'Route', accessor: (r: DispatchManifest) => r.routeLabel },
    { header: 'Driver', accessor: (r: DispatchManifest) => r.driverName },
    { header: 'Crates Issued', accessor: (r: DispatchManifest) => r.cratesIssued },
    { header: 'Crates Returned', accessor: (r: DispatchManifest) => r.cratesReturned },
    { header: 'Balance Crates', accessor: (r: DispatchManifest) => Math.max(0, r.cratesIssued - r.cratesReturned) },
    { header: 'Receiver', accessor: (r: DispatchManifest) => r.receiverName },
    { header: 'Status', accessor: (r: DispatchManifest) => r.status },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Dispatch &amp; Crates
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            Delivery manifests, vehicle routes &amp; reusable crate issue/return balance tracking
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge tone={totalPendingCrates > 0 ? 'amber' : 'green'} className="px-3 py-1.5 text-xs">
            <Truck className="h-3.5 w-3.5" /> {totalPendingCrates} Crates Pending Return
          </Badge>
          <ExportMenu
            filename="leo-freshstock-dispatch"
            title="Dispatch & Crate Balance"
            rows={filtered}
            columns={exportCols}
          />
          {can(role, 'dispatch', 'create') && (
            <button type="button" className="btn-lime" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New Manifest
            </button>
          )}
        </div>
      </div>

      <div className="card flex flex-col gap-3 p-3.5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-forest-900/40 dark:text-forest-100/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search manifest ref, vehicle, route, order or receiver..."
            className="input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input md:w-48"
          aria-label="Filter dispatches by status"
        >
          <option value="all">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="in_transit">In Transit</option>
          <option value="delivered">Delivered</option>
          <option value="crates_pending">Crates Pending</option>
          <option value="closed">Closed</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No dispatch manifests found"
          description="Schedule or dispatch a confirmed wholesale order to track vehicles and crates."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr>
                  <th className="th">Manifest / Order</th>
                  <th className="th">Vehicle &amp; Route</th>
                  <th className="th">Driver / Receiver</th>
                  <th className="th">Dispatch Time</th>
                  <th className="th text-center">Crates (Ret / Iss)</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((dsp) => {
                  const ord = orderMap.get(dsp.orderId);
                  const pending = Math.max(0, dsp.cratesIssued - dsp.cratesReturned);
                  return (
                    <tr key={dsp.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                      <td className="td">
                        <div className="font-mono text-xs font-bold text-forest-800 dark:text-limefresh-300">
                          {dsp.refId}
                        </div>
                        <div className="font-mono text-[11px] opacity-65">
                          {ord?.refId ?? '—'} · {branchMap.get(dsp.branchId)?.code}
                        </div>
                      </td>
                      <td className="td text-xs">
                        <div className="font-mono font-semibold">{dsp.vehicleNumber}</div>
                        <div className="opacity-70">{dsp.routeLabel}</div>
                      </td>
                      <td className="td text-xs">
                        <div className="font-semibold">{dsp.receiverName || '—'}</div>
                        <div className="opacity-65">Driver: {dsp.driverName}</div>
                      </td>
                      <td className="td text-xs">{formatDateIN(dsp.dispatchTime, true)}</td>
                      <td className="td text-center">
                        <span className="font-mono text-xs font-bold">
                          {dsp.cratesReturned} / {dsp.cratesIssued}
                        </span>
                        {pending > 0 && (
                          <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            {pending} pending
                          </div>
                        )}
                      </td>
                      <td className="td"><StatusBadge status={dsp.status} /></td>
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          {pending > 0 && can(role, 'dispatch', 'edit') && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-amber-700"
                              title="Record crate return"
                              onClick={() => {
                                setReturnTarget(dsp);
                                setReturnCount(pending);
                                setReturnNote('');
                                setFormError('');
                              }}
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          )}
                          {dsp.status === 'in_transit' && can(role, 'dispatch', 'approve') && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-emerald-700"
                              title="Mark delivered"
                              onClick={() => {
                                updateDispatchStatus(dsp.id, pending > 0 ? 'crates_pending' : 'closed', 'Delivered confirmed');
                                push('Delivery updated', 'success', `${dsp.refId} marked delivered.`);
                              }}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            title="Print manifest"
                            onClick={() => window.print()}
                          >
                            <Printer className="h-4 w-4" />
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

      {/* Create Manifest Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Dispatch Manifest"
        subtitle="Dispatching a confirmed order moves reserved stock to sold without double deduction"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="dispatch-form" className="btn-primary">
              {form.markDispatchedNow ? 'Dispatch Now' : 'Schedule Dispatch'}
            </button>
          </>
        }
      >
        <form id="dispatch-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Wholesale Order *</label>
              <select
                className="input"
                value={form.orderId}
                onChange={(e) => {
                  const ord = orderMap.get(e.target.value);
                  const buyer = ord ? partyMap.get(ord.buyerId) : undefined;
                  setForm({ ...form, orderId: e.target.value, receiverName: buyer?.contactPerson ?? '' });
                }}
              >
                {dispatchableOrders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.refId} — {partyMap.get(o.buyerId)?.name} ({o.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Vehicle Number *</label>
              <input
                className="input font-mono uppercase"
                value={form.vehicleNumber}
                onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Route Label *</label>
              <input
                className="input"
                value={form.routeLabel}
                onChange={(e) => setForm({ ...form, routeLabel: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Dispatch Date</label>
              <input
                type="date"
                className="input"
                value={form.dispatchDate}
                onChange={(e) => setForm({ ...form, dispatchDate: e.target.value })}
              />
            </div>
            <div>
              <label className="label">Driver Name</label>
              <input className="input" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} />
            </div>
            <div>
              <label className="label">Driver Phone</label>
              <input className="input" value={form.driverPhone} onChange={(e) => setForm({ ...form, driverPhone: e.target.value })} />
            </div>
            <div>
              <label className="label">Receiver Name</label>
              <input className="input" value={form.receiverName} onChange={(e) => setForm({ ...form, receiverName: e.target.value })} />
            </div>
            <div>
              <label className="label">Crates Issued</label>
              <input
                type="number"
                min="0"
                className="input font-mono"
                value={form.cratesIssued}
                onChange={(e) => setForm({ ...form, cratesIssued: Number(e.target.value) })}
              />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-forest-900/15 bg-canvas-subtle px-3 py-2 text-xs font-semibold dark:border-forest-100/15 dark:bg-canvas-darkSubtle">
            <input
              type="checkbox"
              checked={form.markDispatchedNow}
              onChange={(e) => setForm({ ...form, markDispatchedNow: e.target.checked })}
              className="h-4 w-4 accent-forest-800"
            />
            Dispatch now (converts reserved order stock to sold &amp; auto-posts invoice)
          </label>
        </form>
      </Modal>

      {/* Crate Return Modal */}
      <Modal
        open={Boolean(returnTarget)}
        onClose={() => setReturnTarget(null)}
        title={`Record Crate Return — ${returnTarget?.refId ?? ''}`}
        subtitle={
          returnTarget
            ? `Issued: ${returnTarget.cratesIssued} · Returned: ${returnTarget.cratesReturned} · Pending: ${
                returnTarget.cratesIssued - returnTarget.cratesReturned
              }`
            : ''
        }
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setReturnTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                if (!returnTarget) return;
                const res = recordCrateReturn(returnTarget.id, returnCount, returnNote);
                if (!res.ok) {
                  setFormError(res.error ?? 'Could not record crate return.');
                  return;
                }
                push('Crates returned', 'success', `Logged +${returnCount} crates on ${returnTarget.refId}.`);
                setReturnTarget(null);
              }}
            >
              Confirm Return
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">
              {formError}
            </div>
          )}
          <div>
            <label className="label">Crates Returned Now</label>
            <input
              type="number"
              min="1"
              max={returnTarget ? returnTarget.cratesIssued - returnTarget.cratesReturned : 1}
              className="input font-mono"
              value={returnCount}
              onChange={(e) => setReturnCount(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Condition / Notes</label>
            <input
              className="input"
              value={returnNote}
              onChange={(e) => setReturnNote(e.target.value)}
              placeholder="All crates intact and clean"
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}
