import { useRef, useState } from 'react';
import {
  Building2,
  ShieldCheck,
  Database,
  Download,
  Upload,
  RotateCcw,
  Plus,
  Sun,
  Moon,
  History,
} from 'lucide-react';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { useToastStore } from '@/store/useToastStore';
import { PERMISSION_MATRIX, ROLES } from '@/lib/permissions';
import { downloadJsonFile } from '@/lib/export';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Badge } from '@/components/ui/Badge';
import { formatDateIN } from '@/lib/utils';
import type { ModuleKey } from '@/types/models';

const MODULES: ModuleKey[] = [
  'dashboard',
  'catalogue',
  'receiving',
  'inventory',
  'orders',
  'dispatch',
  'accounts',
  'reports',
  'settings',
];

export function SettingsPage() {
  const {
    settings,
    branches,
    activity,
    lastBackupAt,
    updateSettings,
    addBranch,
    exportStateJson,
    restoreBackup,
    resetDemoData,
  } = useFreshStockStore();
  const push = useToastStore((s) => s.push);
  const fileRef = useRef<HTMLInputElement>(null);

  const [bizForm, setBizForm] = useState({
    businessName: settings.businessName,
    gstin: settings.gstin,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    defaultTaxPercent: settings.defaultTaxPercent,
    defaultCrateTareKg: settings.defaultCrateTareKg,
    fefoAlertDays: settings.fefoAlertDays,
    operatingHours: settings.operatingHours,
  });
  const [branchCode, setBranchCode] = useState('');
  const [branchName, setBranchName] = useState('');
  const [branchCity, setBranchCity] = useState('');
  const [resetOpen, setResetOpen] = useState(false);

  const saveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings(bizForm);
    push('Settings saved', 'success', 'Business profile and policies updated.');
  };

  const handleAddBranch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchCode.trim() || !branchName.trim()) return;
    const res = addBranch({
      code: branchCode.trim().toUpperCase(),
      name: branchName.trim(),
      city: branchCity.trim() || 'Tamil Nadu',
      address: `${branchCity.trim() || 'Tamil Nadu'} Market Yard`,
      phone: '+91 422 245 8100',
      active: true,
    });
    if (!res.ok) {
      push('Cannot add branch', 'error', res.error);
      return;
    }
    push('Branch added', 'success', `${branchName} (${branchCode.toUpperCase()})`);
    setBranchCode('');
    setBranchName('');
    setBranchCity('');
  };

  const handleBackup = () => {
    const payload = exportStateJson();
    downloadJsonFile(`leo-freshstock-backup-${new Date().toISOString().slice(0, 10)}.json`, payload);
    push('Backup downloaded', 'success', 'Complete local state saved as JSON.');
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = restoreBackup(parsed);
      if (!res.ok) {
        push('Invalid backup', 'error', res.error);
      } else {
        push('Backup restored', 'success', 'Workspace data loaded from JSON file.');
      }
    } catch {
      push('Restore failed', 'error', 'Could not parse JSON backup file.');
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-forest-950 dark:text-white">Settings</h1>
        <p className="mt-0.5 text-sm text-forest-900/60 dark:text-forest-100/60">
          Business profile, branches, simulated role permissions, policies, JSON backups &amp; reset
        </p>
      </div>

      {/* Business Profile & Policies */}
      <form onSubmit={saveBusiness} className="card space-y-4 p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Building2 className="h-4 w-4 text-forest-700 dark:text-limefresh-400" />
            Business Profile &amp; Stock Policies
          </div>
          <button
            type="button"
            className="btn-secondary text-xs"
            onClick={() => updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })}
          >
            {settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            {settings.theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="label">Business Name</label>
            <input className="input" value={bizForm.businessName} onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })} />
          </div>
          <div>
            <label className="label">GSTIN (Demo)</label>
            <input className="input font-mono" value={bizForm.gstin} onChange={(e) => setBizForm({ ...bizForm, gstin: e.target.value })} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={bizForm.phone} onChange={(e) => setBizForm({ ...bizForm, phone: e.target.value })} />
          </div>
          <div>
            <label className="label">Email</label>
            <input className="input" value={bizForm.email} onChange={(e) => setBizForm({ ...bizForm, email: e.target.value })} />
          </div>
          <div>
            <label className="label">Default Tax / GST (%)</label>
            <input type="number" min="0" max="28" step="0.5" className="input font-mono" value={bizForm.defaultTaxPercent} onChange={(e) => setBizForm({ ...bizForm, defaultTaxPercent: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">Default Crate Tare (kg)</label>
            <input type="number" min="0" step="0.1" className="input font-mono" value={bizForm.defaultCrateTareKg} onChange={(e) => setBizForm({ ...bizForm, defaultCrateTareKg: Number(e.target.value) })} />
          </div>
          <div>
            <label className="label">FEFO Urgent Alert (days)</label>
            <input type="number" min="1" max="14" className="input font-mono" value={bizForm.fefoAlertDays} onChange={(e) => setBizForm({ ...bizForm, fefoAlertDays: Number(e.target.value) })} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <input className="input" value={bizForm.address} onChange={(e) => setBizForm({ ...bizForm, address: e.target.value })} />
          </div>
        </div>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary">Save Profile &amp; Policies</button>
        </div>
      </form>

      {/* Branches */}
      <div className="card space-y-4 p-5">
        <h2 className="text-sm font-bold">Branches &amp; Market Yards ({branches.length})</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {branches.map((b) => (
            <div key={b.id} className="rounded-xl border border-forest-900/10 p-3 text-xs dark:border-forest-100/10">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-forest-800 dark:text-limefresh-300">{b.code}</span>
                <Badge tone="green">Active</Badge>
              </div>
              <div className="mt-1 font-semibold">{b.name}</div>
              <div className="mt-0.5 opacity-65">{b.city}</div>
            </div>
          ))}
        </div>
        <form onSubmit={handleAddBranch} className="flex flex-col gap-2 sm:flex-row">
          <input className="input sm:w-28 font-mono uppercase" placeholder="Code" value={branchCode} onChange={(e) => setBranchCode(e.target.value)} />
          <input className="input flex-1" placeholder="Branch / Market Yard name" value={branchName} onChange={(e) => setBranchName(e.target.value)} />
          <input className="input sm:w-40" placeholder="City" value={branchCity} onChange={(e) => setBranchCity(e.target.value)} />
          <button type="submit" className="btn-secondary"><Plus className="h-4 w-4" /> Add Branch</button>
        </form>
      </div>

      {/* Role Permissions Matrix */}
      <div className="card space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold">
            <ShieldCheck className="h-4 w-4 text-forest-700 dark:text-limefresh-400" />
            Simulated Role Permissions Matrix
          </div>
          <Badge tone="amber">Frontend Demo Controls — Not Production Security</Badge>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr>
                <th className="th">Role</th>
                {MODULES.map((m) => (
                  <th key={m} className="th text-center capitalize">{m}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROLES.map((r) => (
                <tr key={r.id}>
                  <td className="td font-semibold">{r.label}</td>
                  {MODULES.map((m) => {
                    const perms = PERMISSION_MATRIX[r.id]?.[m] ?? [];
                    return (
                      <td key={m} className="td text-center font-mono text-[10px]">
                        {perms.length === 6 ? (
                          <Badge tone="lime">ALL</Badge>
                        ) : perms.length > 0 ? (
                          <span className="opacity-75">{perms.map((p) => p[0].toUpperCase()).join('·')}</span>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[11px] opacity-60">Legend: V = View · C = Create · E = Edit · A = Approve · Ar = Archive · Ex = Export</p>
      </div>

      {/* Data Backup, Restore & Reset */}
      <div className="card space-y-4 p-5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Database className="h-4 w-4 text-forest-700 dark:text-limefresh-400" />
          Local Storage Backup, Restore &amp; Demo Reset
        </div>
        <p className="text-xs opacity-70">
          All operational data is persisted in your browser&apos;s LocalStorage (`leo_freshstock_v1`).
          {lastBackupAt ? ` Last backup: ${formatDateIN(lastBackupAt, true)}.` : ' No backup downloaded yet.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" onClick={handleBackup}>
            <Download className="h-4 w-4" /> Download JSON Backup
          </button>
          <button type="button" className="btn-secondary" onClick={() => fileRef.current?.click()}>
            <Upload className="h-4 w-4" /> Restore from JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleRestoreFile} />
          <button type="button" className="btn-danger" onClick={() => setResetOpen(true)}>
            <RotateCcw className="h-4 w-4" /> Reset Demo Data
          </button>
        </div>
      </div>

      {/* Recent Activity Audit Log */}
      <div className="card space-y-3 p-5">
        <div className="flex items-center gap-2 text-sm font-bold">
          <History className="h-4 w-4 text-forest-700 dark:text-limefresh-400" />
          Recent System Activity ({activity.length})
        </div>
        <div className="max-h-60 overflow-y-auto divide-y divide-forest-900/5 dark:divide-forest-100/5">
          {activity.slice(0, 20).map((a) => (
            <div key={a.id} className="flex items-center justify-between gap-3 py-2 text-xs">
              <div className="min-w-0">
                <span className="font-mono font-semibold text-forest-800 dark:text-limefresh-300">{a.entityRef}</span>{' '}
                <span>{a.summary}</span>
              </div>
              <span className="shrink-0 text-[10px] opacity-60">{formatDateIN(a.timestamp, true)}</span>
            </div>
          ))}
        </div>
      </div>

      <ConfirmDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        destructive
        title="Reset Demo Data?"
        description="This will replace all current LocalStorage records with the initial realistic Tamil Nadu seed dataset for LEO FreshStock. Consider downloading a JSON backup first."
        confirmLabel="Yes, Reset Data"
        onConfirm={() => {
          resetDemoData();
          push('Demo data reset', 'info', 'Initial seed dataset restored.');
        }}
      />
    </div>
  );
}
