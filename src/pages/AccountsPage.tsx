import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, IndianRupee, Eye, Phone, Mail, MapPin } from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { can } from '@/lib/permissions';
import { computePartyBalance } from '@/lib/calculations';
import { Badge, StatusBadge } from '@/components/ui/Badge';
import { Modal, Drawer } from '@/components/ui/Modal';
import { EmptyState } from '@/components/ui/EmptyState';
import { ExportMenu } from '@/components/ui/ExportMenu';
import { formatDateIN, formatINR } from '@/lib/utils';
import type { AccountType, PartyAccount, PaymentMethod } from '@/types/models';

export function AccountsPage() {
  const [params] = useSearchParams();
  const { parties, ledger, branches, settings, addParty, recordPartyPayment } = useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const role = settings.activeRole;

  const [query, setQuery] = useState(params.get('q') ?? '');
  const [typeFilter, setTypeFilter] = useState<'all' | 'buyer' | 'supplier'>('all');
  const [selected, setSelected] = useState<PartyAccount | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [payTarget, setPayTarget] = useState<PartyAccount | null>(null);
  const [payAmount, setPayAmount] = useState(5000);
  const [payMethod, setPayMethod] = useState<PaymentMethod>('UPI');
  const [payNote, setPayNote] = useState('');
  const [formError, setFormError] = useState('');

  const [form, setForm] = useState({
    name: '',
    type: 'buyer' as AccountType,
    contactPerson: '',
    phone: '',
    email: '',
    city: 'Coimbatore',
    address: '',
    gstin: '',
    creditTerms: 'Net 7 days',
    openingBalance: 0,
    status: 'active' as PartyAccount['status'],
  });

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parties
      .filter((p) => p.status !== 'archived')
      .filter((p) => {
        if (typeFilter === 'buyer' && p.type !== 'buyer' && p.type !== 'both') return false;
        if (typeFilter === 'supplier' && p.type !== 'supplier' && p.type !== 'both') return false;
        if (
          q &&
          !p.name.toLowerCase().includes(q) &&
          !p.phone.toLowerCase().includes(q) &&
          !p.city.toLowerCase().includes(q) &&
          !p.refId.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .map((party) => ({
        party,
        balance: computePartyBalance(party, ledger),
        txCount: ledger.filter((e) => e.partyId === party.id).length,
      }));
  }, [parties, ledger, query, typeFilter]);

  const totalReceivable = rows
    .filter((r) => r.party.type !== 'supplier')
    .reduce((s, r) => s + Math.max(0, r.balance), 0);
  const totalPayable = rows
    .filter((r) => r.party.type === 'supplier')
    .reduce((s, r) => s + Math.max(0, r.balance), 0);

  const handleCreateParty = (e: React.FormEvent) => {
    e.preventDefault();
    const res = addParty(form);
    if (!res.ok) {
      setFormError(res.error ?? 'Could not add account.');
      return;
    }
    push('Account created', 'success', `${form.name} added to directory.`);
    setCreateOpen(false);
    setForm({
      name: '',
      type: 'buyer',
      contactPerson: '',
      phone: '',
      email: '',
      city: 'Coimbatore',
      address: '',
      gstin: '',
      creditTerms: 'Net 7 days',
      openingBalance: 0,
      status: 'active',
    });
  };

  const exportCols = [
    { header: 'Ref ID', accessor: (r: (typeof rows)[number]) => r.party.refId },
    { header: 'Name', accessor: (r: (typeof rows)[number]) => r.party.name },
    { header: 'Type', accessor: (r: (typeof rows)[number]) => r.party.type },
    { header: 'Contact Person', accessor: (r: (typeof rows)[number]) => r.party.contactPerson },
    { header: 'Phone', accessor: (r: (typeof rows)[number]) => r.party.phone },
    { header: 'City', accessor: (r: (typeof rows)[number]) => r.party.city },
    { header: 'Credit Terms', accessor: (r: (typeof rows)[number]) => r.party.creditTerms },
    { header: 'Balance ₹', accessor: (r: (typeof rows)[number]) => r.balance },
    { header: 'Status', accessor: (r: (typeof rows)[number]) => r.party.status },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">
            Supplier &amp; Buyer Accounts
          </h1>
          <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
            Unified party ledger, credit terms, outstanding summary &amp; simulated settlements
          </p>
        </div>
        <div className="flex items-center gap-2">
          <ExportMenu
            filename="leo-freshstock-accounts"
            title="Supplier & Buyer Accounts"
            rows={rows}
            columns={exportCols}
          />
          {can(role, 'accounts', 'create') && (
            <button type="button" className="btn-lime" onClick={() => { setFormError(''); setCreateOpen(true); }}>
              <Plus className="h-4 w-4" /> Add Account
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-300">
            Buyer Receivables
          </div>
          <div className="mt-1 font-mono text-2xl font-bold">{formatINR(totalReceivable)}</div>
          <div className="text-[11px] opacity-60">Amount buyers owe LEO FreshStock</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
            Supplier Payables
          </div>
          <div className="mt-1 font-mono text-2xl font-bold">{formatINR(totalPayable)}</div>
          <div className="text-[11px] opacity-60">Amount due to farm suppliers</div>
        </div>
        <div className="card p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-forest-700 dark:text-limefresh-300">
            Net Position (Demo)
          </div>
          <div className="mt-1 font-mono text-2xl font-bold">{formatINR(totalReceivable - totalPayable)}</div>
          <div className="text-[11px] opacity-60">Receivables minus payables</div>
        </div>
      </div>

      <div className="card flex flex-col gap-3 p-3.5 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-forest-900/40 dark:text-forest-100/40" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search account name, phone, city or ref ID..."
            className="input pl-9"
          />
        </div>
        <div className="flex rounded-lg border border-forest-900/15 bg-white p-0.5 dark:border-forest-100/15 dark:bg-canvas-darkSubtle">
          {(['all', 'buyer', 'supplier'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize ${
                typeFilter === t
                  ? 'bg-forest-800 text-limefresh-200 dark:bg-limefresh-500 dark:text-forest-950'
                  : 'text-forest-900/65 dark:text-forest-100/65'
              }`}
            >
              {t === 'all' ? 'All' : `${t}s`}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState
          title="No accounts found"
          description="Add a supplier or wholesale buyer account to start tracking balances."
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px]">
              <thead>
                <tr>
                  <th className="th">Ref / Account</th>
                  <th className="th">Type</th>
                  <th className="th">Contact</th>
                  <th className="th">City</th>
                  <th className="th">Credit Terms</th>
                  <th className="th text-right">Net Balance</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ party, balance, txCount }) => (
                  <tr key={party.id} className="hover:bg-forest-50/50 dark:hover:bg-forest-900/20">
                    <td className="td">
                      <button type="button" onClick={() => setSelected(party)} className="text-left hover:underline">
                        <div className="font-semibold text-forest-950 dark:text-white">{party.name}</div>
                        <div className="font-mono text-[11px] opacity-65">{party.refId} · {txCount} ledger tx</div>
                      </button>
                    </td>
                    <td className="td">
                      <Badge tone={party.type === 'supplier' ? 'amber' : party.type === 'buyer' ? 'teal' : 'forest'}>
                        {party.type.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="td text-xs">
                      <div className="font-medium">{party.contactPerson || '—'}</div>
                      <div className="font-mono text-[11px] opacity-65">{party.phone}</div>
                    </td>
                    <td className="td text-xs">{party.city}</td>
                    <td className="td text-xs">{party.creditTerms}</td>
                    <td className="td text-right font-mono text-xs font-bold">
                      <span className={balance > 0 ? (party.type === 'supplier' ? 'text-amber-700' : 'text-forest-900 dark:text-limefresh-300') : 'text-emerald-700'}>
                        {formatINR(balance)}
                      </span>
                      <div className="text-[10px] font-normal opacity-60">
                        {party.type === 'supplier' ? 'Payable' : 'Receivable'}
                      </div>
                    </td>
                    <td className="td"><StatusBadge status={party.status} /></td>
                    <td className="td">
                      <div className="flex items-center justify-end gap-1">
                        {can(role, 'accounts', 'create') && (
                          <button
                            type="button"
                            className="btn-ghost p-1.5 text-emerald-700"
                            title="Record simulated settlement"
                            onClick={() => {
                              setPayTarget(party);
                              setPayAmount(Math.max(1000, Math.round(Math.abs(balance))));
                              setPayMethod('UPI');
                              setPayNote('');
                              setFormError('');
                            }}
                          >
                            <IndianRupee className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn-ghost p-1.5"
                          title="View statement ledger"
                          onClick={() => setSelected(party)}
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Party Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add Supplier / Buyer Account"
        size="lg"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setCreateOpen(false)}>Cancel</button>
            <button type="submit" form="party-form" className="btn-primary">Create Account</button>
          </>
        }
      >
        <form id="party-form" onSubmit={handleCreateParty} className="space-y-4">
          {formError && (
            <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800">{formError}</div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="label">Business / Account Name *</label>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div>
              <label className="label">Account Type</label>
              <select className="input" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value as AccountType })}>
                <option value="buyer">Buyer</option>
                <option value="supplier">Supplier</option>
                <option value="both">Both</option>
              </select>
            </div>
            <div>
              <label className="label">Contact Person</label>
              <input className="input" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
            </div>
            <div>
              <label className="label">Phone Number *</label>
              <input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98422 00000" />
            </div>
            <div>
              <label className="label">Email</label>
              <input type="email" className="input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="label">City</label>
              <input className="input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
            </div>
            <div>
              <label className="label">Credit Terms</label>
              <input className="input" value={form.creditTerms} onChange={(e) => setForm({ ...form, creditTerms: e.target.value })} />
            </div>
            <div>
              <label className="label">Opening Balance (₹)</label>
              <input type="number" min="0" className="input font-mono" value={form.openingBalance} onChange={(e) => setForm({ ...form, openingBalance: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="label">Address</label>
            <textarea rows={2} className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          </div>
        </form>
      </Modal>

      {/* Settlement Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Simulated Settlement — ${payTarget?.name ?? ''}`}
        subtitle="Local demo ledger entry only. No real bank or UPI transfer occurs."
        size="sm"
        footer={
          <>
            <button type="button" className="btn-secondary" onClick={() => setPayTarget(null)}>Cancel</button>
            <button
              type="button"
              className="btn-lime"
              onClick={() => {
                if (!payTarget) return;
                const res = recordPartyPayment({
                  partyId: payTarget.id,
                  branchId: settings.activeBranchId !== 'all' ? settings.activeBranchId : branches[0]?.id ?? '',
                  amount: payAmount,
                  entryType: payTarget.type === 'supplier' ? 'payment_out' : 'payment_in',
                  paymentMethod: payMethod,
                  notes: payNote,
                });
                if (!res.ok) {
                  setFormError(res.error ?? 'Failed.');
                  return;
                }
                push('Demo settlement logged', 'success', `${formatINR(payAmount)} recorded on ledger.`);
                setPayTarget(null);
              }}
            >
              Post Ledger Entry
            </button>
          </>
        }
      >
        <div className="space-y-3">
          {formError && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-800">{formError}</div>}
          <div>
            <label className="label">Amount (₹)</label>
            <input type="number" min="1" className="input font-mono" value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Method (Simulated)</label>
            <select className="input" value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>
              <option value="UPI">UPI</option>
              <option value="NEFT / RTGS">NEFT / RTGS</option>
              <option value="Cash">Cash</option>
              <option value="Cheque">Cheque</option>
            </select>
          </div>
          <div>
            <label className="label">Notes</label>
            <input className="input" value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Reference / remark" />
          </div>
        </div>
      </Modal>

      {/* Account Statement Drawer */}
      <Drawer
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ''}
        subtitle={selected ? `${selected.refId} · ${selected.type.toUpperCase()}` : ''}
      >
        {selected && (
          <div className="space-y-4">
            <div className="space-y-1.5 rounded-xl bg-canvas-subtle p-4 text-xs dark:bg-canvas-darkSubtle">
              <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 opacity-60" /> {selected.phone}</div>
              {selected.email && <div className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 opacity-60" /> {selected.email}</div>}
              <div className="flex items-center gap-2"><MapPin className="h-3.5 w-3.5 opacity-60" /> {selected.address || selected.city}</div>
              <div className="pt-2 font-mono text-sm font-bold">
                Current Balance: {formatINR(computePartyBalance(selected, ledger))}
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wide opacity-65">Ledger Statement</h3>
              <div className="space-y-2">
                {ledger
                  .filter((e) => e.partyId === selected.id)
                  .map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between rounded-lg border border-forest-900/10 px-3 py-2 text-xs dark:border-forest-100/10"
                    >
                      <div>
                        <div className="font-semibold capitalize">
                          {e.entryType.replace('_', ' ')} {e.simulated ? <span className="text-[10px] text-amber-600">(Demo)</span> : null}
                        </div>
                        <div className="text-[11px] opacity-65">
                          {formatDateIN(e.date)} · {e.referenceDoc}
                        </div>
                      </div>
                      <div className="text-right font-mono font-bold">
                        {e.direction === 'debit' ? '+' : '-'}{formatINR(e.amount)}
                      </div>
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
