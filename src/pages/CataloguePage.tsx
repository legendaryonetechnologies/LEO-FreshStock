import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, LayoutGrid, List, Archive, RotateCcw, Copy, Eye, Edit3 } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { GradeBadge, StatusBadge, Badge } from '@/components/ui/Badge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, formatINR, formatKg } from '@/lib/utils';
import type { ProduceCategory, ProduceGrade, ProduceItem, ProduceUnit } from '@/types/models';

const CATEGORIES: ProduceCategory[] = [
  'Leafy Greens',
  'Vegetables',
  'Fruits',
  'Root Crops',
  'Herbs & Spices',
  'Exotic',
];

const EMPTY_FORM = {
  produceCode: '',
  name: '',
  category: 'Vegetables' as ProduceCategory,
  grade: 'A' as ProduceGrade,
  unit: 'crate' as ProduceUnit,
  crateCapacityKg: 25,
  shelfLifeDays: 6,
  handlingNotes: '',
  defaultPurchaseRate: 25,
  defaultSellingRate: 35,
  status: 'active' as ProduceItem['status'],
};

export function CataloguePage() {
  const [params] = useSearchParams();
  const { produce, lots, inventory, settings, addProduce, updateProduce, archiveProduce } =
    useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('active_all');
  const [viewMode, setViewMode] = useState<'list' | 'matrix'>('list');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProduceItem | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [selected, setSelected] = useState<ProduceItem | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return produce.filter((p) => {
      if (statusFilter === 'active_all' && p.status === 'archived') return false;
      if (statusFilter !== 'active_all' && statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (gradeFilter !== 'all' && p.grade !== gradeFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.produceCode.toLowerCase().includes(q) &&
        !p.refId.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [produce, query, categoryFilter, gradeFilter, statusFilter]);

  const liveStockByProduce = useMemo(() => {
    const map = new Map<string, number>();
    for (const i of inventory) {
      if (i.status === 'archived') continue;
      map.set(i.produceId, (map.get(i.produceId) ?? 0) + i.availableKg);
    }
    return map;
  }, [inventory]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (item: ProduceItem) => {
    setEditing(item);
    setForm({
      produceCode: item.produceCode,
      name: item.name,
      category: item.category,
      grade: item.grade,
      unit: item.unit,
      crateCapacityKg: item.crateCapacityKg,
      shelfLifeDays: item.shelfLifeDays,
      handlingNotes: item.handlingNotes,
      defaultPurchaseRate: item.defaultPurchaseRate,
      defaultSellingRate: item.defaultSellingRate,
      status: item.status,
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleDuplicate = (item: ProduceItem) => {
    setEditing(null);
    setForm({
      produceCode: `${item.produceCode}-COPY`,
      name: `${item.name} (Copy)`,
      category: item.category,
      grade: item.grade,
      unit: item.unit,
      crateCapacityKg: item.crateCapacityKg,
      shelfLifeDays: item.shelfLifeDays,
      handlingNotes: item.handlingNotes,
      defaultPurchaseRate: item.defaultPurchaseRate,
      defaultSellingRate: item.defaultSellingRate,
      status: 'active',
    });
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.produceCode.trim() || !form.name.trim()) {
      setFormError('Produce code and produce name are required.');
      return;
    }
    if (form.crateCapacityKg <= 0 || form.shelfLifeDays <= 0) {
      setFormError('Crate capacity and shelf life must be positive numbers.');
      return;
    }
    const res = editing ? updateProduce(editing.id, form) : addProduce(form);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not save produce item.');
      return;
    }
    push(editing ? 'Produce updated' : 'Produce added', 'success', `${form.name} (${form.produceCode.toUpperCase()})`);
    setModalOpen(false);
  };

  const exportColumns = [
    { header: 'Ref ID', accessor: (r: ProduceItem) => r.refId },
    { header: 'Produce Code', accessor: (r: ProduceItem) => r.produceCode },
    { header: 'Name', accessor: (r: ProduceItem) => r.name },
    { header: 'Category', accessor: (r: ProduceItem) => r.category },
    { header: 'Grade', accessor: (r: ProduceItem) => r.grade },
    { header: 'Unit', accessor: (r: ProduceItem) => r.unit },
    { header: 'Crate Capacity (kg)', accessor: (r: ProduceItem) => r.crateCapacityKg },
    { header: 'Shelf Life (days)', accessor: (r: ProduceItem) => r.shelfLifeDays },
    { header: 'Default Buy ₹/kg', accessor: (r: ProduceItem) => r.defaultPurchaseRate },
    { header: 'Default Sell ₹/kg', accessor: (r: ProduceItem) => r.defaultSellingRate },
    { header: 'Status', accessor: (r: ProduceItem) => r.status },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Produce Catalogue
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            Grade variants, unit conversions, crate capacities &amp; shelf life rules
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-forest-900/15 bg-white p-0.5 dark:border-forest-100/15 dark:bg-canvas-darkCard">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'list'
                  ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                  : 'text-forest-900/65 dark:text-forest-100/65'
              }`}
            >
              <List className="h-3.5 w-3.5" /> List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('matrix')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'matrix'
                  ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                  : 'text-forest-900/65 dark:text-forest-100/65'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" /> Grade Matrix
            </button>
          </div>
          <ExportMenu
            filename="leo-freshstock-catalogue"
            title="Produce Catalogue"
            rows={filtered}
            columns={exportColumns}
          />
          {can(role, 'catalogue', 'create') && (
            <button type="button" className="btn-lime" onClick={openCreate}>
              <Plus className="h-4 w-4" /> Add Produce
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
            placeholder="Search by produce code, name, or ref ID..."
            className="input pl-9"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="input md:w-44"
          aria-label="Filter by category"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select
          value={gradeFilter}
          onChange={(e) => setGradeFilter(e.target.value)}
          className="input md:w-36"
          aria-label="Filter by grade"
        >
          <option value="all">All Grades</option>
          {settings.gradeOptions.map((g) => (
            <option key={g} value={g}>Grade {g}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input md:w-40"
          aria-label="Filter by status"
        >
          <option value="active_all">Active &amp; Seasonal</option>
          <option value="active">Active only</option>
          <option value="seasonal">Seasonal</option>
          <option value="archived">Archived</option>
          <option value="all">All Records</option>
        </select>
      </div>

      {/* Views */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No produce items match your filters"
          description="Try clearing the search query or add a new produce SKU."
          action={
            can(role, 'catalogue', 'create') ? (
              <button type="button" className="btn-primary" onClick={openCreate}>
                <Plus className="h-4 w-4" /> Add Produce
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'list' ? (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px]">
              <thead>
                <tr>
                  <th className="th">Ref ID</th>
                  <th className="th">Produce Code / Name</th>
                  <th className="th">Category</th>
                  <th className="th">Grade</th>
                  <th className="th">Unit &amp; Cap</th>
                  <th className="th">Shelf Life</th>
                  <th className="th text-right">Live Stock</th>
                  <th className="th text-right">Sell Rate</th>
                  <th className="th">Status</th>
                  <th className="th">Updated</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                    <td className="td font-mono text-xs text-forest-900/70 dark:text-forest-100/70">
                      {item.refId}
                    </td>
                    <td className="td">
                      <button
                        type="button"
                        onClick={() => setSelected(item)}
                        className="text-left hover:underline"
                      >
                        <div className="font-semibold text-forest-950 dark:text-white">{item.name}</div>
                        <div className="font-mono text-[11px] text-forest-700 dark:text-limefresh-300">
                          {item.produceCode}
                        </div>
                      </button>
                    </td>
                    <td className="td text-xs">{item.category}</td>
                    <td className="td"><GradeBadge grade={item.grade} /></td>
                    <td className="td text-xs">
                      <span className="capitalize">{item.unit}</span> · {item.crateCapacityKg} kg
                    </td>
                    <td className="td text-xs font-medium">{item.shelfLifeDays} days</td>
                    <td className="td text-right font-mono text-xs font-semibold">
                      {formatKg(liveStockByProduce.get(item.id) ?? 0)}
                    </td>
                    <td className="td text-right font-mono text-xs font-semibold text-forest-800 dark:text-limefresh-300">
                      ₹{item.defaultSellingRate}/kg
                    </td>
                    <td className="td"><StatusBadge status={item.status} /></td>
                    <td className="td text-xs text-forest-900/60 dark:text-forest-100/60">
                      {formatDateIN(item.updatedAt)}
                    </td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          className="btn-ghost p-1.5"
                          onClick={() => setSelected(item)}
                          aria-label={`View ${item.name}`}
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        {can(role, 'catalogue', 'edit') && (
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            onClick={() => openEdit(item)}
                            aria-label={`Edit ${item.name}`}
                            title="Edit"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                        )}
                        {can(role, 'catalogue', 'create') && (
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            onClick={() => handleDuplicate(item)}
                            aria-label={`Duplicate ${item.name}`}
                            title="Duplicate"
                          >
                            <Copy className="h-4 w-4" />
                          </button>
                        )}
                        {can(role, 'catalogue', 'archive') && (
                          <button
                            type="button"
                            className="btn-ghost p-1.5"
                            onClick={() => {
                              archiveProduce(item.id, item.status !== 'archived');
                              push(
                                item.status === 'archived' ? 'Produce restored' : 'Produce archived',
                                'info',
                                item.name
                              );
                            }}
                            title={item.status === 'archived' ? 'Restore' : 'Archive'}
                          >
                            {item.status === 'archived' ? (
                              <RotateCcw className="h-4 w-4 text-emerald-600" />
                            ) : (
                              <Archive className="h-4 w-4 text-amber-600" />
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              onClick={() => setSelected(item)}
              className="card cursor-pointer p-4 transition hover:border-limefresh-500/60"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] font-semibold text-forest-700 dark:text-limefresh-300">
                    {item.produceCode}
                  </span>
                  <h3 className="text-sm font-bold text-forest-950 dark:text-white">{item.name}</h3>
                </div>
                <GradeBadge grade={item.grade} />
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                <Badge tone="forest">{item.category}</Badge>
                <Badge tone="slate">{item.crateCapacityKg} kg / {item.unit}</Badge>
                <Badge tone="amber">{item.shelfLifeDays}d shelf life</Badge>
              </div>
              <p className="mt-2.5 line-clamp-2 text-xs text-forest-900/65 dark:text-forest-100/65">
                {item.handlingNotes || 'Standard wholesale handling.'}
              </p>
              <div className="mt-3 flex items-center justify-between border-t border-forest-900/10 pt-2.5 text-xs dark:border-forest-100/10">
                <span className="font-mono font-semibold">
                  Stock: {formatKg(liveStockByProduce.get(item.id) ?? 0)}
                </span>
                <span className="font-mono font-bold text-forest-800 dark:text-limefresh-300">
                  Buy ₹{item.defaultPurchaseRate} → Sell ₹{item.defaultSellingRate}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : 'Add Produce SKU'}
        subtitle="Define grade variant, unit conversion, crate capacity & shelf life"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" form="produce-form" className="btn-primary">
              {editing ? 'Save Changes' : 'Create Produce'}
            </button>
          </>
        }
      >
        <form id="produce-form" onSubmit={handleSubmit} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Produce Code *</label>
              <input
                className="input font-mono uppercase"
                value={form.produceCode}
                onChange={(e) => setForm({ ...form, produceCode: e.target.value })}
                placeholder="e.g. TOM-HYB-A"
              />
            </div>
            <div>
              <label className="label">Produce Name *</label>
              <input
                className="input"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. Hybrid Tomato (Nattu)"
              />
            </div>
            <div>
              <label className="label">Category</label>
              <select
                className="input"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value as ProduceCategory })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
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
              <label className="label">Standard Unit</label>
              <select
                className="input"
                value={form.unit}
                onChange={(e) => setForm({ ...form, unit: e.target.value as ProduceUnit })}
              >
                {settings.unitOptions.map((u) => (
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Crate / Pack Capacity (kg)</label>
              <input
                type="number"
                step="0.5"
                min="0.5"
                className="input font-mono"
                value={form.crateCapacityKg}
                onChange={(e) => setForm({ ...form, crateCapacityKg: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Shelf Life (days)</label>
              <input
                type="number"
                min="1"
                className="input font-mono"
                value={form.shelfLifeDays}
                onChange={(e) => setForm({ ...form, shelfLifeDays: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Status</label>
              <select
                className="input"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as ProduceItem['status'] })}
              >
                <option value="active">Active</option>
                <option value="seasonal">Seasonal</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div>
              <label className="label">Default Purchase Rate (₹/kg)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                className="input font-mono"
                value={form.defaultPurchaseRate}
                onChange={(e) => setForm({ ...form, defaultPurchaseRate: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="label">Default Selling Rate (₹/kg)</label>
              <input
                type="number"
                step="0.5"
                min="0"
                className="input font-mono"
                value={form.defaultSellingRate}
                onChange={(e) => setForm({ ...form, defaultSellingRate: Number(e.target.value) })}
              />
            </div>
          </div>
          <div>
            <label className="label">Handling &amp; Storage Notes</label>
            <textarea
              rows={3}
              className="input"
              value={form.handlingNotes}
              onChange={(e) => setForm({ ...form, handlingNotes: e.target.value })}
              placeholder="Temperature range, stacking limit, liner requirements..."
            />
          </div>
        </form>
      </Modal>

      {/* Detail Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={selected ? `${selected.refId} · ${selected.produceCode}` : ''}
        footer={
          selected && can(role, 'catalogue', 'edit') ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                const target = selected;
                setSelected(null);
                openEdit(target);
              }}
            >
              <Edit3 className="h-4 w-4" /> Edit Produce
            </button>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2">
              <GradeBadge grade={selected.grade} />
              <StatusBadge status={selected.status} />
              <Badge tone="forest">{selected.category}</Badge>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-xl bg-canvas-subtle p-4 text-xs dark:bg-canvas-darkSubtle">
              <div>
                <div className="text-forest-900/55 dark:text-forest-100/55">Unit &amp; Capacity</div>
                <div className="mt-0.5 font-semibold capitalize">
                  {selected.unit} ({selected.crateCapacityKg} kg)
                </div>
              </div>
              <div>
                <div className="text-forest-900/55 dark:text-forest-100/55">Shelf Life</div>
                <div className="mt-0.5 font-semibold">{selected.shelfLifeDays} days</div>
              </div>
              <div>
                <div className="text-forest-900/55 dark:text-forest-100/55">Default Buy / Sell</div>
                <div className="mt-0.5 font-mono font-semibold">
                  ₹{selected.defaultPurchaseRate} / ₹{selected.defaultSellingRate}
                </div>
              </div>
              <div>
                <div className="text-forest-900/55 dark:text-forest-100/55">Live Available</div>
                <div className="mt-0.5 font-mono font-semibold text-forest-800 dark:text-limefresh-300">
                  {formatKg(liveStockByProduce.get(selected.id) ?? 0)}
                </div>
              </div>
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wide text-forest-900/60 dark:text-forest-100/60">
                Handling Notes
              </h3>
              <p className="mt-1 text-sm text-forest-900/85 dark:text-forest-100/85">
                {selected.handlingNotes || 'No special handling notes.'}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-forest-900/60 dark:text-forest-100/60">
                Linked Receiving Lots ({lots.filter((l) => l.produceId === selected.id).length})
              </h3>
              <div className="space-y-2">
                {lots
                  .filter((l) => l.produceId === selected.id)
                  .slice(0, 6)
                  .map((l) => (
                    <div
                      key={l.id}
                      className="flex items-center justify-between rounded-lg border border-forest-900/10 px-3 py-2 text-xs dark:border-forest-100/10"
                    >
                      <div>
                        <div className="font-mono font-semibold">{l.lotId}</div>
                        <div className="text-[11px] opacity-65">
                          {formatDateIN(l.arrivalTime)} · {formatKg(l.netWeightKg)} · {formatINR(l.totalCost, false)}
                        </div>
                      </div>
                      <StatusBadge status={l.status} />
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
