import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Scale,
  Clock,
  Trash2,
  IndianRupee,
  AlertCircle,
  Truck,
  Plus,
  ArrowRight,
  PackageCheck,
  TrendingUp,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { StatCard } from '@/components/ui/StatCard';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { computeDashboardMetrics, getFefoSortedInventory } from '@/lib/calculations';
import { can } from '@/lib/permissions';
import { formatDateIN, formatINR, formatKg, getFreshnessInfo, round2 } from '@/lib/utils';

const CHART_COLORS = ['#1d4e2a', '#65a30d', '#84cc16', '#0d9488', '#d97706', '#475569'];

export function DashboardPage() {
  const navigate = useNavigate();
  const state = useFreshStockStore();
  const { settings, branches, produce, lots, inventory, movements, orders, dispatches, activity } = state;
  const [rangeDays, setRangeDays] = useState(7);

  const branchId = settings.activeBranchId;
  const role = settings.activeRole;

  const metrics = useMemo(
    () => computeDashboardMetrics(state, branchId, rangeDays),
    [state, branchId, rangeDays]
  );

  // Daily arrivals vs sales vs wastage (last 7 days)
  const dailyTrendData = useMemo(() => {
    const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
    const days: Array<{ label: string; key: string; arrivalsKg: number; soldKg: number; wastageKg: number }> = [];
    for (let i = rangeDays - 1; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      const label = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short' }).format(d);
      days.push({ label, key, arrivalsKg: 0, soldKg: 0, wastageKg: 0 });
    }
    const dayMap = new Map(days.map((d) => [d.key, d]));

    for (const l of lots) {
      if (!inBranch(l.branchId) || l.status === 'rejected' || l.status === 'archived') continue;
      const entry = dayMap.get(l.arrivalTime.slice(0, 10));
      if (entry) entry.arrivalsKg = round2(entry.arrivalsKg + l.netWeightKg);
    }
    for (const m of movements) {
      if (!inBranch(m.branchId)) continue;
      const entry = dayMap.get(m.timestamp.slice(0, 10));
      if (!entry) continue;
      if (m.type === 'sell') entry.soldKg = round2(entry.soldKg + m.quantityKg);
      if (m.type === 'wastage') entry.wastageKg = round2(entry.wastageKg + m.quantityKg);
    }
    // Keep chart compact for 30-day range by showing last 10 buckets if large
    return days.length > 10 ? days.slice(-10) : days;
  }, [lots, movements, branchId, rangeDays]);

  // Stock by category
  const categoryData = useMemo(() => {
    const inBranch = (bId: string) => branchId === 'all' || bId === branchId;
    const prodMap = new Map(produce.map((p) => [p.id, p]));
    const totals = new Map<string, number>();
    for (const inv of inventory) {
      if (!inBranch(inv.branchId) || inv.status === 'archived' || inv.availableKg <= 0) continue;
      const cat = prodMap.get(inv.produceId)?.category ?? 'Other';
      totals.set(cat, round2((totals.get(cat) ?? 0) + inv.availableKg));
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [inventory, produce, branchId]);

  const fefoQueue = useMemo(
    () => getFefoSortedInventory(inventory, { branchId, onlyAvailable: true }).slice(0, 5),
    [inventory, branchId]
  );

  const pendingLots = useMemo(
    () =>
      lots.filter(
        (l) => (branchId === 'all' || l.branchId === branchId) && l.status === 'pending_inspection'
      ),
    [lots, branchId]
  );

  const recentActivity = activity.slice(0, 6);
  const prodMap = useMemo(() => new Map(produce.map((p) => [p.id, p])), [produce]);
  const lotMap = useMemo(() => new Map(lots.map((l) => [l.id, l])), [lots]);
  const branchName =
    branchId === 'all'
      ? 'All Branches'
      : branches.find((b) => b.id === branchId)?.name ?? 'Selected Branch';

  const activeOrdersCount = orders.filter(
    (o) => (branchId === 'all' || o.branchId === branchId) && !o.archived && o.status === 'confirmed'
  ).length;
  const activeDispatchCount = dispatches.filter(
    (d) => (branchId === 'all' || d.branchId === branchId) && !d.archived && (d.status === 'scheduled' || d.status === 'in_transit')
  ).length;

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Operations Overview
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            {branchName} · Live local metrics computed across lots, inventory, orders &amp; dispatches
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-forest-900/15 bg-white p-0.5 dark:border-forest-100/15 dark:bg-canvas-darkCard">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                  rangeDays === d
                    ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                    : 'text-forest-900/65 hover:text-forest-950 dark:text-forest-100/65 dark:hover:text-white'
                }`}
              >
                {d === 1 ? 'Today' : `${d}d`}
              </button>
            ))}
          </div>

          {can(role, 'receiving', 'create') && (
            <button type="button" className="btn-secondary" onClick={() => navigate('/receiving?new=1')}>
              <Scale className="h-4 w-4" />
              Receive Lot
            </button>
          )}
          {can(role, 'orders', 'create') && (
            <button type="button" className="btn-lime" onClick={() => navigate('/orders?new=1')}>
              <Plus className="h-4 w-4" />
              New Order
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid (All 6 requested product metrics) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label="Daily Arrivals"
          value={formatKg(metrics.dailyArrivalsKg)}
          sublabel={`${metrics.dailyArrivalsCount} lots received (${rangeDays}d)`}
          icon={Scale}
          accent="lime"
          onClick={() => navigate('/receiving')}
        />
        <StatCard
          label="Stock Age"
          value={`${metrics.avgStockAgeDays} d`}
          sublabel={`${formatKg(metrics.totalAvailableKg)} avail · ${formatKg(metrics.totalReservedKg)} res`}
          icon={Clock}
          accent={metrics.avgStockAgeDays > 4 ? 'amber' : 'forest'}
          onClick={() => navigate('/inventory')}
        />
        <StatCard
          label="Spoilage"
          value={formatKg(metrics.spoilageKg)}
          sublabel={`Est. loss ${formatINR(metrics.spoilageValue, false)}`}
          icon={Trash2}
          accent={metrics.spoilageKg > 0 ? 'red' : 'forest'}
          onClick={() => navigate('/inventory?tab=movements')}
        />
        <StatCard
          label="Gross Sales"
          value={formatINR(metrics.grossSales, false)}
          sublabel={`${metrics.activeOrdersCount} posted orders · ${metrics.grossMarginPercent}% margin`}
          icon={IndianRupee}
          accent="lime"
          onClick={() => navigate('/orders')}
        />
        <StatCard
          label="Customer Dues"
          value={formatINR(metrics.customerDues, false)}
          sublabel={`${metrics.overdueCustomersCount} overdue buyer${metrics.overdueCustomersCount === 1 ? '' : 's'}`}
          icon={AlertCircle}
          accent={metrics.overdueCustomersCount > 0 ? 'amber' : 'teal'}
          onClick={() => navigate('/accounts')}
        />
        <StatCard
          label="Dispatches"
          value={String(metrics.dispatchesCount)}
          sublabel={`${metrics.pendingCrates} crates pending return`}
          icon={Truck}
          accent="teal"
          onClick={() => navigate('/dispatch')}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-forest-950 dark:text-white">
                Produce Flow — Arrivals, Sales &amp; Wastage (kg)
              </h2>
              <p className="text-xs text-forest-900/60 dark:text-forest-100/60">
                Computed from dated receiving lots and inventory movement ledger
              </p>
            </div>
            <Badge tone="lime">
              <TrendingUp className="h-3 w-3" /> Margin {formatINR(metrics.grossMarginAmount, false)}
            </Badge>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dailyTrendData} margin={{ top: 6, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(29,78,42,0.12)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(v: number) => `${v} kg`}
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid rgba(29,78,42,0.15)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="arrivalsKg" name="Arrivals (kg)" fill="#1d4e2a" radius={[4, 4, 0, 0]} />
                <Bar dataKey="soldKg" name="Sold (kg)" fill="#84cc16" radius={[4, 4, 0, 0]} />
                <Bar dataKey="wastageKg" name="Wastage (kg)" fill="#dc2626" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card p-5">
          <div className="mb-3">
            <h2 className="text-sm font-bold text-forest-950 dark:text-white">
              Available Stock by Category
            </h2>
            <p className="text-xs text-forest-900/60 dark:text-forest-100/60">
              Live unreserved balance across active lots
            </p>
          </div>
          {categoryData.length === 0 ? (
            <EmptyState
              title="No available stock"
              description="Accept receiving lots to see category stock breakdown."
            />
          ) : (
            <>
              <div className="h-[190px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={78}
                      paddingAngle={2}
                    >
                      {categoryData.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatKg(v)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs">
                {categoryData.slice(0, 6).map((c, idx) => (
                  <div key={c.name} className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-1.5 truncate text-forest-900/80 dark:text-forest-100/80">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      <span className="truncate">{c.name}</span>
                    </span>
                    <span className="font-mono font-semibold text-forest-950 dark:text-white">
                      {Math.round(c.value)}kg
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Actionable Queues Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        {/* FEFO Picking Priority Queue */}
        <div className="card p-5 xl:col-span-2">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-forest-950 dark:text-white">
                FEFO Picking Priority Queue
              </h2>
              <p className="text-xs text-forest-900/60 dark:text-forest-100/60">
                First-Expired, First-Out lots recommended for immediate wholesale allocation
              </p>
            </div>
            <button
              type="button"
              className="btn-ghost text-xs"
              onClick={() => navigate('/inventory')}
            >
              View Ledger <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          {fefoQueue.length === 0 ? (
            <EmptyState
              title="No active stock lots"
              description="Accept incoming receiving lots to populate the FEFO picking queue."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px]">
                <thead>
                  <tr>
                    <th className="th">Lot / Produce</th>
                    <th className="th">Branch</th>
                    <th className="th text-right">Available</th>
                    <th className="th text-right">Reserved</th>
                    <th className="th">Freshness</th>
                    <th className="th text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {fefoQueue.map((inv) => {
                    const lot = lotMap.get(inv.lotRefId);
                    const prod = prodMap.get(inv.produceId);
                    const br = branches.find((b) => b.id === inv.branchId);
                    const fresh = getFreshnessInfo(inv.expiryEstimate);
                    return (
                      <tr key={inv.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                        <td className="td">
                          <div className="font-mono text-xs font-semibold text-forest-800 dark:text-limefresh-300">
                            {lot?.lotId ?? inv.lotRefId}
                          </div>
                          <div className="text-xs text-forest-900/70 dark:text-forest-100/70">
                            {prod?.name ?? 'Unknown Produce'}
                          </div>
                        </td>
                        <td className="td text-xs font-medium">{br?.code ?? '—'}</td>
                        <td className="td text-right font-mono text-xs font-semibold">
                          {formatKg(inv.availableKg)}
                        </td>
                        <td className="td text-right font-mono text-xs text-forest-900/65 dark:text-forest-100/65">
                          {formatKg(inv.reservedKg)}
                        </td>
                        <td className="td">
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
                          >
                            {fresh.label}
                          </Badge>
                        </td>
                        <td className="td text-right">
                          <button
                            type="button"
                            className="btn-ghost text-xs text-forest-800 dark:text-limefresh-300"
                            onClick={() => navigate(`/orders?new=1&lot=${inv.lotRefId}`)}
                          >
                            Allocate
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pending Work & Activity */}
        <div className="space-y-4">
          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-bold text-forest-950 dark:text-white">Today&apos;s Work</h2>
              <PackageCheck className="h-4 w-4 text-forest-700 dark:text-limefresh-400" />
            </div>
            <div className="space-y-2 text-xs">
              <button
                type="button"
                onClick={() => navigate('/receiving?status=pending_inspection')}
                className="flex w-full items-center justify-between rounded-lg bg-canvas-subtle px-3 py-2.5 text-left transition hover:bg-limefresh-100/70 dark:bg-canvas-darkSubtle dark:hover:bg-forest-900/60"
              >
                <span className="font-medium">Lots awaiting QC inspection</span>
                <Badge tone={pendingLots.length > 0 ? 'amber' : 'green'}>{pendingLots.length}</Badge>
              </button>
              <button
                type="button"
                onClick={() => navigate('/orders?status=confirmed')}
                className="flex w-full items-center justify-between rounded-lg bg-canvas-subtle px-3 py-2.5 text-left transition hover:bg-limefresh-100/70 dark:bg-canvas-darkSubtle dark:hover:bg-forest-900/60"
              >
                <span className="font-medium">Confirmed orders to dispatch</span>
                <Badge tone="blue">{activeOrdersCount}</Badge>
              </button>
              <button
                type="button"
                onClick={() => navigate('/dispatch')}
                className="flex w-full items-center justify-between rounded-lg bg-canvas-subtle px-3 py-2.5 text-left transition hover:bg-limefresh-100/70 dark:bg-canvas-darkSubtle dark:hover:bg-forest-900/60"
              >
                <span className="font-medium">Scheduled / In-transit vans</span>
                <Badge tone="teal">{activeDispatchCount}</Badge>
              </button>
              <button
                type="button"
                onClick={() => navigate('/inventory')}
                className="flex w-full items-center justify-between rounded-lg bg-canvas-subtle px-3 py-2.5 text-left transition hover:bg-limefresh-100/70 dark:bg-canvas-darkSubtle dark:hover:bg-forest-900/60"
              >
                <span className="font-medium">Urgent FEFO lots (≤{settings.fefoAlertDays}d)</span>
                <Badge tone={metrics.urgentLotsCount > 0 ? 'orange' : 'green'}>
                  {metrics.urgentLotsCount}
                </Badge>
              </button>
            </div>
          </div>

          <div className="card p-4">
            <h2 className="mb-3 text-sm font-bold text-forest-950 dark:text-white">
              Recent Activity
            </h2>
            <ul className="space-y-2.5">
              {recentActivity.map((a) => (
                <li key={a.id} className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-forest-950 dark:text-forest-50">
                      {a.summary}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-forest-900/55 dark:text-forest-100/55">
                      <span className="font-mono font-semibold">{a.entityRef}</span>
                      <span>·</span>
                      <span>{formatDateIN(a.timestamp, true)}</span>
                    </div>
                  </div>
                  <StatusBadge status={a.action === 'wastage' ? 'urgent' : 'active'} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
