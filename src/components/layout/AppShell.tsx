import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Leaf,
  Scale,
  Warehouse,
  ShoppingCart,
  Truck,
  Users,
  BarChart3,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  X,
  MapPin,
  ChevronRight,
  AlertTriangle,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { GlobalLookupModal } from './GlobalLookupModal';
import { ToastContainer } from '@/components/ui/ToastContainer';
import { useFreshStockStore } from '@/store/useFreshStockStore';
import { getRoleMeta, ROLES } from '@/lib/permissions';
import { BRAND } from '@/lib/brand';
import { cn, daysBetween, formatINR } from '@/lib/utils';

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number;
}

const BREADCRUMBS: Record<string, string> = {
  '/': 'Dashboard',
  '/catalogue': 'Produce Catalogue',
  '/receiving': 'Receiving & Lots',
  '/inventory': 'Inventory & Wastage',
  '/orders': 'Wholesale Orders',
  '/dispatch': 'Dispatch & Crates',
  '/accounts': 'Supplier & Buyer Accounts',
  '/reports': 'Reports & Analytics',
  '/settings': 'Settings',
};

export function AppShell() {
  const {
    settings,
    branches,
    lots,
    inventory,
    orders,
    dispatches,
    setActiveBranch,
    setActiveRole,
    toggleTheme,
    toggleSidebar,
  } = useFreshStockStore();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);

  const notifRef = useRef<HTMLDivElement>(null);
  const roleRef = useRef<HTMLDivElement>(null);

  // Sync dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
  }, [settings.theme]);

  // Close mobile sidebar on navigation
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  // Global keyboard shortcut Ctrl/Cmd + K
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setLookupOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Click outside popovers
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (roleRef.current && !roleRef.current.contains(e.target as Node)) setRoleMenuOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Live alerts computed from store
  const alerts = useMemo(() => {
    const list: Array<{ id: string; title: string; detail: string; route: string; tone: 'orange' | 'amber' | 'red' }> = [];
    const branchMatch = (bId: string) => settings.activeBranchId === 'all' || bId === settings.activeBranchId;

    const urgentInv = inventory.filter(
      (i) => branchMatch(i.branchId) && i.status !== 'archived' && i.availableKg > 0 && daysBetween(new Date().toISOString(), i.expiryEstimate) <= settings.fefoAlertDays
    );
    if (urgentInv.length > 0) {
      list.push({
        id: 'fefo',
        title: `${urgentInv.length} lot${urgentInv.length > 1 ? 's' : ''} nearing expiry (FEFO)`,
        detail: 'Prioritize picking or mark spoilage adjustments.',
        route: '/inventory',
        tone: 'orange',
      });
    }

    const pendingLots = lots.filter((l) => branchMatch(l.branchId) && l.status === 'pending_inspection');
    if (pendingLots.length > 0) {
      list.push({
        id: 'qc',
        title: `${pendingLots.length} arriving lot${pendingLots.length > 1 ? 's' : ''} awaiting QC`,
        detail: 'Inspect weights and accept into live stock.',
        route: '/receiving',
        tone: 'amber',
      });
    }

    const overdueOrders = orders.filter(
      (o) => branchMatch(o.branchId) && !o.archived && o.balanceDue > 0 && o.status !== 'cancelled' && o.status !== 'returned' && new Date(o.dueDate).getTime() < Date.now()
    );
    if (overdueOrders.length > 0) {
      const sum = overdueOrders.reduce((s, o) => s + o.balanceDue, 0);
      list.push({
        id: 'dues',
        title: `${overdueOrders.length} overdue invoice${overdueOrders.length > 1 ? 's' : ''}`,
        detail: `Outstanding overdue balance: ${formatINR(sum, false)}`,
        route: '/accounts',
        tone: 'red',
      });
    }

    const pendingCrates = dispatches.filter(
      (d) => branchMatch(d.branchId) && !d.archived && d.status !== 'cancelled' && d.cratesIssued > d.cratesReturned
    );
    if (pendingCrates.length > 0) {
      const count = pendingCrates.reduce((s, d) => s + (d.cratesIssued - d.cratesReturned), 0);
      list.push({
        id: 'crates',
        title: `${count} crates pending return`,
        detail: `Across ${pendingCrates.length} active dispatch manifests.`,
        route: '/dispatch',
        tone: 'amber',
      });
    }

    return list;
  }, [inventory, lots, orders, dispatches, settings.activeBranchId, settings.fefoAlertDays]);

  const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: 'Operations',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/catalogue', label: 'Produce Catalogue', icon: Leaf },
        {
          to: '/receiving',
          label: 'Receiving & Lots',
          icon: Scale,
          badge: lots.filter((l) => l.status === 'pending_inspection').length || undefined,
        },
        {
          to: '/inventory',
          label: 'Inventory & Wastage',
          icon: Warehouse,
          badge:
            inventory.filter(
              (i) => i.status !== 'archived' && i.availableKg > 0 && daysBetween(new Date().toISOString(), i.expiryEstimate) <= settings.fefoAlertDays
            ).length || undefined,
        },
      ],
    },
    {
      label: 'Commercial',
      items: [
        { to: '/orders', label: 'Wholesale Orders', icon: ShoppingCart },
        {
          to: '/dispatch',
          label: 'Dispatch & Crates',
          icon: Truck,
          badge: dispatches.filter((d) => d.status === 'crates_pending' || d.status === 'in_transit').length || undefined,
        },
        { to: '/accounts', label: 'Supplier & Buyer Accounts', icon: Users },
      ],
    },
    {
      label: 'Analytics & System',
      items: [
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const collapsed = settings.sidebarCollapsed;
  const activeRoleMeta = getRoleMeta(settings.activeRole);
  const currentCrumb = BREADCRUMBS[location.pathname] ?? 'Workspace';

  const SidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-forest-950 text-forest-50">
      <div className={cn('flex h-16 items-center border-b border-white/10 px-4', collapsed && !isMobile ? 'justify-center px-2' : 'justify-between')}>
        <BrandLogo compact={collapsed && !isMobile} inverted />
        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-forest-200 hover:bg-white/10"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : null}
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!collapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-limefresh-300/60">
                {group.label}
              </div>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition',
                          collapsed && !isMobile && 'justify-center px-2',
                          isActive
                            ? 'bg-limefresh-500 text-forest-950 shadow-sm'
                            : 'text-forest-100/80 hover:bg-white/10 hover:text-white'
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon className="h-4 w-4 shrink-0" />
                          {(!collapsed || isMobile) && (
                            <>
                              <span className="min-w-0 flex-1 truncate">{item.label}</span>
                              {item.badge !== undefined && (
                                <span
                                  className={cn(
                                    'rounded-full px-1.5 py-0.5 font-mono text-[10px] font-bold',
                                    isActive
                                      ? 'bg-forest-950/20 text-forest-950'
                                      : 'bg-limefresh-500/20 text-limefresh-300'
                                  )}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        {!collapsed || isMobile ? (
          <div className="space-y-2">
            <div className="rounded-lg bg-forest-900/90 px-3 py-2 text-[11px] text-forest-200/85">
              <div className="flex items-center gap-1.5 font-semibold text-limefresh-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Frontend Demo Mode
              </div>
              <p className="mt-0.5 leading-snug text-forest-200/70">
                Local browser storage only. No external backend or real payments.
              </p>
            </div>
            <div className="flex items-center justify-between px-1 text-[10px] text-forest-300/70">
              <a
                href={BRAND.website}
                target="_blank"
                rel="noreferrer"
                className="hover:text-limefresh-300"
              >
                {BRAND.poweredBy}
              </a>
              <button
                type="button"
                onClick={toggleSidebar}
                className="hidden rounded p-1 text-forest-300 hover:bg-white/10 hover:text-white lg:block"
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={toggleSidebar}
            className="mx-auto flex rounded-lg p-2 text-forest-200 hover:bg-white/10 hover:text-white"
            aria-label="Expand sidebar"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-canvas dark:bg-canvas-dark">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'no-print hidden h-full shrink-0 transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-[252px]'
        )}
      >
        {SidebarContent(false)}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-forest-950/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-full w-[270px] max-w-[85vw]">{SidebarContent(true)}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Header */}
        <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-forest-900/10 bg-white px-4 dark:border-forest-100/10 dark:bg-canvas-darkCard lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-forest-900 hover:bg-forest-900/5 dark:text-forest-100 dark:hover:bg-forest-100/10 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden items-center gap-1.5 text-sm sm:flex">
              <span className="font-medium text-forest-900/50 dark:text-forest-100/50">
                {settings.businessName}
              </span>
              <ChevronRight className="h-4 w-4 text-forest-900/30 dark:text-forest-100/30" />
              <span className="truncate font-semibold text-forest-950 dark:text-white">
                {currentCrumb}
              </span>
            </div>
            <div className="truncate font-semibold text-forest-950 dark:text-white sm:hidden">
              {currentCrumb}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Fast counter lookup trigger */}
            <button
              type="button"
              onClick={() => setLookupOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-forest-900/15 bg-canvas-subtle/70 px-2.5 py-1.5 text-xs text-forest-900/70 transition hover:border-limefresh-500/60 hover:text-forest-950 dark:border-forest-100/15 dark:bg-canvas-darkSubtle dark:text-forest-100/70 dark:hover:text-white md:w-56"
              aria-label="Open fast lookup (Ctrl+K)"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="hidden flex-1 text-left md:inline">Quick lookup...</span>
              <kbd className="hidden rounded border border-forest-900/15 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold md:inline dark:border-forest-100/15 dark:bg-canvas-dark">
                Ctrl K
              </kbd>
            </button>

            {/* Branch Filter */}
            <div className="hidden items-center gap-1.5 rounded-lg border border-forest-900/15 bg-white px-2 py-1 dark:border-forest-100/15 dark:bg-canvas-darkSubtle xl:flex">
              <MapPin className="h-3.5 w-3.5 text-forest-700 dark:text-limefresh-400" />
              <select
                value={settings.activeBranchId}
                onChange={(e) => setActiveBranch(e.target.value)}
                aria-label="Active branch filter"
                className="bg-transparent text-xs font-semibold text-forest-950 outline-none dark:text-white"
              >
                <option value="all" className="dark:bg-canvas-darkCard">All Branches ({branches.length})</option>
                {branches.filter((b) => b.active).map((b) => (
                  <option key={b.id} value={b.id} className="dark:bg-canvas-darkCard">
                    {b.code} · {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border border-forest-900/10 p-2 text-forest-800 transition hover:bg-forest-50 dark:border-forest-100/15 dark:text-limefresh-300 dark:hover:bg-forest-900/50"
              aria-label={`Switch to ${settings.theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {settings.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative rounded-lg border border-forest-900/10 p-2 text-forest-800 transition hover:bg-forest-50 dark:border-forest-100/15 dark:text-forest-100 dark:hover:bg-forest-900/50"
                aria-label="Open notifications"
              >
                <Bell className="h-4 w-4" />
                {alerts.length > 0 && (
                  <span className="absolute right-1 top-1 flex h-2 w-2 rounded-full bg-orange-500 ring-2 ring-white dark:ring-canvas-darkCard" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-xl border border-forest-900/10 bg-white shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard">
                  <div className="flex items-center justify-between border-b border-forest-900/10 px-4 py-2.5 dark:border-forest-100/10">
                    <span className="text-xs font-bold uppercase tracking-wide text-forest-950 dark:text-white">
                      Operational Alerts ({alerts.length})
                    </span>
                    <Clock className="h-3.5 w-3.5 text-forest-900/40 dark:text-forest-100/40" />
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-forest-900/5 dark:divide-forest-100/5">
                    {alerts.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-forest-900/60 dark:text-forest-100/60">
                        All clear! No urgent alerts.
                      </div>
                    ) : (
                      alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            navigate(a.route);
                            setNotifOpen(false);
                          }}
                          className="flex w-full items-start gap-2.5 px-4 py-3 text-left transition hover:bg-forest-50 dark:hover:bg-forest-900/40"
                        >
                          <AlertTriangle
                            className={cn(
                              'mt-0.5 h-4 w-4 shrink-0',
                              a.tone === 'red'
                                ? 'text-red-500'
                                : a.tone === 'orange'
                                ? 'text-orange-500'
                                : 'text-amber-500'
                            )}
                          />
                          <div>
                            <div className="text-xs font-semibold text-forest-950 dark:text-white">
                              {a.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-forest-900/60 dark:text-forest-100/60">
                              {a.detail}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Role Switcher */}
            <div ref={roleRef} className="relative">
              <button
                type="button"
                onClick={() => setRoleMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-lg border border-forest-900/15 bg-forest-50/70 px-2.5 py-1.5 text-left transition hover:border-limefresh-500/60 dark:border-forest-100/15 dark:bg-canvas-darkSubtle"
                aria-label="Switch demo persona role"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-forest-800 text-[10px] font-bold text-limefresh-300 dark:bg-limefresh-500 dark:text-forest-950">
                  {activeRoleMeta.shortLabel.slice(0, 2).toUpperCase()}
                </span>
                <div className="hidden leading-tight sm:block">
                  <div className="text-[11px] font-bold text-forest-950 dark:text-white">
                    {activeRoleMeta.shortLabel}
                  </div>
                  <div className="text-[9px] font-medium uppercase tracking-wider text-forest-700/70 dark:text-limefresh-300/70">
                    Demo Role
                  </div>
                </div>
              </button>
              {roleMenuOpen && (
                <div className="absolute right-0 z-40 mt-2 w-72 overflow-hidden rounded-xl border border-forest-900/10 bg-white shadow-elevated dark:border-forest-100/15 dark:bg-canvas-darkCard">
                  <div className="border-b border-forest-900/10 bg-canvas-subtle/60 px-3.5 py-2.5 dark:border-forest-100/10 dark:bg-canvas-darkSubtle/60">
                    <div className="text-xs font-bold text-forest-950 dark:text-white">
                      Switch Demo Persona
                    </div>
                    <div className="text-[10px] text-forest-900/60 dark:text-forest-100/60">
                      Simulated frontend permissions only — not production security.
                    </div>
                  </div>
                  <div className="p-1.5">
                    {ROLES.map((r) => (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => {
                          setActiveRole(r.id);
                          setRoleMenuOpen(false);
                        }}
                        className={cn(
                          'flex w-full flex-col rounded-lg px-3 py-2 text-left transition',
                          settings.activeRole === r.id
                            ? 'bg-limefresh-100 text-forest-950 dark:bg-limefresh-900/40 dark:text-white'
                            : 'hover:bg-forest-50 dark:hover:bg-forest-900/40'
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">{r.label}</span>
                          {settings.activeRole === r.id && (
                            <span className="rounded bg-forest-800 px-1.5 py-0.5 text-[9px] font-bold text-limefresh-300">
                              ACTIVE
                            </span>
                          )}
                        </div>
                        <span className="mt-0.5 text-[11px] opacity-70">{r.description}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable page body */}
        <main className="flex-1 overflow-y-auto px-4 py-5 lg:px-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      <GlobalLookupModal open={lookupOpen} onClose={() => setLookupOpen(false)} />
      <ToastContainer />
    </div>
  );
}
