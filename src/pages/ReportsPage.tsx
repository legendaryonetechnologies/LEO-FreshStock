import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { computeDashboardMetrics, computeOrderMargin } from '@/lib/calculations';
import { daysBetween, formatDateIN, formatINR, formatKg, round2 } from '@/lib/utils';

type ReportTab = 'arrivals' | 'stock_age' | 'spoilage' | 'sales' | 'dues' | 'dispatches';

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: 'arrivals', label: 'Daily Arrivals' },
  { id: 'stock_age', label: 'Stock Age' },
  { id: 'spoilage', label: 'Spoilage' },
  { id: 'sales', label: 'Gross Sales & Margin' },
  { id: 'dues', label: 'Customer Dues' },
  { id: 'dispatches', label: 'Dispatches & Crates' },
];

export function ReportsPage() {
  const state = useFreshStockStore();
  const { lots, inventory, movements, orders, dispatches, parties, produce, branches, settings } = state;
  const [tab, setTab] = useState<ReportTab>('sales');
  const [rangeDays, setRangeDays] = useState(30);

  const branchId = settings.activeBranchId;
  const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
  const cutoffMs = Date.now() - rangeDays * 24 * 60 * 60 * 1000;
  const inRange = (iso: string) => new Date(iso).getTime() >= cutoffMs;

  const partyMap = useMemo(() => new Map(parties.map((p) => [p.id, p])), [parties]);
  const prodMap = useMemo(() => new Map(produce.map((p) => [p.id, p])), [produce]);
  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const branchMap = useMemo(() => new Map(branches.map((b) => [b.id, b])), [branches]);

  const metrics = useMemo(() => computeDashboardMetrics(state, branchId, rangeDays), [state, branchId, rangeDays]);

  const arrivalRows = useMemo(
    () =>
      lots
        .filter((l) => inBranch(l.branchId) && l.status !== 'rejected' && inRange(l.arrivalTime))
        .map((l) => ({
          ref: l.lotId,
          branch: branchMap.get(l.branchId)?.code ?? '',
          supplier: partyMap.get(l.supplierId)?.name ?? '',
          produce: prodMap.get(l.produceId)?.name ?? '',
          date: formatDateIN(l.arrivalTime),
          netKg: l.netWeightKg,
          cost: l.totalCost,
        })),
    [lots, branchId, rangeDays, branchMap, partyMap, prodMap]
  );

  const stockAgeRows = useMemo(
    () =>
      inventory
        .filter((i) => inBranch(i.branchId) && i.status !== 'archived' && i.availableKg > 0)
        .map((i) => {
          const lot = lotMap.get(i.lotRefId);
          return {
            ref: lot?.lotId ?? i.refId,
            produce: prodMap.get(i.produceId)?.name ?? '',
            branch: branchMap.get(i.branchId)?.code ?? '',
            ageDays: Math.max(0, daysBetween(lot?.arrivalTime ?? i.createdAt)),
            daysToExpiry: daysBetween(new Date().toISOString(), i.expiryEstimate),
            availableKg: i.availableKg,
            reservedKg: i.reservedKg,
          };
        })
        .sort((a, b) => a.daysToExpiry - b.daysToExpiry),
    [inventory, branchId, lotMap, prodMap, branchMap]
  );

  const spoilageRows = useMemo(
    () =>
      movements
        .filter((m) => inBranch(m.branchId) && m.type === 'wastage' && inRange(m.timestamp))
        .map((m) => {
          const lot = lotMap.get(m.lotRefId);
          const lossVal = round2(m.quantityKg * (lot?.purchaseRatePerKg ?? 0));
          return {
            ref: m.lotCode,
            produce: prodMap.get(m.produceId)?.name ?? '',
            date: formatDateIN(m.timestamp),
            reason: m.reason ?? 'Unspecified',
            qtyKg: m.quantityKg,
            estLoss: lossVal,
          };
        }),
    [movements, branchId, rangeDays, lotMap, prodMap]
  );

  const salesRows = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            inBranch(o.branchId) &&
            !o.archived &&
            o.status !== 'draft' &&
            o.status !== 'cancelled' &&
            o.status !== 'returned' &&
            inRange(o.orderDate)
        )
        .map((o) => {
          const m = computeOrderMargin(o);
          return {
            ref: o.invoiceNo ?? o.refId,
            buyer: partyMap.get(o.buyerId)?.name ?? '',
            date: formatDateIN(o.orderDate),
            total: o.grandTotal,
            margin: m.marginAmount,
            marginPct: m.marginPercent,
            status: o.status,
          };
        }),
    [orders, branchId, rangeDays, partyMap]
  );

  const duesRows = useMemo(
    () =>
      orders
        .filter(
          (o) =>
            inBranch(o.branchId) &&
            !o.archived &&
            o.balanceDue > 0 &&
            o.status !== 'draft' &&
            o.status !== 'cancelled' &&
            o.status !== 'returned'
        )
        .map((o) => ({
          ref: o.invoiceNo ?? o.refId,
          buyer: partyMap.get(o.buyerId)?.name ?? '',
          dueDate: formatDateIN(o.dueDate),
          daysOverdue: Math.max(0, daysBetween(o.dueDate)),
          grandTotal: o.grandTotal,
          paid: o.paidAmount,
          balanceDue: o.balanceDue,
        }))
        .sort((a, b) => b.daysOverdue - a.daysOverdue),
    [orders, branchId, partyMap]
  );

  const dispatchRows = useMemo(
    () =>
      dispatches
        .filter((d) => inBranch(d.branchId) && !d.archived && inRange(d.dispatchTime))
        .map((d) => ({
          ref: d.refId,
          vehicle: d.vehicleNumber,
          route: d.routeLabel,
          date: formatDateIN(d.dispatchTime),
          issued: d.cratesIssued,
          returned: d.cratesReturned,
          pending: Math.max(0, d.cratesIssued - d.cratesReturned),
          status: d.status,
        })),
    [dispatches, branchId, rangeDays]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Reports &amp; Analytics
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            All charts, totals and exports use the exact same filtered dataset
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={rangeDays}
            onChange={(e) => setRangeDays(Number(e.target.value))}
            className="input w-36"
            aria-label="Date range"
          >
            <option value={1}>Today</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
            <option value={90}>Last 90 Days</option>
          </select>
          {tab === 'arrivals' && (
            <ExportMenu
              filename="report-daily-arrivals"
              title="Daily Arrivals Report"
              rows={arrivalRows}
              columns={[
                { header: 'Lot ID', accessor: (r) => r.ref },
                { header: 'Branch', accessor: (r) => r.branch },
                { header: 'Supplier', accessor: (r) => r.supplier },
                { header: 'Produce', accessor: (r) => r.produce },
                { header: 'Date', accessor: (r) => r.date },
                { header: 'Net (kg)', accessor: (r) => r.netKg },
                { header: 'Purchase Cost ₹', accessor: (r) => r.cost },
              ]}
            />
          )}
          {tab === 'stock_age' && (
            <ExportMenu
              filename="report-stock-age"
              title="Stock Age & FEFO Report"
              rows={stockAgeRows}
              columns={[
                { header: 'Lot ID', accessor: (r) => r.ref },
                { header: 'Produce', accessor: (r) => r.produce },
                { header: 'Branch', accessor: (r) => r.branch },
                { header: 'Age (days)', accessor: (r) => r.ageDays },
                { header: 'Days to Expiry', accessor: (r) => r.daysToExpiry },
                { header: 'Available (kg)', accessor: (r) => r.availableKg },
                { header: 'Reserved (kg)', accessor: (r) => r.reservedKg },
              ]}
            />
          )}
          {tab === 'spoilage' && (
            <ExportMenu
              filename="report-spoilage"
              title="Spoilage & Wastage Report"
              rows={spoilageRows}
              columns={[
                { header: 'Lot', accessor: (r) => r.ref },
                { header: 'Produce', accessor: (r) => r.produce },
                { header: 'Date', accessor: (r) => r.date },
                { header: 'Reason', accessor: (r) => r.reason },
                { header: 'Qty Lost (kg)', accessor: (r) => r.qtyKg },
                { header: 'Est. Loss ₹', accessor: (r) => r.estLoss },
              ]}
            />
          )}
          {tab === 'sales' && (
            <ExportMenu
              filename="report-gross-sales"
              title="Gross Sales & Margin Report"
              rows={salesRows}
              columns={[
                { header: 'Invoice / Ref', accessor: (r) => r.ref },
                { header: 'Buyer', accessor: (r) => r.buyer },
                { header: 'Date', accessor: (r) => r.date },
                { header: 'Total ₹', accessor: (r) => r.total },
                { header: 'Margin ₹', accessor: (r) => r.margin },
                { header: 'Margin %', accessor: (r) => r.marginPct },
                { header: 'Status', accessor: (r) => r.status },
              ]}
            />
          )}
          {tab === 'dues' && (
            <ExportMenu
              filename="report-customer-dues"
              title="Customer Dues Aging Report"
              rows={duesRows}
              columns={[
                { header: 'Invoice / Ref', accessor: (r) => r.ref },
                { header: 'Buyer', accessor: (r) => r.buyer },
                { header: 'Due Date', accessor: (r) => r.dueDate },
                { header: 'Days Overdue', accessor: (r) => r.daysOverdue },
                { header: 'Total ₹', accessor: (r) => r.grandTotal },
                { header: 'Paid ₹', accessor: (r) => r.paid },
                { header: 'Balance Due ₹', accessor: (r) => r.balanceDue },
              ]}
            />
          )}
          {tab === 'dispatches' && (
            <ExportMenu
              filename="report-dispatches"
              title="Dispatch & Crate Balance Report"
              rows={dispatchRows}
              columns={[
                { header: 'Manifest', accessor: (r) => r.ref },
                { header: 'Vehicle', accessor: (r) => r.vehicle },
                { header: 'Route', accessor: (r) => r.route },
                { header: 'Date', accessor: (r) => r.date },
                { header: 'Crates Issued', accessor: (r) => r.issued },
                { header: 'Crates Returned', accessor: (r) => r.returned },
                { header: 'Pending', accessor: (r) => r.pending },
                { header: 'Status', accessor: (r) => r.status },
              ]}
            />
          )}
        </div>
      </div>

      {/* Summary Banner */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Arrivals</div><div className="font-mono text-base font-bold">{formatKg(metrics.dailyArrivalsKg)}</div></div>
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Avg Age</div><div className="font-mono text-base font-bold">{metrics.avgStockAgeDays} d</div></div>
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Spoilage</div><div className="font-mono text-base font-bold text-red-600">{formatKg(metrics.spoilageKg)}</div></div>
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Gross Sales</div><div className="font-mono text-base font-bold">{formatINR(metrics.grossSales, false)}</div></div>
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Margin</div><div className="font-mono text-base font-bold text-emerald-700">{metrics.grossMarginPercent}%</div></div>
        <div className="card p-3"><div className="text-[10px] font-semibold uppercase opacity-60">Dues</div><div className="font-mono text-base font-bold text-amber-700">{formatINR(metrics.customerDues, false)}</div></div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-forest-900/10 bg-white p-1.5 dark:border-forest-100/10 dark:bg-canvas-darkCard">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                : 'text-forest-900/70 hover:bg-forest-50 dark:text-forest-100/70 dark:hover:bg-forest-900/40'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Chart + Table for active tab */}
      {tab === 'sales' && (
        <div className="space-y-4">
          <div className="card p-5">
            <h2 className="mb-3 text-sm font-bold">Gross Sales &amp; Margin by Order (₹)</h2>
            <div className="h-[240px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesRows}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(29,78,42,0.12)" />
                  <XAxis dataKey="ref" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v: number) => formatINR(v)} />
                  <Bar dataKey="total" name="Grand Total (₹)" fill="#1d4e2a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="margin" name="Gross Margin (₹)" fill="#84cc16" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="card overflow-hidden">
            <table className="w-full text-xs">
              <thead><tr><th className="th">Ref / Invoice</th><th className="th">Buyer</th><th className="th">Date</th><th className="th text-right">Total ₹</th><th className="th text-right">Margin ₹</th><th className="th text-right">Margin %</th></tr></thead>
              <tbody>
                {salesRows.map((r) => (
                  <tr key={r.ref}><td className="td font-mono font-semibold">{r.ref}</td><td className="td">{r.buyer}</td><td className="td">{r.date}</td><td className="td text-right font-mono">{formatINR(r.total)}</td><td className="td text-right font-mono text-emerald-700">{formatINR(r.margin)}</td><td className="td text-right font-mono">{r.marginPct}%</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'arrivals' && (
        <div className="card overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr><th className="th">Lot ID</th><th className="th">Branch</th><th className="th">Supplier</th><th className="th">Produce</th><th className="th">Date</th><th className="th text-right">Net kg</th><th className="th text-right">Purchase Cost</th></tr></thead>
            <tbody>
              {arrivalRows.map((r) => (
                <tr key={r.ref}><td className="td font-mono font-semibold">{r.ref}</td><td className="td">{r.branch}</td><td className="td">{r.supplier}</td><td className="td">{r.produce}</td><td className="td">{r.date}</td><td className="td text-right font-mono">{formatKg(r.netKg)}</td><td className="td text-right font-mono">{formatINR(r.cost)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'stock_age' && (
        <div className="card overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr><th className="th">Lot ID</th><th className="th">Produce</th><th className="th">Branch</th><th className="th text-right">Age (days)</th><th className="th text-right">Days to Expiry</th><th className="th text-right">Available</th><th className="th text-right">Reserved</th></tr></thead>
            <tbody>
              {stockAgeRows.map((r) => (
                <tr key={r.ref}><td className="td font-mono font-semibold">{r.ref}</td><td className="td">{r.produce}</td><td className="td">{r.branch}</td><td className="td text-right font-mono">{r.ageDays}d</td><td className={`td text-right font-mono font-bold ${r.daysToExpiry <= 2 ? 'text-orange-600' : ''}`}>{r.daysToExpiry}d</td><td className="td text-right font-mono">{formatKg(r.availableKg)}</td><td className="td text-right font-mono">{formatKg(r.reservedKg)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'spoilage' && (
        <div className="card overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr><th className="th">Lot</th><th className="th">Produce</th><th className="th">Date</th><th className="th">Reason</th><th className="th text-right">Qty Lost</th><th className="th text-right">Est. Loss ₹</th></tr></thead>
            <tbody>
              {spoilageRows.map((r, i) => (
                <tr key={`${r.ref}_${i}`}><td className="td font-mono font-semibold">{r.ref}</td><td className="td">{r.produce}</td><td className="td">{r.date}</td><td className="td">{r.reason}</td><td className="td text-right font-mono text-red-600">{formatKg(r.qtyKg)}</td><td className="td text-right font-mono">{formatINR(r.estLoss)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'dues' && (
        <div className="card overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr><th className="th">Invoice / Ref</th><th className="th">Buyer</th><th className="th">Due Date</th><th className="th text-right">Days Overdue</th><th className="th text-right">Total ₹</th><th className="th text-right">Balance Due ₹</th></tr></thead>
            <tbody>
              {duesRows.map((r) => (
                <tr key={r.ref}><td className="td font-mono font-semibold">{r.ref}</td><td className="td">{r.buyer}</td><td className="td">{r.dueDate}</td><td className={`td text-right font-mono font-bold ${r.daysOverdue > 0 ? 'text-red-600' : ''}`}>{r.daysOverdue}d</td><td className="td text-right font-mono">{formatINR(r.grandTotal)}</td><td className="td text-right font-mono font-bold text-amber-700">{formatINR(r.balanceDue)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'dispatches' && (
        <div className="card overflow-hidden">
          <table className="w-full text-xs">
            <thead><tr><th className="th">Manifest</th><th className="th">Vehicle</th><th className="th">Route</th><th className="th">Date</th><th className="th text-center">Issued / Returned</th><th className="th text-center">Pending</th><th className="th">Status</th></tr></thead>
            <tbody>
              {dispatchRows.map((r) => (
                <tr key={r.ref}><td className="td font-mono font-semibold">{r.ref}</td><td className="td font-mono">{r.vehicle}</td><td className="td">{r.route}</td><td className="td">{r.date}</td><td className="td text-center font-mono">{r.issued} / {r.returned}</td><td className="td text-center font-mono font-bold text-amber-700">{r.pending}</td><td className="td capitalize">{r.status.replace('_', ' ')}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
