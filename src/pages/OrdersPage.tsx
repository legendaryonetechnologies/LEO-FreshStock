import { useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Plus,
  Search,
  CheckCircle2,
  FileText,
  IndianRupee,
  XCircle,
  RotateCcw,
  Eye,
  Trash2,
  Truck,
  Printer,
} from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { computeOrderLine, computeOrderMargin, computeOrderTotals, getFefoSortedInventory } from '@/lib/calculations';
import { StatusBadge, Badge } from '@/components/ui/Badge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, formatINR, formatKg, toInputDate } from '@/lib/utils';
import type { PaymentMethod, WholesaleOrder } from '@/types/models';

export function OrdersPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const {
    orders,
    parties,
    branches,
    lots,
    produce,
    inventory,
    settings,
    createOrder,
    confirmOrder,
    cancelOrder,
    postInvoice,
    recordOrderPayment,
    returnOrder,
  } = useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const buyers = useMemo(() => parties.filter((p) => p.type === 'buyer' || p.type === 'both'), [parties]);
  const partyMap = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);
  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const prodMap = useMemo(() => new Map(produce.map((p) => [p.id, p])), [produce]);

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [statusFilter, setStatusFilter] = useState(params.get('status') ?? 'all');
  const [createOpen, setCreateOpen] = useState(params.get('new') === '1');
  const [selected, setSelected] = useState<WholesaleOrder | null>(null);
  const [payTarget, setPayTarget] = useState<WholesaleOrder | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payNote, setPayNote] = useState('');
  const [modalError, setModalError] = useState('');

  const availableFefoLots = useMemo(
    () => getFefoSortedInventory(inventory, { onlyAvailable: true }),
    [inventory]
  );

  const preselectedLotId = params.get('lot') ?? availableFefoLots[0]?.lotRefId ?? '';

  const [formBranch, setFormBranch] = useState(
    settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? ''
  );
  const [formBuyer, setFormBuyer] = useState(buyers[0]?.id ?? '');
  const [formDueDate, setFormDueDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 10);
    return toInputDate(d.toISOString());
  });
  const [formTerms, setFormTerms] = useState('Net 10 days');
  const [formTax, setFormTax] = useState(settings.defaultTaxPercent);
  const [formNotes, setFormNotes] = useState('');
  const [confirmNow, setConfirmNow] = useState(true);
  const [draftLines, setDraftLines] = useState<
    Array<{ lotRefId: string; quantityKg: number; sellingRatePerKg: number; discountPercent: number }>
  >(() => {
    const inv = availableFefoLots.find((i) => i.lotRefId === preselectedLotId) ?? availableFefoLots[0];
    const prod = inv ? prodMap.get(inv.produceId) : undefined;
    return inv
      ? [
          {
            lotRefId: inv.lotRefId,
            quantityKg: Math.min(25, inv.availableKg),
            sellingRatePerKg: prod?.defaultSellingRate ?? 40,
            discountPercent: 0,
          },
        ]
      : [];
  });

  const computedPreview = useMemo(() => {
    const built = draftLines
      .map((dl) => {
        const lot = lotMap.get(dl.lotRefId);
        if (!lot) return null;
        const prod = prodMap.get(lot.produceId);
        return computeOrderLine({
          id: dl.lotRefId,
          lotRefId: lot.id,
          lotCode: lot.lotId,
          produceId: lot.produceId,
          produceName: prod?.name ?? '',
          grade: lot.grade,
          quantityKg: dl.quantityKg,
          sellingRatePerKg: dl.sellingRatePerKg,
          discountPercent: dl.discountPercent,
          purchaseRateSnapshot: lot.purchaseRatePerKg,
        });
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));
    return computeOrderTotals(built, formTax, 0);
  }, [draftLines, formTax, lotMap, prodMap]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orders.filter((o) => {
      if (settings.activeBranchId !== 'all' && o.branchId !== settings.activeBranchId) return false;
      if (o.archived) return false;
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (q) {
        const buyerName = partyMap.get(o.buyerId)?.name.toLowerCase() ?? '';
        if (
          !o.refId.toLowerCase().includes(q) &&
          !(o.invoiceNo ?? '').toLowerCase().includes(q) &&
          !buyerName.includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [orders, settings.activeBranchId, statusFilter, query, partyMap]);

  const openCreate = () => {
    const inv = availableFefoLots[0];
    const prod = inv ? prodMap.get(inv.produceId) : undefined;
    setFormBranch(settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? '');
    setFormBuyer(buyers[0]?.id ?? '');
    setFormTax(settings.defaultTaxPercent);
    setFormNotes('');
    setConfirmNow(true);
    setDraftLines(
      inv
        ? [
            {
              lotRefId: inv.lotRefId,
              quantityKg: Math.min(25, inv.availableKg),
              sellingRatePerKg: prod?.defaultSellingRate ?? 40,
              discountPercent: 0,
            },
          ]
        : []
    );
    setModalError('');
    setCreateOpen(true);
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createOrder({
      branchId: formBranch,
      buyerId: formBuyer,
      dueDate: new Date(`${formDueDate}T18:00:00`).toISOString(),
      creditTerms: formTerms,
      taxPercent: formTax,
      notes: formNotes,
      lines: draftLines,
      confirmImmediately: confirmNow,
    });
    if (!res.ok) {
      setModalError(res.error ?? 'Could not create order.');
      return;
    }
    push(
      confirmNow ? 'Order confirmed & stock reserved' : 'Draft order saved',
      'success',
      `${res.data?.refId} · ${formatINR(res.data?.grandTotal ?? 0)}`
    );
    setCreateOpen(false);
  };

  const exportCols = [
    { header: 'Order Ref', accessor: (r: WholesaleOrder) => r.refId },
    { header: 'Invoice No', accessor: (r: WholesaleOrder) => r.invoiceNo ?? '—' },
    { header: 'Branch', accessor: (r: WholesaleOrder) => branchMap.get(r.branchId)?.code ?? '' },
    { header: 'Buyer', accessor: (r: WholesaleOrder) => partyMap.get(r.buyerId)?.name ?? '' },
    { header: 'Order Date', accessor: (r: WholesaleOrder) => formatDateIN(r.orderDate) },
    { header: 'Due Date', accessor: (r: WholesaleOrder) => formatDateIN(r.dueDate) },
    { header: 'Total ₹', accessor: (r: WholesaleOrder) => r.grandTotal },
    { header: 'Paid ₹', accessor: (r: WholesaleOrder) => r.paidAmount },
    { header: 'Balance ₹', accessor: (r: WholesaleOrder) => r.balanceDue },
    { header: 'Status', accessor: (r: WholesaleOrder) => r.status },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Wholesale Orders
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            Allocate FEFO lots with no negative stock, confirm sales, post invoices &amp; log partial payments
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            filename="leo-freshstock-orders"
            title="Wholesale Orders"
            rows={filtered}
            columns={exportCols}
          />
          {can(role, 'orders', 'create') && (
            <button type="button" className="btn-lime" onClick={openCreate}>
              <Plus className="h-4 w-4" /> New Order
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
            placeholder="Search order ref, invoice no, or buyer..."
            className="input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input md:w-44"
          aria-label="Filter orders by status"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="confirmed">Confirmed</option>
          <option value="dispatched">Dispatched</option>
          <option value="invoiced">Invoiced</option>
          <option value="partial_paid">Part Paid</option>
          <option value="paid">Paid</option>
          <option value="cancelled">Cancelled</option>
          <option value="returned">Returned</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No wholesale orders found"
          description="Create a new wholesale order to allocate eligible FEFO stock."
          action={
            can(role, 'orders', 'create') ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> New Order
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px]">
              <thead>
                <tr>
                  <th className="th">Order / Invoice</th>
                  <th className="th">Buyer</th>
                  <th className="th">Lots / Qty</th>
                  <th className="th">Credit Terms</th>
                  <th className="th text-right">Grand Total</th>
                  <th className="th text-right">Balance Due</th>
                  <th className="th text-right">Margin</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((ord) => {
                  const buyer = partyMap.get(ord.buyerId);
                  const br = branchMap.get(ord.branchId);
                  const totalQty = ord.lines.reduce((s, l) => s + l.quantityKg, 0);
                  const margin = computeOrderMargin(ord);
                  const isOverdue = ord.balanceDue > 0 && new Date(ord.dueDate).getTime() < Date.now() && ord.status !== 'cancelled' && ord.status !== 'returned';
                  return (
                    <tr key={ord.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                      <td className="td">
                        <div className="font-mono text-xs font-bold text-forest-800 dark:text-limefresh-300">
                          {ord.refId}
                        </div>
                        <div className="font-mono text-[11px] opacity-65">
                          {ord.invoiceNo ? ord.invoiceNo : 'Not invoiced'} · {br?.code}
                        </div>
                      </td>
                      <td className="td">
                        <div className="text-xs font-semibold">{buyer?.name ?? '—'}</div>
                        <div className="text-[11px] opacity-60">{formatDateIN(ord.orderDate)}</div>
                      </td>
                      <td className="td text-xs">
                        <div className="font-mono font-semibold">{formatKg(totalQty)}</div>
                        <div className="text-[11px] opacity-65">
                          {ord.lines.length} lot{ord.lines.length > 1 ? 's' : ''}
                        </div>
                      </td>
                      <td className="td text-xs">
                        <div>{ord.creditTerms}</div>
                        <div className={`text-[10px] ${isOverdue ? 'font-bold text-red-600' : 'opacity-60'}`}>
                          Due {formatDateIN(ord.dueDate)} {isOverdue ? '(Overdue)' : ''}
                        </div>
                      </td>
                      <td className="td text-right font-mono text-xs font-bold">
                        {formatINR(ord.grandTotal)}
                      </td>
                      <td className="td text-right font-mono text-xs font-semibold">
                        <span className={ord.balanceDue > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-300'}>
                          {formatINR(ord.balanceDue)}
                        </span>
                      </td>
                      <td className="td text-right font-mono text-xs">
                        <Badge tone={margin.marginPercent >= 20 ? 'lime' : 'amber'}>
                          {margin.marginPercent}%
                        </Badge>
                      </td>
                      <td className="td"><StatusBadge status={ord.status} /></td>
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          {ord.status === 'draft' && can(role, 'orders', 'approve') && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-emerald-700 dark:text-limefresh-400"
                              title="Confirm & reserve stock"
                              onClick={() => {
                                const res = confirmOrder(ord.id);
                                if (res.ok) push('Order confirmed', 'success', `${ord.refId} stock reserved.`);
                                else push('Stock error', 'error', res.error);
                              }}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                            </button>
                          )}
                          {(ord.status === 'confirmed' || ord.status === 'dispatched') && !ord.invoiceNo && can(role, 'orders', 'approve') && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-sky-700"
                              title="Post invoice"
                              onClick={() => {
                                const res = postInvoice(ord.id);
                                if (res.ok) push('Invoice posted', 'success', `Posted to ${buyer?.name} ledger.`);
                                else push('Cannot invoice', 'error', res.error);
                              }}
                            >
                              <FileText className="h-4 w-4" />
                            </button>
                          )}
                          {ord.balanceDue > 0 && ord.status !== 'draft' && ord.status !== 'cancelled' && ord.status !== 'returned' && can(role, 'orders', 'approve') && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-emerald-700"
                              title="Record simulated payment"
                              onClick={() => {
                                setPayTarget(ord);
                                setPayAmount(ord.balanceDue);
                                setPayMethod('UPI');
                                setPayNote('');
                                setModalError('');
                              }}
                            >
                              <IndianRupee className="h-4 w-4" />
                            </button>
                          )}
                          {ord.status === 'confirmed' && (
                            <button
                              type="button"
                              className="btn-ghost p-1.5 text-teal-700"
                              title="Create dispatch manifest"
                              onClick={() => navigate(`/dispatch?order=${ord.id}`)}
                            >
                              <Truck className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            title="View order / invoice"
                            onClick={() => setSelected(ord)}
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

      {/* Create Order Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Wholesale Order"
        subtitle="Lots are sorted by FEFO (First-Expired, First-Out). Negative stock is blocked."
        size="xl"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="order-form" className="btn-primary">
              {confirmNow ? 'Confirm & Reserve Stock' : 'Save Draft'}
            </button>
          </>
        }
      >
        <form id="order-form" onSubmit={handleCreate} className="space-y-4">
          {modalError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
              {modalError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="label">Buyer *</label>
              <select className="input" value={formBuyer} onChange={(e) => setFormBuyer(e.target.value)}>
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.status === 'on_hold' ? '(Credit Hold)' : ''}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Branch</label>
              <select className="input" value={formBranch} onChange={(e) => setFormBranch(e.target.value)}>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id}>{b.code} · {b.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Due Date</label>
              <input type="date" className="input" value={formDueDate} onChange={(e) => setFormDueDate(e.target.value)} />
            </div>
            <div>
              <label className="label">Tax / GST (%)</label>
              <input
                type="number"
                min="0"
                max="28"
                step="0.5"
                className="input font-mono"
                value={formTax}
                onChange={(e) => setFormTax(Number(e.target.value))}
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="label mb-0">Allocated Lots (FEFO Eligible)</span>
              <button
                type="button"
                className="btn-ghost text-xs"
                onClick={() => {
                  const inv = availableFefoLots[0];
                  if (!inv) return;
                  const prod = prodMap.get(inv.produceId);
                  setDraftLines([
                    ...draftLines,
                    {
                      lotRefId: inv.lotRefId,
                      quantityKg: Math.min(20, inv.availableKg),
                      sellingRatePerKg: prod?.defaultSellingRate ?? 40,
                      discountPercent: 0,
                    },
                  ]);
                }}
              >
                <Plus className="h-3.5 w-3.5" /> Add Line
              </button>
            </div>
            {draftLines.map((line, idx) => {
              const inv = inventory.find((i) => i.lotRefId === line.lotRefId);
              return (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-xl border border-forest-900/10 bg-canvas-subtle/50 p-3 dark:border-forest-100/10 dark:bg-canvas-darkSubtle/40 sm:grid-cols-12 sm:items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="label">Lot (Avail kg)</label>
                    <select
                      className="input text-xs"
                      value={line.lotRefId}
                      onChange={(e) => {
                        const chosen = inventory.find((i) => i.lotRefId === e.target.value);
                        const prod = chosen ? prodMap.get(chosen.produceId) : undefined;
                        setDraftLines(
                          draftLines.map((dl, i) =>
                            i === idx
                              ? {
                                  ...dl,
                                  lotRefId: e.target.value,
                                  sellingRatePerKg: prod?.defaultSellingRate ?? dl.sellingRatePerKg,
                                }
                              : dl
                          )
                        );
                      }}
                    >
                      {availableFefoLots.map((opt) => {
                        const lot = lotMap.get(opt.lotRefId);
                        const prod = prodMap.get(opt.produceId);
                        return (
                          <option key={opt.lotRefId} value={opt.lotRefId}>
                            {lot?.lotId} · {prod?.name} ({opt.availableKg} kg avail)
                          </option>
                        );
                      })}
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Qty (kg)</label>
                    <input
                      type="number"
                      min="0.5"
                      step="0.5"
                      className="input font-mono text-xs"
                      value={line.quantityKg}
                      onChange={(e) =>
                        setDraftLines(
                          draftLines.map((dl, i) => (i === idx ? { ...dl, quantityKg: Number(e.target.value) } : dl))
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Rate ₹/kg</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="input font-mono text-xs"
                      value={line.sellingRatePerKg}
                      onChange={(e) =>
                        setDraftLines(
                          draftLines.map((dl, i) =>
                            i === idx ? { ...dl, sellingRatePerKg: Number(e.target.value) } : dl
                          )
                        )
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Disc %</label>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      className="input font-mono text-xs"
                      value={line.discountPercent}
                      onChange={(e) =>
                        setDraftLines(
                          draftLines.map((dl, i) =>
                            i === idx ? { ...dl, discountPercent: Number(e.target.value) } : dl
                          )
                        )
                      }
                    />
                  </div>
                  <div className="flex items-center justify-end sm:col-span-1">
                    <button
                      type="button"
                      className="btn-ghost p-2 text-red-600"
                      onClick={() => setDraftLines(draftLines.filter((_, i) => i !== idx))}
                      disabled={draftLines.length === 1}
                      aria-label="Remove line"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {inv && line.quantityKg > inv.availableKg && (
                    <div className="text-[11px] font-semibold text-red-600 sm:col-span-12">
                      Exceeds available stock ({inv.availableKg} kg). Reduce quantity or pick another lot.
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="label">Credit Terms</label>
              <input className="input" value={formTerms} onChange={(e) => setFormTerms(e.target.value)} />
            </div>
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-forest-900/15 bg-canvas-subtle px-3 py-2 text-xs font-semibold dark:border-forest-100/15 dark:bg-canvas-darkSubtle">
                <input
                  type="checkbox"
                  checked={confirmNow}
                  onChange={(e) => setConfirmNow(e.target.checked)}
                  className="h-4 w-4 accent-forest-800"
                />
                Confirm order immediately &amp; reserve FEFO stock
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-limefresh-500/40 bg-limefresh-50 px-4 py-3 dark:border-limefresh-500/30 dark:bg-limefresh-950/30">
            <div className="text-xs space-y-0.5">
              <div>Subtotal: <span className="font-mono font-semibold">{formatINR(computedPreview.subtotal)}</span></div>
              <div>Discount: <span className="font-mono font-semibold">-{formatINR(computedPreview.discountTotal)}</span> · GST ({formTax}%): <span className="font-mono font-semibold">{formatINR(computedPreview.taxAmount)}</span></div>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-forest-800 dark:text-limefresh-300">
                Grand Total (INR)
              </div>
              <div className="font-mono text-2xl font-bold">{formatINR(computedPreview.grandTotal)}</div>
            </div>
          </div>
        </form>
      </Modal>

      {/* Simulated Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.refId ?? ''}`}
        subtitle="Simulated local demo ledger entry (no real payment processed)"
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPayTarget(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn-lime"
              onClick={() => {
                if (!payTarget) return;
                const res = recordOrderPayment(payTarget.id, payAmount, payMethod, payNote);
                if (!res.ok) {
                  setModalError(res.error ?? 'Payment failed.');
                  return;
                }
                push('Demo payment recorded', 'success', `${formatINR(payAmount)} via ${payMethod}.`);
                setPayTarget(null);
              }}
            >
              Record Demo Receipt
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
          <div className="rounded-lg bg-canvas-subtle p-3 text-xs dark:bg-canvas-darkSubtle">
            Balance Due: <span className="font-mono font-bold">{formatINR(payTarget?.balanceDue ?? 0)}</span>
          </div>
          <div>
            <label className="label">Amount (₹)</label>
            <input
              type="number"
              step="0.01"
              min="1"
              max={payTarget?.balanceDue ?? 0}
              className="input font-mono"
              value={payAmount}
              onChange={(e) => setPayAmount(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Method (Simulated)</label>
            <select
              className="input"
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
            >
              <option value="UPI">UPI</option>
              <option value="NEFT / RTGS">NEFT / RTGS</option>
              <option value="Cash">Cash</option>
              <option value="Cheque">Cheque</option>
            </select>
          </div>
          <div>
            <label className="label">Notes</label>
            <input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Reference / demo note" />
          </div>
        </div>
      </Modal>

      {/* Order Detail / Invoice Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.invoiceNo ?? selected?.refId ?? ''}
        subtitle={selected ? `${partyMap.get(selected.buyerId)?.name ?? ''} · ${formatDateIN(selected.orderDate)}` : ''}
        footer={
          selected && (
            <>
              {(selected.status === 'draft' || selected.status === 'confirmed') && can(role, 'orders', 'approve') && (
                <button
                  type="button"
                  className="btn-danger"
                  onClick={() => {
                    const res = cancelOrder(selected.id, 'Cancelled from order detail');
                    if (res.ok) {
                      push('Order cancelled', 'info', `${selected.refId} cancelled & reservation released.`);
                      setSelected(null);
                    } else push('Blocked', 'error', res.error);
                  }}
                >
                  <XCircle className="h-4 w-4" /> Cancel
                </button>
              )}
              {(selected.status === 'dispatched' || selected.status === 'invoiced' || selected.status === 'paid' || selected.status === 'partial_paid') && can(role, 'orders', 'approve') && (
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    const res = returnOrder(selected.id, true, 'Full return from order view');
                    if (res.ok) {
                      push('Order returned', 'warning', `Credit note posted & stock restocked.`);
                      setSelected(null);
                    } else push('Blocked', 'error', res.error);
                  }}
                >
                  <RotateCcw className="h-4 w-4" /> Return &amp; Credit
                </button>
              )}
              <button type="button" className="btn-primary" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Print Invoice
              </button>
            </>
          )
        }
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} />
              <Badge tone="forest">{branchMap.get(selected.branchId)?.name}</Badge>
              {selected.invoiceNo && <Badge tone="lime">{selected.invoiceNo}</Badge>}
            </div>

            <div className="overflow-x-auto rounded-xl border border-forest-900/10 dark:border-forest-100/10">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="th">Item / Lot</th>
                    <th className="th text-right">Qty</th>
                    <th className="th text-right">Rate</th>
                    <th className="th text-right">Net ₹</th>
                  </tr>
                </thead>
                <tbody>
                  {selected.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="td">
                        <div className="font-semibold">{l.produceName}</div>
                        <div className="font-mono text-[10px] opacity-65">{l.lotCode} · Grade {l.grade}</div>
                      </td>
                      <td className="td text-right font-mono">{l.quantityKg} kg</td>
                      <td className="td text-right font-mono">₹{l.sellingRatePerKg}</td>
                      <td className="td text-right font-mono font-semibold">{formatINR(l.lineNet)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-1.5 rounded-xl bg-canvas-subtle p-4 text-xs dark:bg-canvas-darkSubtle">
              <div className="flex justify-between"><span>Subtotal</span><span className="font-mono">{formatINR(selected.subtotal)}</span></div>
              <div className="flex justify-between"><span>Discount</span><span className="font-mono">-{formatINR(selected.discountTotal)}</span></div>
              <div className="flex justify-between"><span>Tax ({selected.taxPercent}%)</span><span className="font-mono">{formatINR(selected.taxAmount)}</span></div>
              <div className="flex justify-between border-t border-forest-900/10 pt-2 text-sm font-bold dark:border-forest-100/10">
                <span>Grand Total</span><span className="font-mono">{formatINR(selected.grandTotal)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 dark:text-emerald-300">
                <span>Paid (Demo)</span><span className="font-mono">{formatINR(selected.paidAmount)}</span>
              </div>
              <div className="flex justify-between font-bold text-amber-700 dark:text-amber-300">
                <span>Balance Due</span><span className="font-mono">{formatINR(selected.balanceDue)}</span>
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
